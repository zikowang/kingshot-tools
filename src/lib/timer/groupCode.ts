/** @format */

// Each Rally Timer page has its own group code. The code opens that group's room on the server.

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no i, l, o, 0, 1: easy to mix up
const LENGTH = 8;
const KEY_LENGTH = 32;

function createRandomText(length: number) {
    let text = "";

    while (text.length < length) {
        const [byte] = crypto.getRandomValues(new Uint8Array(1));

        // Skip the uneven rest, so every character is equally likely.
        if (byte < 256 - (256 % ALPHABET.length)) text += ALPHABET[byte % ALPHABET.length];
    }

    return text;
}

export const createGroupCode = () => createRandomText(LENGTH);

/** Proves to the server that this page owns its group. Never shown, unlike the code. */
export const createGroupKey = () => createRandomText(KEY_LENGTH);

/** What the player typed, without spaces, dashes and capitals. */
export function normalizeGroupCode(text: string) {
    return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isGroupCode(code: string) {
    return code.length === LENGTH && [...code].every((char) => ALPHABET.includes(char));
}

/** "abcdefgh" → "abcd-efgh", easier to read out. */
export function formatGroupCode(code: string) {
    return `${code.slice(0, LENGTH / 2)}-${code.slice(LENGTH / 2)}`;
}
