import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Connect, type Plugin } from "vite";

/** Writes the service worker with the exact list of files this build needs offline. */
function offline(): Plugin {
  let dist = "";
  return {
    name: "kuracode-offline",
    apply: "build",
    configResolved: (config) => void (dist = path.resolve(config.root, config.build.outDir)),
    closeBundle() {
      const list = (dir: string) => readdirSync(path.join(dist, dir)).map((f) => `${dir}/${f}`);
      const files = [...list("assets"), ...list("fonts")];
      const hash = createHash("sha256");
      for (const f of ["index.html", ...files]) hash.update(readFileSync(path.join(dist, f)));
      const sw = readFileSync("src/sw.js", "utf8").replace("__FILES__", JSON.stringify(["/app", ...files.map((f) => `/app/${f}`)])).replace("__VERSION__", hash.digest("hex").slice(0, 12));
      writeFileSync(path.join(dist, "sw.js"), sw);
    },
  };
}

/** The app's other addresses (/s, /join, /device, /auth/callback, /moved), as packages/home/vercel.json serves them. */
function addresses(): Plugin {
  const use = (middlewares: Connect.Server) =>
    void middlewares.use((req, _res, next) => {
      if (/^\/(s|join|device|auth|moved)([/?]|$)/.test(req.url ?? "")) req.url = "/app/";
      next();
    });
  return { name: "kuracode-addresses", configureServer: (server) => use(server.middlewares), configurePreviewServer: (server) => use(server.middlewares) };
}

export default defineConfig({
  base: "/app/",
  plugins: [react(), addresses(), offline()],
  server: { port: 5173, proxy: { "/api": "http://localhost:3000" } },
  build: { outDir: "dist", sourcemap: false },
});
