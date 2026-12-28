/** @format */

import { describe, expect, it } from "vitest";
import {
    createGroupCode,
    createGroupKey,
    formatGroupCode,
    isGroupCode,
    normalizeGroupCode,
} from "./groupCode";

describe("group code", () => {
    it("makes a different valid code every time", () => {
        const codes = Array.from({ length: 500 }, createGroupCode);

        expect(codes.every(isGroupCode)).toBe(true);
        expect(new Set(codes).size).toBe(500);
    });

    it("makes a long key", () => {
        expect(createGroupKey()).toMatch(/^[a-z2-9]{32}$/);
        expect(createGroupKey()).not.toBe(createGroupKey());
    });

    it("accepts the shown form, in any case", () => {
        const code = createGroupCode();

        expect(normalizeGroupCode(` ${formatGroupCode(code).toUpperCase()} `)).toBe(code);
    });

    it.each(["", "abcd", "abcdefghj", "abcdefg0", "abcd-efg", "ABCDEFGH"])("refuses %j", (code) => {
        expect(isGroupCode(code)).toBe(false);
    });
});
