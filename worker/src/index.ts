/** @format */

import { env, exports } from "cloudflare:workers";
import { isSecret } from "./auth.ts";
import { parseSendTimers } from "./request.ts";

export { TimerRoom } from "./room.ts";

const TIMER_PATH = "/admin/timers";

// Any origin may call: access needs the secret in a header, no cookies are used.
const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, DELETE",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store",
};

const reply = (body: unknown, status = 200): Response =>
    Response.json(body, { status, headers: CORS });

async function handleAdmin(request: Request, pathname: string): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    const secret = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
    if (!(await isSecret(secret, env.ADMIN_SECRET))) return reply({ error: "Wrong secret" }, 401);

    const room = exports.TimerRoom.getByName("main");

    if (pathname === TIMER_PATH) {
        if (request.method === "GET") return reply(await room.getAdminState());
        if (request.method === "DELETE") return reply(await room.cancelAllTimers());
        if (request.method === "POST") {
            const body: unknown = await request.json().catch(() => null);
            const parsed = parseSendTimers(body, Date.now());
            return parsed
                ? reply(await room.sendTimers(parsed))
                : reply({ error: "Bad request" }, 400);
        }
    }

    if (request.method === "DELETE" && pathname.startsWith(`${TIMER_PATH}/`)) {
        const playerId = decodeURIComponent(pathname.slice(TIMER_PATH.length + 1));
        return reply(await room.cancelTimer(playerId));
    }

    return reply({ error: "Not found" }, 404);
}

export default {
    fetch(request: Request): Response | Promise<Response> {
        const { pathname } = new URL(request.url);

        if (pathname === "/ws") {
            if (request.headers.get("Upgrade") !== "websocket") {
                return new Response("WebSocket only", { status: 426 });
            }
            return exports.TimerRoom.getByName("main").fetch(request);
        }
        if (pathname.startsWith("/admin/")) return handleAdmin(request, pathname);

        return new Response("Not found", { status: 404 });
    },
};
