import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SHORTCUTS } from "../../src/data/shortcuts.ts";

const EXT = new URL("../../../extension/", import.meta.url).pathname;
const UI = new URL("../../../ui/src/", import.meta.url).pathname;
const app = readFileSync(join(UI, "App.tsx"), "utf8");
const dialogs = readFileSync(join(UI, "dialogs.tsx"), "utf8");

// A substring that appears in App.tsx's key handler for each display label.
const APP_KEY: Record<string, string> = {
  "/": '"/"',
  "↑ ↓": 'ArrowDown',
  Enter: 'Enter:',
  C: '\n      c:',
  P: '\n      p:',
  Delete: 'Delete:',
  Esc: '"Escape"',
  "Ctrl+,": 'e.key === ","',
};

/** Parse the KEYS array from dialogs.tsx without executing it. Returns flat [win, action] pairs. */
function parseDialogsKeys(): Array<{ action: string; win: string; mac: string }> {
  // Extract the KEYS block: Array<[string, Array<[string, string]>]>
  const match = dialogs.match(/const KEYS[^=]+=\s*\[([\s\S]*?)\];/);
  if (!match) throw new Error("KEYS table not found in dialogs.tsx");
  const block = match[1];
  // Find each inner pair: ["<key>", "<action>"]
  const pairRe = /\[([^[\]]*?),\s*"([^"]+)"\]/g;
  const results: Array<{ action: string; win: string; mac: string }> = [];
  // Also handle `isMac ? "A" : "B"` expressions — take both
  const macRe = /\[isMac\s*\?\s*"([^"]+)"\s*:\s*"([^"]+)",\s*"([^"]+)"\]/g;
  let m: RegExpExecArray | null;
  while ((m = macRe.exec(block)) !== null) {
    const [, mac, win, action] = m;
    // Normalise display keys: "⌃ ⇧ K" → "Ctrl+Shift+K", "⌘ ⇧ S" → "Cmd+Shift+S"
    const normMac = mac.replace(/⌘/g, "Cmd").replace(/⌃/g, "Ctrl").replace(/⇧/g, "Shift").replace(/\s+/g, "+").replace(/\++/g, "+");
    // Win key: "Alt Shift K" → "Alt+Shift+K"
    const normWin = win.replace(/\s+/g, "+");
    results.push({ action, win: normWin, mac: normMac });
  }
  while ((m = pairRe.exec(block)) !== null) {
    const [, key, action] = m;
    if (key.includes("isMac")) continue; // already handled
    const k = key.replace(/["`]/g, "").trim();
    // skip template expressions like ${MOD} K
    if (k.includes("$")) continue;
    results.push({ action, win: k, mac: k });
  }
  return results;
}

describe("keyboard shortcuts", () => {
  it("matches the capture shortcut every manifest suggests", () => {
    const capture = SHORTCUTS.find((s) => s.action === "Save the selected code");
    expect(capture).toBeDefined();
    for (const file of ["manifest.json", "manifest.edge.json", "manifest.firefox.json"]) {
      const key = JSON.parse(readFileSync(join(EXT, file), "utf8")).commands["capture-selection"].suggested_key;
      expect(capture!.win, file).toBe(key.default);
      expect(capture!.mac, file).toBe(key.mac.replace("Command", "Cmd"));
    }
  });

  it("includes Open KuraCode matching the manifest _execute_action key", () => {
    const open = SHORTCUTS.find((s) => s.action === "Open KuraCode");
    expect(open).toBeDefined();
    for (const file of ["manifest.json", "manifest.edge.json", "manifest.firefox.json"]) {
      const manifest = JSON.parse(readFileSync(join(EXT, file), "utf8"));
      const key = manifest.commands?.["_execute_action"]?.suggested_key;
      if (!key) continue; // some manifests may not list it
      expect(open!.win, file).toBe(key.default);
      expect(open!.mac, file).toBe(key.mac.replace("MacCtrl", "Ctrl").replace("Command", "Cmd"));
    }
  });

  it("includes Open KuraCode matching the KEYS table in dialogs.tsx", () => {
    const keysEntries = parseDialogsKeys();
    const dialogOpen = keysEntries.find((e) => e.action === "Open KuraCode");
    expect(dialogOpen).toBeDefined();
    const shortcutOpen = SHORTCUTS.find((s) => s.action === "Open KuraCode");
    expect(shortcutOpen).toBeDefined();
    expect(shortcutOpen!.win).toBe(dialogOpen!.win);
    expect(shortcutOpen!.mac).toBe(dialogOpen!.mac);
  });

  it("only lists library keys the UI actually handles", () => {
    for (const s of SHORTCUTS.filter((s) => s.where === "library")) {
      expect(APP_KEY[s.win], s.win).toBeDefined();
      expect(app, `${s.action} (${s.win})`).toContain(APP_KEY[s.win]);
    }
  });
});
