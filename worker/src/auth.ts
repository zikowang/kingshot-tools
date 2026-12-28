/**
 * Compare secrets without leaking through timing. An unset secret never matches.
 *
 * @format
 */

export async function isSecret(given: string, expected: string | undefined): Promise<boolean> {
    if (!expected) return false;
    const encoder = new TextEncoder();
    const [a, b] = await Promise.all([
        crypto.subtle.digest("SHA-256", encoder.encode(given)),
        crypto.subtle.digest("SHA-256", encoder.encode(expected)),
    ]);
    return crypto.subtle.timingSafeEqual(a, b);
}
