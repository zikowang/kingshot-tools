/** @format */

import type { CountdownView } from "@/lib/timer/countdown";

// One flat line, so the floating window covers little of the game.
export const WINDOW_WIDTH = 600;
export const WINDOW_HEIGHT = 100;

const NAME_LETTERS = 5;
const FONT_SIZE = 80;
const PADDING = 14;
const NAME_WIDTH = 262; // 5 letters
const TIME_WIDTH = 296; // 6 letters
const TIME_X = WINDOW_WIDTH - PADDING - TIME_WIDTH;
const BASELINE = WINDOW_HEIGHT / 2 + FONT_SIZE * 0.36;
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

/** Draw the floating window: name on the left, countdown on the right. */
export function drawWindow(
    g: CanvasRenderingContext2D,
    { name, view, isOnline, isSwapped }: WindowContent
) {
    const color = COLORS[view.state];

    g.fillStyle = isSwapped ? "#fff" : color;
    g.fillRect(0, 0, WINDOW_WIDTH, WINDOW_HEIGHT);
    g.fillStyle = isSwapped ? color : "#fff";

    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.font = font(FONT_SIZE);
    // The last argument squeezes very wide letters into the space.
    g.fillText([...name].slice(0, NAME_LETTERS).join(""), PADDING, BASELINE, NAME_WIDTH);

    // Measured with zeros, so the text does not wobble while digits change.
    const measure = (text: string, px: number) => {
        g.font = font(px);
        return g.measureText(text.replace(/\d/g, "0")).width;
    };
    const fullWidth = measure(view.big, FONT_SIZE) + measure(view.small, FONT_SIZE / 2);
    const size = Math.min(FONT_SIZE, Math.floor((FONT_SIZE * TIME_WIDTH) / fullWidth));
    const bigWidth = measure(view.big, size);
    const x = TIME_X + (TIME_WIDTH - bigWidth - measure(view.small, size / 2));
    const baseline = WINDOW_HEIGHT / 2 + size * 0.36;

    g.textAlign = "right";
    g.font = font(size);
    g.fillText(view.big, x + bigWidth, baseline);
    g.textAlign = "left";
    g.font = font(size / 2);
    g.fillText(view.small, x + bigWidth, baseline);

    if (!isOnline) {
        g.fillStyle = "#facc15";
        g.beginPath();
        g.arc(WINDOW_WIDTH - 11, 11, 8, 0, Math.PI * 2);
        g.fill();
    }
}
