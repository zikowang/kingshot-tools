/** @format */

import { defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
    worker: {
        name: "kingshot-timer",
        compatibilityDate: "2026-12-17",
        entrypoint,
        observability: { enabled: true, logs: { enabled: true } },
        exports: { TimerRoom: exports.durableObject({ storage: "sqlite" }) },
    },
});
