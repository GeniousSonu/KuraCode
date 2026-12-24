import { describe, expect, it } from "vitest";
import { LANGUAGES, highlight, highlightLines, languageName, normalizeLanguage, type TokenKind } from "../src/highlight.ts";

const kindOf = (code: string, lang: string, text: string): TokenKind | undefined =>
  highlight(code, lang).find((t) => t.text.trim() === text)?.kind;

describe("highlight", () => {
  it("never changes the code, in any language, for any input", () => {
    const nasty = [
      "", "\n\n", "'unclosed", '"unclosed\nnext', "`tpl ${a", "/* open", "<!-- open", "'''open", '"""open', "#", "$", "\\", "a\r\nb\tc",
      "日本語 🚀 'é'", "<a href=\"x\">it's</a>", "x = 'a' # b\n--c /*d*/ // e", "}{][)(;;::==<<>>", "[[a]]\n[b]\nc: d\n- e: f", "```js\nlet a\n```\n# h",
    ];
    for (const lang of [...LANGUAGES, "unknown-language"]) {
      for (const code of [...nasty, nasty.join("\n")]) {
        expect(highlight(code, lang).map((t) => t.text).join(""), `${lang}: ${JSON.stringify(code)}`).toBe(code);
        expect(highlightLines(code, lang).map((l) => l.map((t) => t.text).join("")).join("\n")).toBe(code);
      }
    }
  });

  it("recognises what each language is made of", () => {
    expect(kindOf("const a = fetchAll(1); // go", "ts", "const")).toBe("keyword");
    expect(kindOf("const a = fetchAll(1); // go", "ts", "fetchAll")).toBe("fn");
    expect(kindOf("const a = fetchAll(1); // go", "ts", "// go")).toBe("comment");
    expect(kindOf("const u = 'http://x.dev';", "js", "'http://x.dev'")).toBe("string");
    expect(kindOf("def run():\n  return f'{a}'", "python", "f'{a}'")).toBe("string");
    expect(kindOf("select id from t -- all", "sql", "select")).toBe("keyword");
    expect(kindOf("echo $HOME # hi", "sh", "$HOME")).toBe("prop");
    expect(kindOf("a:hover { color: red; }", "css", "color")).toBe("prop");
    expect(kindOf("a:hover { color: red; }", "css", ":hover")).toBe("keyword");
    expect(kindOf('{"name": "x", "n": 1}', "json", '"name"')).toBe("prop");
    expect(kindOf("services:\n  web: 1", "yml", "services")).toBe("prop");
    expect(kindOf('<a href="/x">it\'s</a>', "html", '"/x"')).toBe("string");
    expect(kindOf("FROM node:22 AS build", "docker", "FROM")).toBe("keyword");
    expect(kindOf("fn f<'a>(x: &'a str) { println!(\"hi\") }", "rust", "println!")).toBe("fn");
    // An apostrophe in markup or a Rust lifetime must not swallow the rest of the line as a string.
    expect(kindOf("<p>it's fine</p>", "html", "</p>")).toBe("keyword");
  });

  it("stays fast on hostile and very large input", () => {
    const units = ['"\\', "/*", "a:", "<a ", "- ", " ", "'", "{ ", "; ", "`", "[", "<", "#", "a", "\t", "$", '="'];
    const slow: string[] = [];
    for (const lang of LANGUAGES) {
      for (const unit of units) {
        const start = performance.now();
        highlight(unit.repeat(Math.floor(48_000 / unit.length)), lang);
        if (performance.now() - start > 400) slow.push(`${lang} ${JSON.stringify(unit)}`);
      }
    }
    expect(slow).toEqual([]);
    expect(highlight("x".repeat(200_000), "ts")).toHaveLength(1);
  }, 30_000);

  it("names languages the way people write them", () => {
    expect([normalizeLanguage("TSX"), normalizeLanguage(" Shell "), normalizeLanguage(undefined)]).toEqual(["typescript", "bash", "plaintext"]);
    expect([languageName("js"), languageName("c#"), languageName("text"), languageName("elixir")]).toEqual(["JavaScript", "C#", "Text", "Elixir"]);
  });
});
