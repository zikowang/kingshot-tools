/** @format */

import { Button, HStack, Text, VStack } from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import { readJson, writeJson } from "@/lib/localStorage";
import type { TimerConnection } from "@/lib/timer/connection";
import { getCountdownView, isBlinkOn } from "@/lib/timer/countdown";
import { TimerSounds } from "./timerSounds";
import { drawWindow, isWindowShape, WINDOW_SHAPES, type WindowShape } from "./drawWindow";

const FRAMES_PER_SECOND = 10;
const SHAPE_KEY = "timer.windowShape";
const SHAPES = Object.keys(WINDOW_SHAPES) as WindowShape[];

function getSavedShape(): WindowShape {
    const saved = readJson<unknown>(SHAPE_KEY);

    return isWindowShape(saved) ? saved : "3:1";
}

/** Safari on iPhone has its own way to float a video. */
type SafariVideo = HTMLVideoElement & {
    webkitSetPresentationMode?: (mode: "picture-in-picture") => void;
};

type Props = { connection: TimerConnection; canStart: boolean };

/** The countdown, drawn on a canvas and played as a video, so it can float over the game. */
const FloatingWindow = ({ connection, canStart }: Props) => {
    const videoRef = useRef<SafariVideo>(null);
    const [sounds] = useState(() => new TimerSounds());
    const [error, setError] = useState("");
    const [shape, setShape] = useState(getSavedShape);
    const shapeRef = useRef(shape); // read by the drawing, so a new shape keeps the video running

    useEffect(() => {
        const video = videoRef.current!;
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d")!;

        const draw = () => {
            connection.tick();
            drawWindow(context, {
                shape: shapeRef.current,
                name: connection.player?.name ?? "",
                view: getCountdownView(connection.timer?.sendAt ?? null, connection.serverNow()),
                isOnline: connection.status === "online",
                isSwapped: isBlinkOn(Date.now() - connection.timerReceivedAt),
            });
            // Last, so a sound error can never stop the countdown.
            sounds.update({
                timer: connection.timer,
                timerReceivedAt: connection.timerReceivedAt,
                serverNow: connection.serverNow(),
            });
        };

        draw();
        video.muted = true;
        video.srcObject = canvas.captureStream(FRAMES_PER_SECOND);
        video.play().catch(() => {}); // the button plays it again

        // An interval keeps running behind the game. requestAnimationFrame would stop.
        const interval = setInterval(draw, 1000 / FRAMES_PER_SECOND);

        return () => {
            clearInterval(interval);
            sounds.close();
        };
    }, [connection, sounds]);

    const handleShape = (newShape: WindowShape) => {
        shapeRef.current = newShape;
        setShape(newShape);
        writeJson(SHAPE_KEY, newShape);
    };

    const handleStart = () => {
        const video = videoRef.current!;
        const showError = () => setError("This browser did not open the floating window.");

        // The phone only allows this right inside the tap, so nothing may be awaited before it.
        setError("");
        video.play().catch(() => {});
        try {
            if (video.webkitSetPresentationMode) {
                video.webkitSetPresentationMode("picture-in-picture");
            } else {
                video.requestPictureInPicture().catch(showError);
            }
        } catch {
            showError();
        }
        sounds.unlock();
    };

    return (
        <VStack alignItems="stretch" gap={3}>
            <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                aria-label="Your countdown"
                style={{ width: WINDOW_SHAPES[shape].width, alignSelf: "center", borderRadius: 4 }}
            />
            <HStack justifyContent="center" role="group" aria-label="Window shape">
                {SHAPES.map((option) => (
                    <Button
                        key={option}
                        variant={option === shape ? "solid" : "outline"}
                        colorPalette={option === shape ? "blue" : "gray"}
                        aria-pressed={option === shape}
                        onClick={() => handleShape(option)}
                    >
                        {WINDOW_SHAPES[option].label} {option}
                    </Button>
                ))}
            </HStack>
            <Button size="lg" colorPalette="blue" disabled={!canStart} onClick={handleStart}>
                Start floating timer
            </Button>
            {error && <Text color="red.500">{error}</Text>}
        </VStack>
    );
};

export default FloatingWindow;
