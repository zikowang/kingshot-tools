/** @format */

import type { SendTimersRequest } from "@/lib/timer/protocol";
import type { RallyStarterResult } from "./rallyTime";

const MAX_NAME = 64;

/** Full player list, plus the already calculated start times of the players to send. */
export function getSendTimersRequest(
    starters: RallyStarterResult[],
    toSend: RallyStarterResult[]
): SendTimersRequest {
    return {
        players: starters.map(({ id, name }, index) => ({
            id,
            name: name.trim().slice(0, MAX_NAME) || `Starter ${index + 1}`,
        })),
        timers: toSend.map(({ id, rallyStartTime }) => ({ id, sendAt: rallyStartTime.getTime() })),
    };
}
