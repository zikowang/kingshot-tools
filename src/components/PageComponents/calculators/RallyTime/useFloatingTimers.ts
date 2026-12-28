/** @format */

import { readJson, writeJson } from "@/lib/localStorage";
import {
    cancelAllTimers,
    cancelTimer,
    getAdminState,
    sendTimers,
    type OwnGroup,
} from "@/lib/timer/adminApi";
import { createGroupCode, createGroupKey, isGroupCode } from "@/lib/timer/groupCode";
import type { AdminState } from "@/lib/timer/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RallyStarterResult } from "./rallyTime";
import { getSendTimersRequest } from "./timerRequest";

// Not "timer.groupCode": that one is what this device joined as a player.
const OWN_CODE_KEY = "timer.ownGroupCode";
const OWN_KEY_KEY = "timer.ownGroupKey";
const ENABLED_KEY = "timer.isEnabled";
const REFRESH_MS = 5_000;
const NAME_SYNC_DELAY_MS = 1_000;

/** This page's own group. Saved next to the starters, so both stay together on this device. */
function getOwnGroup(): OwnGroup {
    const savedCode = readJson<string>(OWN_CODE_KEY);
    const code = savedCode && isGroupCode(savedCode) ? savedCode : createGroupCode();
    const key = readJson<string>(OWN_KEY_KEY) || createGroupKey();

    writeJson(OWN_CODE_KEY, code);
    writeJson(OWN_KEY_KEY, key);

    return { code, key };
}

/** Sends start times to the players' floating timers (/timer), and tracks who is connected. */
export function useFloatingTimers(starters: RallyStarterResult[]) {
    const [group] = useState(getOwnGroup);
    const [isEnabled, setIsEnabled] = useState(() => readJson<boolean>(ENABLED_KEY) ?? true);
    const [state, setState] = useState<AdminState | null>(null);
    const [clockOffset, setClockOffset] = useState(0);
    const [error, setError] = useState("");
    const [isBusy, setIsBusy] = useState(false);
    const latestCall = useRef(0);

    /** Tells if the server did it. */
    const run = useCallback(async (action: Promise<AdminState>) => {
        const callId = ++latestCall.current;

        try {
            const newState = await action;

            // A slow refresh must not undo the result of a newer action.
            if (callId !== latestCall.current) return true;
            setState(newState);
            setClockOffset(newState.now - Date.now());
            setError("");

            return true;
        } catch {
            setError("Floating timers: server not reached");

            return false;
        }
    }, []);

    useEffect(() => {
        // Switched off: no calls to the server at all.
        if (!isEnabled) return;

        const refresh = () => {
            if (!document.hidden) run(getAdminState(group));
        };

        refresh();
        const interval = setInterval(refresh, REFRESH_MS);

        return () => clearInterval(interval);
    }, [group, isEnabled, run]);

    // The first sync makes the group on the server. Later ones keep the names up to date, so
    // players can pick theirs before the first send.
    const names = JSON.stringify(getSendTimersRequest(starters, []).players);
    const syncedNames = useRef(names);
    const isServerEmpty = state?.players.length === 0 && starters.length > 0;

    useEffect(() => {
        if (!isEnabled || !state || (names === syncedNames.current && !isServerEmpty)) return;

        const timeout = setTimeout(() => {
            syncedNames.current = names;
            run(sendTimers(group, { players: JSON.parse(names), timers: [] }));
        }, NAME_SYNC_DELAY_MS);

        return () => clearTimeout(timeout);
    }, [group, isEnabled, state, names, isServerEmpty, run]);

    const act = async (action: Promise<AdminState>) => {
        setIsBusy(true);
        const isDone = await run(action);
        setIsBusy(false);

        return isDone;
    };

    return {
        isEnabled,
        setIsEnabled: (value: boolean) => {
            writeJson(ENABLED_KEY, value);
            setIsEnabled(value);
        },
        groupCode: group.code,
        players: state?.players ?? [],
        clockOffset,
        error,
        isBusy,
        send: (toSend: RallyStarterResult[]) => {
            syncedNames.current = names;
            return act(sendTimers(group, getSendTimersRequest(starters, toSend)));
        },
        cancel: (playerId: string) => act(cancelTimer(group, playerId)),
        cancelAll: () => act(cancelAllTimers(group)),
    };
}
