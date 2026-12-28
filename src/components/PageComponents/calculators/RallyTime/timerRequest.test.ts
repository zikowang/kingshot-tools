/** @format */

import { describe, expect, it } from "vitest";
import { createRallyStarter, withStartTimes } from "./rallyTime";
import { getSendTimersRequest } from "./timerRequest";

const HIT = new Date("2026-12-28T12:10:00Z");

describe("getSendTimersRequest", () => {
    it("sends the calculated start time as an absolute UTC timestamp", () => {
        const [anna, ben] = withStartTimes(HIT, [
            { ...createRallyStarter(0), id: "a", name: "Anna", marchTimeSec: 60 },
            { ...createRallyStarter(1), id: "b", name: " ", marchTimeSec: 30, active: false },
        ]);

        expect(getSendTimersRequest([anna, ben], [anna])).toEqual({
            players: [
                { id: "a", name: "Anna" },
                { id: "b", name: "Starter 2" },
            ],
            timers: [{ id: "a", sendAt: Date.parse("2026-12-28T12:04:00Z") }],
        });
    });
});
