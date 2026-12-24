/** Getting snippets in and out: KuraCode's own files, VS Code snippets, Markdown, plain code. */
import { computeContentHash } from "@kuracode/config/hash";
import { LANGUAGES, normalizeLanguage } from "@kuracode/config/highlight";
import { SNIPPET_ORIGINS } from "@kuracode/config/plans";
import { safeHttpUrl } from "@kuracode/config/share-link";
import { guessLanguage, guessTitle } from "./text.ts";
import type { Snippet, SnippetDraft } from "./types.ts";

export const MAX_CODE = 256 * 1024;
const EXTENSIONS: Record<string, string> = {
  js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript", ts: "typescript", tsx: "typescript", py: "python", rb: "ruby", rs: "rust", go: "go",
  java: "java", kt: "kotlin", swift: "swift", c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp", cs: "csharp", php: "php", html: "html", vue: "html", svelte: "html",
  xml: "html", css: "css", scss: "scss", sql: "sql", sh: "bash", bash: "bash", zsh: "bash", ps1: "powershell", json: "json", yml: "yaml", yaml: "yaml", toml: "toml",
  ini: "ini", dockerfile: "dockerfile", lua: "lua", graphql: "graphql", txt: "plaintext",
};
const FILE_EXTENSION: Record<string, string> = {
  javascript: "js", typescript: "ts", python: "py", ruby: "rb", rust: "rs", csharp: "cs", bash: "sh", powershell: "ps1", plaintext: "txt", markdown: "md", kotlin: "kt", dockerfile: "dockerfile",
};
export const extensionFor = (language: string): string => FILE_EXTENSION[language] ?? (LANGUAGES.includes(language) ? language : "txt");

const text = (v: unknown): string => (typeof v === "string" ? v : "");
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((t): t is string => typeof t === "string" && t.trim() !== "") : []);

function fromRecord(raw: any): SnippetDraft | null {
  const code = text(raw?.code) || text(raw?.raw);
  if (!code.trim() || code.length > MAX_CODE || raw.deletedAt) return null;
  const context = raw.context && typeof raw.context === "object" ? raw.context : {};
  const created = typeof raw.createdAt === "number" ? raw.createdAt : Date.parse(text(raw.createdAt));
  return {
    code,
    title: text(raw.title).slice(0, 300),
    language: normalizeLanguage(text(raw.language)) || guessLanguage(code),
    // Older versions had one "collection" per snippet; it is a tag now.
    tags: [...new Set([...list(raw.tags), ...list([raw.collection])])].slice(0, 30),
    note: text(raw.note),
    domain: text(raw.domain) || text(context.domain),
    sourceUrl: safeHttpUrl(raw.sourceUrl ?? context.sourceUrl),
    pageTitle: text(raw.pageTitle) || text(context.pageTitle),
    heading: text(raw.heading) || text(context.heading),
    origin: SNIPPET_ORIGINS.includes(raw.origin) ? raw.origin : "import",
    pinned: raw.pinned === true,
    ...(Number.isFinite(created) && created > 0 ? { createdAt: created } : {}),
  };
}

function fromVsCode(json: Record<string, any>): SnippetDraft[] {
  return Object.entries(json).flatMap(([name, s]) => {
    const body = Array.isArray(s?.body) ? s.body.join("\n") : text(s?.body);
    if (!body.trim()) return [];
    const code = body.replace(/\$\{\d+:([^}]*)\}/g, "$1").replace(/\$\{?\d+\}?/g, "").replace(/\\\$/g, "$");
    return [{ code, title: name, note: text(s.description), language: normalizeLanguage(text(s.scope).split(",")[0]) !== "plaintext" ? normalizeLanguage(text(s.scope).split(",")[0]) : guessLanguage(code), tags: [], origin: "import" as const }];
  });
}

