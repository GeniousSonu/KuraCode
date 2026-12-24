import { describe, expect, it } from "vitest";
import { MAX_CODE, parseImport, toJson, toMarkdown, toMarkdownFile, withSource, withoutDuplicates } from "../src/transfer.ts";
import { snippet } from "./search.test.ts";

describe("import and export", () => {
  it("a JSON export comes back complete", () => {
    const s = snippet({ code: "const a = `x`;\n\t// é 日本\n", note: "why", heading: "Example", pinned: true, pageTitle: "MDN", createdAt: 1_700_000_000_000 });
    const [back] = parseImport(toJson([s], "Personal"), "export.json");
    const { id: _i, workspaceId: _w, updatedAt: _u, deletedAt: _d, localOnly: _l, licenseHint: _h, ...kept } = s;
    expect(back).toEqual(kept);
  });

  it("reads files from older versions", () => {
    const web = JSON.stringify({ workspace: "Personal Space", snippets: [{ id: "1", title: "T", code: "x", language: "ts", tags: ["a"], domain: "d.dev", createdAt: 1_700_000_000_000 }] });
    expect(parseImport(web)[0]).toMatchObject({ title: "T", language: "typescript", tags: ["a"], domain: "d.dev" });
    const extension = JSON.stringify([{ code: "y", title: "E", language: "text", tags: [], collection: "Work", context: { domain: "e.dev", sourceUrl: "https://e.dev/p", pageTitle: "P", heading: "H" }, createdAt: 5 }, { code: "gone", deletedAt: 7 }]);
    expect(parseImport(extension)).toEqual([expect.objectContaining({ language: "plaintext", tags: ["Work"], domain: "e.dev", sourceUrl: "https://e.dev/p", heading: "H" })]);
  });

  it("reads VS Code snippets, Markdown and plain files", () => {
    expect(parseImport(JSON.stringify({ Log: { prefix: "log", scope: "javascript", description: "Print", body: ["console.log('${1:value}');", "$0"] } }), "js.json")[0]).toMatchObject({ title: "Log", note: "Print", language: "javascript", code: "console.log('value');\n" });
    const md = "# Tools\n\n```sql\nselect 1;\n```\n\ntext\n\n## Nested\n~~~~md\n```js\na\n```\n~~~~\n\n```\n\n```\n";
    expect(parseImport(md, "notes.md").map((d) => [d.title, d.language, d.code])).toEqual([["Tools", "sql", "select 1;"], ["Nested", "markdown", "```js\na\n```"]]);
    expect(parseImport("def a(): pass\n", "tool.py")).toEqual([expect.objectContaining({ title: "tool.py", language: "python", code: "def a(): pass" })]);
    expect(parseImport("{ not: json }", "x.js")).toHaveLength(1);
  });

  it("drops what can't or shouldn't be kept", () => {
    expect(parseImport("   ")).toEqual([]);
    expect(parseImport(JSON.stringify([{ code: "x".repeat(MAX_CODE + 1) }, { title: "no code" }, null, 5]))).toEqual([]);
    expect(parseImport(JSON.stringify([{ code: "x", sourceUrl: "javascript:alert(1)" }]))[0].sourceUrl).toBe("");
    const { fresh, duplicates } = withoutDuplicates([{ code: "a" }, { code: "a  \r\n" }, { code: "b" }], [snippet({ code: "b" }), snippet({ code: "a", deletedAt: 1 })]);
    expect([fresh.length, duplicates]).toEqual([1, 2]);
  });

  it("writes Markdown that survives backticks, and sources in the language's own comments", () => {
    const tricky = snippet({ code: "a ``` b", language: "markdown" });
    expect(toMarkdown(tricky).startsWith("````markdown\n")).toBe(true);
    expect(parseImport(toMarkdownFile([tricky], "N"), "n.md")[0].code).toBe("a ``` b");
    expect(withSource(snippet({ language: "python", code: "x" }))).toBe("# Source: https://developer.mozilla.org/x\nx");
    expect(withSource(snippet({ language: "json", code: "{}" }))).toBe("{}");
  });
});
