/**
 * Renders the documents of this repository (PRIVACY.md, docs/USER_GUIDE.md, ...) as pages. It knows
 * the Markdown they use and nothing more. Only files from the repository ever go through it.
 */
import { highlight, normalizeLanguage } from "./highlight.ts";

const escape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const idOf = (heading: string): string => heading.toLowerCase().replace(/[`*]|\[|\]\([^)]*\)/g, "").replace(/[^\p{L}\d]+/gu, "-").replace(/^-|-$/g, "");

function inline(text: string): string {
  const codes: string[] = [];
  return escape(text)
    .replace(/`([^`]+)`/g, (_, code) => `\uE000${codes.push(code) - 1}\uE000`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => `<a href="${href.replace(/^https:\/\/kuracode\.wefik\.world(?=\/)/, "")}"${/^https?:\/\/(?!kuracode\.wefik\.world)/.test(href) ? ' target="_blank" rel="noopener"' : ""}>${label}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/\uE000(\d+)\uE000/g, (_, i) => `<code>${codes[+i]}</code>`);
}

const codeBlock = (code: string, language: string): string =>
  `<pre class="doc-code"><code class="language-${escape(language)}">${highlight(code, normalizeLanguage(language)).map((t) => (t.kind === "plain" ? escape(t.text) : `<span class="t-${t.kind}">${escape(t.text)}</span>`)).join("")}</code></pre>`;

const cells = (row: string): string[] => row.replace(/^\||\|\s*$/g, "").split("|").map((c) => c.trim());

export function renderMarkdown(source: string): string {
  const lines = source.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  let i = 0;
  /** Lines from here on that belong together, each cut to what follows `mark`. Indented lines continue the one before. */
  const items = (mark: RegExp): string[] => {
    const list: string[] = [];
    for (; i < lines.length; i++) {
      if (mark.test(lines[i])) list.push(lines[i].replace(mark, ""));
      else if (list.length && /^\s+\S/.test(lines[i])) list[list.length - 1] += ` ${lines[i].trim()}`;
      else if (lines[i].trim() || !mark.test(lines[i + 1] ?? "")) break;
    }
    return list;
  };
  while (i < lines.length) {
    const line = lines[i];
    const heading = /^(#{1,4}) +(.+)$/.exec(line.replace(/^(#+ )\[([^\]]+)\](?!\()/, "$1$2")); // `## [0.9.1]` in the changelog
    const fence = /^```(\w*)/.exec(line);
    if (!line.trim() || /^-{3,}$/.test(line)) i++;
    else if (heading) {
      out.push(`<h${heading[1].length} id="${idOf(heading[2])}">${inline(heading[2])}</h${heading[1].length}>`);
      i++;
    } else if (fence) {
      const from = ++i;
      while (i < lines.length && !lines[i].startsWith("```")) i++;
      out.push(codeBlock(lines.slice(from, i++).join("\n"), fence[1]));
    } else if (/^[-*] /.test(line)) out.push(`<ul>${items(/^[-*] /).map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`);
    else if (/^\d+\. /.test(line)) out.push(`<ol>${items(/^\d+\. /).map((t) => `<li>${inline(t)}</li>`).join("")}</ol>`);
    else if (line.startsWith("|")) {
      const rows: string[] = [];
      while (lines[i]?.startsWith("|")) rows.push(lines[i++]);
      const [head, , ...body] = rows.map(cells);
      const row = (r: string[], tag: string) => `<tr>${r.map((c, n) => (tag === "td" && n === 0 ? `<th scope="row">${inline(c)}</th>` : `<${tag}${tag === "th" ? ' scope="col"' : ""}>${inline(c)}</${tag}>`)).join("")}</tr>`;
      out.push(`<div class="doc-table" tabindex="0" role="region" aria-label="Table"><table><thead>${row(head, "th")}</thead><tbody>${body.map((r) => row(r, "td")).join("")}</tbody></table></div>`);
    } else {
      const from = i;
      while (i < lines.length && lines[i].trim() && !/^(?:#{1,4} |```|[-*] |\d+\. |\|)/.test(lines[i])) i++;
      if (i === from) i++;
      out.push(`<p>${inline(lines.slice(from, i).join(" "))}</p>`);
    }
  }
  return out.join("\n");
}