function fromMarkdown(source: string): SnippetDraft[] {
  const drafts: SnippetDraft[] = [];
  let heading = "";
  let block: { fence: string; language: string; lines: string[] } | null = null;
  for (const line of source.split(/\r?\n/)) {
    const fence = /^\s{0,3}(`{3,}|~{3,})\s*([\w#+.-]*)/.exec(line);
    if (block) {
      if (fence && fence[1][0] === block.fence[0] && fence[1].length >= block.fence.length && !fence[2]) {
        const code = block.lines.join("\n");
        if (code.trim()) {
          const language = block.language ? normalizeLanguage(block.language) : guessLanguage(code);
          drafts.push({ code, language, title: heading || guessTitle(code, language), tags: [], origin: "import" });
        }
        block = null;
      } else block.lines.push(line);
    } else if (fence) block = { fence: fence[1], language: fence[2], lines: [] };
    else if (/^#{1,6}\s/.test(line)) heading = line.replace(/^#+\s*/, "").trim().slice(0, 300);
  }
  return drafts;
}

/** What a file or a pasted text contains. Empty when there is nothing to keep. */
export function parseImport(source: string, fileName = ""): SnippetDraft[] {
  if (!source.trim()) return [];
  const extension = (fileName.toLowerCase().split(".").pop() ?? "").replace(/^.*\//, "");
  if (extension === "json" || /^\s*[[{]/.test(source)) {
    try {
      const json = JSON.parse(source);
      const records = Array.isArray(json) ? json : Array.isArray(json?.snippets) ? json.snippets : null;
      if (records) return records.map(fromRecord).filter((d: SnippetDraft | null): d is SnippetDraft => d !== null);
      const values = json && typeof json === "object" ? Object.values(json) : [];
      if (values.length && values.every((v: any) => v && typeof v === "object" && "body" in v)) return fromVsCode(json);
    } catch {
      // Not JSON after all: treat it as code below.
    }
  }
  if (["md", "mdx", "markdown"].includes(extension) || (!extension && /^\s{0,3}(```|~~~)/m.test(source))) return fromMarkdown(source);
  if (source.length > MAX_CODE) return [];
  const language = EXTENSIONS[extension] ?? guessLanguage(source);
  return [{ code: source.replace(/\s+$/, ""), language, title: fileName ? fileName.split("/").pop()!.slice(0, 300) : guessTitle(source, language), tags: [], origin: "import" }];
}

/** Splits an import into what is new and how many the workspace already has. */
export function withoutDuplicates(drafts: SnippetDraft[], existing: readonly Snippet[]): { fresh: SnippetDraft[]; duplicates: number } {
  const seen = new Set(existing.filter((s) => s.deletedAt === null).map((s) => computeContentHash(s.code)));
  const fresh = drafts.filter((d) => {
    const hash = computeContentHash(d.code);
    if (seen.has(hash)) return false;
    seen.add(hash);
    return true;
  });
  return { fresh, duplicates: drafts.length - fresh.length };
}

/** Complete and importable again. */
export function toJson(snippets: readonly Snippet[], name: string): string {
  const fields = snippets.map(({ localOnly: _l, workspaceId: _w, ...s }) => s);
  return JSON.stringify({ app: "KuraCode", format: 2, workspace: name, exportedAt: new Date().toISOString(), snippets: fields }, null, 2);
}

/** A fence longer than any run of backticks inside keeps the document valid. */
const fenceFor = (code: string): string => "`".repeat(Math.max(3, ...(code.match(/`+/g) ?? []).map((m) => m.length + 1)));

export function toMarkdown(snippet: Snippet): string {
  const f = fenceFor(snippet.code);
  const source = snippet.sourceUrl ? `\n\nSource: [${(snippet.pageTitle || snippet.domain || "link").replace(/[[\]]/g, "")}](${snippet.sourceUrl})` : "";
  return `${f}${snippet.language === "plaintext" ? "" : snippet.language}\n${snippet.code.replace(/\n$/, "")}\n${f}${source}`;
}

export function toMarkdownFile(snippets: readonly Snippet[], name: string): string {
  const parts = snippets.map((s) => [`## ${s.title}`, s.tags.map((t) => `\`${t}\``).join(" "), s.note, toMarkdown(s)].filter(Boolean).join("\n\n"));
  return `# ${name}\n\n${parts.join("\n\n")}\n`;
}

const COMMENT: Record<string, [string, string]> = {
  python: ["# ", ""], ruby: ["# ", ""], bash: ["# ", ""], powershell: ["# ", ""], yaml: ["# ", ""], toml: ["# ", ""], dockerfile: ["# ", ""], graphql: ["# ", ""],
  sql: ["-- ", ""], lua: ["-- ", ""], html: ["<!-- ", " -->"], markdown: ["<!-- ", " -->"], css: ["/* ", " */"], ini: ["; ", ""], plaintext: ["", ""],
};

/** The code with a comment saying where it came from. JSON has no comments, so it stays as it is. */
export function withSource(s: Snippet): string {
  if (!s.sourceUrl || s.language === "json") return s.code;
  const [open, close] = COMMENT[s.language] ?? ["// ", ""];
  return `${open}Source: ${s.sourceUrl}${close}\n${s.code}`;
}
