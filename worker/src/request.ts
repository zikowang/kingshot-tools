/** @format */

import type { SendTimersRequest } from "../../src/lib/timer/protocol.ts";

const MAX_BODY = 50_000;
const MAX_PLAYERS = 100;
const MAX_TEXT = 64;
const MAX_AHEAD_MS = 24 * 3600 * 1000;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isText = (v: unknown): v is string =>
    typeof v === "string" && v.length > 0 && v.length <= MAX_TEXT;

/** Check a send request. Returns null if any part is wrong, so nothing is half applied. */
export function parseSendTimers(text: string, now: number): SendTimersRequest | null {
    const body = text.length <= MAX_BODY ? parseJson(text) : null;
    if (!isObject(body) || !Array.isArray(body.players) || !Array.isArray(body.timers)) return null;
    if (body.players.length > MAX_PLAYERS || body.timers.length > MAX_PLAYERS) return null;

    const players: SendTimersRequest["players"] = [];
    const ids = new Set<string>();
    for (const p of body.players as unknown[]) {
        if (!isObject(p) || !isText(p.id) || !isText(p.name) || ids.has(p.id)) return null;
        ids.add(p.id);
        players.push({ id: p.id, name: p.name });
    }

    const timers: SendTimersRequest["timers"] = [];
    for (const t of body.timers as unknown[]) {
        if (!isObject(t) || !isText(t.id) || !ids.has(t.id)) return null;
        if (typeof t.sendAt !== "number" || !Number.isInteger(t.sendAt)) return null;
        // Also catches "remaining seconds" sent by mistake.
        if (Math.abs(t.sendAt - now) > MAX_AHEAD_MS) return null;
        timers.push({ id: t.id, sendAt: t.sendAt });
    }

    return { players, timers };
}

function parseJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}
