/** @format */

import { ClockSync } from "./clockSync";
import {
    CLOSE_WRONG_CODE,
    PING_INTERVAL_MS,
    type ClientMessage,
    type Player,
    type ServerMessage,
    type StateMessage,
    type Timer,
} from "./protocol";

const REPLY_TIMEOUT_MS = 10_000;
const MAX_RETRY_MS = 10_000;
const FIRST_RETRY_MS = 1_000;
const FREEZE_MS = 3_000;
const BURST_PINGS = 5;
const BURST_GAP_MS = 300;

export type SocketLike = Pick<
    WebSocket,
    "send" | "close" | "onopen" | "onmessage" | "onclose" | "onerror"
>;

export type ConnectionStatus = "connecting" | "online" | "offline" | "refused";

type Options = {
    code: string;
    playerId: string | null;
    openSocket: () => SocketLike;
    /** Called when status, player list, player or timer changed. */
    onChange: () => void;
};

/**
 * Player connection to the timer server. Has no timers of its own: the page calls
 * `tick` often, so one interval drives drawing, pings and reconnects alike.
 */
export class TimerConnection {
    status: ConnectionStatus = "connecting";
    players: Player[] = [];
    player: Player | null = null;
    /** Kept while offline, so the countdown goes on. */
    timer: Timer | null = null;
    /** Device time at which the newest timer reached this phone. */
    timerReceivedAt = -Infinity;

    private readonly clock = new ClockSync();
    private readonly options: Options;
    private playerId: string | null;
    private socket: SocketLike | null = null;
    private isOpen = false;
    private isClosed = false;
    private hasSynced = false;
    private waitingSince: number | null = null;
    private nextPingAt = 0;
    private burstLeft = 0;
    private retryAt = 0;
    private retryDelay = FIRST_RETRY_MS;
    private lastTick: number | null = null;
    private firstOffset = 0;

    constructor(options: Options) {
        this.options = options;
        this.playerId = options.playerId;
    }

    serverNow(now = Date.now()) {
        return now + (this.hasSynced ? this.clock.offset : this.firstOffset);
    }

    pickPlayer(playerId: string) {
        this.playerId = playerId;
        this.player = this.players.find((p) => p.id === playerId) ?? null;
        this.timer = null;
        if (this.isOpen) this.sayHello();
        this.options.onChange();
    }

    close() {
        this.isClosed = true;
        this.dropSocket();
    }

    tick(now = Date.now()) {
        if (this.isClosed || this.status === "refused") return;

        const wasFrozen = this.lastTick !== null && Math.abs(now - this.lastTick) > FREEZE_MS;
        this.lastTick = now;

        if (wasFrozen) {
            // The phone paused the page. Give a waiting reply a fresh chance, and measure again.
            if (this.waitingSince !== null) this.waitingSince = now;
            this.retryAt = Math.min(this.retryAt, now);
            this.startBurst(now);
        }

        if (!this.socket) {
            if (now >= this.retryAt) this.connect(now);
        } else if (this.waitingSince !== null && now - this.waitingSince > REPLY_TIMEOUT_MS) {
            this.handleLost(now);
        } else if (this.status === "online" && now >= this.nextPingAt) {
            this.ping(now);
        }
    }

    private connect(now: number) {
        const socket = this.options.openSocket();

        this.socket = socket;
        this.waitingSince = now;

        // Ignore events of a socket that was already replaced.
        socket.onopen = () => {
            if (this.socket !== socket) return;
            this.isOpen = true;
            this.sayHello();
        };
        socket.onmessage = (event) => {
            if (this.socket === socket) this.handleMessage(JSON.parse(String(event.data)));
        };
        socket.onclose = (event) => {
            if (this.socket === socket) {
                this.handleLost(Date.now(), event.code === CLOSE_WRONG_CODE);
            }
        };
        socket.onerror = () => {}; // onclose always follows
    }

    private sayHello() {
        this.send({ type: "hello", code: this.options.code, playerId: this.playerId });
    }

    private send(message: ClientMessage) {
        this.waitingSince ??= Date.now();
        this.socket?.send(JSON.stringify(message));
    }

    private startBurst(now: number) {
        this.burstLeft = BURST_PINGS;
        this.nextPingAt = now;
    }

    private ping(now: number) {
        this.burstLeft = Math.max(0, this.burstLeft - 1);
        this.nextPingAt = now + (this.burstLeft > 0 ? BURST_GAP_MS : PING_INTERVAL_MS);
        this.send({ type: "ping", t0: now });
    }

    private handleMessage(message: ServerMessage) {
        this.waitingSince = null;

        if (message.type === "pong") {
            this.clock.addSample(message.t0, Date.now(), message.now);
            this.hasSynced = true;
            return;
        }

        this.handleState(message);
    }

    private handleState(state: StateMessage) {
        const now = Date.now();

        // Still on its way when another player was picked.
        if (state.player && state.player.id !== this.playerId) return;

        if (this.status !== "online") {
            this.status = "online";
            this.retryDelay = FIRST_RETRY_MS;
            this.firstOffset = state.now - now;
            this.startBurst(now);
        }

        if (state.timer && state.timer.setAt !== this.timer?.setAt) this.timerReceivedAt = now;

        this.players = state.players;
        this.player = state.player;
        this.timer = state.timer;
        this.options.onChange();
    }

    private handleLost(now: number, isRefused = false) {
        this.dropSocket();
        this.status = isRefused ? "refused" : "offline";
        this.retryAt = now + this.retryDelay;
        this.retryDelay = Math.min(this.retryDelay * 2, MAX_RETRY_MS);
        this.options.onChange();
    }

    private dropSocket() {
        const socket = this.socket;

        this.socket = null;
        this.isOpen = false;
        this.waitingSince = null;
        socket?.close();
    }
}
