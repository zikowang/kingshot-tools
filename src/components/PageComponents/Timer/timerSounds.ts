/** @format */

import type { TimerConnection } from "@/lib/timer/connection";
import { isGetReadyTime } from "@/lib/timer/countdown";

type Snapshot = Pick<TimerConnection, "timer" | "timerReceivedAt"> & { serverNow: number };

/**
 * Ping for a new timer, beep and voice 10 seconds before its end. Kept apart from the video,
 * which stays muted: a video with sound can pause the sound of the game.
 */
export class TimerSounds {
    private audio: AudioContext | null = null;
    private lastReceivedAt = -Infinity;
    /** Send time of the timer that already had its "get ready". */
    private readyFor = 0;

    /** Must run inside a tap. Browsers keep pages silent before that. */
    unlock() {
        this.audio ??= new AudioContext();
        this.audio.resume().catch(() => {});

        // iPhones only let a page speak later if it spoke during a tap once.
        this.speak(" ", 0);
    }

    /** Call often, it finds out itself if something is due. */
    update({ timer, timerReceivedAt, serverNow }: Snapshot) {
        const isNewTimer = timerReceivedAt !== this.lastReceivedAt;
        const isGetReady =
            timer !== null &&
            timer.sendAt !== this.readyFor &&
            isGetReadyTime(timer.sendAt, serverNow);

        // Remembered first, so a sound that fails is not tried again and again.
        this.lastReceivedAt = timerReceivedAt;
        if (isGetReady) this.readyFor = timer.sendAt;

        if (isNewTimer) this.play([880, 1320]); // two short notes, going up
        if (isGetReady) {
            this.play([1000]);
            setTimeout(() => this.speak("Get ready now"), 300); // after the beep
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

    private speak(text: string, volume = 1) {
        if (!this.audio) return;

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-US";
        utterance.volume = volume;
        speechSynthesis.speak(utterance);
    }
}
