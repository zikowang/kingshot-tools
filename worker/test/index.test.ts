/** @format */

import { evictDurableObject, reset, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
    GROUP_CODE_HEADER,
    SOCKET_PROTOCOL,
    type AdminState,
    type StateMessage,
} from "../../src/lib/timer/protocol.ts";

const GROUP = "gruppe22";
const OTHER_GROUP = "andere33";
const KEY = "k".repeat(32);
const OTHER_KEY = "x".repeat(32);
const ANNA = { id: "a", name: "Anna" };
const BEN = { id: "b", name: "Ben" };
const PLAYERS = [ANNA, BEN];
const inSeconds = (s: number): number => Date.now() + s * 1000;

function admin(method: string, path = "", body?: unknown, key = KEY, group = GROUP) {
    return exports.default.fetch(`https://timer.test/admin/timers${path}`, {
        method,
        headers: { Authorization: `Bearer ${key}`, [GROUP_CODE_HEADER]: group },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
}
const adminState = async (): Promise<AdminState> => (await admin("GET")).json();
const sendTimers = (timers: { id: string; sendAt: number }[], players = PLAYERS) =>
    admin("POST", "", { players, timers });

/** A phone: collects what the server sends. */
async function openPhone(code = GROUP) {
    const response = await exports.default.fetch("https://timer.test/ws", {
        headers: { Upgrade: "websocket", "Sec-WebSocket-Protocol": `${SOCKET_PROTOCOL}, ${code}` },
    });
    const ws = response.webSocket!;
    const states: StateMessage[] = [];
    const pongs: { t0: number; now: number }[] = [];
    const phone = { ws, states, pongs, closeCode: 0 };
    ws.accept();
    ws.addEventListener("message", (e) => {
        const message = JSON.parse(e.data as string);
        (message.type === "pong" ? pongs : states).push(message);
    });
    ws.addEventListener("close", (e) => (phone.closeCode = e.code));
    return phone;
}
async function join(playerId: string | null, code = GROUP) {
    const phone = await openPhone(code);
    // A refused phone may already be closed.
    if (!phone.closeCode) phone.ws.send(JSON.stringify({ type: "hello", playerId }));
    await vi.waitFor(() => expect(phone.states.length + phone.closeCode).toBeGreaterThan(0));
    return phone;
}

afterEach(() => reset());

describe("access", () => {
    it.each([
        ["GET", ""],
        ["POST", ""],
        ["DELETE", ""],
        ["DELETE", "/a"],
    ])("refuses %s %s without the key of the page that owns the group", async (method, path) => {
        await sendTimers([{ id: "a", sendAt: inSeconds(60) }]);

        for (const wrong of ["", "nope", GROUP, OTHER_KEY]) {
            const body = method === "POST" ? { players: [], timers: [] } : undefined;
            expect((await admin(method, path, body, wrong)).status).toBe(401);
        }
        expect((await adminState()).players[0]?.timer).not.toBeNull();
    });

    it("refuses a wrong group code and tells nothing", async () => {
        await sendTimers([]);
        for (const wrong of ["nope", "", OTHER_KEY, OTHER_GROUP]) {
            const phone = await join("a", wrong);
            expect(phone.closeCode).toBe(4001);
            expect(phone.states).toHaveLength(0);
        }
    });

    it("does not make a group when somebody guesses a code", async () => {
        expect((await join("a", OTHER_GROUP)).closeCode).toBe(4001);
        expect((await join("a", OTHER_GROUP)).closeCode).toBe(4001);
    });

    it("gives a group from before page keys to the first page that uses it", async () => {
        await sendTimers([]);
        await runInDurableObject(exports.TimerRoom.getByName(GROUP), (_, { storage }) => {
            storage.sql.exec("DROP TABLE owner");
        });

        expect((await admin("GET")).status).toBe(200);
        expect((await admin("GET", "", undefined, OTHER_KEY)).status).toBe(401);
        expect((await adminState()).players).toHaveLength(2);
    });

    it("needs a proper group code from the page too", async () => {
        expect((await admin("GET", "", undefined, KEY, "short")).status).toBe(400);
    });

    it("shows a player only their own timer", async () => {
        const sendAt = inSeconds(60);
        await sendTimers([{ id: "a", sendAt }]);
        const [anna, ben] = await Promise.all([join("a"), join("b")]);

        expect(anna.states[0]?.timer?.sendAt).toBe(sendAt);
        expect(ben.states[0]).toMatchObject({ player: BEN, players: PLAYERS, timer: null });
    });

    it("lets the site call from its own address", async () => {
        const response = await exports.default.fetch("https://timer.test/admin/timers", {
            method: "OPTIONS",
        });
        expect(response.status).toBe(204);
        expect(response.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
    });
});

describe("groups", () => {
    const sendAt = Date.now() + 60_000;
    const otherAnna = { id: "a", name: "Other Anna" };

    beforeEach(async () => {
        await sendTimers([{ id: "a", sendAt }]);
        const body = { players: [otherAnna], timers: [{ id: "a", sendAt: sendAt + 5_000 }] };
        await admin("POST", "", body, OTHER_KEY, OTHER_GROUP);
    });

    it("keeps players and timers of two groups apart, even with the same player id", async () => {
        const [ours, theirs] = await Promise.all([join("a"), join("a", OTHER_GROUP)]);

        expect(ours.states[0]).toMatchObject({ players: PLAYERS, player: ANNA, timer: { sendAt } });
        expect(theirs.states[0]).toMatchObject({
            players: [otherAnna],
            player: otherAnna,
            timer: { sendAt: sendAt + 5_000 },
        });
    });

    it("cancels, sends and shows connected phones only in its own group", async () => {
        const theirs = await join("a", OTHER_GROUP);
        expect((await adminState()).players[0]?.connected).toBe(false);

        await sendTimers([{ id: "a", sendAt: sendAt + 9_000 }]);
        await admin("DELETE", "/a");
        await admin("DELETE");
        expect((await adminState()).players[0]?.timer).toBeNull();

        const response = await admin("GET", "", undefined, OTHER_KEY, OTHER_GROUP);
        const other: AdminState = await response.json();
        expect(other.players[0]).toMatchObject({
            connected: true,
            timer: { sendAt: sendAt + 5_000 },
        });
        expect(theirs.states).toHaveLength(1);
    });
});

describe("timers", () => {
    it("pushes all timers from one request to the right phones", async () => {
        await sendTimers([]);
        const [anna, ben] = await Promise.all([join("a"), join("b")]);
        const [a, b] = [inSeconds(60), inSeconds(75)];
        await sendTimers([
            { id: "a", sendAt: a },
            { id: "b", sendAt: b },
        ]);

        await vi.waitFor(() => expect(anna.states.at(-1)?.timer?.sendAt).toBe(a));
        await vi.waitFor(() => expect(ben.states.at(-1)?.timer?.sendAt).toBe(b));
    });

    it("replaces a running timer and leaves players that were not sent alone", async () => {
        const first = inSeconds(60);
        await sendTimers([
            { id: "a", sendAt: first },
            { id: "b", sendAt: first },
        ]);
        const [anna, ben] = await Promise.all([join("a"), join("b")]);
        const second = inSeconds(200);
        await sendTimers([{ id: "a", sendAt: second }]);

        await vi.waitFor(() => expect(anna.states.at(-1)?.timer?.sendAt).toBe(second));
        await vi.waitFor(() => expect(ben.states).toHaveLength(2));
        expect(anna.states.at(-1)?.timer?.setAt).toBeGreaterThan(anna.states[0]!.timer!.setAt);
        expect(ben.states[1]?.timer).toEqual(ben.states[0]?.timer);
    });

    it("cancels one timer, then all", async () => {
        await sendTimers([
            { id: "a", sendAt: inSeconds(60) },
            { id: "b", sendAt: inSeconds(60) },
        ]);
        const [anna, ben] = await Promise.all([join("a"), join("b")]);

        await admin("DELETE", "/a");
        await vi.waitFor(() => expect(anna.states.at(-1)?.timer).toBeNull());
        expect(ben.states.at(-1)?.timer).not.toBeNull();

        await admin("DELETE");
        await vi.waitFor(() => expect(ben.states.at(-1)?.timer).toBeNull());
    });

    it("forgets a timer once SEND NOW is over", async () => {
        await sendTimers([
            { id: "a", sendAt: inSeconds(-4) },
            { id: "b", sendAt: inSeconds(-6) },
        ]);
        const { players } = await adminState();

        expect(players[0]?.timer).not.toBeNull();
        expect(players[1]?.timer).toBeNull();
    });

    it("removes the timer of a player who left the list", async () => {
        await sendTimers([{ id: "a", sendAt: inSeconds(60) }]);
        const anna = await join("a");
        await sendTimers([], [BEN]);

        await vi.waitFor(() =>
            expect(anna.states.at(-1)).toMatchObject({ player: null, players: [BEN], timer: null })
        );
    });

    it.each([
        [
            "remaining seconds instead of a time",
            { players: PLAYERS, timers: [{ id: "a", sendAt: 90 }] },
        ],
        ["an unknown player", { players: [BEN], timers: [{ id: "a", sendAt: Date.now() }] }],
        ["a double player", { players: [ANNA, ANNA], timers: [] }],
        ["a nameless player", { players: [{ id: "a", name: "" }], timers: [] }],
        ["no data", null],
        ["a huge request", { players: PLAYERS, timers: [], junk: "x".repeat(60_000) }],
    ])("refuses %s and changes nothing", async (_, body) => {
        const sendAt = inSeconds(60);
        await sendTimers([{ id: "a", sendAt }]);

        expect((await admin("POST", "", body)).status).toBe(400);
        expect((await adminState()).players[0]?.timer?.sendAt).toBe(sendAt);
    });
});

describe("restart and reconnect", () => {
    it("keeps players and timers when the server restarts", async () => {
        const sendAt = inSeconds(60);
        await sendTimers([{ id: "a", sendAt }]);
        await evictDurableObject(exports.TimerRoom.getByName(GROUP));

        expect((await join("a")).states[0]).toMatchObject({ player: ANNA, timer: { sendAt } });
    });

    it("gives a phone that comes back the timer it missed", async () => {
        await sendTimers([]);
        (await join("a")).ws.close();
        const sendAt = inSeconds(60);
        await sendTimers([{ id: "a", sendAt }]);

        expect((await join("a")).states[0]?.timer?.sendAt).toBe(sendAt);
    });

    it("answers pings with server time", async () => {
        await sendTimers([]);
        const phone = await join("a");
        phone.ws.send(JSON.stringify({ type: "ping", t0: 123 }));

        await vi.waitFor(() => expect(phone.pongs).toHaveLength(1));
        expect(phone.pongs[0]?.t0).toBe(123);
        expect(Math.abs(phone.pongs[0]!.now - Date.now())).toBeLessThan(1000);
    });

    it("shows who is connected", async () => {
        await sendTimers([]);
        const anna = await join("a");
        expect((await adminState()).players.map((p) => p.connected)).toEqual([true, false]);

        anna.ws.close();
        await vi.waitFor(async () =>
            expect((await adminState()).players.map((p) => p.connected)).toEqual([false, false])
        );
    });
});
