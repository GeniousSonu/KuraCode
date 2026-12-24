import { createHash } from "node:crypto";
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Writes the service worker with the exact list of files this build needs offline, and the 404 page. */
function offline(): Plugin {
  let dist = "";
  return {
    name: "kuracode-offline",
    apply: "build",
    configResolved: (config) => void (dist = path.resolve(config.root, config.build.outDir)),
    closeBundle() {
      const list = (dir: string) => readdirSync(path.join(dist, dir)).map((f) => `/${dir}/${f}`);
      const files = ["/", "/site.webmanifest", "/favicon.svg", ...list("assets"), ...list("fonts").filter((f) => f.endsWith(".woff2"))];
      const hash = createHash("sha256");
      for (const f of files) hash.update(readFileSync(path.join(dist, f === "/" ? "index.html" : f)));
      const sw = readFileSync("src/sw.js", "utf8").replace("__FILES__", JSON.stringify(files)).replace("__VERSION__", hash.digest("hex").slice(0, 12));
      writeFileSync(path.join(dist, "sw.js"), sw);
      // Unknown addresses get a real 404 with the app's own page on it.
      copyFileSync(path.join(dist, "index.html"), path.join(dist, "404.html"));
    },
  };
}

export default defineConfig({
  plugins: [react(), offline()],
  server: { port: 5173, proxy: { "/api": "http://localhost:3000", "/healthz": "http://localhost:3000", "/readyz": "http://localhost:3000" } },
  build: { outDir: "dist", sourcemap: false },
});
