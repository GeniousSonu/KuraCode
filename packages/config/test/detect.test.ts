import { describe, expect, it } from "vitest";
import { detectLanguage } from "../src/detect.ts";
import { CLUES } from "../src/detect-clues.ts";
import { LANGUAGES, languageName, normalizeLanguage } from "../src/highlight.ts";
import corpus from "./detect-corpus.json";

const guess = (code: string) => normalizeLanguage(detectLanguage(null, code, "plaintext"));

/** Just what detectLanguage looks at, outermost first. */
const page = (...tags: Array<[tag: string, attributes: Record<string, string>]>): Element =>
  tags.reduce<any>((parentElement, [tag, attributes]) => ({ tagName: tag.toUpperCase(), parentElement, getAttribute: (name: string) => attributes[name] ?? null }), null);

describe("what the page says", () => {
  it.each<[string, Element, string]>([
    ["GitHub README", page(["div", { class: "highlight highlight-source-shell notranslate position-relative" }], ["pre", {}]), "bash"],
    ["GitHub TSX", page(["div", { class: "highlight highlight-source-tsx" }], ["pre", {}]), "typescript"],
    ["MDN", page(["pre", { class: "brush: js notranslate" }], ["code", {}]), "javascript"],
    ["Stack Overflow", page(["pre", { class: "lang-py s-code-block" }], ["code", { class: "hljs language-python" }]), "python"],
    ["Sphinx", page(["div", { class: "highlight-python3 notranslate" }], ["div", { class: "highlight" }], ["pre", {}]), "python"],
    ["Hugo", page(["div", { class: "highlight" }], ["pre", { class: "chroma" }], ["code", { class: "language-go", "data-lang": "go" }]), "go"],
    ["Docusaurus", page(["div", { class: "language-yml codeBlockContainer_Ckt0" }], ["pre", { class: "prism-code" }], ["code", { class: "codeBlockLines_e6Vv" }]), "yaml"],
    ["GitLab", page(["pre", { class: "code highlight js-syntax-highlight language-ruby", lang: "ruby" }], ["code", {}]), "ruby"],
    ["dev.to", page(["div", { class: "highlight js-code-highlight" }], ["pre", { class: "highlight rust" }], ["code", {}]), "rust"],
    ["ChatGPT", page(["pre", { class: "overflow-visible!" }], ["code", { class: "whitespace-pre! language-csharp" }]), "csharp"],
    ["Shiki", page(["pre", { class: "shiki github-dark", "data-language": "ts" }], ["code", {}]), "typescript"],
  ])("%s", (_site, element, language) => expect(detectLanguage(element, "anything at all")).toBe(language));

  it("isn't fooled by class names that only contain a language", () => {
    expect(detectLanguage(page(["div", { class: "js-clipboard go-to-top text-sm" }], ["pre", { class: "js-code" }]), "SELECT id FROM users WHERE active;")).toBe("sql");
    expect(detectLanguage(page(["html", { lang: "sh" }], ["p", {}]), "just some words about it")).toBe("text");
  });
});

describe("what the code says", () => {
  it(`names ${corpus.length} real snippets and sentences`, () => {
    const wrong = corpus.filter((c) => guess(c.code) !== c.lang).map((c) => `${c.lang} → ${guess(c.code)}: ${c.code.slice(0, 60).replace(/\n/g, "⏎")}`);
    expect(1 - wrong.length / corpus.length, wrong.join("\n")).toBeGreaterThanOrEqual(0.98);
  });

  it("knows the ones people reported", () => {
    expect(guess("export function debounce(fn, ms) {\n  let t;\n  return (...a) => { clearTimeout(t); };\n}")).toBe("javascript");
    expect([guess("SELECT 1;"), guess("npm install"), guess("git status")]).toEqual(["sql", "bash", "bash"]);
    expect([guess("Feature"), guess("Use typescript here"), guess("Select a plan from the list, then press Save.")]).toEqual(["plaintext", "plaintext", "plaintext"]);
  });

  it("tells look-alikes apart", () => {
    expect(guess("try {\n  run();\n} catch (e) {\n  console.error(e);\n}")).toBe("javascript");
    expect(guess('const $el = $(".item");\n$el.addClass("on");')).toBe("javascript");
    expect(guess("<?php\necho $this->name;")).toBe("php");
  });

  it("only knows languages the picker has", () => {
    for (const id of Object.keys(CLUES)) expect(LANGUAGES, languageName(id)).toContain(id);
  });

  it("stays quick on text made to be slow", () => {
    const hostile = [" ".repeat(20_000), "a".repeat(20_000), "<".repeat(20_000), "(".repeat(20_000), "a ".repeat(10_000), "{ ".repeat(10_000), "[a](".repeat(5_000), "\"'`".repeat(6_600), "function (".repeat(2_000), "for a in ".repeat(2_200), "- ".repeat(10_000), "x = y if ".repeat(2_200), "\n ".repeat(10_000), "a:\n".repeat(6_600), "$a[".repeat(6_600), "# ".repeat(10_000), "&a, ".repeat(5_000), "<a b=\"".repeat(3_300)];
    for (const text of hostile) {
      const start = performance.now();
      detectLanguage(null, text);
      expect(performance.now() - start, JSON.stringify(text.slice(0, 12))).toBeLessThan(400);
    }
  });
});
