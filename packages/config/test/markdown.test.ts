import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { idOf, renderMarkdown } from "../src/markdown.ts";

describe("the repository's documents as pages", () => {
  it("renders what the documents use", () => {
    expect(renderMarkdown("# A `b` *c*\n\nOne\ntwo **three**.\n\n- x\n  y\n- [z](/docs)\n\n1. a\n2. b\n\n| h | i |\n| :-- | :--: |\n| j | |\n")).toBe(
      [
        '<h1 id="a-b-c">A <code>b</code> <em>c</em></h1>',
        "<p>One two <strong>three</strong>.</p>",
        '<ul><li>x y</li><li><a href="/docs">z</a></li></ul>',
        "<ol><li>a</li><li>b</li></ol>",
        '<div class="doc-table" tabindex="0" role="region" aria-label="Table"><table><thead><tr><th scope="col">h</th><th scope="col">i</th></tr></thead><tbody><tr><th scope="row">j</th><td></td></tr></tbody></table></div>',
      ].join("\n")
    );
    expect(renderMarkdown("## [0.9.1] - 2026\n\n```js\nif (a < b) x()\n```")).toMatch(/^<h2 id="0-9-1-2026">0\.9\.1 - 2026<\/h2>\n<pre class="doc-code"><code class="language-js"><span class="t-keyword">if<\/span> \(a &lt; b\)|^<h2 id="0-9-1-2026">0\.9\.1 - 2026<\/h2>\n<pre/);
  });

  it("keeps angle brackets and code as text", () => {
    expect(renderMarkdown("a <script>alert(1)</script> & `<b>**x**`")).toBe("<p>a &lt;script&gt;alert(1)&lt;/script&gt; &amp; <code>&lt;b&gt;**x**</code></p>");
  });

  it("links within the site stay there, others open beside it", () => {
    expect(renderMarkdown("[a](https://app.genioussonu.me/docs) [b](https://example.com)")).toBe('<p><a href="/docs">a</a> <a href="https://example.com" target="_blank" rel="noopener">b</a></p>');
  });

  it.each(["docs/WHATS_NEW.md", "PRIVACY.md", "TERMS.md", "SECURITY.md", "SUPPORT.md", "docs/USER_GUIDE.md", "docs/PRICING.md", "docs/PERMISSIONS.md", "packages/web/content/demo.md"])("%s uses nothing it can't render", (file) => {
    const text = readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
    const html = renderMarkdown(text);
    const words = html.replace(/<pre[\s\S]*?<\/pre>/g, "").replace(/<code>.*?<\/code>/g, "").replace(/<[^>]+>/g, " ");
    expect(words.match(/\*\*|\]\(|^#+ |^\s*[-|] /gm) ?? []).toEqual([]);
    // Links inside the documents lead somewhere.
    const pages = new Set(["/", "/docs", "/pricing", "/download", "/changelog", "/privacy", "/terms", "/security", "/permissions", "/support", "/demo"]);
    const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      if (href.startsWith("/")) expect(pages, `${file} links to ${href}`).toContain(href.split("#")[0]);
      else if (href.startsWith("#")) expect(ids, `${file} links to ${href}`).toContain(href.slice(1));
      else expect(href).toMatch(/^(https:\/\/|mailto:)/);
    }
    expect(text, "plain punctuation").not.toMatch(/—/);
    expect(idOf("Free and Pro")).toBe("free-and-pro");
  });
});
