/** @format */

import { CLOSE_WRONG_CODE, SOCKET_PROTOCOL } from "../../src/lib/timer/protocol.ts";

/** Phones ask for two protocols: our name, then their group code. */
export function getSocketCode(request: Request): string {
    const [name, code] = (request.headers.get("Sec-WebSocket-Protocol") ?? "")
        .split(",")
        .map((part) => part.trim());

    return name === SOCKET_PROTOCOL && code ? code : "";
}

/** Browsers drop the connection unless one of their protocols is named in the answer. */
export function acceptSocket(client: WebSocket): Response {
    return new Response(null, {
        status: 101,
        webSocket: client,
        headers: { "Sec-WebSocket-Protocol": SOCKET_PROTOCOL },
    });
}

/** Open, then close with our own code: a browser cannot read why a plain refusal failed. */
export function refuseSocket(): Response {
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    server.close(CLOSE_WRONG_CODE, "Wrong code");

    return acceptSocket(client);
}
