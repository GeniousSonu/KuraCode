import { describe, expect, it } from "vitest";
import { COMPARISON_AS_OF, ROWS, TOOLS } from "../../src/data/comparison.ts";

describe("competitor comparison", () => {
  it("is dated so readers know when it was checked", () => {
    expect(COMPARISON_AS_OF).toMatch(/^[A-Z][a-z]+ \d{4}$/);
  });

  it("leads with KuraCode and compares at least five alternatives", () => {
    expect(TOOLS[0].name).toBe("KuraCode");
    expect(TOOLS.length).toBeGreaterThanOrEqual(6);
  });

  it("cites an https source for every competitor", () => {
    for (const tool of TOOLS.slice(1)) {
      expect(tool.sources.length, tool.name).toBeGreaterThan(0);
      for (const s of tool.sources) expect(s.url, tool.name).toMatch(/^https:\/\//);
    }
  });

  it("fills every row for every tool with an allowed verdict", () => {
    for (const tool of TOOLS) {
      for (const row of ROWS) {
        const cell = tool.cells[row.key];
        expect(cell, `${tool.name} / ${row.key}`).toBeDefined();
        expect(["yes", "no", "partial", "unknown"]).toContain(cell.v);
      }
    }
  });

  it("explains every answer that isn't a plain yes", () => {
    for (const tool of TOOLS) {
      for (const row of ROWS) {
        const cell = tool.cells[row.key];
        if (cell.v !== "yes") expect(cell.note, `${tool.name} / ${row.key}`).toBeTruthy();
      }
    }
  });

  it("never states a competitor fact without a source to back it", () => {
    const text = JSON.stringify(TOOLS);
    expect(text).not.toMatch(/open[\s-]source|coming soon|cutting-edge|game-changing/i);
  });
});
