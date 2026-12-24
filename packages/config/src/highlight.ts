/**
 * Syntax highlighting for every surface, as plain token lists.
 *
 * Renderers put each token in a text node, so highlighting can never inject markup.
 * It is a tokenizer, not a parser: one linear pass per snippet, no dependency, and
 * joining the tokens always gives back the exact input.
 */

export type TokenKind =
  | "plain"
  | "comment"
  | "string"
  | "number"
  | "keyword"
  | "type"
  | "fn"
  | "prop"
  | "meta"
  | "punct";

export interface Token {
  kind: TokenKind;
  text: string;
}

/** Beyond this, colour isn't worth the DOM nodes. The code is still shown in full. */
const MAX_HIGHLIGHT_CHARS = 100_000;

const NAMES: Record<string, string> = {
  bash: "Bash", c: "C", cpp: "C++", csharp: "C#", css: "CSS", dockerfile: "Dockerfile", go: "Go", graphql: "GraphQL",
  html: "HTML", ini: "INI", java: "Java", javascript: "JavaScript", json: "JSON", kotlin: "Kotlin", lua: "Lua",
  markdown: "Markdown", php: "PHP", plaintext: "Text", powershell: "PowerShell", python: "Python", ruby: "Ruby",
  rust: "Rust", scss: "SCSS", sql: "SQL", swift: "Swift", toml: "TOML", typescript: "TypeScript", yaml: "YAML",
};

const ALIASES: Record<string, string> = {
  js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript", node: "javascript",
  ts: "typescript", tsx: "typescript", py: "python", python3: "python", rb: "ruby", rs: "rust", golang: "go",
  sh: "bash", shell: "bash", zsh: "bash", console: "bash", "shell-session": "bash", shellsession: "bash",
  yml: "yaml", docker: "dockerfile", md: "markdown", mdx: "markdown", cs: "csharp", "c#": "csharp",
  "c++": "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", h: "c", kt: "kotlin", ps1: "powershell", pwsh: "powershell",
  xml: "html", svg: "html", vue: "html", svelte: "html", htm: "html", sass: "scss", less: "scss", gql: "graphql",
  postgres: "sql", postgresql: "sql", mysql: "sql", plsql: "sql", jsonc: "json", json5: "json", conf: "ini",
  text: "plaintext", txt: "plaintext", plain: "plaintext", none: "plaintext", "": "plaintext",
};

/** Languages a person can pick, in alphabetical order with plain text last. */
export const LANGUAGES: readonly string[] = [...Object.keys(NAMES).filter((l) => l !== "plaintext"), "plaintext"];

/** Canonical id for whatever a page, file or older client called the language. */
export function normalizeLanguage(language: string | null | undefined): string {
  const id = (language ?? "").trim().toLowerCase();
  return ALIASES[id] ?? id;
}

/** Display name: "typescript" becomes "TypeScript". */
export function languageName(language: string | null | undefined): string {
  const id = normalizeLanguage(language);
  return NAMES[id] ?? (id ? id[0].toUpperCase() + id.slice(1) : "Text");
}

// ---------------------------------------------------------------------------
// Patterns. Every alternative is linear: no nested quantifiers over the same text, and
// lookarounds are bounded so a long run of spaces can't make them rescan the line.
// ---------------------------------------------------------------------------

const r = String.raw;
const SLASH = r`\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$(?![\s\S]))`;
const HASH = r`#[^\n]*`;
const DQ = r`"(?:\\[\s\S]|[^"\\\n])*"?`;
const SQ = r`'(?:\\[\s\S]|[^'\\\n])*'?`;
const BT = "`(?:\\\\[\\s\\S]|[^`\\\\])*`?";
/** `$` alone means end of line in multiline mode; this is the end of the text. */
const END = r`$(?![\s\S])`;
const TRIPLE = r`"""[\s\S]*?(?:"""|${END})`;
const NUMBER = r`\b(?:0[xXbBoO][\da-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[a-zA-Z]*`;
const WORD = r`[A-Za-z_$][\w$]*`;
const PUNCT = r`[{}()[\];,.:=<>+\-*\/%!&|^~?@#]+`;

