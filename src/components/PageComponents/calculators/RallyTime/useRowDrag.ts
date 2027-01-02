/** @format */

import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { getDropIndex, type RowBox } from "./rowOrder";

type Drag = {
    from: number;
    to: number;
    offsetY: number;
    /** Pointer position inside the list when the drag began. */
    startY: number;
    rows: RowBox[];
    /** How far the other rows move to make room. */
    step: number;
};

const ROW_ATTRIBUTE = "data-drag-row";

function getList(handle: HTMLElement) {
    return handle.closest(`[${ROW_ATTRIBUTE}]`)!.parentElement!;
}

/** Measured inside the list, so scrolling during a drag does no harm. */
function getPointerY(e: PointerEvent<HTMLElement>) {
    return e.clientY - getList(e.currentTarget).getBoundingClientRect().top;
}

/**
 * Drag rows by a handle, with mouse or touch (native HTML drag and drop has no touch support).
 * Rows only shift on screen during the drag; `onMove` runs once, on drop. Arrow keys work too.
 * All rows must be direct children of one list element, in order.
 */
export function useRowDrag(rowCount: number, onMove: (from: number, to: number) => void) {
    const [drag, setDrag] = useState<Drag | null>(null);

    const getRowStyle = (index: number): CSSProperties => {
        if (!drag) return {};
        if (index === drag.from) {
            return { transform: `translateY(${drag.offsetY}px)`, position: "relative", zIndex: 1 };
        }

        const isPassedDown = index > drag.from && index <= drag.to;
        const isPassedUp = index < drag.from && index >= drag.to;
        const shift = isPassedDown ? -drag.step : isPassedUp ? drag.step : 0;

        return { transform: `translateY(${shift}px)`, transition: "transform 150ms" };
    };

    const onPointerDown = (e: PointerEvent<HTMLElement>, index: number) => {
        if (drag || e.button !== 0 || rowCount < 2) return;

        const list = getList(e.currentTarget);
        const listTop = list.getBoundingClientRect().top;
        const rows = [...list.children].map((row) => {
            const { top, height } = row.getBoundingClientRect();

            return { top: top - listTop, height };
        });
        const gap = rows[1].top - rows[0].top - rows[0].height;

        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({
            from: index,
            to: index,
            offsetY: 0,
            startY: getPointerY(e),
            rows,
            step: rows[index].height + gap,
        });
    };

    const onPointerMove = (e: PointerEvent<HTMLElement>) => {
        if (!drag || !e.currentTarget.hasPointerCapture(e.pointerId)) return;

        const offsetY = getPointerY(e) - drag.startY;
        setDrag({ ...drag, offsetY, to: getDropIndex(drag.rows, drag.from, offsetY) });
    };

    const onPointerUp = (e: PointerEvent<HTMLElement>) => {
        if (!drag || !e.currentTarget.hasPointerCapture(e.pointerId)) return;

        setDrag(null);
        if (drag.to !== drag.from) onMove(drag.from, drag.to);
    };

    const onKeyDown = (e: KeyboardEvent<HTMLElement>, index: number) => {
        const to = e.key === "ArrowUp" ? index - 1 : e.key === "ArrowDown" ? index + 1 : null;

        if (to === null || drag) return;
        e.preventDefault();
        if (to >= 0 && to < rowCount) onMove(index, to);
    };

    return {
        draggedIndex: drag?.from ?? null,
        getRowProps: (index: number) => ({ [ROW_ATTRIBUTE]: "", style: getRowStyle(index) }),
        getHandleProps: (index: number) => ({
            onPointerDown: (e: PointerEvent<HTMLElement>) => onPointerDown(e, index),
            onPointerMove,
            onPointerUp,
            // After a normal drop the drag is already over, so this only ends broken-off ones.
            onLostPointerCapture: () => setDrag(null),
            onKeyDown: (e: KeyboardEvent<HTMLElement>) => onKeyDown(e, index),
        }),
    };
}
