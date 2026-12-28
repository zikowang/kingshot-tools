/** @format */

import { readJson, writeJson } from "@/lib/localStorage";
import { Button, HStack, NumberInput, Text } from "@chakra-ui/react";
import { useState } from "react";
import { LuRotateCcw } from "react-icons/lu";
import { formatCountdown } from "./rallyTime";

const STORAGE_KEY = "presets.rallyCustomStartSec";
const DEFAULT_SEC = 90;
const MAX_SEC = 3600;

type Props = { selectedMinutes: number | null; onRestart: (minutes: number) => void };

/** The user's own time to the earliest start, saved on this device. */
const CustomStartPreset = ({ selectedMinutes, onRestart }: Props) => {
    const [seconds, setSeconds] = useState(() => Number(readJson(STORAGE_KEY)) || DEFAULT_SEC);
    const isSelected = selectedMinutes === seconds / 60;

    const handleChange = (value: string) => {
        const newSeconds = Math.min(MAX_SEC, Math.max(0, Math.round(Number(value)) || 0));

        setSeconds(newSeconds);
        if (newSeconds > 0) writeJson(STORAGE_KEY, newSeconds);
    };

    return (
        <HStack gap={2}>
            <Text>Custom (s)</Text>
            <NumberInput.Root
                value={String(seconds)}
                onValueChange={(e) => handleChange(e.value)}
                onFocus={(e) => e.target instanceof HTMLInputElement && e.target.select()}
                min={0}
                max={MAX_SEC}
                width="80px"
            >
                <NumberInput.Input aria-label="Custom start time in seconds" />
            </NumberInput.Root>
            <Button
                type="button"
                onClick={() => onRestart(seconds / 60)}
                variant={isSelected ? "solid" : "outline"}
                colorPalette={isSelected ? "blue" : "green"}
                size="md"
                disabled={seconds < 1}
            >
                <LuRotateCcw /> Restart {formatCountdown(seconds)}
            </Button>
        </HStack>
    );
};

export default CustomStartPreset;
