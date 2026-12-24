#!/usr/bin/env node
/**
 * Puts the current release's extension zips in public/downloads/ so the site serves them itself.
 * Every file must match the SHA-256 committed in src/data/SHA256SUMS.txt (written by pnpm bump),
 * or the build fails. Sources, in order: an already-verified copy, a local `pnpm package` output,
 * then the tagged GitHub release (fetched at build time; never linked from a page).
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const out = join(here, "../public/downloads");
const sumsFile = join(here, "../src/data/SHA256SUMS.txt");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const files = ["chrome", "edge", "firefox"].map((b) => `kuracode-${b}-${version}.zip`);
const sumLines = readFileSync(sumsFile, "utf8").trim().split("\n").map((l) => l.trim().split(/\s+/));
if (new Set(sumLines.map(([, name]) => name)).size !== sumLines.length) throw new Error(`${sumsFile} lists a file more than once`);
const sums = Object.fromEntries(sumLines.map(([hash, name]) => [name, hash]));

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const verified = (path, name) => existsSync(path) && sha256(readFileSync(path)) === sums[name];

// ponytail: a version bump can build before the release workflow uploads its zips (~4 min);
// retry for 8 minutes instead of failing that deploy.
export async function fetchRelease(name, ver = version) {
  const url = `https://github.com/WEFIK-INTERNATIONAL/KuraCode/releases/download/v${ver}/${name}`;
  for (let attempt = 1; attempt <= 24; attempt++) {
    const res = await fetch(url).catch((err) => ({ ok: false, status: err.message }));
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    console.warn(`[downloads] ${name}: ${res.status}, retry ${attempt}/24 in 20s`);
    await new Promise((r) => setTimeout(r, 20_000));
  }
  throw new Error(`${name} is not published for v${ver}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(out, { recursive: true });
  // Older versions come from their release on GitHub (vercel.json).
  for (const old of readdirSync(out)) if (!files.includes(old)) rmSync(join(out, old));
  for (const name of files) {
    if (!sums[name]) throw new Error(`${name} has no entry in ${sumsFile}; run the release packaging first.`);
    const dest = join(out, name);
    if (verified(dest, name)) continue;
    const local = join(root, "release", name);
    if (verified(local, name)) {
      copyFileSync(local, dest);
    } else {
      const buf = await fetchRelease(name);
      if (sha256(buf) !== sums[name]) throw new Error(`${name} from the release does not match SHA256SUMS.txt; refusing to publish it.`);
      writeFileSync(dest, buf);
    }
    console.info(`[downloads] ${name} verified`);
  }
  copyFileSync(sumsFile, join(out, "SHA256SUMS.txt"));
}
