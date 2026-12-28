/** @format */

import { describe, expect, it } from "vitest";
import { ClockSync } from "./clockSync";

/** A ping where the device clock is `skew` ms ahead of the server. */
function addPing(clock: ClockSync, serverStart: number, skew: number, up: number, down: number) {
    const sentAt = serverStart + skew;

    clock.addSample(sentAt, sentAt + up + down, serverStart + up);
}

describe("ClockSync", () => {
    it("starts with no correction", () => {
        expect(new ClockSync().offset).toBe(0);
    });

    it.each([90_000, -90_000, 0])("corrects a clock that is %i ms off", (skew) => {
        const clock = new ClockSync();
        addPing(clock, 1_000_000, skew, 40, 40);

        expect(clock.offset + skew).toBe(0);
    });

    it("trusts the fastest reply over slow, lopsided ones", () => {
        const clock = new ClockSync();
        addPing(clock, 1_000_000, 5_000, 900, 20);
        addPing(clock, 1_001_000, 5_000, 25, 25);
        addPing(clock, 1_002_000, 5_000, 20, 1_500);

        expect(clock.offset).toBe(-5_000);
    });

    it("follows at once when the phone clock is changed", () => {
        const clock = new ClockSync();
        addPing(clock, 1_000_000, 0, 10, 10);
        addPing(clock, 1_020_000, 60_000, 200, 200);

        expect(clock.offset).toBe(-60_000);
    });

    it("ignores a reply that seems to arrive before it was sent", () => {
        const clock = new ClockSync();
        clock.addSample(5_000, 1_000, 9_999);

        expect(clock.offset).toBe(0);
    });

    it("forgets old replies over time, so slow drift is followed", () => {
        const clock = new ClockSync();
        addPing(clock, 1_000_000, 0, 1, 1);
        for (let i = 0; i < 8; i++) addPing(clock, 1_020_000 + i * 20_000, 30, 30, 30);

        expect(clock.offset).toBe(-30);
    });
});
