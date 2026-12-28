/** @format */

import { DurableObject } from "cloudflare:workers";
import {
    SEND_NOW_MS,
    type AdminState,
    type Player,
    type SendTimersRequest,
    type ServerMessage,
    type Timer,
} from "../../src/lib/timer/protocol.ts";
import { acceptSocket, refuseSocket } from "./socket.ts";

/** Phones ping every 20 s, so two missed pings mean the phone is gone. */
const CONNECTED_MS = 50_000;
const MAX_MESSAGE = 500;

/** Kept on the socket itself, so it survives hibernation. */
type Session = { playerId: string | null; seenAt: number };

/**
 * One group: its player list, active timers and connected phones. The Worker finds the room
 * by group code, so whoever gets here with a code can only ever see that group.
 */
export class TimerRoom extends DurableObject {
    private readonly sql: SqlStorage;

    constructor(ctx: DurableObjectState, e: Cloudflare.Env) {
        super(ctx, e);
        this.sql = ctx.storage.sql;
    }

    // --- phones ---

    override fetch(): Response {
        // Only a Rally Timer page makes groups. Guessing a code must not.
        if (!this.isGroup()) return refuseSocket();

        this.dropDeadSockets();
        const { 0: client, 1: server } = new WebSocketPair();
        this.ctx.acceptWebSocket(server);
        setSession(server, { playerId: null, seenAt: Date.now() });
        return acceptSocket(client);
    }

    override webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): void {
        const message = parseMessage(raw);
        if (!message) {
            ws.close(1008, "Bad message");
            return;
        }

        if (message.type === "hello") {
            const playerId = typeof message.playerId === "string" ? message.playerId : null;
            setSession(ws, { playerId, seenAt: Date.now() });
            this.sendState(ws, playerId);
        } else if (message.type === "ping" && typeof message.t0 === "number") {
            setSession(ws, { ...getSession(ws), seenAt: Date.now() });
            send(ws, { type: "pong", t0: message.t0, now: Date.now() });
        }
    }

    override webSocketClose(ws: WebSocket): void {
        ws.close();
    }

    // --- the Rally Timer page that owns the group. Null means: wrong key ---

    getState(keyHash: string): AdminState | null {
        return this.isOwner(keyHash) ? this.getAdminState() : null;
    }

    sendTimers(keyHash: string, { players, timers }: SendTimersRequest): AdminState | null {
        this.createGroup();
        if (!this.isOwner(keyHash)) return null;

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

    cancelTimer(keyHash: string, playerId: string): AdminState | null {
        if (!this.isOwner(keyHash)) return null;
        if (this.isGroup()) this.sql.exec("DELETE FROM timers WHERE player_id = ?", playerId);
        this.broadcast();
        return this.getAdminState();
    }

    cancelAllTimers(keyHash: string): AdminState | null {
        if (!this.isOwner(keyHash)) return null;
        if (this.isGroup()) this.sql.exec("DELETE FROM timers");
        this.broadcast();
        return this.getAdminState();
    }

    private getAdminState(): AdminState {
        const now = Date.now();
        const connected = new Set(
            this.ctx
                .getWebSockets()
                .map(getSession)
                .filter((s) => now - s.seenAt < CONNECTED_MS)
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

    /** A group exists once its page saved a player list. */
    private isGroup(): boolean {
        return (
            this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'players'").toArray().length > 0
        );
    }

    /** The first page to use a group owns it. Players know the code, but not the page's key. */
    private isOwner(keyHash: string): boolean {
        if (!this.isGroup()) return true;

        this.createGroup(); // adds the owner table to groups made before it existed
        this.sql.exec("INSERT INTO owner SELECT ? WHERE NOT EXISTS (SELECT 1 FROM owner)", keyHash);
        return (
            this.sql.exec<{ key_hash: string }>("SELECT key_hash FROM owner").one().key_hash ===
            keyHash
        );
    }

    private createGroup(): void {
        this.sql.exec("CREATE TABLE IF NOT EXISTS owner (key_hash TEXT NOT NULL)");
        this.sql.exec(
            "CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, position INTEGER NOT NULL)"
        );
        this.sql.exec(
            "CREATE TABLE IF NOT EXISTS timers (player_id TEXT PRIMARY KEY, send_at INTEGER NOT NULL, set_at INTEGER NOT NULL)"
        );
    }

    private getPlayers(): Player[] {
        if (!this.isGroup()) return [];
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
            this.sendState(ws, getSession(ws).playerId);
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
            if (now - getSession(ws).seenAt > CONNECTED_MS * 2) ws.close(1001, "Gone");
        }
    }
}

function setSession(ws: WebSocket, session: Session): void {
    ws.serializeAttachment(session);
}

function getSession(ws: WebSocket): Session {
    return (
        (ws.deserializeAttachment() as Session | null) ?? {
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
