/** @format */

import { describe, expect, it } from "vitest";
import { applyRowOrder, getDropIndex, moveItem } from "./rowOrder";

describe("moveItem", () => {
    it("moves an item down and up", () => {
        expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
        expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    });

    it("stops at the ends of the list", () => {
        expect(moveItem(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
        expect(moveItem(["a", "b", "c"], 1, 9)).toEqual(["a", "c", "b"]);
    });

    it("does not change the given list", () => {
        const items = ["a", "b"];
        moveItem(items, 0, 1);
        expect(items).toEqual(["a", "b"]);
    });
});

describe("getDropIndex", () => {
    const rows = [
        { top: 0, height: 40 },
        { top: 50, height: 40 },
        { top: 100, height: 40 },
    ];

    it("stays until the row covers half of its neighbor", () => {
        expect(getDropIndex(rows, 0, 0)).toBe(0);
        expect(getDropIndex(rows, 0, 29)).toBe(0);
        expect(getDropIndex(rows, 0, 31)).toBe(1);
        expect(getDropIndex(rows, 2, -29)).toBe(2);
        expect(getDropIndex(rows, 2, -31)).toBe(1);
    });

    it("can pass several rows and stops at the ends", () => {
        expect(getDropIndex(rows, 0, 500)).toBe(2);
        expect(getDropIndex(rows, 2, -500)).toBe(0);
        expect(getDropIndex(rows, 1, 500)).toBe(2);
    });
});

describe("applyRowOrder", () => {
    const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const ids = (order: string[]) => applyRowOrder(rows, order).map((row) => row.id);

    it("shows rows in the saved order and keeps the given list as is", () => {
        expect(ids(["c", "a", "b"])).toEqual(["c", "a", "b"]);
        expect(rows.map((row) => row.id)).toEqual(["a", "b", "c"]);
    });

    it("puts new rows last and skips removed ones", () => {
        expect(ids([])).toEqual(["a", "b", "c"]);
        expect(ids(["c", "gone"])).toEqual(["c", "a", "b"]);
    });
});
