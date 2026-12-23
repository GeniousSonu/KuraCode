#!/usr/bin/env node
/**
 * Prebuild: copies every file listed in src/data/brand.ts into public/brand/ and packs them into
 * public/brand/kuracode-brand-assets.zip for the asset library page. Fails if a listed file is missing.
 */
import { ZipArchive } from "archiver";
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BRAND_ASSETS, BRAND_ZIP } from "../src/data/brand.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const out = join(here, "../public/brand");
const FOLDER = { Logo: "logo", "App icons": "app-icons", "Store and social": "store-and-social" };
const README = `KuraCode brand assets
https://kuracode.wefik.world/asset-library

- Write the name as KuraCode: capital K and C, one word.
- Keep clear space around the logo of at least half the mark's height.
- Use the logo as supplied: don't recolor it, add effects, rotate or stretch it, or place it on busy backgrounds.
- Use the "on-light" files on light surfaces and the "on-dark" files on dark ones.

KuraCode and its logo belong to Wefik. You may use these files to link to or write about KuraCode,
not to suggest an endorsement or as part of another product's branding.
Questions: info@wefik.in
`;

mkdirSync(out, { recursive: true });
const DATE = new Date("2026-01-01T00:00:00.000Z"); // fixed date: the same files give the same zip
const zip = new ZipArchive({ zlib: { level: 9 } });
const done = new Promise((resolve, reject) => {
  const stream = createWriteStream(join(out, BRAND_ZIP.name));
  stream.on("close", resolve);
  zip.on("error", reject);
  zip.pipe(stream);
});
for (const asset of BRAND_ASSETS) {
  for (const file of asset.files) {
    const from = join(root, file.src);
    if (!existsSync(from)) throw new Error(`Brand file missing: ${file.src}`);
    const name = basename(file.href);
    copyFileSync(from, join(out, name));
    zip.append(readFileSync(from), { name: `kuracode-brand-assets/${FOLDER[asset.group]}/${name}`, date: DATE, mode: 0o644 });
  }
}
zip.append(README, { name: "kuracode-brand-assets/README.txt", date: DATE, mode: 0o644 });
zip.finalize();
await done;
console.info(`[brand] ${BRAND_ASSETS.flatMap((a) => a.files).length} files copied and zipped`);
