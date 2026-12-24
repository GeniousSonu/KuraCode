#!/usr/bin/env node
/** The setup guides say what the code does: every guide is in the index, and every setting is one the code reads. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getAppUrls } from "@kuracode/config/urls";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string): string => fs.readFileSync(path.join(root, file), "utf8");
const problems: string[] = [];

const index = read("docs/SETUP.md");
for (const file of fs.readdirSync(path.join(root, "docs/setup")).filter((f) => f.endsWith(".md"))) {
  if (!index.includes(`setup/${file}`)) problems.push(`docs/SETUP.md doesn't mention docs/setup/${file}`);
}

const callback = `${getAppUrls().appBaseUrl}/auth/callback`;
if (!read("docs/setup/04-supabase.md").includes(callback)) problems.push(`docs/setup/04-supabase.md doesn't name the return address ${callback}`);

const code = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "packages/*/src", "packages/*/*.ts", "packages/*/*.mjs", "scripts", ".github/workflows"], { cwd: root, encoding: "utf8" })
  .trim().split("\n").filter((f) => fs.existsSync(path.join(root, f)) && /\.(ts|tsx|mjs|js|astro|yml|sh)$/.test(f)).map(read).join("\n");
const examples = execFileSync("git", ["ls-files", "*.env.example"], { cwd: root, encoding: "utf8" }).trim().split("\n").filter((f) => fs.existsSync(path.join(root, f)));
for (const file of examples) {
  for (const [, name] of read(file).matchAll(/^#? ?([A-Z][A-Z0-9_]+)=/gm)) {
    if (!new RegExp(`\\b${name}\\b`).test(code)) problems.push(`${file} has ${name}, which no code reads`);
  }
}

if (problems.length) {
  console.error(`\n✗ The setup documents and the code disagree:\n  ${problems.join("\n  ")}\n`);
  process.exit(1);
}
console.info("✔ The setup guides and example settings match the code.");