interface Grammar {
  comment?: string;
  string?: string;
  meta?: string;
  prop?: string;
  number?: string;
  word?: string;
  /** Matched as a whole and always coloured as a keyword (tags, Dockerfile instructions, headings). */
  keyword?: string;
  fn?: string;
  words?: string;
  types?: string;
  ignoreCase?: boolean;
  /** `name(` is a call. Off for markup and data formats. */
  calls?: boolean;
}

const C_WORDS =
  "break case const continue default do else enum extern for goto if inline register return sizeof static struct switch typedef union volatile while";
const C_TYPES = "bool char double float int long short signed unsigned void size_t";
const JS_WORDS =
  "as async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield null undefined true false";

const GRAMMARS: Record<string, Grammar> = {
  javascript: { comment: SLASH, string: `${DQ}|${SQ}|${BT}`, meta: r`@[A-Za-z_]\w*`, words: JS_WORDS, calls: true },
  typescript: {
    comment: SLASH, string: `${DQ}|${SQ}|${BT}`, meta: r`@[A-Za-z_]\w*`, calls: true,
    words: `${JS_WORDS} abstract declare enum implements infer interface is keyof namespace override private protected public readonly satisfies type`,
    types: "any bigint boolean never number object string symbol unknown",
  },
  python: {
    comment: HASH, meta: r`@[A-Za-z_][\w.]*`, calls: true,
    string: r`\b[rRbBfFuU]{0,2}(?:${TRIPLE}|'''[\s\S]*?(?:'''|${END})|${DQ}|${SQ})|${TRIPLE}|'''[\s\S]*?(?:'''|${END})|${DQ}|${SQ}`,
    words: "and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield None True False self",
    types: "bool bytes dict float int list object set str tuple",
  },
  go: {
    comment: SLASH, string: `${DQ}|${SQ}|${BT}`, calls: true,
    words: "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false iota",
    types: "any bool byte complex64 complex128 error float32 float64 int int8 int16 int32 int64 rune string uint uint8 uint16 uint32 uint64 uintptr",
  },
  rust: {
    comment: SLASH, string: r`${DQ}|'(?:\\[^\n]|[^\\'\n])'`, meta: r`#!?\[[^\]\n]*\]`, fn: r`\b[a-z_]\w*!(?!=)`, calls: true,
    words: "as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while true false",
    types: "bool char f32 f64 i8 i16 i32 i64 i128 isize str u8 u16 u32 u64 u128 usize",
  },
  java: {
    comment: SLASH, string: `${TRIPLE}|${DQ}|${SQ}`, meta: r`@[A-Za-z_]\w*`, calls: true,
    words: "abstract assert break case catch class const continue default do else enum extends final finally for if implements import instanceof interface native new package private protected public record return sealed static super switch synchronized this throw throws transient try var volatile while yield null true false",
    types: "boolean byte char double float int long short void",
  },
  kotlin: {
    comment: SLASH, string: `${TRIPLE}|${DQ}|${SQ}`, meta: r`@[A-Za-z_]\w*`, calls: true,
    words: "abstract as break by class companion constructor continue data do else enum extends final finally for fun if import in infix init inline interface internal is it lateinit object open operator out override package private protected public return sealed super suspend this throw try typealias val var vararg when where while null true false",
  },
  swift: {
    comment: SLASH, string: `${TRIPLE}|${DQ}`, meta: r`[@#][A-Za-z_]\w*`, calls: true,
    words: "actor as associatedtype async await break case catch class continue default defer deinit do else enum extension fallthrough fileprivate for func guard if import in init inout internal is lazy let mutating nonisolated open operator override private protocol public repeat rethrows return self Self some static struct subscript super switch throw throws try typealias unowned var weak where while nil true false",
  },
  c: { comment: SLASH, string: `${DQ}|${SQ}`, meta: r`^[ \t]*#[ \t]*\w+[^\n]*`, words: `${C_WORDS} NULL`, types: C_TYPES, calls: true },
  cpp: {
    comment: SLASH, string: `${DQ}|${SQ}`, meta: r`^[ \t]*#[ \t]*\w+[^\n]*`, types: `${C_TYPES} auto wchar_t string`, calls: true,
    words: `${C_WORDS} catch class concept consteval constexpr co_await co_return co_yield decltype delete explicit export final friend mutable namespace new noexcept nullptr operator override private protected public requires template this throw try typename using virtual true false`,
  },
  csharp: {
    comment: SLASH, string: `[$@]{0,2}${DQ}|${SQ}`, meta: r`^[ \t]*#[ \t]*\w+[^\n]*`, calls: true,
    words: "abstract as async await base break case catch checked class const continue default delegate do else enum event explicit extern finally fixed for foreach get goto if implicit in init interface internal is lock namespace new operator out override params private protected public readonly record ref return sealed set sizeof static struct switch this throw try typeof unchecked unsafe using var virtual volatile when where while yield null true false",
    types: "bool byte char decimal double dynamic float int long object sbyte short string uint ulong ushort void",
  },
  php: {
    comment: `${SLASH}|${HASH}`, string: `${DQ}|${SQ}`, meta: r`<\?(?:php|=)?|\?>`, prop: r`\$[A-Za-z_]\w*`, calls: true, ignoreCase: true,
    words: "abstract and array as break callable case catch class clone const continue declare default do echo else elseif enum extends final finally fn for foreach function global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while xor yield null true false",
    types: "bool float int iterable mixed never object string void",
  },
  ruby: {
    comment: HASH, string: `${DQ}|${SQ}`, meta: r`(?<![\w:]):[A-Za-z_]\w*[?!]?`, prop: r`@{1,2}[A-Za-z_]\w*|\$[A-Za-z_]\w*`, calls: true,
    words: "alias and begin break case class def do else elsif end ensure extend false for if in include module next nil not or private protected public raise redo require require_relative rescue retry return self super then true undef unless until when while yield attr_accessor attr_reader attr_writer",
  },
  lua: {
    comment: r`--\[\[[\s\S]*?(?:\]\]|${END})|--[^\n]*`, string: `${DQ}|${SQ}`, calls: true,
    words: "and break do else elseif end false for function goto if in local nil not or repeat return then true until while",
  },
  sql: {
    comment: r`--[^\n]*|\/\*[\s\S]*?(?:\*\/|${END})`, string: `'(?:''|[^'])*'?|${DQ}|${BT}`, ignoreCase: true, calls: true,
    words: "add all alter analyze and any as asc begin between by cascade case check column commit conflict constraint create cross current_date current_timestamp database default delete desc distinct do drop else end except exists explain false fetch filter first for foreign from full function grant group having if ilike in index inner insert intersect interval into is join key last lateral left like limit materialized natural not null nulls offset on or order outer over partition primary recursive references returning revoke right rollback row rows select set table temporary then to transaction trigger true truncate union unique update using values view when where window with",
    types: "bigint bigserial boolean bytea char date decimal double int integer json jsonb numeric real serial smallint text time timestamp timestamptz uuid varchar",
  },
  bash: {
    comment: r`(?<![^\s;])#[^\n]*`, string: `${DQ}|${SQ}`, prop: r`\$\{[^}\n]*\}|\$[\w@#?*!-]+`, meta: r`(?<=\s)--?[A-Za-z][\w-]*`, word: r`[A-Za-z_][\w.-]*`,
    words: "case do done elif else esac exit export fi for function if in local readonly return select set shift source then trap unset until while",
    types: "alias apt apt-get awk brew cat cd chmod chown cp curl cut docker echo find git grep head jq kill kubectl ln ls make mkdir mv node npm npx pip pip3 pnpm printf python python3 rm rsync scp sed sort ssh sudo tail tar tee touch tr uniq wc wget xargs yarn",
  },
  powershell: {
    comment: r`<#[\s\S]*?(?:#>|${END})|${HASH}`, string: "\"(?:`[\\s\\S]|[^\"`])*\"?|'[^']*'?", prop: r`\$[\w:]+`, fn: r`\b[A-Za-z]+-[A-Z]\w+`, meta: r`(?<=\s)-[A-Za-z]\w*`, ignoreCase: true,
    words: "begin break catch class continue do else elseif end enum exit filter finally for foreach function if in param process return switch throw trap try until using while",
  },
  json: { comment: SLASH, prop: r`"(?:\\.|[^"\\\n])*"(?=\s*:)`, string: DQ, number: `-?${NUMBER}`, words: "true false null" },
  yaml: {
    comment: r`(?<!\S)#[^\n]*`, prop: r`(?<=^[ \t]{0,60}(?:-[ \t]{1,4})?)[\w."'\/$-]+(?=[ \t]{0,4}:(?:\s|$))`, string: `${DQ}|${SQ}`,
    meta: r`(?<!\S)[&*!][\w-]+|^---|^\.\.\.`, words: "true false null yes no on off", ignoreCase: true, word: r`[A-Za-z_][\w-]*`,
  },
  toml: { comment: HASH, meta: r`^[ \t]*\[\[?[^\]\n]+\]\]?`, prop: r`(?<=^[ \t]{0,60})[\w."-]+(?=[ \t]{0,60}=)`, string: r`${TRIPLE}|'''[\s\S]*?(?:'''|${END})|${DQ}|${SQ}`, words: "true false" },
  ini: { comment: r`^[ \t]*[;#][^\n]*`, meta: r`^[ \t]*\[[^\]\n]+\]`, prop: r`(?<=^[ \t]{0,60})[\w.-]+(?=[ \t]{0,60}=)`, string: `${DQ}|${SQ}`, words: "true false yes no on off", ignoreCase: true },
  dockerfile: {
    comment: r`^[ \t]*#[^\n]*`, string: `${DQ}|${SQ}`, prop: r`\$\{[^}\n]*\}|\$\w+`, meta: r`(?<=\s)--[a-z][\w-]*`, words: "AS as",
    keyword: r`^[ \t]*(?:ADD|ARG|CMD|COPY|ENTRYPOINT|ENV|EXPOSE|FROM|HEALTHCHECK|LABEL|ONBUILD|RUN|SHELL|STOPSIGNAL|USER|VOLUME|WORKDIR)\b`,
  },
  css: {
    comment: r`\/\*[\s\S]*?(?:\*\/|${END})`, string: `${DQ}|${SQ}`, meta: r`@[\w-]+|!important\b`, prop: r`--[\w-]+|(?<=[{;][ \t]{0,8}|^[ \t]{0,60})[a-z-]+(?=[ \t]{0,4}:(?!:)[^\n{]{0,200}(?:[;}\n]|$))`,
    number: r`#[\da-fA-F]{3,8}\b|-?(?:\d*\.)?\d+(?:%|[a-zA-Z]+)?`, keyword: r`[.#&][A-Za-z_-][\w-]*|::?[a-z-]+(?=[\s,{(.:)>+~]|$)`, word: r`[A-Za-z_-][\w-]*`, calls: true,
  },
  html: {
    comment: r`<!--[\s\S]*?(?:-->|${END})`, meta: r`<[!?][^>]*>?`, keyword: r`<\/?[A-Za-z][\w:.-]*|\/?>`, prop: r`(?<=\s)[@:#\w][\w:@.-]*(?==)`,
    string: r`(?<==)(?:"[^"]*"?|'[^']*'?)`, number: r`&#?\w+;`, word: r`[^\s<>&=]+`,
  },
  graphql: {
    comment: HASH, string: `${TRIPLE}|${DQ}`, meta: r`@\w+`, prop: r`\$\w+|\b[a-z_]\w*(?=\s*:)`,
    words: "directive enum extend fragment implements input interface mutation on query scalar schema subscription type union true false null", types: "Boolean Float ID Int String",
  },
  markdown: {
    keyword: r`^#{1,6}[ \t][^\n]*`, string: "^```[\\s\\S]*?(?:^```|" + END + ")|`[^`\\n]+`", fn: r`!?\[[^\]\n]*\]\([^)\n]*\)`,
    meta: r`^[ \t]*(?:[-*+]|\d+\.)(?=[ \t])|^>[^\n]*`, word: "[^\\s`[!#>*-]+",
  },
};
GRAMMARS.scss = { ...GRAMMARS.css, comment: SLASH, prop: r`\$[\w-]+|${GRAMMARS.css.prop}` };

