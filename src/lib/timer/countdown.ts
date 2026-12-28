/** @format */

import { SEND_NOW_MS } from "./protocol";

const URGENT_MS = 10_000;
/** Phones slow pages down in the back, so the sound may come this much late. */
const GET_READY_MS = 2_000;
const BLINK_MS = 3_000;
const BLINK_CYCLE_MS = 500;

export type CountdownView = {
    state: "waiting" | "running" | "urgent" | "now";
    big: string;
    /** Tenths, drawn smaller than the rest. */
    small: string;
};

/** What the floating window shows. `now` is server time. */
export function getCountdownView(sendAt: number | null, now: number): CountdownView {
    const left = sendAt === null ? -Infinity : sendAt - now;

    if (left > 0) {
        const tenths = Math.ceil(left / 100);
        const seconds = Math.floor(tenths / 10);

        return {
            state: left <= URGENT_MS ? "urgent" : "running",
            big: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
            small: `.${tenths % 10}`,
        };
    }

    if (left > -SEND_NOW_MS) return { state: "now", big: "SEND NOW", small: "" };

    return { state: "waiting", big: "Hold", small: "" };
}

/** Time for the "get ready" sound, 10 seconds before the send time. */
export function isGetReadyTime(sendAt: number, now: number) {
    const left = sendAt - now;

    return left <= URGENT_MS && left > URGENT_MS - GET_READY_MS;
}

/** A new timer swaps the window colors twice a second for 3 seconds. */
export function isBlinkOn(msSinceNewTimer: number) {
    return (
        msSinceNewTimer >= 0 &&
        msSinceNewTimer < BLINK_MS &&
        msSinceNewTimer % BLINK_CYCLE_MS < BLINK_CYCLE_MS / 2
    );
}
