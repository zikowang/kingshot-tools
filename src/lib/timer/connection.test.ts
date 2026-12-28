/** @format */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TimerConnection, type SocketLike } from "./connection";
import type { ServerMessage, StateMessage } from "./protocol";

const START = 1_800_000_000_000;
const ANNA = { id: "a", name: "Anna" };
const BEN = { id: "b", name: "Ben" };

class FakeSocket implements SocketLike {
    onopen: SocketLike["onopen"] = null;
    onmessage: SocketLike["onmessage"] = null;
    onclose: SocketLike["onclose"] = null;
    onerror: SocketLike["onerror"] = null;
    sent: Record<string, unknown>[] = [];
    closed = false;

    send(data: string) {
        this.sent.push(JSON.parse(data));
    }
    close() {
        this.closed = true;
    }
    open() {
        this.onopen?.call(this as never, {} as Event);
    }
    receive(message: ServerMessage) {
        this.onmessage?.call(this as never, { data: JSON.stringify(message) } as MessageEvent);
    }
    drop(code = 1006) {
        this.onclose?.call(this as never, { code } as CloseEvent);
    }
}

let sockets: FakeSocket[];
let connection: TimerConnection;
const last = () => sockets[sockets.length - 1];

function state(patch: Partial<StateMessage> = {}): StateMessage {
    return {
        type: "state",
        players: [ANNA, BEN],
        player: ANNA,
        timer: null,
        now: Date.now(),
        ...patch,
    };
}

/** Let time pass like the page does: a tick every 100 ms. */
function run(ms: number) {
    for (let t = 0; t < ms; t += 100) {
        vi.advanceTimersByTime(100);
        connection.tick();
    }
}

beforeEach(() => {
    vi.useFakeTimers({ now: START });
    sockets = [];
    connection = new TimerConnection({
        code: "group",
        playerId: "a",
        openSocket: () => {
            sockets.push(new FakeSocket());
            return last();
        },
        onChange: () => {},
    });
    connection.tick();
});

afterEach(() => vi.useRealTimers());

function goOnline(patch?: Partial<StateMessage>) {
    last().open();
    last().receive(state(patch));
}

describe("TimerConnection", () => {
    it("says hello with code and player, then is online", () => {
        goOnline();

        expect(last().sent[0]).toEqual({ type: "hello", code: "group", playerId: "a" });
        expect(connection.status).toBe("online");
        expect(connection.player).toEqual(ANNA);
    });

    it("replaces a timer, marks it as new, and clears it on cancel", () => {
        goOnline({ timer: { sendAt: START + 60_000, setAt: 1 } });
        expect(connection.timerReceivedAt).toBe(START);

        run(1_000);
        last().receive(state({ timer: { sendAt: START + 60_000, setAt: 1 } }));
        expect(connection.timerReceivedAt).toBe(START);

        last().receive(state({ timer: { sendAt: START + 90_000, setAt: 2 } }));
        expect(connection.timer?.sendAt).toBe(START + 90_000);
        expect(connection.timerReceivedAt).toBe(START + 1_000);

        last().receive(state({ timer: null }));
        expect(connection.timer).toBeNull();
    });

    it("keeps the timer while offline, then reconnects and takes the current one", () => {
        goOnline({ timer: { sendAt: START + 60_000, setAt: 1 } });
        last().drop();

        expect(connection.status).toBe("offline");
        expect(connection.timer?.sendAt).toBe(START + 60_000);

        run(1_100);
        expect(sockets).toHaveLength(2);

        goOnline({ timer: { sendAt: START + 99_000, setAt: 2 } });
        expect(connection.status).toBe("online");
        expect(connection.timer?.sendAt).toBe(START + 99_000);
    });

    it("waits longer between failed tries, up to 10 seconds", () => {
        const openedAt = [0];
        last().drop();
        for (let t = 100; t <= 50_000; t += 100) {
            const before = sockets.length;
            run(100);
            if (sockets.length > before) {
                openedAt.push(t);
                last().drop();
            }
        }

        const gaps = openedAt.slice(1).map((t, i) => t - openedAt[i]);
        expect(gaps.slice(0, 6)).toEqual([1_000, 2_000, 4_000, 8_000, 10_000, 10_000]);
    });

    it("notices a dead connection that never closed", () => {
        goOnline();
        run(11_000); // the first ping gets no reply

        expect(sockets[0].closed).toBe(true);
        expect(connection.status).toBe("offline");
    });

    it("does not call the connection lost right after the phone paused the page", () => {
        goOnline();
        run(200); // a ping is out
        vi.advanceTimersByTime(60_000);
        connection.tick();

        expect(connection.status).toBe("online");
    });

    it("stops on a wrong code", () => {
        last().open();
        last().drop(4001);
        run(60_000);

        expect(connection.status).toBe("refused");
        expect(sockets).toHaveLength(1);
    });

    it("measures the clock 5 times on connect, then every 20 seconds", () => {
        goOnline({ now: START - 30_000 });
        expect(connection.serverNow()).toBe(START - 30_000);

        const pings = () => last().sent.filter((m) => m.type === "ping");
        const answer = () => {
            last().receive({
                type: "pong",
                t0: pings().at(-1)!.t0 as number,
                now: Date.now() - 45_000,
            });
        };
        for (let i = 0; i < 20; i++) {
            const before = pings().length;
            run(100);
            if (pings().length > before) answer();
        }
        expect(pings()).toHaveLength(5);
        expect(connection.serverNow()).toBe(Date.now() - 45_000);

        run(20_000);
        expect(pings()).toHaveLength(6);
    });

    it("switches player without showing the old player's timer", () => {
        goOnline({ timer: { sendAt: START + 60_000, setAt: 1 } });
        connection.pickPlayer("b");

        expect(connection.timer).toBeNull();
        expect(connection.player).toEqual(BEN);
        expect(last().sent.at(-1)).toMatchObject({ type: "hello", playerId: "b" });

        last().receive(state({ timer: { sendAt: START + 60_000, setAt: 1 } })); // late, for Anna
        expect(connection.timer).toBeNull();
        expect(connection.player).toEqual(BEN);
    });

    it("ignores a late message from a replaced connection", () => {
        goOnline();
        const old = last();
        old.drop();
        run(1_100);
        goOnline();
        old.receive(state({ timer: { sendAt: START, setAt: 9 } }));

        expect(connection.timer).toBeNull();
    });
});
