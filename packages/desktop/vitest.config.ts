import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: "node",
  },
  resolve: {
    alias: {
      "node:sqlite": path.resolve(__dirname, "test/sqlite-shim.cjs"),
      "sqlite": path.resolve(__dirname, "test/sqlite-shim.cjs"),
    },
  },
});



