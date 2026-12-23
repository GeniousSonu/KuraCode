import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BRAND_ASSETS, BRAND_COLORS, BRAND_ZIP } from "../../src/data/brand.ts";

const ROOT = new URL("../../../../", import.meta.url).pathname;
const files = BRAND_ASSETS.flatMap((a) => a.files);

describe("brand asset library", () => {
  it("points every download at a file that exists in the repo", () => {
    const missing = files.filter((f) => !existsSync(join(ROOT, f.src))).map((f) => f.src);
    expect(missing).toEqual([]);
  });

  it("states the real pixel size of every PNG", () => {
    for (const f of files.filter((f) => f.format === "PNG")) {
      const png = readFileSync(join(ROOT, f.src));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], f.src).toEqual([f.width, f.height]);
    }
  });

  it("serves real SVG markup for every SVG", () => {
    for (const f of files.filter((f) => f.format === "SVG")) {
      expect(readFileSync(join(ROOT, f.src), "utf8").trimStart(), f.src).toMatch(/^(<\?xml[^>]*>\s*)?<svg[\s>]/);
    }
  });

  it("offers every logo as both a vector and a PNG", () => {
    for (const logo of BRAND_ASSETS.filter((a) => a.group === "Logo")) {
      const formats = logo.files.map((f) => f.format);
      expect(formats, logo.title).toContain("SVG");
      expect(formats, logo.title).toContain("PNG");
    }
  });

  it("gives each file its own download URL under /brand/ with a matching extension", () => {
    const hrefs = files.map((f) => f.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const f of files) expect(f.href).toMatch(new RegExp(`^/brand/[a-z0-9-]+\\.${f.format.toLowerCase()}$`));
    expect(BRAND_ZIP.href).toBe("/brand/kuracode-brand-assets.zip");
  });

  it("lists brand colors as valid hex values", () => {
    expect(BRAND_COLORS.length).toBeGreaterThan(3);
    for (const c of BRAND_COLORS) expect(c.hex).toMatch(/^#[0-9A-F]{6}$/);
  });
});
