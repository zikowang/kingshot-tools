/** @format */

import { TIMER_URL } from "./config";
import type { AdminState, SendTimersRequest } from "./protocol";

export class WrongSecretError extends Error {}

async function call(secret: string, method: string, path = "", body?: SendTimersRequest) {
    const response = await fetch(`${TIMER_URL}/admin/timers${path}`, {
        method,
        headers: { Authorization: `Bearer ${secret}` },
        body: body && JSON.stringify(body),
    });

    if (response.status === 401) throw new WrongSecretError("Wrong admin secret");
    if (!response.ok) throw new Error(`Timer server said ${response.status}`);

    return (await response.json()) as AdminState;
}

export const getAdminState = (secret: string) => call(secret, "GET");
export const sendTimers = (secret: string, request: SendTimersRequest) =>
    call(secret, "POST", "", request);
export const cancelTimer = (secret: string, playerId: string) =>
    call(secret, "DELETE", `/${encodeURIComponent(playerId)}`);
export const cancelAllTimers = (secret: string) => call(secret, "DELETE");
