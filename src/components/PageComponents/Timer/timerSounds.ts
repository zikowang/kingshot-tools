/** @format */

import type { TimerConnection } from "@/lib/timer/connection";
import { getSecondsText, TimerCues } from "@/lib/timer/cues";

type Snapshot = Pick<TimerConnection, "timer" | "timerReceivedAt"> & { serverNow: number };

/**
 * Plays the pings, beeps and the voice. Kept apart from the video, which stays muted: a video
 * with sound can pause the sound of the game.
 */
export class TimerSounds {
    private audio: AudioContext | null = null;
    private readonly cues = new TimerCues();
    private latest: Snapshot | null = null;

    /** Must run inside a tap. Browsers keep pages silent before that. */
    unlock() {
        this.audio ??= new AudioContext();
        this.audio.resume().catch(() => {});

        // iPhones only let a page speak later if it spoke during a tap once.
        this.speak(" ", 0);
    }

    /** Call often, it finds out itself if something is due. */
    update(snapshot: Snapshot) {
        const { timer, timerReceivedAt, serverNow } = snapshot;
        const cues = this.cues.next(timer, timerReceivedAt, serverNow);
        this.latest = snapshot;

        const isNewTimer = cues.includes("ping");

        if (isNewTimer) this.play([880, 1320]); // two short notes, going up
        if (cues.includes("seconds")) {
            this.speakLater(isNewTimer ? 550 : 0, (msLeft) => getSecondsText(msLeft));
        }
        if (cues.includes("ready")) {
            this.play([1000]);
            this.speakLater(300, () => "Get ready now");
        }
    }

    close() {
        this.audio?.close().catch(() => {});
        this.audio = null;
        speechSynthesis.cancel();
    }

    private play(notes: number[]) {
        const { audio } = this;
        if (!audio) return;

        audio.resume().catch(() => {});
        notes.forEach((frequency, i) => {
            const start = audio.currentTime + i * 0.15;
            const tone = audio.createOscillator();
            const volume = audio.createGain();

            tone.frequency.value = frequency;
            volume.gain.setValueAtTime(0.5, start);
            volume.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
            tone.connect(volume).connect(audio.destination);
            tone.start(start);
            tone.stop(start + 0.4);
        });
    }

    /** After the tone. Says nothing if the timer was cancelled or replaced meanwhile. */
    private speakLater(delay: number, getText: (msLeft: number) => string) {
        const setAt = this.latest?.timer?.setAt;

        setTimeout(() => {
            const { timer, serverNow } = this.latest ?? {};

            if (!timer || serverNow === undefined || timer.setAt !== setAt) return;

            const text = getText(timer.sendAt - serverNow);
            if (text) this.speak(text);
        }, delay);
    }

    private speak(text: string, volume = 1) {
        if (!this.audio) return;

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-US";
        utterance.volume = volume;
        speechSynthesis.speak(utterance);
    }
}
