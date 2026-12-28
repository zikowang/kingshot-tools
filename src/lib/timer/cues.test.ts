/** @format */

import { describe, expect, it } from "vitest";
import { getSecondsText, TimerCues, type Cue } from "./cues";

const NOW = 1_000_000_000;

/** Runs a timer like the page does, and lists each cue with the time left. */
function run(cues: TimerCues, msAtStart: number, { until = -1_000, step = 100 } = {}) {
    const timer = { sendAt: NOW + msAtStart, setAt: NOW };
    const heard: [Cue, number][] = [];
    const receivedAt = Math.random();

    for (let left = msAtStart; left > until; left -= step) {
        for (const cue of cues.next(timer, receivedAt, timer.sendAt - left))
            heard.push([cue, left]);
    }

    return heard;
}

describe("TimerCues", () => {
    it("pings, says the seconds at 30 and get ready at 10", () => {
        expect(run(new TimerCues(), 60_000)).toEqual([
            ["ping", 60_000],
            ["seconds", 30_000],
            ["ready", 10_000],
        ]);
    });

    it("says the seconds right after the ping when it starts at 30 or less", () => {
        expect(run(new TimerCues(), 27_000)).toEqual([
            ["ping", 27_000],
            ["seconds", 27_000],
            ["ready", 10_000],
        ]);
        expect(run(new TimerCues(), 30_000)).toHaveLength(3);
    });

    it("leaves out get ready when it starts at 10 or less", () => {
        expect(run(new TimerCues(), 9_000)).toEqual([
            ["ping", 9_000],
            ["seconds", 9_000],
        ]);
    });

    it("starts again for a timer that replaces the old one", () => {
        const cues = new TimerCues();

        expect(run(cues, 40_000, { until: 5_000 })).toHaveLength(3);
        expect(run(cues, 40_000)).toHaveLength(3);
    });

    it("still works when the phone calls only once a second", () => {
        expect(run(new TimerCues(), 60_700, { step: 1_000 }).map(([cue]) => cue)).toEqual([
            "ping",
            "seconds",
            "ready",
        ]);
    });

    it("is silent without a timer, and after a cancel", () => {
        const cues = new TimerCues();

        expect(cues.next(null, -Infinity, NOW)).toEqual([]);
        run(cues, 40_000, { until: 35_000 });
        expect(cues.next(null, 1, NOW)).not.toContain("seconds");
    });
});

describe("getSecondsText", () => {
    it.each([
        [29_950, "30 seconds"],
        [26_400, "26 seconds"],
        [1_200, "1 second"],
        [400, ""],
        [-500, ""],
    ])("%i ms: '%s'", (left, text) => {
        expect(getSecondsText(left)).toBe(text);
    });
});
