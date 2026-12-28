/** @format */

import type { CountdownView } from "@/lib/timer/countdown";

// One flat line, so the floating window covers little of the game.
export const WINDOW_WIDTH = 214;
export const WINDOW_HEIGHT = 36;
/** Video pixels per unit: phones blow the video up, so it needs more pixels to stay sharp. */
export const WINDOW_SCALE = 3;

const NAME_LETTERS = 5;
const FONT_SIZE = 28;
const TENTHS_SIZE = 16;
const PADDING = 5;
const NAME_WIDTH = 92; // 5 letters
const TIME_WIDTH = 104; // 6 letters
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

    g.setTransform(WINDOW_SCALE, 0, 0, WINDOW_SCALE, 0, 0);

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
    const fullWidth = measure(view.big, FONT_SIZE) + measure(view.small, TENTHS_SIZE);
    const shrink = Math.min(1, TIME_WIDTH / fullWidth); // only "SEND NOW" is too long
    const size = FONT_SIZE * shrink;
    const smallSize = TENTHS_SIZE * shrink;
    const split = TIME_X + TIME_WIDTH - measure(view.small, smallSize);
    const baseline = WINDOW_HEIGHT / 2 + size * 0.36;

    g.textAlign = "right";
    g.font = font(size);
    g.fillText(view.big, split, baseline);
    g.textAlign = "left";
    g.font = font(smallSize);
    g.fillText(view.small, split, baseline);

    if (!isOnline) {
        g.fillStyle = "#facc15";
        g.beginPath();
        g.arc(WINDOW_WIDTH - 4, 4, 3, 0, Math.PI * 2);
        g.fill();
    }
}
