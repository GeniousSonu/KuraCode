import { LANGUAGES, normalizeLanguage } from "./highlight.ts";

const KNOWN = new Set(LANGUAGES);
const known = (name: string | null | undefined): string | undefined => (name && KNOWN.has(normalizeLanguage(name)) ? normalizeLanguage(name) : undefined);

/**
 * What the page says about a code block, on it or on one of the wrappers around it. This is all
 * the content script needs: it runs on every page, so the rest of detection stays out of it.
 */
export function languageFromPage(element: Element | null): string | undefined {
  let el = element;
  for (let depth = 0; el && depth < 5; depth++, el = el.parentElement) {
    const names = el.getAttribute("class") ?? "";
    const said = ["data-lang", "data-language", "data-code-language", "data-enlighter-language"].map((a) => known(el!.getAttribute(a))).find(Boolean) ?? known(/brush:\s*([\w+#-]+)/i.exec(names)?.[1]);
    if (said) return said;
    for (const [, name] of names.matchAll(/(?:^|\s)(?:language|lang|highlight-source|highlight-text|highlight|source|code|sourceCode)-([\w+#-]+)/gi)) {
      const found = known(name) ?? known(name.split("-")[0]);
      if (found) return found;
    }
    // `<code class="hljs python">`: a bare name counts on the code itself or next to a highlighter's own class.
    if (/^(?:CODE|PRE)$/.test(el.tagName) || /\b(?:hljs|highlight|prettyprint|sourceCode|prism-code|shiki|codehilite|chroma)\b/.test(names)) {
      const bare = names.split(/\s+/).map(known).find(Boolean) ?? known(el.getAttribute("lang"));
      if (bare) return bare;
    }
  }
  return undefined;
}
