#!/usr/bin/env node
/**
 * KuraCode extension build script.
 * Bundles each entry point to a single IIFE file (required for content
 * scripts under MV3, which can't use ES modules) and copies static assets
 * (manifest, HTML) into the target output folder. Supports --target chrome
 * (default) or firefox, and --watch for development.
 */
import { build, context } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, "src");

const argIndex = (name) => process.argv.indexOf(name);
const target =
  argIndex("--target") !== -1
    ? process.argv[argIndex("--target") + 1]
    : "chrome";
if (target !== "chrome" && target !== "firefox" && target !== "edge") {
  console.error(`[kura] unknown target "${target}" (expected chrome|firefox|edge)`);
  process.exit(1);
}
const out = process.env.KURA_OUT ? path.resolve(process.env.KURA_OUT) :
  target === "firefox"
    ? path.join(root, ".output", "firefox-mv3")
    : target === "edge"
    ? path.join(root, ".output", "edge-mv3")
    : path.join(root, ".output", "chrome-mv3");

const entries = {
  background: path.join(src, "background", "service-worker.ts"),
  content: path.join(src, "content", "capture.ts"),
  // One page for the popup, the side panel and the full tab.
  app: path.join(src, "app", "main.tsx"),
  options: path.join(src, "options", "main.tsx"),
};

const isWatch = process.argv.includes("--watch");

const options = {
  entryPoints: entries,
  bundle: true,
  format: "iife",
  target: ["chrome114"],
  outdir: out,
  sourcemap: isWatch ? "inline" : false,
  logLevel: "info",
  legalComments: "eof", // the licence notices of React have to travel with it
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  // Fonts are copied as they are.
  external: ["/fonts/*"],
  // End-to-end tests talk to a server on this machine (packages/test-fixtures/live-stack.mjs).
  ...(process.env.KURA_TEST_API ? { banner: { js: `globalThis.process={env:${JSON.stringify({ API_BASE_URL: process.env.KURA_TEST_API, APP_BASE_URL: process.env.KURA_TEST_APP })}};` } } : {}),
  // Minify output for store review while keeping it readable
  minifySyntax: true,
  minifyWhitespace: !isWatch,
  minifyIdentifiers: false,
};

const brandGenerated = path.join(root, "..", "..", "brand", "generated");

async function copyStatic() {
  await mkdir(out, { recursive: true });
  await cp(path.join(brandGenerated, "extension"), path.join(out, "icons"), {
    recursive: true,
    force: true,
  });
  await cp(path.join(brandGenerated, "action"), path.join(out, "action"), {
    recursive: true,
    force: true,
  });
  await cp(path.join(root, "fonts"), path.join(out, "fonts"), {
    recursive: true,
    force: true,
  });
  const manifestSrc =
    target === "firefox"
      ? path.join(root, "manifest.firefox.json")
      : target === "edge"
      ? path.join(root, "manifest.edge.json")
      : path.join(root, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestSrc, "utf8"));
  // Firefox opens only encrypted sockets from an extension's pages by default, and the test server has no certificate.
  if (process.env.KURA_TEST_API) manifest.content_security_policy = { extension_pages: "script-src 'self'" };
  await writeFile(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
  await cp(
    path.join(src, "popup", "index.html"),
    path.join(out, "popup.html"),
    { force: true },
  );
  await cp(
    path.join(src, "sidepanel", "index.html"),
    path.join(out, "sidepanel.html"),
    { force: true },
  );
  await cp(
    path.join(src, "options", "index.html"),
    path.join(out, "options.html"),
    { force: true },
  );
}

const watch = process.argv.includes("--watch");
if (watch) {
  const ctx = await context(options);
  await ctx.watch();
  await copyStatic();
  console.log(
    `[kura] watching… (extension output in ${path.relative(root, out)})`,
  );
} else {
  await rm(out, { recursive: true, force: true });
  await build(options);
  await copyStatic();
  const ok = existsSync(path.join(out, "manifest.json"));
  console.log(
    `[kura] extension build (${target}) complete → ${path.relative(root, out)} (${ok ? "ok" : "manifest missing!"})`,
  );
}
