/** @format */

import ReactLayout from "@/layouts/ReactLayout";
import { readJson, writeJson } from "@/lib/localStorage";
import { formatGroupCode, normalizeGroupCode } from "@/lib/timer/groupCode";
import { Button, Input, Text, VStack } from "@chakra-ui/react";
import { useState, type FormEvent } from "react";
import FloatingWindow from "./FloatingWindow";
import { useTimerConnection } from "./useTimerConnection";

const CODE_KEY = "timer.groupCode";
const PLAYER_KEY = "timer.playerId";

const STATUS_TEXT = {
    connecting: "Connecting …",
    online: "Connected",
    offline: "Offline, trying again …",
    refused: "Wrong group code",
};

const CodeForm = ({ onSubmit }: { onSubmit: (code: string) => void }) => {
    const [code, setCode] = useState("");

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();

        const cleanCode = normalizeGroupCode(code);

        if (cleanCode) onSubmit(cleanCode);
    };

    return (
        <form onSubmit={handleSubmit}>
            <VStack alignItems="stretch" gap={3}>
                <Input
                    size="lg"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Group code"
                    aria-label="Group code"
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                    spellCheck={false}
                />
                <Button type="submit" size="lg" colorPalette="blue">
                    Join
                </Button>
            </VStack>
        </form>
    );
};

const PlayerTimer = ({ code, onNewCode }: { code: string; onNewCode: (code: string) => void }) => {
    const [savedPlayerId] = useState(() => readJson<string>(PLAYER_KEY));
    const connection = useTimerConnection(code, savedPlayerId);
    const [isPicking, setIsPicking] = useState(false);
    const [isChangingGroup, setIsChangingGroup] = useState(false);
    const { status, player, players } = connection;
    const showPicker = isPicking || (status === "online" && !player);

    const handlePick = (playerId: string) => {
        writeJson(PLAYER_KEY, playerId);
        connection.pickPlayer(playerId);
        setIsPicking(false);
    };

    return (
        <VStack alignItems="stretch" gap={4}>
            <Text color={status === "refused" ? "red.500" : "fg.muted"}>{STATUS_TEXT[status]}</Text>
            {status === "refused" && <CodeForm onSubmit={onNewCode} />}

            {showPicker && (
                <VStack alignItems="stretch" gap={2}>
                    <Text fontWeight="bold">
                        {players.length > 0 ? "Who are you?" : "No players yet. Please wait."}
                    </Text>
                    {players.map(({ id, name }) => (
                        <Button
                            key={id}
                            size="lg"
                            variant={id === player?.id ? "solid" : "outline"}
                            onClick={() => handlePick(id)}
                        >
                            {name}
                        </Button>
                    ))}
                </VStack>
            )}

            {/* Always mounted: it drives the connection, and removing it would close the window. */}
            <FloatingWindow connection={connection} canStart={player !== null} />

            {player && !showPicker && (
                <Button variant="ghost" onClick={() => setIsPicking(true)}>
                    Not {player.name}? Change name
                </Button>
            )}

            {/* The old group stays connected until the new code is sent. */}
            {status !== "refused" &&
                (isChangingGroup ? (
                    <VStack alignItems="stretch" gap={3}>
                        <Text>
                            Your group now: <b>{formatGroupCode(code)}</b>
                        </Text>
                        <CodeForm onSubmit={onNewCode} />
                        <Button variant="ghost" onClick={() => setIsChangingGroup(false)}>
                            Keep this group
                        </Button>
                    </VStack>
                ) : (
                    <Button variant="ghost" onClick={() => setIsChangingGroup(true)}>
                        Change group
                    </Button>
                ))}
        </VStack>
    );
};

const TimerPage = () => {
    const [code, setCode] = useState(() => readJson<string>(CODE_KEY));
    const [attempt, setAttempt] = useState(0);

    const handleCode = (newCode: string) => {
        writeJson(CODE_KEY, newCode);
        setCode(newCode);
        setAttempt(attempt + 1);
    };

    return (
        <ReactLayout>
            <VStack alignItems="stretch" gap={4} maxW="480px" width="100%" mx="auto">
                <Text textStyle="3xl" fontWeight="bold">
                    Floating Timer
                </Text>
                {code ? (
                    <PlayerTimer key={attempt} code={code} onNewCode={handleCode} />
                ) : (
                    <CodeForm onSubmit={handleCode} />
                )}
            </VStack>
        </ReactLayout>
    );
};

export default TimerPage;
