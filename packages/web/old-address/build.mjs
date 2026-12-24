#!/usr/bin/env node
/** Builds the page for the old address into old-address/dist. vercel.json next to it runs this. */
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const out = `${process.env.KURA_OUT ?? here("dist")}`;
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/page`, { recursive: true });
await build({
  entryPoints: [here("main.ts"), here("style.css")], outdir: `${out}/page`, external: ["*.woff2"], bundle: true, minify: true, format: "esm", target: "es2022",
  define: { NEW_ADDRESS: JSON.stringify(process.env.KURA_TEST_APP ?? "https://kuracode.wefik.world"), OLD_ADDRESS: JSON.stringify(process.env.KURA_TEST_OLD ?? "https://app.genioussonu.me") }, logLevel: "warning",
});
copyFileSync(here("index.html"), `${out}/index.html`);
copyFileSync(here("sw.js"), `${out}/sw.js`);
copyFileSync(here("../../home/public/favicon.svg"), `${out}/page/favicon.svg`);
copyFileSync(here("../../home/public/favicon.ico"), `${out}/favicon.ico`);
copyFileSync(createRequire(here("../../home/package.json")).resolve("@fontsource-variable/hubot-sans/files/hubot-sans-latin-wdth-normal.woff2"), `${out}/page/hubot-sans.woff2`);
copyFileSync(here("../../home/src/assets/fonts/kura-digits.woff2"), `${out}/page/kura-digits.woff2`);
