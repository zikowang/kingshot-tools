/** @format */

import { describe, expect, it } from "vitest";
import { castleBattle } from "@/data/events/castleBattle";
import { flamedragonTyrant } from "@/data/events/flamedragonTyrant";
import { getDayLabel, getUpcomingIntervalDays, isEventActive } from "./calendarDays";

describe("getUpcomingIntervalDays", () => {
    it.each([1, 15, 28])("starts at day %i and covers all 28 days once", (today) => {
        const days = getUpcomingIntervalDays(today);

        expect(days[0]).toBe(today);
        expect(days).toHaveLength(28);
        expect([...days].sort((a, b) => a - b)).toEqual(
            Array.from({ length: 28 }, (_, i) => i + 1)
        );
    });

    it("wraps from day 28 to day 1", () => {
        expect(getUpcomingIntervalDays(27).slice(0, 4)).toEqual([27, 28, 1, 2]);
    });
});

describe("getDayLabel", () => {
    it("names today, tomorrow and later days", () => {
        expect([0, 1, 27].map(getDayLabel)).toEqual(["Today", "Tomorrow", "in 27 days"]);
    });
});

describe("isEventActive", () => {
    it("uses interval days for normal events", () => {
        const date = new Date("2026-12-26T12:00:00Z");

        expect(isEventActive(castleBattle, 13, date)).toBe(true);
        expect(isEventActive(castleBattle, 14, date)).toBe(false);
    });

    it.each([
        ["2026-12-13T23:59:59Z", false],
        ["2026-12-14T00:00:00Z", true],
        ["2026-12-20T23:59:59Z", true],
        ["2026-12-21T00:00:00Z", false],
        ["2027-01-11T12:00:00Z", false],
        ["2027-02-07T23:59:59Z", false],
        ["2027-02-08T00:00:00Z", true],
        ["2027-02-14T23:59:59Z", true],
        ["2027-02-15T00:00:00Z", false],
        ["2027-04-05T00:00:00Z", true],
    ])("Flamedragon Tyrant runs 7 days every 8 weeks: %s is %s", (date, expected) => {
        expect(isEventActive(flamedragonTyrant, 1, new Date(date))).toBe(expected);
    });
});
