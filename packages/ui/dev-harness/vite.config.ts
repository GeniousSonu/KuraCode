import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The web app's fonts, so the harness shows what ships.
export default defineConfig({ plugins: [react()], publicDir: fileURLToPath(new URL("../../web/public", import.meta.url)) });
