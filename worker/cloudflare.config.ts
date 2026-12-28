/** @format */

import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
    worker: {
        name: "kingshot-timer",
        compatibilityDate: "2026-12-17",
        entrypoint,
        observability: { enabled: true, logs: { enabled: true } },
        env: {
            // Needed to send and cancel timers. Local value lives in .dev.vars, see .dev.vars.example.
            ADMIN_SECRET: bindings.secret(),
        },
        exports: { TimerRoom: exports.durableObject({ storage: "sqlite" }) },
    },
});
