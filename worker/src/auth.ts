/** @format */

const MIN_KEY_LENGTH = 32;

/** Fingerprint of a page's secret key, so the key itself is never stored. Null if it is too weak. */
export async function hashGroupKey(key: string): Promise<string | null> {
    if (key.length < MIN_KEY_LENGTH) return null;

    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
