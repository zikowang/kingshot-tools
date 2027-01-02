/** @format */

// Order of the leader rows on screen. Kept apart from the leaders themselves, so that moving a
// row changes nothing else: not the results, not the copied text, not what players see.

export const ROW_ORDER_STORAGE_KEY = "presets.rallyTime.rowOrder";

export type RowBox = { top: number; height: number };

/** Rows in the saved order. Rows without a saved place come last, in their own order. */
export function applyRowOrder<T extends { id: string }>(rows: T[], order: string[]) {
    const getPlace = (row: T) => {
        const place = order.indexOf(row.id);

        return place === -1 ? order.length : place;
    };

    return [...rows].sort((left, right) => getPlace(left) - getPlace(right));
}

export function moveItem<T>(items: T[], from: number, to: number) {
    const moved = [...items];
    const [item] = moved.splice(from, 1);
    moved.splice(Math.max(0, to), 0, item);

    return moved;
}

/** Where a row lands when dragged by `offsetY`: it passes a neighbor once it covers half of it. */
export function getDropIndex(rows: RowBox[], from: number, offsetY: number) {
    const top = rows[from].top + offsetY;
    const bottom = top + rows[from].height;
    const getMiddle = (row: RowBox) => row.top + row.height / 2;
    let index = from;

    if (offsetY > 0) {
        while (index < rows.length - 1 && bottom > getMiddle(rows[index + 1])) index++;
    } else {
        while (index > 0 && top < getMiddle(rows[index - 1])) index--;
    }

    return index;
}
