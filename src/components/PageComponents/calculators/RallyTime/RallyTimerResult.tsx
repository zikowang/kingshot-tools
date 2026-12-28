/** @format */

import { toaster } from "@/components/ui/toaster";
import { formatUtcTime } from "@/lib/time";
import { getCountdownView } from "@/lib/timer/countdown";
import { formatGroupCode } from "@/lib/timer/groupCode";
import type { AdminPlayer } from "@/lib/timer/protocol";
import { useNow } from "@/lib/useNow";
import { Box, Button, HStack, Link, Stat, Switch, Table, Text, VStack } from "@chakra-ui/react";
import { LuClipboardCopy, LuSend, LuX } from "react-icons/lu";
import RallyCountdown from "./RallyCountdown";
import {
    getClipboardText,
    getGroupedStarters,
    getStarterArrivalTime,
    sortByStartTime,
    truncateName,
    type RallyTimerResult,
} from "./rallyTime";
import { useFloatingTimers } from "./useFloatingTimers";

/** Tells if it worked: browsers can refuse, for example without HTTPS. */
async function copyText(text: string) {
    try {
        await navigator.clipboard.writeText(text);

        return true;
    } catch {
        return false;
    }
}

async function copyWithToast(text: string, doneMessage: string) {
    if (await copyText(text)) toaster.success({ title: doneMessage });
    else toaster.error({ title: "Copy failed" });
}

type CopyButtonProps = { text: string; label: string; doneMessage: string };

const CopyButton = ({ text, label, doneMessage }: CopyButtonProps) => (
    <Button
        size="xs"
        variant="ghost"
        aria-label={label}
        onClick={() => copyWithToast(text, doneMessage)}
    >
        <LuClipboardCopy />
    </Button>
);

type FloatingTimerStatusProps = {
    player?: AdminPlayer;
    now: number;
    isBusy: boolean;
    onCancel: () => void;
};

/** Green dot: the player's phone is connected. The time is what was last sent to it. */
const FloatingTimerStatus = ({ player, now, isBusy, onCancel }: FloatingTimerStatusProps) => {
    const view = getCountdownView(player?.timer?.sendAt ?? null, now);
    const isRunning = view.state !== "waiting";

    return (
        <HStack gap={1} minHeight="24px">
            <Box
                boxSize="10px"
                flexShrink={0}
                borderRadius="full"
                bg={player?.connected ? "green.500" : "gray.400"}
                role="img"
                aria-label={player?.connected ? "Connected" : "Not connected"}
            />
            {isRunning && (
                <>
                    <Text whiteSpace="nowrap">{view.state === "now" ? "NOW" : view.big}</Text>
                    <Button
                        size="2xs"
                        variant="ghost"
                        colorPalette="red"
                        disabled={isBusy}
                        aria-label={`Cancel timer of ${player?.name}`}
                        onClick={onCancel}
                    >
                        <LuX />
                    </Button>
                </>
            )}
        </HStack>
    );
};

