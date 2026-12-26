/** @format */

import type { Event } from "@/types/events";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Events repeat every 28 days. Interval days run from 1 to 28. */
export const INTERVAL_SIZE = 28;

/** All interval days in column order: today first, then the next 27 days. */
export function getUpcomingIntervalDays(today: number) {
    return Array.from({ length: INTERVAL_SIZE }, (_, i) => ((today - 1 + i) % INTERVAL_SIZE) + 1);
}

export function getDayLabel(offset: number) {
    if (offset === 0) return "Today";
    if (offset === 1) return "Tomorrow";

    return `in ${offset} days`;
}

/** `intervalDay` is 1 to 28, `date` is any moment of the same day in UTC. */
export function isEventActive(event: Event, intervalDay: number, date: Date) {
    if (!event.repeat) return event.days.includes(intervalDay);

    const { start, durationDays, everyDays } = event.repeat;
    const daysSinceStart = Math.floor((date.getTime() - Date.parse(start)) / DAY_MS);
    const dayOfCycle = ((daysSinceStart % everyDays) + everyDays) % everyDays;

    return dayOfCycle < durationDays;
}
