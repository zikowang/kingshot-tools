/** @format */

import type { Timer } from "./protocol";

/** ping: a new timer. seconds: say how many are left. ready: beep and "Get ready now". */
export type Cue = "ping" | "seconds" | "ready";

const SECONDS_MS = 30_000;
const READY_MS = 10_000;
/** Phones slow pages down in the back, so a cue may come this much late. */
const MAX_LATE_MS = 2_000;

const isDue = (left: number, at: number) => left <= at && left > at - MAX_LATE_MS;

/** Decides which sounds are due. Every timer gets each of them once at most. */
export class TimerCues {
    private lastReceivedAt = -Infinity;
    private saidSeconds = false;
    private saidReady = false;

    /** Call often. `now` is server time. */
    next(timer: Timer | null, timerReceivedAt: number, now: number): Cue[] {
        const left = timer ? timer.sendAt - now : -Infinity;

        if (timerReceivedAt !== this.lastReceivedAt) {
            this.lastReceivedAt = timerReceivedAt;
            // A short timer says its seconds right away. Below 10 there is no time for more.
            this.saidSeconds = left <= SECONDS_MS;
            this.saidReady = left <= READY_MS;

            return this.saidSeconds && left > 0 ? ["ping", "seconds"] : ["ping"];
        }

        if (!this.saidSeconds && isDue(left, SECONDS_MS)) {
            this.saidSeconds = true;

            return ["seconds"];
        }

        if (!this.saidReady && isDue(left, READY_MS)) {
            this.saidReady = true;

            return ["ready"];
        }

        return [];
    }
}

/** "27 seconds", or empty when it is over. */
export function getSecondsText(msLeft: number) {
    const seconds = Math.round(msLeft / 1000);

    if (seconds < 1) return "";

    return seconds === 1 ? "1 second" : `${seconds} seconds`;
}
