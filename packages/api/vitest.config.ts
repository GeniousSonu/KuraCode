import { defineConfig } from "vitest/config";

// Every test talks to a database that runs inside the test process. On a busy machine that takes its time.
export default defineConfig({ test: { testTimeout: 30_000, hookTimeout: 60_000 } });
