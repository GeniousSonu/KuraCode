import { describe, expect, it } from "vitest";
import { hasFilter, inView, mark, matches, parseQuery, previewLine, sortSnippets, toggleFilter } from "../src/search.ts";
import type { Snippet } from "../src/types.ts";

export const snippet = (over: Partial<Snippet> = {}): Snippet => ({
  id: "s", workspaceId: "w", title: "Debounce", code: "// waits\nexport function debounce() {}", language: "typescript", tags: ["ui", "Async"], note: "for the search box", pinned: false, domain: "developer.mozilla.org",
  sourceUrl: "https://developer.mozilla.org/x", pageTitle: "", heading: "", licenseHint: "", origin: "paste", createdAt: 1, updatedAt: 1, deletedAt: null, localOnly: null, ...over,
});

describe("search", () => {
  it("needs every word, in any field, in any order", () => {
    const s = snippet();
    for (const q of ["", "debounce", "SEARCH debounce", "tag:ui", "tag:async lang:ts", "from:mozilla", '"export function"', "#ui"]) expect(matches(s, parseQuery(q)), q).toBe(true);
    for (const q of ["debounce nope", "tag:u", "lang:js", "from:github", '"function export"']) expect(matches(s, parseQuery(q)), q).toBe(false);
  });

  it("filters toggle as text a person could have typed", () => {
    const one = toggleFilter("retry", "tag", "my tag");
    expect(one).toBe('retry tag:"my tag"');
    expect(hasFilter(one, "tag", "my tag")).toBe(true);
    expect(toggleFilter(one, "tag", "my tag")).toBe("retry");
    expect(hasFilter("lang:ts", "lang", "typescript")).toBe(true);
  });

  it("keeps trash apart from every other view, and pins first in every order", () => {
    const [a, b, gone] = [snippet({ id: "a", updatedAt: 5, title: "b2" }), snippet({ id: "b", updatedAt: 1, title: "b10", pinned: true, tags: [] }), snippet({ id: "c", deletedAt: 9 })];
    expect([a, b, gone].filter((s) => inView(s, "all")).map((s) => s.id)).toEqual(["a", "b"]);
    expect([a, b, gone].filter((s) => inView(s, "untagged")).map((s) => s.id)).toEqual(["b"]);
    expect([a, b, gone].filter((s) => inView(s, "trash")).map((s) => s.id)).toEqual(["c"]);
    for (const sort of ["recent", "oldest", "title"] as const) expect(sortSnippets([a, b], sort, "all")[0].id).toBe("b");
    expect(sortSnippets([snippet({ id: "10", title: "a10" }), snippet({ id: "2", title: "a2" })], "title", "all").map((s) => s.id)).toEqual(["2", "10"]);
  });

  it("shows the line that matters", () => {
    expect(previewLine(snippet(), [])).toBe("export function debounce() {}");
    expect(previewLine(snippet(), ["waits"])).toBe("// waits");
    expect(previewLine(snippet({ code: "{\n}\n" }), [])).toBe("{");
    expect(previewLine(snippet({ code: "" }), [])).toBe("");
  });

  it("marks matches without treating the search as a pattern", () => {
    expect(mark("a.b (c)", ["(c)", "."])).toEqual([{ text: "a", hit: false }, { text: ".", hit: true }, { text: "b ", hit: false }, { text: "(c)", hit: true }]);
  });
});
