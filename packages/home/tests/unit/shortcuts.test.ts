import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SHORTCUTS } from "../../src/data/shortcuts.ts";

const EXT = new URL("../../../extension/", import.meta.url).pathname;
const library = readFileSync(join(EXT, "src/shared/library.ts"), "utf8");

// The key the library's keydown handler compares against, for each label we show.
const EVENT_KEY: Record<string, string> = {
  "/": '"/"', "↑ ↓": '"ArrowDown"', Enter: '"Enter"', C: '"c"', P: '"p"', Delete: '"Delete"', Esc: '"Escape"', "Ctrl+,": '","',
};

describe("keyboard shortcuts", () => {
  it("matches the capture shortcut every manifest suggests", () => {
    const capture = SHORTCUTS.filter((s) => s.where === "page");
    expect(capture).toHaveLength(1);
    for (const file of ["manifest.json", "manifest.edge.json", "manifest.firefox.json"]) {
      const key = JSON.parse(readFileSync(join(EXT, file), "utf8")).commands["capture-selection"].suggested_key;
      expect(capture[0].win, file).toBe(key.default);
      expect(capture[0].mac, file).toBe(key.mac.replace("Command", "Cmd"));
    }
  });

  it("only lists library keys the extension actually handles", () => {
    for (const s of SHORTCUTS.filter((s) => s.where === "library")) {
      expect(EVENT_KEY[s.win], s.win).toBeDefined();
      expect(library, `${s.action} (${s.win})`).toContain(`e.key === ${EVENT_KEY[s.win]}`);
    }
  });
});
