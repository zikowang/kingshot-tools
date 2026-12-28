/** @format */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadOwnGroup, replaceOwnGroup } from "./ownGroup";

beforeEach(() => {
    const items = new Map<string, string>();

    vi.stubGlobal("localStorage", {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => items.set(key, value),
    });
});

describe("own group", () => {
    it("stays the same after a reload", () => {
        expect(loadOwnGroup()).toEqual(loadOwnGroup());
    });

    it("gets a new code and key when it belongs to another page, and keeps them", () => {
        const lost = loadOwnGroup();
        const replaced = replaceOwnGroup(lost);

        expect(replaced.code).not.toBe(lost.code);
        expect(replaced.key).not.toBe(lost.key);
        expect(loadOwnGroup()).toEqual(replaced);
    });

    it("gives two open tabs the same new group", () => {
        const lost = loadOwnGroup();

        expect(replaceOwnGroup(lost)).toEqual(replaceOwnGroup(lost));
    });
});
