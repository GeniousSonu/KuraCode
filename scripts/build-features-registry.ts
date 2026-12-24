/**
 * The feature registry: what KuraCode does, where that lives, and which test proves it.
 *
 * `pnpm features:build` writes docs/agent/features.json and docs/agent/FEATURES.md. It fails when a
 * file named here is gone, and with --check (CI) also when the two outputs are out of date, so the
 * list can't outlive the code.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

type Status = "TESTED" | "UNTESTED" | "NOT_BUILT" | "REMOVED";
interface Feature {
  id: string;
  name: string;
  status: Status;
  source: string[];
  tests: string[];
  note: string;
}

const EXT = "packages/extension";
const UI = "packages/ui";
const CONFIG = "packages/config";
const API = "packages/api";
const WEB = "packages/web";
const ENGINE = `${UI}/src/engine/index.ts`;
const API_TESTS = `${API}/test/api.test.ts`;
const TEAM_TESTS = `${API}/test/teams.test.ts`;
const LIVE_TESTS = `${UI}/test/engine.live.test.ts`;
const e2e = (...names: string[]) => names.map((n) => `${EXT}/e2e/${n}.spec.ts`);

const built = (id: string, name: string, source: string[], tests: string[], note = ""): Feature => ({ id, name, status: tests.length ? "TESTED" : "UNTESTED", source, tests, note });
const absent = (status: "NOT_BUILT" | "REMOVED", id: string, name: string, note = ""): Feature => ({ id, name, status, source: [], tests: [], note });

const SECTIONS: Record<string, Feature[]> = {
  "Saving code": [
    built("CAP-1", "Save button on code blocks, clear of the page's own controls", ["capture", "placement-engine", "collision-guard", "toolbar-detector"].map((f) => `${EXT}/src/content/${f}.ts`), [...e2e("capture", "hostui-collision", "hostui-comprehensive", "inline-clickability"), `${EXT}/test/hostui-detector.test.ts`]),
    built("CAP-2", "Save a selection with the shortcut or from the right-click menu", [`${EXT}/src/background/service-worker.ts`, `${EXT}/src/content/capture.ts`], e2e("capture"), "A test can't open the browser's own menu. It runs the same code as the shortcut."),
    built("CAP-3", "Indentation and line breaks survive saving", [`${EXT}/src/shared/cleaner.ts`], [`${EXT}/test/cleaner.test.ts`, `${EXT}/test/round-trip-fidelity.test.ts`, ...e2e("capture")]),
    built("CAP-4", "New snippets by typing, pasting or from the clipboard", [`${UI}/src/dialogs.tsx`, `${UI}/src/drafts.ts`], e2e("library")),
    built("CAP-5", "Code inside web components, and on pages with a strict security policy", [`${EXT}/src/content/capture.ts`], e2e("capture")),
    built("CAP-6", "Put a pinned snippet into any text field", [`${EXT}/src/content/capture.ts`, `${EXT}/src/background/service-worker.ts`], e2e("capture")),
    built("CAP-7", "Button on hover, always or never, off for single sites, page addresses left out", [`${EXT}/src/shared/inline-settings.ts`, `${EXT}/src/options/main.tsx`], [`${EXT}/test/inline-settings.test.ts`, ...e2e("library")]),
    built("CTX-1", "Page address, title, site and nearest heading are kept", [`${EXT}/src/content/capture.ts`], e2e("capture")),
    built("CTX-2", "The source link goes back to the exact spot on the page", [`${UI}/src/text.ts`], [`${UI}/test/text.test.ts`]),
    built("CLEAN-1", "Line numbers and shell prompts are removed", [`${EXT}/src/shared/cleaner.ts`], [`${EXT}/test/cleaner.test.ts`]),
    built("CLEAN-2", "The language is recognized", [`${CONFIG}/src/detect.ts`, `${CONFIG}/src/detect-clues.ts`, `${CONFIG}/src/detect-page.ts`], [`${CONFIG}/test/detect.test.ts`]),
    built("CLEAN-3", "Titles say what the code is", [`${CONFIG}/src/auto-title.ts`], [`${CONFIG}/test/auto-title.test.ts`]),
    built("DUP-1", "The same code isn't saved twice in a workspace", [`${EXT}/src/background/service-worker.ts`, `${UI}/src/dialogs.tsx`], e2e("capture")),
  ],
  "The library": [
    built("FIND-1", "Search in every field, with tag, language and site filters", [`${UI}/src/search.ts`], [`${UI}/test/search.test.ts`]),
    built("FIND-2", "Find a snippet or command from anywhere (Ctrl+K)", [`${UI}/src/dialogs.tsx`], e2e("library")),
    built("FIND-3", "Search from the address bar (kura)", [`${EXT}/src/background/service-worker.ts`], [], "A test can't type in the browser's address bar."),
    built("LIB-1", "Copy, edit, tag, pin, note, move, trash, restore, several at once", [`${UI}/src/App.tsx`, `${UI}/src/Detail.tsx`, `${UI}/src/List.tsx`], e2e("library")),
    built("LIB-2", "Trash empties itself after 7, 30 or 90 days", [ENGINE], [`${UI}/test/engine.test.ts`]),
    built("LIB-3", "Workspaces, with a personal space that is always there", [ENGINE, `${UI}/src/Navigation.tsx`], [`${UI}/test/engine.test.ts`, ...e2e("library")]),
    built("LIB-4", "Everything works from the keyboard", [`${UI}/src/App.tsx`], e2e("library")),
    built("LIB-9", "A browser that stops the extension in the middle of a save loses nothing", [`${UI}/src/engine/kv.ts`, `${EXT}/src/shared/store.ts`], [`${EXT}/test/store.test.ts`]),
    built("LIB-5", "Unsaved edits survive a closing popup", [`${UI}/src/drafts.ts`], e2e("library")),
    built("LIB-6", "Light, dark and phone layouts that pass accessibility checks", [`${UI}/src/styles.css`], e2e("library", "live")),
    built("SHARE-1", "A link that carries the code, free and without a server", [`${CONFIG}/src/share-link.ts`, `${WEB}/src/pages/Shared.tsx`], [`${CONFIG}/test/share-link.test.ts`, ...e2e("live")]),
    built("SHARE-2", "A picture of a snippet", [`${UI}/src/picture.ts`], e2e("library")),
    built("MOVE-1", "Import from KuraCode, VS Code, Markdown and code files; export as JSON or Markdown", [`${UI}/src/transfer.ts`], [`${UI}/test/transfer.test.ts`, ...e2e("library")]),
    built("MOVE-2", "Libraries of older versions move over complete", [`${UI}/src/engine/records.ts`, `${EXT}/src/shared/store.ts`, `${WEB}/src/host/idb.ts`], [`${UI}/test/engine.test.ts`, `${EXT}/test/store.test.ts`, `${WEB}/test/old-library.test.ts`, ...e2e("upgrade", "live")]),
    built("PRIV-1", "All of the above offline and without an account", [ENGINE, `${WEB}/src/sw.js`], [`${UI}/test/engine.test.ts`, ...e2e("library")]),
    built("PRIV-2", "Anything that looks like a credential stays on the device", [`${CONFIG}/src/secret-scanner.ts`, ENGINE], [`${UI}/test/engine.test.ts`, LIVE_TESTS, ...e2e("library")]),
    built("FOX-1", "All of it in Firefox too, with Firefox's own question before anything is uploaded", [`${EXT}/manifest.firefox.json`, `${EXT}/src/shared/session.ts`], [`${EXT}/e2e/firefox.mjs`]),
    built("PRIV-3", "Only the browser permissions listed in docs/PERMISSIONS.md", ["manifest.json", "manifest.edge.json", "manifest.firefox.json"].map((f) => `${EXT}/${f}`), ["scripts/release-check.ts", `${EXT}/test/manifest-side-panel.test.ts`]),
  ],
  "Live (Pro)": [
    built("AUTH-1", "Sign in with GitHub or Google in the web app", [`${WEB}/src/host/auth.ts`, `${WEB}/src/pages/Callback.tsx`], e2e("live"), "Tests use a stand-in for Supabase. The real providers need a person."),
    built("AUTH-2", "The extension signs in with a code approved in the web app", [`${API}/src/device-auth.ts`, `${EXT}/src/shared/session.ts`, `${WEB}/src/pages/Device.tsx`], [API_TESTS, `${EXT}/test/session.test.ts`, ...e2e("live")]),
    built("AUTH-3", "Sessions renew themselves; a stolen old one ends the session", [`${API}/src/device-auth.ts`], [API_TESTS, `${EXT}/test/session.test.ts`]),
    built("AUTH-4", "See signed-in extensions, sign them out, erase the account", [`${API}/src/account.ts`, `${UI}/src/dialogs.tsx`], [API_TESTS, ...e2e("live")]),
    built("AUTH-5", "Signing out keeps a copy or nothing, and never loses what wasn't uploaded", [ENGINE], [LIVE_TESTS, ...e2e("live")]),
    built("SYNC-1", "Changes reach other devices within a second or two", [ENGINE, `${CONFIG}/src/realtime.ts`, `${API}/src/realtime.ts`], [LIVE_TESTS, `${CONFIG}/test/realtime.test.ts`, ...e2e("live")]),
    built("SYNC-2", "Offline changes go up later", [ENGINE, `${CONFIG}/src/sync-protocol.ts`], [LIVE_TESTS, `${CONFIG}/test/sync-protocol.test.ts`, ...e2e("live")]),
    built("SYNC-3", "Two edits to one snippet: the newer wins, the other is kept as a copy", [ENGINE, `${API}/src/sync.ts`], [LIVE_TESTS, API_TESTS]),
    built("SYNC-4", "Permanent deletes reach every device and stay deleted", [`${API}/src/sync.ts`], [API_TESTS, LIVE_TESTS]),
    built("SHARE-3", "Short links that expire and can be switched off", [`${API}/src/shares.ts`], [API_TESTS, ...e2e("live")]),
    built("TEAM-1", "Invite links, roles, leaving, removal", [`${API}/src/workspaces.ts`, `${UI}/src/dialogs.tsx`], [TEAM_TESTS, LIVE_TESTS, ...e2e("live")]),
    built("TEAM-2", "Nobody reads or changes what isn't shared with them", [`${API}/src/sync.ts`, `${API}/src/workspaces.ts`], [API_TESTS, TEAM_TESTS]),
    built("PLAN-1", "Pro free for everyone signed in, or paid with a trial, by one setting", [`${API}/src/entitlements.ts`, `${CONFIG}/src/plans.ts`], [API_TESTS, TEAM_TESTS]),
  ],
  "Running it": [
    built("OPS-1", "Database migrations run in the production build, each one completely or not at all", [`${API}/src/migrate.ts`], [API_TESTS, `${API}/test/production-migration.sh`]),
    built("OPS-2", "Rate limits, shared through Upstash or per instance without it", [`${API}/src/ratelimit.ts`], [`${CONFIG}/test/upstash.test.ts`, "packages/adapters/test/adapters.test.ts"]),
    built("OPS-3", "Health, readiness and schema version for monitoring", [`${API}/src/server.ts`], [API_TESTS]),
    built("OPS-4", "Error reports without personal data (Sentry, API only)", [`${API}/src/sentry.ts`], ["packages/adapters/test/adapters.test.ts"]),
    built("OPS-5", "Release archives for Chrome, Edge and Firefox with checksums", ["scripts/package.mjs"], ["scripts/verify-release-contents.ts"]),
  ],
  "Not there": [
    absent("NOT_BUILT", "PLAN-2", "Payments", "No price or provider has been chosen. PRO_UPGRADE_URL takes a checkout link."),
    absent("NOT_BUILT", "AUTH-6", "Sign in with email, passkeys, GitLab or Microsoft"),
    absent("NOT_BUILT", "TEAM-3", "Showing who is looking at a workspace right now"),
    absent("NOT_BUILT", "LIB-7", "Earlier versions of a snippet"),
    absent("NOT_BUILT", "LIB-8", "Saved searches"),
    absent("REMOVED", "GRP-1", "Groups", "They became tags in 0.10."),
    absent("REMOVED", "CODE-1", "Quick-share codes", "SHARE-1 and SHARE-3 took their place. The codes never had a server behind them."),
    absent("REMOVED", "CLIP-1", "Clipboard history", "Removed in 0.3: KuraCode only keeps what is saved on purpose."),
  ],
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const features = Object.values(SECTIONS).flat();
const problems: string[] = [];
const ids = new Set<string>();
for (const f of features) {
  if (ids.has(f.id)) problems.push(`${f.id} is listed twice`);
  ids.add(f.id);
  for (const file of [...f.source, ...f.tests]) if (!fs.existsSync(path.join(root, file))) problems.push(`${f.id}: ${file} doesn't exist`);
}

const count = (status: Status) => features.filter((f) => f.status === status).length;
const code = (files: string[]) => files.map((f) => `\`${f.replace("packages/", "")}\``).join("<br>") || "none";
const markdown = [
  "# Features",
  "",
  "Generated by `pnpm features:build` from `scripts/build-features-registry.ts`. Edit that file, not this one.",
  "Paths are below `packages/` unless they start with `scripts/`.",
  "",
  `${count("TESTED")} features with automated tests, ${count("UNTESTED")} without, ${count("NOT_BUILT")} not built, ${count("REMOVED")} removed.`,
  ...Object.entries(SECTIONS).flatMap(([title, list]) => [
    "",
    `## ${title}`,
    "",
    "| ID | What | Status | Where | Proof |",
    "| :--- | :--- | :--- | :--- | :--- |",
    ...list.map((f) => `| ${f.id} | ${f.name}${f.note ? `. ${f.note}` : ""} | ${f.status} | ${code(f.source)} | ${code(f.tests)} |`),
  ]),
  "",
].join("\n");

const outputs = { "docs/agent/features.json": `${JSON.stringify(features, null, 2)}\n`, "docs/agent/FEATURES.md": markdown };
for (const [file, content] of Object.entries(outputs)) {
  const target = path.join(root, file);
  if (!process.argv.includes("--check")) fs.writeFileSync(target, content);
  else if (fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n") !== content) problems.push(`${file} is out of date: run pnpm features:build`);
}
if (problems.length) {
  console.error(problems.map((p) => `✘ ${p}`).join("\n"));
  process.exit(1);
}
console.info(`✔ ${features.length} features, every file they name exists`);
