/** @format */

import { DurableObject, env } from "cloudflare:workers";
import {
    CLOSE_WRONG_CODE,
    SEND_NOW_MS,
    type AdminState,
    type Player,
    type SendTimersRequest,
    type ServerMessage,
    type Timer,
} from "../../src/lib/timer/protocol.ts";
import { isSecret } from "./auth.ts";

/** Phones ping every 20 s, so two missed pings mean the phone is gone. */
const CONNECTED_MS = 50_000;
const MAX_HELLO_MS = 15_000;
const MAX_MESSAGE = 500;

/** Kept on the socket itself, so it survives hibernation. */
type Session = { joined: boolean; playerId: string | null; seenAt: number };

/** The one room of the group: player list, active timers and all connected phones. */
export class TimerRoom extends DurableObject {
    private readonly sql: SqlStorage;

    constructor(ctx: DurableObjectState, e: Cloudflare.Env) {
        super(ctx, e);
        this.sql = ctx.storage.sql;
        this.sql.exec(
            "CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, position INTEGER NOT NULL)"
        );
        this.sql.exec(
            "CREATE TABLE IF NOT EXISTS timers (player_id TEXT PRIMARY KEY, send_at INTEGER NOT NULL, set_at INTEGER NOT NULL)"
        );
    }

    // --- phones ---

    override fetch(): Response {
        this.dropDeadSockets();
        const { 0: client, 1: server } = new WebSocketPair();
        this.ctx.acceptWebSocket(server);
        setSession(server, { joined: false, playerId: null, seenAt: Date.now() });
        return new Response(null, { status: 101, webSocket: client });
    }

    override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
        const message = parseMessage(raw);
        if (!message) {
            ws.close(1008, "Bad message");
            return;
        }

        if (message.type === "hello") {
            // The code comes in a message, never in the URL.
            if (
                typeof message.code !== "string" ||
                !(await isSecret(message.code, env.GROUP_CODE))
            ) {
                ws.close(CLOSE_WRONG_CODE, "Wrong code");
                return;
            }
            const playerId = typeof message.playerId === "string" ? message.playerId : null;
            setSession(ws, { joined: true, playerId, seenAt: Date.now() });
            this.sendState(ws, playerId);
            return;
        }

        const session = getSession(ws);
        if (!session.joined) {
            ws.close(CLOSE_WRONG_CODE, "Say hello first");
            return;
        }

        if (message.type === "ping" && typeof message.t0 === "number") {
            setSession(ws, { ...session, seenAt: Date.now() });
            send(ws, { type: "pong", t0: message.t0, now: Date.now() });
        }
    }

    override webSocketClose(ws: WebSocket): void {
        ws.close();
    }

    // --- admin (the Worker checks the secret before calling these) ---

    sendTimers({ players, timers }: SendTimersRequest): AdminState {
        const setAt = this.nextSetAt();
        this.ctx.storage.transactionSync(() => {
            this.sql.exec("DELETE FROM players");
            for (const [position, { id, name }] of players.entries()) {
                this.sql.exec("INSERT INTO players VALUES (?, ?, ?)", id, name, position);
            }
            for (const { id, sendAt } of timers) {
                this.sql.exec("INSERT OR REPLACE INTO timers VALUES (?, ?, ?)", id, sendAt, setAt);
            }
            // Timers that are over, or whose player was removed.
            this.sql.exec(
                "DELETE FROM timers WHERE send_at <= ? OR player_id NOT IN (SELECT id FROM players)",
                Date.now() - SEND_NOW_MS
            );
        });
        this.broadcast();
        return this.getAdminState();
    }

    cancelTimer(playerId: string): AdminState {
        this.sql.exec("DELETE FROM timers WHERE player_id = ?", playerId);
        this.broadcast();
        return this.getAdminState();
    }

    cancelAllTimers(): AdminState {
        this.sql.exec("DELETE FROM timers");
        this.broadcast();
        return this.getAdminState();
    }

    getAdminState(): AdminState {
        const now = Date.now();
        const connected = new Set(
            this.ctx
                .getWebSockets()
                .map(getSession)
                .filter((s) => s.joined && now - s.seenAt < CONNECTED_MS)
                .map((s) => s.playerId)
        );
        return {
            now,
            players: this.getPlayers().map((player) => ({
                ...player,
                connected: connected.has(player.id),
                timer: this.getTimer(player.id),
            })),
        };
    }

    // --- helpers ---

    private getPlayers(): Player[] {
        return this.sql.exec<Player>("SELECT id, name FROM players ORDER BY position").toArray();
    }

    private getTimer(playerId: string): Timer | null {
        const [timer = null] = this.sql
            .exec<Timer>(
                "SELECT send_at AS sendAt, set_at AS setAt FROM timers WHERE player_id = ? AND send_at > ?",
                playerId,
                Date.now() - SEND_NOW_MS
            )
            .toArray();
        return timer;
    }

    /** Always rises, so two sends in the same millisecond still count as two timers. */
    private nextSetAt(): number {
        const { last } = this.sql
            .exec<{ last: number | null }>("SELECT MAX(set_at) AS last FROM timers")
            .one();
        return Math.max(Date.now(), (last ?? 0) + 1);
    }

    private broadcast(): void {
        for (const ws of this.ctx.getWebSockets()) {
            const session = getSession(ws);
            if (session.joined) this.sendState(ws, session.playerId);
        }
    }

    /** Each phone gets the names to pick from, but only its own timer. */
    private sendState(ws: WebSocket, playerId: string | null): void {
        const players = this.getPlayers();
        const player = players.find((p) => p.id === playerId) ?? null;
        const timer = player && this.getTimer(player.id);
        send(ws, { type: "state", players, player, timer, now: Date.now() });
    }

    private dropDeadSockets(): void {
        const now = Date.now();
        for (const ws of this.ctx.getWebSockets()) {
            const { joined, seenAt } = getSession(ws);
            if (now - seenAt > (joined ? CONNECTED_MS * 2 : MAX_HELLO_MS)) ws.close(1001, "Gone");
        }
    }
}

function setSession(ws: WebSocket, session: Session): void {
    ws.serializeAttachment(session);
}

function getSession(ws: WebSocket): Session {
    return (
        (ws.deserializeAttachment() as Session | null) ?? {
            joined: false,
            playerId: null,
            seenAt: 0,
        }
    );
}

function send(ws: WebSocket, message: ServerMessage): void {
    try {
        ws.send(JSON.stringify(message));
    } catch {
        // Phone is gone. It gets the current state when it reconnects.
    }
}

function parseMessage(raw: string | ArrayBuffer): Record<string, unknown> | null {
    if (typeof raw !== "string" || raw.length > MAX_MESSAGE) return null;
    try {
        const message: unknown = JSON.parse(raw);
        return typeof message === "object" && message !== null
            ? (message as Record<string, unknown>)
            : null;
    } catch {
        return null;
    }
}
