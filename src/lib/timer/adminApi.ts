/** @format */

import { TIMER_URL } from "./config";
import { GROUP_CODE_HEADER, type AdminState, type SendTimersRequest } from "./protocol";

/** A Rally Timer page's own group: `code` is shared with players, `key` never leaves the page. */
export type OwnGroup = { code: string; key: string };

async function call({ code, key }: OwnGroup, method: string, path = "", body?: SendTimersRequest) {
    const response = await fetch(`${TIMER_URL}/admin/timers${path}`, {
        method,
        headers: { Authorization: `Bearer ${key}`, [GROUP_CODE_HEADER]: code },
        body: body && JSON.stringify(body),
    });

    if (!response.ok) throw new Error(`Timer server said ${response.status}`);

    return (await response.json()) as AdminState;
}

export const getAdminState = (group: OwnGroup) => call(group, "GET");
export const sendTimers = (group: OwnGroup, request: SendTimersRequest) =>
    call(group, "POST", "", request);
export const cancelTimer = (group: OwnGroup, playerId: string) =>
    call(group, "DELETE", `/${encodeURIComponent(playerId)}`);
export const cancelAllTimers = (group: OwnGroup) => call(group, "DELETE");
