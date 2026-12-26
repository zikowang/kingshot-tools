/** @format */

export type Item = {
    name: string;
    image?: string;
};

/** For events that do not fit the 28-day interval. */
export type EventRepeat = {
    /** First day (UTC) of any past or future run, as YYYY-MM-DD. */
    start: string;
    durationDays: number;
    everyDays: number;
};

/** An event runs either on fixed days of the 28-day interval or on its own repeat. */
type EventSchedule =
    | { days: number[]; repeat?: undefined }
    | { days?: undefined; repeat: EventRepeat };

export type Event = {
    id: string;
    name: string;
    shortName: string;
    image?: string;
    color: string;
    rewards?: Item[];
    todo?: string[];
    optionalTodo?: string[];
} & EventSchedule;