const KINDS = ["comment", "prop", "string", "meta", "keyword", "fn", "number", "punct"] as const;

interface Compiled {
  pattern: RegExp;
  words: Set<string>;
  types: Set<string>;
  grammar: Grammar;
}

const cache = new Map<string, Compiled>();

function compile(language: string): Compiled | null {
  const hit = cache.get(language);
  if (hit) return hit;
  const g = GRAMMARS[language];
  if (!g) return null;
  // Whichever alternative starts first wins, so a comment marker inside a string stays a string.
  const parts: Array<[string, string | undefined]> = [
    ["comment", g.comment], ["prop", g.prop], ["string", g.string], ["meta", g.meta], ["keyword", g.keyword],
    ["fn", g.fn], ["number", g.number ?? NUMBER], ["word", g.word ?? WORD], ["punct", PUNCT],
  ];
  const source = parts.filter(([, p]) => p).map(([name, p]) => `(?<${name}>${p})`).join("|");
  const set = (list = "") => new Set((g.ignoreCase ? list.toLowerCase() : list).split(" ").filter(Boolean));
  const compiled = { pattern: new RegExp(source, "gm"), words: set(g.words), types: set(g.types), grammar: g };
  cache.set(language, compiled);
  return compiled;
}

/** Splits `code` into coloured tokens. Joining every `text` returns `code` unchanged. */
export function highlight(code: string, language: string | null | undefined): Token[] {
  if (!code) return [];
  const lang = code.length <= MAX_HIGHLIGHT_CHARS ? compile(normalizeLanguage(language)) : null;
  if (!lang) return [{ kind: "plain", text: code }];

  const { pattern, words, types, grammar } = lang;
  const tokens: Token[] = [];
  const push = (kind: TokenKind, text: string) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (last?.kind === kind) last.text += text;
    else tokens.push({ kind, text });
  };

  let end = 0;
  for (const match of code.matchAll(pattern)) {
    const text = match[0];
    if (!text) continue;
    push("plain", code.slice(end, match.index));
    end = match.index + text.length;
    const groups = match.groups as Record<string, string | undefined>;
    if (groups.word === undefined) {
      push(KINDS.find((k) => groups[k] !== undefined) ?? "plain", text);
      continue;
    }
    const key = grammar.ignoreCase ? text.toLowerCase() : text;
    if (words.has(key)) push("keyword", text);
    else if (types.has(key)) push("type", text);
    else if (grammar.calls && code[end] === "(") push("fn", text);
    else if (grammar.calls && !grammar.ignoreCase && /^[A-Z][A-Za-z0-9]*[a-z]/.test(text)) push("type", text);
    else push("plain", text);
  }
  push("plain", code.slice(end));
  return tokens;
}

/** The same tokens split at line breaks, for views with line numbers. */
export function highlightLines(code: string, language: string | null | undefined): Token[][] {
  const lines: Token[][] = [[]];
  for (const { kind, text } of highlight(code, language)) {
    text.split("\n").forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (part) lines[lines.length - 1].push({ kind, text: part });
    });
  }
  return lines;
}
