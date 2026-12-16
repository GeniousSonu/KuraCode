import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (f: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", f), "utf8"));

describe("side panel manifest", () => {
  // Chrome only registers an extension's side panel when it holds the sidePanel permission;
  // without it the side_panel key is ignored silently and chrome.sidePanel is undefined.
  it.each(["manifest.json", "manifest.edge.json"])("%s requests sidePanel for its side_panel page", (file) => {
    const m = read(file);
    expect(m.side_panel?.default_path).toBe("sidepanel.html");
    expect(m.permissions).toContain("sidePanel");
  });

  it("leaves the side panel out of Firefox, which has no sidePanel API", () => {
    const m = read("manifest.firefox.json");
    expect(m.side_panel).toBeUndefined();
    expect(m.permissions).not.toContain("sidePanel");
  });
});
