/** @format */

import type { CountdownView } from "@/lib/timer/countdown";

/** Video pixels per unit: phones blow the video up, so it needs more pixels to stay sharp. */
const SCALE = 4;
const NAME_LETTERS = 6;
const NAME_SIZE = 16;
const NAME_WIDTH = 52; // 6 letters
const PADDING = 3;

/** The iPhone picks the window size from the shape alone: a very flat one takes the full width. */
export const WINDOW_SHAPES = {
    // Name on the left, times on the right.
    "3:1": {
        label: "Wide",
        width: 108,
        height: 36,
        isCentered: false,
        timeWidth: 46, // "15:00.0"
        countdownSize: 12.5,
        tenthsSize: 10,
        startTimeSize: 10,
        holdSize: 16,
        nameY: 23.8,
        countdownY: 16.5,
        startTimeY: 28,
        holdY: 23.8,
    },
    // Three lines.
    "3:2": {
        label: "Compact",
        width: 66,
        height: 44,
        isCentered: true,
        timeWidth: 60,
        countdownSize: 15,
        tenthsSize: 12,
        startTimeSize: 11,
        holdSize: 20,
        nameY: 14.8,
        countdownY: 29.1,
        startTimeY: 40.6,
        holdY: 36,
    },
};

export type WindowShape = keyof typeof WINDOW_SHAPES;

export const isWindowShape = (value: unknown): value is WindowShape =>
    typeof value === "string" && Object.hasOwn(WINDOW_SHAPES, value);

const COLORS: Record<CountdownView["state"], string> = {
    waiting: "#111827",
    running: "#065f46",
    urgent: "#dc2626",
    now: "#dc2626",
};

const font = (px: number) => `bold ${px}px system-ui, sans-serif`;

type WindowContent = {
    shape: WindowShape;
    name: string;
    view: CountdownView;
    isOnline: boolean;
    /** Colors swapped, for the blink of a new timer. */
    isSwapped: boolean;
};

/** Draw the floating window: the name, the countdown and the start time. */
export function drawWindow(
    g: CanvasRenderingContext2D,
    { shape, name, view, isOnline, isSwapped }: WindowContent
) {
    const layout = WINDOW_SHAPES[shape];
    const color = COLORS[view.state];

    // Only on a new shape: setting the size also clears the canvas.
    if (g.canvas.width !== layout.width * SCALE || g.canvas.height !== layout.height * SCALE) {
        g.canvas.width = layout.width * SCALE;
        g.canvas.height = layout.height * SCALE;
    }

    g.setTransform(SCALE, 0, 0, SCALE, 0, 0);

    g.fillStyle = isSwapped ? "#fff" : color;
    g.fillRect(0, 0, layout.width, layout.height);
    g.fillStyle = isSwapped ? color : "#fff";

    g.textBaseline = "alphabetic";
    g.textAlign = layout.isCentered ? "center" : "left";
    g.font = font(NAME_SIZE);
    // The last argument squeezes very wide letters into the space.
    g.fillText(
        [...name].slice(0, NAME_LETTERS).join(""),
        layout.isCentered ? layout.width / 2 : PADDING,
        layout.nameY,
        NAME_WIDTH
    );

    // Measured with zeros, so the text does not wobble while digits change.
    const measure = (text: string, px: number) => {
        g.font = font(px);
        return g.measureText(text.replace(/\d/g, "0")).width;
    };
    /** One line of big and small text, shrunk if too long. */
    const drawTime = (y: number, big: string, bigSize: number, small = "", smallSize = 0) => {
        const fullWidth = measure(big, bigSize) + measure(small, smallSize);
        const shrink = Math.min(1, layout.timeWidth / fullWidth);
        const right = layout.isCentered
            ? (layout.width + fullWidth * shrink) / 2
            : layout.width - PADDING;
        const split = right - measure(small, smallSize * shrink);

        g.textAlign = "right";
        g.font = font(bigSize * shrink);
        g.fillText(big, split, y);
        g.textAlign = "left";
        g.font = font(smallSize * shrink);
        g.fillText(small, split, y);
    };

    if (view.startTime) {
        drawTime(layout.countdownY, view.big, layout.countdownSize, view.small, layout.tenthsSize);
        drawTime(layout.startTimeY, view.startTime, layout.startTimeSize);
    } else {
        drawTime(layout.holdY, view.big, layout.holdSize);
    }

    if (!isOnline) {
        g.fillStyle = "#facc15";
        g.beginPath();
        g.arc(layout.width - 3, 3, 2, 0, Math.PI * 2);
        g.fill();
    }
}
