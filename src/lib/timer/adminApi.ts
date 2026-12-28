/** @format */

import { TIMER_URL } from "./config";
import type { OwnGroup } from "./ownGroup";
import { GROUP_CODE_HEADER, type AdminState, type SendTimersRequest } from "./protocol";

/** The group belongs to another page. */
export class NotOwnerError extends Error {}

async function call({ code, key }: OwnGroup, method: string, path = "", body?: SendTimersRequest) {
    const response = await fetch(`${TIMER_URL}/admin/timers${path}`, {
        method,
        headers: { Authorization: `Bearer ${key}`, [GROUP_CODE_HEADER]: code },
        body: body && JSON.stringify(body),
    });

    if (response.status === 401) throw new NotOwnerError("Group belongs to another page");
    if (!response.ok) throw new Error(`Timer server said ${response.status}`);

    return (await response.json()) as AdminState;
}

export const getAdminState = (group: OwnGroup) => call(group, "GET");
export const sendTimers = (group: OwnGroup, request: SendTimersRequest) =>
    call(group, "POST", "", request);
export const cancelTimer = (group: OwnGroup, playerId: string) =>
    call(group, "DELETE", `/${encodeURIComponent(playerId)}`);
export const cancelAllTimers = (group: OwnGroup) => call(group, "DELETE");
