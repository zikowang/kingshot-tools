/** @format */

import { getSpokenText } from "@/lib/timer/countdown";
import type { TimerConnection } from "@/lib/timer/connection";

/**
 * Ping for a new timer, and a spoken countdown. Kept apart from the video, which stays muted:
 * a video with sound can pause the sound of the game.
 */
export class TimerSounds {
    private audio: AudioContext | null = null;
    private lastReceivedAt = -Infinity;
    private lastSpoken = "";

    /** Must run inside a tap. Browsers keep pages silent before that. */
    unlock() {
        this.audio ??= new AudioContext();
        this.audio.resume().catch(() => {});

        // iPhones only let a page speak later if it spoke during a tap once.
        const silence = new SpeechSynthesisUtterance(" ");
        silence.volume = 0;
        speechSynthesis.speak(silence);
    }

    /** Call often, it finds out itself if something is due. */
    update({ timer, timerReceivedAt, serverNow }: Snapshot) {
        const text = getSpokenText(timer?.sendAt ?? null, serverNow);
        const spoken = text && `${timer?.sendAt} ${text}`;
        const isNewTimer = timerReceivedAt !== this.lastReceivedAt;
        const isNewText = spoken !== "" && spoken !== this.lastSpoken;

        // Remembered first, so a sound that fails is not tried again and again.
        this.lastReceivedAt = timerReceivedAt;
        this.lastSpoken = spoken;

        if (!this.audio) return;
        if (isNewTimer) this.ping(this.audio);
        if (isNewText) this.speak(text);
    }

    close() {
        this.audio?.close().catch(() => {});
        this.audio = null;
        speechSynthesis.cancel();
    }

    /** Two short notes, going up. */
    private ping(audio: AudioContext) {
        audio.resume().catch(() => {});

        [880, 1320].forEach((frequency, i) => {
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

    private speak(text: string) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-US";
        utterance.rate = 1.2; // every number must fit into its second

        // A late number is wrong, so never queue them.
        if (speechSynthesis.speaking) speechSynthesis.cancel();
        speechSynthesis.speak(utterance);
    }
}

type Snapshot = Pick<TimerConnection, "timer" | "timerReceivedAt"> & { serverNow: number };
