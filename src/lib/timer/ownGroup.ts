/** @format */

import { readJson, writeJson } from "@/lib/localStorage";
import { createGroupCode, createGroupKey, isGroupCode } from "./groupCode";

/** A Rally Timer page's own group: `code` is shared with players, `key` never leaves the page. */
export type OwnGroup = { code: string; key: string };

// Not "timer.groupCode": that one is what this device joined as a player.
const CODE_KEY = "timer.ownGroupCode";
const KEY_KEY = "timer.ownGroupKey";

function save(group: OwnGroup) {
    writeJson(CODE_KEY, group.code);
    writeJson(KEY_KEY, group.key);

    return group;
}

/** Saved next to the starters, so both stay together on this device. */
export function loadOwnGroup(): OwnGroup {
    const code = readJson<string>(CODE_KEY);

    return save({
        code: code && isGroupCode(code) ? code : createGroupCode(),
        key: readJson<string>(KEY_KEY) || createGroupKey(),
    });
}

/** For when the server says that `lost` belongs to another page. */
export function replaceOwnGroup(lost: OwnGroup): OwnGroup {
    const saved = loadOwnGroup();

    // Another tab was faster: use the same new group.
    if (saved.code !== lost.code) return saved;

    return save({ code: createGroupCode(), key: createGroupKey() });
}
