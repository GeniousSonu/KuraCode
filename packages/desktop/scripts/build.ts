import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");
const distDir = path.join(pkgRoot, "dist");
const srcRenderer = path.join(pkgRoot, "src", "renderer");
const distRenderer = path.join(distDir, "renderer");

async function run() {
  console.info("[kura-desktop] Bundling main, preload, and renderer with esbuild...");

  // 1. Bundle main process
  await build({
    entryPoints: [path.join(pkgRoot, "src", "main", "index.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node20",
    outfile: path.join(distDir, "main", "index.js"),
    external: ["electron", "electron-updater", "node:sqlite"],
    sourcemap: false,
  });

  // 2. Bundle preload script
  await build({
    entryPoints: [path.join(pkgRoot, "src", "preload", "index.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node20",
    outfile: path.join(distDir, "preload", "index.js"),
    external: ["electron"],
    sourcemap: false,
  });

  // 3. Bundle renderer scripts
  await build({
    entryPoints: {
      palette: path.join(srcRenderer, "palette.ts"),
      library: path.join(srcRenderer, "library.ts"),
    },
    bundle: true,
    platform: "browser",
    format: "iife",
    target: ["chrome114"],
    outdir: distRenderer,
    sourcemap: false,
  });

  // 4. Copy static HTML and CSS files
  fs.mkdirSync(distRenderer, { recursive: true });
  for (const file of ["palette.html", "palette.css", "library.html", "library.css"]) {
    const src = path.join(srcRenderer, file);
    const dest = path.join(distRenderer, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
    }
  }

  console.info("[kura-desktop] Build successfully completed.");
}

run().catch((err) => {
  console.error("[kura-desktop] Build failed:", err);
  process.exit(1);
});
