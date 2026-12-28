/** @format */

import { readJson, writeJson } from "@/lib/localStorage";
import {
    cancelAllTimers,
    cancelTimer,
    getAdminState,
    sendTimers,
    WrongSecretError,
} from "@/lib/timer/adminApi";
import { getCountdownView } from "@/lib/timer/countdown";
import { createGroupCode, formatGroupCode, isGroupCode } from "@/lib/timer/groupCode";
import type { AdminState } from "@/lib/timer/protocol";
import { useNow } from "@/lib/useNow";
import { Box, Button, HStack, Input, Text, VStack } from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { LuClipboardCopy, LuSend, LuX } from "react-icons/lu";
import type { RallyStarterResult } from "./rallyTime";
import { getSendTimersRequest } from "./timerRequest";

const SECRET_KEY = "timer.adminSecret";
// Not "timer.groupCode": that one is what this device joined as a player.
const OWN_GROUP_KEY = "timer.ownGroupCode";
const REFRESH_MS = 5_000;
const NAME_SYNC_DELAY_MS = 1_000;

const SecretForm = ({ onSubmit }: { onSubmit: (secret: string) => void }) => {
    const [value, setValue] = useState("");

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (value.trim()) onSubmit(value.trim());
    };

    return (
        <form onSubmit={handleSubmit}>
            <HStack>
                <Input
                    type="password"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder="Admin secret"
                    aria-label="Admin secret"
                    autoComplete="off"
                />
                <Button type="submit" colorPalette="blue">
                    Unlock
                </Button>
            </HStack>
        </form>
    );
};

/** This page's own group. Saved next to the starters, so both stay together on this device. */
function getOwnGroupCode() {
    const saved = readJson<string>(OWN_GROUP_KEY);

    if (saved && isGroupCode(saved)) return saved;

    const code = createGroupCode();
    writeJson(OWN_GROUP_KEY, code);

    return code;
}

/** Sends each player's start time to their floating timer (/timer), and shows who is connected. */
const TimerControls = ({ starters }: { starters: RallyStarterResult[] }) => {
    const [secret, setSecret] = useState(() => readJson<string>(SECRET_KEY));
    const [groupCode] = useState(getOwnGroupCode);
    const access = useMemo(() => (secret ? { secret, groupCode } : null), [secret, groupCode]);
    const [state, setState] = useState<AdminState | null>(null);
    const [clockOffset, setClockOffset] = useState(0);
    const [error, setError] = useState("");
    const [isBusy, setIsBusy] = useState(false);
    const latestCall = useRef(0);
    const now = useNow() + clockOffset;

    const run = useCallback(async (action: Promise<AdminState>) => {
        const callId = ++latestCall.current;

        try {
            const newState = await action;

            // A slow refresh must not undo the result of a newer action.
            if (callId !== latestCall.current) return;
            setState(newState);
            setClockOffset(newState.now - Date.now());
            setError("");
        } catch (e) {
            if (e instanceof WrongSecretError) {
                writeJson(SECRET_KEY, null);
                setSecret(null);
                setState(null);
            }
            setError(e instanceof WrongSecretError ? e.message : "Timer server not reached");
        }
    }, []);

    useEffect(() => {
        if (!access) return;

        const refresh = () => {
            if (!document.hidden) run(getAdminState(access));
        };

        refresh();
        const interval = setInterval(refresh, REFRESH_MS);

        return () => clearInterval(interval);
    }, [access, run]);

    // The first sync makes the group on the server. Later ones keep the names up to date, so
    // players can pick theirs before the first send.
    const names = JSON.stringify(getSendTimersRequest(starters, []).players);
    const syncedNames = useRef(names);
    const isServerEmpty = state?.players.length === 0 && starters.length > 0;

    useEffect(() => {
        if (!access || !state || (names === syncedNames.current && !isServerEmpty)) return;

        const timeout = setTimeout(() => {
            syncedNames.current = names;
            run(sendTimers(access, { players: JSON.parse(names), timers: [] }));
        }, NAME_SYNC_DELAY_MS);

        return () => clearTimeout(timeout);
    }, [access, state, names, isServerEmpty, run]);

    const handleSecret = (value: string) => {
        writeJson(SECRET_KEY, value);
        setError("");
        setSecret(value);
    };

    const handleAction = async (action: Promise<AdminState>) => {
        setIsBusy(true);
        await run(action);
        setIsBusy(false);
    };

    const active = starters.filter((s) => s.active);
    const hasTimers = state?.players.some((p) => p.timer) ?? false;

    return (
        <VStack alignItems="stretch" gap={3} maxWidth="600px" width="100%">
            <Text fontWeight="bold">Floating timers</Text>

            {!secret && <SecretForm onSubmit={handleSecret} />}
            {error && <Text color="red.500">{error}</Text>}

            {access && (
                <HStack>
                    <Text>Group code for your players:</Text>
                    <Text fontWeight="bold" fontFamily="mono" fontSize="lg">
                        {formatGroupCode(groupCode)}
                    </Text>
                    <Button
                        size="xs"
                        variant="ghost"
                        aria-label="Copy group code"
                        onClick={() => navigator.clipboard.writeText(formatGroupCode(groupCode))}
                    >
                        <LuClipboardCopy />
                    </Button>
                </HStack>
            )}

            {access && (
                <HStack flexWrap="wrap">
                    <Button
                        colorPalette="blue"
                        disabled={isBusy || active.length === 0}
                        onClick={() => {
                            syncedNames.current = names;
                            handleAction(
                                sendTimers(access, getSendTimersRequest(starters, active))
                            );
                        }}
                    >
                        <LuSend /> Send timers ({active.length})
                    </Button>
                    <Button
                        variant="outline"
                        colorPalette="red"
                        disabled={isBusy || !hasTimers}
                        onClick={() => handleAction(cancelAllTimers(access))}
                    >
                        Cancel all
                    </Button>
                </HStack>
            )}

            {access &&
                state?.players.map(({ id, name, connected, timer }) => {
                    const { big } = getCountdownView(timer?.sendAt ?? null, now);

                    return (
                        <HStack key={id} minHeight="36px">
                            <Box
                                boxSize="10px"
                                flexShrink={0}
                                borderRadius="full"
                                bg={connected ? "green.500" : "gray.400"}
                                role="img"
                                aria-label={connected ? "Connected" : "Not connected"}
                            />
                            <Text flex="1" minWidth={0} truncate>
                                {name}
                            </Text>
                            <Text color={timer ? "fg" : "fg.muted"}>{big}</Text>
                            <Button
                                size="xs"
                                variant="ghost"
                                colorPalette="red"
                                visibility={timer ? "visible" : "hidden"}
                                disabled={isBusy}
                                aria-label={`Cancel timer of ${name}`}
                                onClick={() => handleAction(cancelTimer(access, id))}
                            >
                                <LuX />
                            </Button>
                        </HStack>
                    );
                })}
        </VStack>
    );
};

export default TimerControls;