const RallyTimeResult = ({ result }: { result: RallyTimerResult }) => {
    const now = useNow();
    const activeStarters = sortByStartTime(result.rallyStarters.filter((s) => s.active));

    const timers = useFloatingTimers(result.rallyStarters);
    const playerPageUrl = `${window.location.origin}/timer`;
    const hasTimers = timers.players.some((p) => p.timer);

    const onCopyToClipboard = () =>
        copyWithToast(getClipboardText(result), "Start times copied to clipboard");

    const onSendTimers = async () => {
        const count = activeStarters.length;
        // Both start right away: browsers only allow copying during the click.
        const [isCopied, isSent] = await Promise.all([
            copyText(getClipboardText(result)),
            timers.send(activeStarters),
        ]);

        toaster.create({
            type: isSent && isCopied ? "success" : isSent ? "warning" : "error",
            title: isSent
                ? `Timers sent to ${count} ${count === 1 ? "player" : "players"}`
                : "Timers not sent, please try again",
            description: isCopied ? "Start times copied to clipboard" : "Copy failed",
        });
    };

    return (
        <VStack gap={8} alignItems="flex-start" width="100%" minWidth={0}>
            <HStack gap={4} alignItems="center" flexWrap="wrap">
                <Stat.Root>
                    <Stat.Label>Hit Time</Stat.Label>
                    <Stat.ValueText>{formatUtcTime(result.hitTime.datetime)}</Stat.ValueText>
                </Stat.Root>
                {timers.isEnabled && (
                    <Button
                        type="button"
                        onClick={onSendTimers}
                        colorPalette="blue"
                        size="md"
                        disabled={timers.isBusy || activeStarters.length < 1}
                        title="Sends the floating timers and copies the times"
                    >
                        <LuSend /> Send timers
                    </Button>
                )}
                <Button
                    type="button"
                    tabIndex={-1}
                    onClick={onCopyToClipboard}
                    colorPalette={"blue"}
                    variant="outline"
                    size="md"
                    disabled={activeStarters.length < 1}
                >
                    <LuClipboardCopy /> Copy
                </Button>
                {timers.isEnabled && (
                    <Button
                        type="button"
                        onClick={timers.cancelAll}
                        colorPalette="red"
                        variant="outline"
                        size="md"
                        disabled={timers.isBusy || !hasTimers}
                    >
                        Cancel all
                    </Button>
                )}
            </HStack>

            <Box>
                <Switch.Root
                    checked={timers.isEnabled}
                    onCheckedChange={(e) => timers.setIsEnabled(e.checked)}
                    colorPalette="blue"
                >
                    <Switch.HiddenInput />
                    <Switch.Control />
                    <Switch.Label>Send timers to players</Switch.Label>
                </Switch.Root>
                {timers.isEnabled && (
                    <VStack mt={2} gap={1} alignItems="flex-start">
                        <HStack flexWrap="wrap">
                            <Text>Player page:</Text>
                            <Link
                                href={playerPageUrl}
                                target="_blank"
                                colorPalette="blue"
                                variant="underline"
                                wordBreak="break-all"
                            >
                                {playerPageUrl.replace(/^https?:\/\//, "")}
                            </Link>
                            <CopyButton
                                text={playerPageUrl}
                                label="Copy player page link"
                                doneMessage="Player page link copied to clipboard"
                            />
                        </HStack>
                        <HStack>
                            <Text>Group code:</Text>
                            <Text fontWeight="bold" fontFamily="mono" fontSize="lg">
                                {formatGroupCode(timers.groupCode)}
                            </Text>
                            <CopyButton
                                text={formatGroupCode(timers.groupCode)}
                                label="Copy group code"
                                doneMessage="Group code copied to clipboard"
                            />
                        </HStack>
                    </VStack>
                )}
                {timers.isEnabled && timers.isNewCode && (
                    <Text color="orange.500">
                        This is a new group code. Your players must join with it.
                    </Text>
                )}
                {timers.isEnabled && timers.error && <Text color="red.500">{timers.error}</Text>}
            </Box>

            {/* Safety net: very long names scroll inside the table, not the page. */}
            <Box maxWidth="100%" overflowX="auto">
                <Table.Root
                    size="sm"
                    css={{ "& th, & td": { paddingInline: { base: "6px", md: "8px" } } }}
                >
                    <Table.Header>
                        <Table.Row>
                            <Table.ColumnHeader>Start</Table.ColumnHeader>
                            {/* Phones: hit time moves under the start time. */}
                            <Table.ColumnHeader hideBelow="sm">Hit</Table.ColumnHeader>
                            <Table.ColumnHeader>Leader</Table.ColumnHeader>
                            <Table.ColumnHeader textAlign="end">Start In</Table.ColumnHeader>
                            {timers.isEnabled && <Table.ColumnHeader>Floating</Table.ColumnHeader>}
                        </Table.Row>
                    </Table.Header>
                    <Table.Body>
                        {getGroupedStarters(activeStarters, true).map((group) => [
                            <Table.Row key={`${group.title}-header`}>
                                <Table.Cell colSpan={timers.isEnabled ? 5 : 4}>
                                    <Text fontWeight="bold" color="blue.500">
                                        {group.title}
                                    </Text>
                                </Table.Cell>
                            </Table.Row>,
                            ...group.starters.map((starter) => (
                                <Table.Row key={starter.id}>
                                    <Table.Cell>
                                        <Text fontWeight="bold">
                                            {formatUtcTime(starter.rallyStartTime)}
                                        </Text>
                                        <Text hideFrom="sm" fontSize="xs" opacity={0.5}>
                                            hit {formatUtcTime(getStarterArrivalTime(starter))}
                                        </Text>
                                    </Table.Cell>
                                    <Table.Cell hideBelow="sm">
                                        <Text opacity={0.5}>
                                            {formatUtcTime(getStarterArrivalTime(starter))}
                                        </Text>
                                    </Table.Cell>
                                    <Table.Cell>
                                        <Text
                                            fontWeight="bold"
                                            wordBreak="break-word"
                                            title={starter.name}
                                        >
                                            {truncateName(starter.name)}
                                        </Text>
                                    </Table.Cell>
                                    <Table.Cell textAlign="end">
                                        <RallyCountdown
                                            targetTime={starter.rallyStartTime}
                                            now={now}
                                        />
                                    </Table.Cell>
                                    {timers.isEnabled && (
                                        <Table.Cell>
                                            <FloatingTimerStatus
                                                player={timers.players.find(
                                                    (p) => p.id === starter.id
                                                )}
                                                now={now + timers.clockOffset}
                                                isBusy={timers.isBusy}
                                                onCancel={() => timers.cancel(starter.id)}
                                            />
                                        </Table.Cell>
                                    )}
                                </Table.Row>
                            )),
                        ])}
                    </Table.Body>
                </Table.Root>
            </Box>
        </VStack>
    );
};

export default RallyTimeResult;
