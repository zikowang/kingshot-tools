/** @format */

const MAX_SAMPLES = 8;

type Sample = { offset: number; rtt: number };

/**
 * Finds how far this device's clock is off from server time.
 * Each reply gives a guess that is wrong by at most half its round trip,
 * so the fastest recent reply wins.
 */
export class ClockSync {
    private samples: Sample[] = [];

    /** `sentAt` / `receivedAt` are device time, `serverTime` is from the reply. */
    addSample(sentAt: number, receivedAt: number, serverTime: number) {
        const rtt = receivedAt - sentAt;

        if (rtt < 0) return; // device clock was changed mid-flight

        const sample = { offset: serverTime + rtt / 2 - receivedAt, rtt };

        // Guesses that cannot both be true mean the device clock was changed: drop the old ones.
        this.samples = this.samples.filter(
            (old) => Math.abs(old.offset - sample.offset) <= (old.rtt + sample.rtt) / 2 + 50
        );
        this.samples = [...this.samples, sample].slice(-MAX_SAMPLES);
    }

    /** Add this to device time to get server time. */
    get offset() {
        if (this.samples.length === 0) return 0;

        return this.samples.reduce((best, s) => (s.rtt < best.rtt ? s : best)).offset;
    }
}
