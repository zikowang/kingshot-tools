/** @format */

// Messages between phones, the Rally Timer page and the timer server (worker/).
// All times are absolute UTC timestamps in ms.

export const SEND_NOW_MS = 5_000;
export const PING_INTERVAL_MS = 20_000;
export const CLOSE_WRONG_CODE = 4001;

export type Player = { id: string; name: string };

/** `setAt` changes with every send, so a phone can tell a new timer from a known one. */
export type Timer = { sendAt: number; setAt: number };

export type ClientMessage =
    { type: "hello"; code: string; playerId: string | null } | { type: "ping"; t0: number };

export type StateMessage = {
    type: "state";
    players: Player[];
    /** Null when nothing is picked, or the picked player is no longer on the list. */
    player: Player | null;
    timer: Timer | null;
    now: number;
};

export type ServerMessage = StateMessage | { type: "pong"; t0: number; now: number };

/** One request carries the whole player list plus the timers to set (may be empty). */
export type SendTimersRequest = {
    players: Player[];
    timers: { id: string; sendAt: number }[];
};

export type AdminPlayer = Player & { connected: boolean; timer: Timer | null };
export type AdminState = { players: AdminPlayer[]; now: number };
