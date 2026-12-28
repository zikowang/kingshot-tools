/** @format */

import { describe, expect, it } from "vitest";
import { getCountdownView, getSpokenText, isBlinkOn } from "./countdown";

const SEND_AT = 1_000_000_000;
const at = (msLeft: number) => getCountdownView(SEND_AT, SEND_AT - msLeft);

describe("getCountdownView", () => {
    it("waits without a timer", () => {
        expect(getCountdownView(null, SEND_AT)).toEqual({
            state: "waiting",
            big: "Hold",
            small: "",
        });
    });

    it.each([
        [900_000, "15:00", ".0", "running"],
        [600_000, "10:00", ".0", "running"],
        [599_900, "9:59", ".9", "running"],
        [60_000, "1:00", ".0", "running"],
        [10_001, "0:10", ".1", "running"],
        [10_000, "0:10", ".0", "urgent"],
        [1, "0:00", ".1", "urgent"],
    ])("%i ms left shows %s%s (%s)", (left, big, small, state) => {
        expect(at(left)).toEqual({ big, small, state });
    });

    it("shows SEND NOW for exactly 5 seconds, then waits", () => {
        expect(at(0).state).toBe("now");
        expect(at(-4_999).big).toBe("SEND NOW");
        expect(at(-5_000).state).toBe("waiting");
    });
});

describe("getSpokenText", () => {
    it.each([
        [10_001, ""],
        [10_000, "10"],
        [9_001, "10"],
        [9_000, "9"],
        [1, "1"],
        [0, "Send now"],
        [-999, "Send now"],
        [-1_000, ""],
    ])("%i ms left says '%s'", (left, text) => {
        expect(getSpokenText(SEND_AT, SEND_AT - left)).toBe(text);
    });

    it("says nothing without a timer", () => {
        expect(getSpokenText(null, SEND_AT)).toBe("");
    });
});

describe("isBlinkOn", () => {
    it("blinks twice a second for 3 seconds", () => {
        const flashes = Array.from({ length: 50 }, (_, i) => isBlinkOn(i * 100)).filter(
            (on, i, all) => on && !all[i - 1]
        );

        expect(flashes).toHaveLength(6);
        expect(isBlinkOn(0)).toBe(true);
        expect(isBlinkOn(250)).toBe(false);
        expect(isBlinkOn(3_000)).toBe(false);
        expect(isBlinkOn(Infinity)).toBe(false);
    });
});
