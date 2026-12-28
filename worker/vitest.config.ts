/** @format */

import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [
        cloudflareTest({
            config: true,
            miniflare: { bindings: { GROUP_CODE: "test-group", ADMIN_SECRET: "test-admin" } },
        }),
    ],
});
