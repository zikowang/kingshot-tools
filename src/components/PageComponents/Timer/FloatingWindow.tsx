/** @format */

import { Button, Text, VStack } from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import { truncateName } from "@/components/PageComponents/calculators/RallyTime/rallyTime";
import type { TimerConnection } from "@/lib/timer/connection";
import { getCountdownView, isBlinkOn } from "@/lib/timer/countdown";
import { drawWindow, WINDOW_HEIGHT, WINDOW_WIDTH } from "./drawWindow";

const FRAMES_PER_SECOND = 10;

/** Safari on iPhone has its own way to float a video. */
type SafariVideo = HTMLVideoElement & {
    webkitSetPresentationMode?: (mode: "picture-in-picture") => void;
};

type Props = { connection: TimerConnection; canStart: boolean };

/** The countdown, drawn on a canvas and played as a video, so it can float over the game. */
const FloatingWindow = ({ connection, canStart }: Props) => {
    const videoRef = useRef<SafariVideo>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        const video = videoRef.current!;
        const canvas = document.createElement("canvas");
        canvas.width = WINDOW_WIDTH;
        canvas.height = WINDOW_HEIGHT;
        const context = canvas.getContext("2d")!;

        const draw = () => {
            connection.tick();
            drawWindow(context, {
                name: truncateName(connection.player?.name ?? ""),
                view: getCountdownView(connection.timer?.sendAt ?? null, connection.serverNow()),
                isOnline: connection.status === "online",
                isSwapped: isBlinkOn(Date.now() - connection.timerReceivedAt),
            });
        };

        draw();
        video.muted = true;
        video.srcObject = canvas.captureStream(FRAMES_PER_SECOND);
        video.play().catch(() => {}); // the button plays it again

        // An interval keeps running behind the game. requestAnimationFrame would stop.
        const interval = setInterval(draw, 1000 / FRAMES_PER_SECOND);

        return () => clearInterval(interval);
    }, [connection]);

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
    };

    return (
        <VStack alignItems="stretch" gap={3}>
            <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                aria-label="Your countdown"
                style={{ width: "100%", borderRadius: 8 }}
            />
            <Button size="lg" colorPalette="blue" disabled={!canStart} onClick={handleStart}>
                Start floating timer
            </Button>
            {error && <Text color="red.500">{error}</Text>}
        </VStack>
    );
};

export default FloatingWindow;
