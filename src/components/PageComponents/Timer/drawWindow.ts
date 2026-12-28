/** @format */

import type { CountdownView } from "@/lib/timer/countdown";

// A flat strip, so the floating window covers little of the game.
export const WINDOW_WIDTH = 480;
export const WINDOW_HEIGHT = 135;

const CENTER = WINDOW_WIDTH / 2;
const TEXT_WIDTH = 450;
const COLORS: Record<CountdownView["state"], string> = {
    waiting: "#111827",
    running: "#065f46",
    urgent: "#dc2626",
    now: "#dc2626",
};

const font = (px: number) => `bold ${px}px system-ui, sans-serif`;

type WindowContent = {
    name: string;
    view: CountdownView;
    isOnline: boolean;
    /** Colors swapped, for the blink of a new timer. */
    isSwapped: boolean;
};

/** Draw the floating window: name on top, countdown below. */
export function drawWindow(
    g: CanvasRenderingContext2D,
    { name, view, isOnline, isSwapped }: WindowContent
) {
    const color = COLORS[view.state];

    g.fillStyle = isSwapped ? "#fff" : color;
    g.fillRect(0, 0, WINDOW_WIDTH, WINDOW_HEIGHT);
    g.fillStyle = isSwapped ? color : "#fff";

    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = font(34);
    g.fillText(name, CENTER, 22, 390); // leaves room for the offline mark

    // Measured with zeros, so the text does not wobble while digits change.
    const measure = (text: string, px: number) => {
        g.font = font(px);
        return g.measureText(text.replace(/\d/g, "0")).width;
    };
    const maxSize = view.state === "waiting" ? 84 : 112; // the "g" needs room below
    const fullWidth = measure(view.big, maxSize) + measure(view.small, maxSize / 2);
    const size = Math.min(maxSize, Math.floor((maxSize * TEXT_WIDTH) / fullWidth));
    const split = CENTER + (measure(view.big, size) - measure(view.small, size / 2)) / 2;
    const baseline = 86 + size * 0.36;

    g.textBaseline = "alphabetic";
    g.textAlign = "right";
    g.font = font(size);
    g.fillText(view.big, split, baseline);
    g.textAlign = "left";
    g.font = font(size / 2);
    g.fillText(view.small, split, baseline);

    if (!isOnline) {
        g.fillStyle = "#facc15";
        g.beginPath();
        g.arc(460, 20, 11, 0, Math.PI * 2);
        g.fill();
    }
}
