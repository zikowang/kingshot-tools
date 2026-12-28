/** @format */

import { TIMER_URL } from "./config";
import { GROUP_CODE_HEADER, type AdminState, type SendTimersRequest } from "./protocol";

export type AdminAccess = { secret: string; groupCode: string };

export class WrongSecretError extends Error {}

async function call(
    { secret, groupCode }: AdminAccess,
    method: string,
    path = "",
    body?: SendTimersRequest
) {
    const response = await fetch(`${TIMER_URL}/admin/timers${path}`, {
        method,
        headers: { Authorization: `Bearer ${secret}`, [GROUP_CODE_HEADER]: groupCode },
        body: body && JSON.stringify(body),
    });

    if (response.status === 401) throw new WrongSecretError("Wrong admin secret");
    if (!response.ok) throw new Error(`Timer server said ${response.status}`);

    return (await response.json()) as AdminState;
}

export const getAdminState = (access: AdminAccess) => call(access, "GET");
export const sendTimers = (access: AdminAccess, request: SendTimersRequest) =>
    call(access, "POST", "", request);
export const cancelTimer = (access: AdminAccess, playerId: string) =>
    call(access, "DELETE", `/${encodeURIComponent(playerId)}`);
export const cancelAllTimers = (access: AdminAccess) => call(access, "DELETE");
