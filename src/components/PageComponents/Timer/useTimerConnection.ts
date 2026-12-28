/** @format */

import { useEffect, useReducer, useState } from "react";
import { TIMER_URL } from "@/lib/timer/config";
import { TimerConnection } from "@/lib/timer/connection";
import { SOCKET_PROTOCOL } from "@/lib/timer/protocol";

/** One connection for the life of the caller. Remount (with a `key`) to use another code. */
export function useTimerConnection(code: string, playerId: string | null) {
    const [, rerender] = useReducer((count: number) => count + 1, 0);
    const [connection] = useState(
        () =>
            new TimerConnection({
                playerId,
                openSocket: () =>
                    new WebSocket(`${TIMER_URL.replace(/^http/, "ws")}/ws`, [
                        SOCKET_PROTOCOL,
                        code,
                    ]),
                onChange: rerender,
            })
    );

    useEffect(() => () => connection.close(), [connection]);

    return connection;
}
