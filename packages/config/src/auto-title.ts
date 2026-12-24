/**
 * A title for a snippet nobody named, taken from the code: what its author wrote about it, what it
 * defines, or what it does. The language is shown next to every title, so titles don't repeat it.
 */
import { normalizeLanguage } from "./highlight.ts";

const MAX = 72;

const oneLine = (text: string): string => {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= MAX) return line;
  const cut = line.slice(0, MAX - 1);
  const space = cut.lastIndexOf(" ");
  return `${space > MAX / 2 ? cut.slice(0, space) : cut}…`;
};

const linesOf = (code: string): string[] => code.split("\n").map((l) => l.trim()).filter(Boolean);

/** `// Runs once the typing stops.` at the top says more than any name could. */
function fromComment(code: string): string {
  const first = linesOf(code).find((l) => !/^#!|^<\?php|^["']use \w+["'];?$|^\/\*+$|^"""$/.test(l)) ?? "";
  const comment = /^(?:\/\/+|\/\*+|\*|#(?!include|define|\[|if|pragma)|--(?!-)|<!--|""")\s*(.+)$/.exec(first)?.[1] ?? "";
  const text = comment.replace(/(?:\*\/|-->|""")\s*$/, "").replace(/^[-=*#\s]+|[-=*#\s]+$/g, "").replace(/\.$/, "");
  const words = text.match(/[\p{L}\d'’`-]+/gu) ?? [];
  const isNote = /^(?:eslint|prettier|ts-|@|noqa|type:|coding|vim:|copyright|license|spdx|todo|fixme|region|given|file:|filename)|[{};=]|\w\(.*\)\s*$|\.\w{1,5}$/i.test(text);
  return words.length >= 2 && words.length <= 16 && !isNote ? text[0].toUpperCase() + text.slice(1) : "";
}

const TYPE_FIRST = new Set(["java", "c", "cpp", "csharp"]);

/** `debounce(fn, ms)`: the names of the arguments without types, defaults or `self`. */
function call(name: string, args: string, language: string): string {
  const names = args
    .split(",")
    .map((a) => a.trim())
    .filter((a) => a && !/^(?:&?(?:mut )?self|cls|this)\b/.test(a))
    .map((a) => {
      const bare = a.split("=")[0].trim();
      const found = TYPE_FIRST.has(language) ? /(\w+)(?:\[\])?$/.exec(bare) : /^(?:\.\.\.|[*&$]|mut |_ )*(\w+)\??(?=$|[\s:,)])/.exec(bare);
      return found?.[1] ?? "";
    });
  const full = `${name}(${names.join(", ")})`;
  return names.every(Boolean) && full.length <= 56 ? full : `${name}(…)`;
}

const component = (name: string, code: string): string => (/^[A-Z]/.test(name) && /return \(?\s*<|=> \(?\s*</.test(code) ? `${name} component` : "");

const ARGS = String.raw`\(((?:[^()\n]|\([^()\n]*\)){0,400})\)?`;
const MODIFIERS = String.raw`(?:(?:export|default|async|public|private|protected|internal|static|final|abstract|override|virtual|suspend|open|data|sealed|unsafe|inline|local|pub(?:\(crate\))?) ){0,5}`;

/** What a snippet can define. Whichever comes first in the code names it. */
const DEFINITIONS: Array<[pattern: RegExp, title: (m: RegExpExecArray, language: string, code: string) => string]> = [
  [/^\s*func \(\w+ \*?(\w+)(?:\[\w+\])?\) (\w+)/m, (m) => `${m[1]}.${m[2]}()`],
  [new RegExp(String.raw`^\s*${MODIFIERS}(class|interface|struct|enum|trait|protocol|actor|record|object)\s+([A-Z]\w*)`, "m"), (m) => `${m[1]} ${m[2]}`],
  [/^\s*type (\w+)(?:\[[^\]\n]*\])? (struct|interface)\b/m, (m) => `${m[2]} ${m[1]}`],
  [/^\s*(?:export )?(?:declare )?type (\w+)(?:<[^=\n]*>)? =/m, (m) => `type ${m[1]}`],
  [
    new RegExp(String.raw`^\s*${MODIFIERS}(?:function\*?|def|fn|func|fun) (?:<[^>\n]*> ?)?([\w.:?!]+)\s*(?:<[^>\n]*>|\[[^\]\n]*\])?\s*${ARGS}`, "m"),
    (m, language, code) => component(m[1], code) || call(m[1].replace(/^self\./, ""), m[2] ?? "", language),
  ],
  [
    new RegExp(String.raw`^\s*(?:export )?(?:default )?const (\w+)(?:: [^=\n]+)? = (?:async )?(?:function\s*)?(?:<[^>\n]*>)?(?:${ARGS}|\w+)(?:: [^=\n]+)?\s*(?:=>|\{)`, "m"),
    (m, language, code) => component(m[1], code) || call(m[1], m[2] ?? "", language),
  ],
  [
    new RegExp(String.raw`^[ \t]*[\w:<>[\],?*&]+(?: [\w:<>[\],?*&]+){0,6} \*?(\w+)\s*${ARGS}[\w ]*\{`, "m"),
    (m, language) => (TYPE_FIRST.has(language) && !/^(?:if|for|while|switch|catch|return|else)$/.test(m[1]) ? call(m[1], m[2] ?? "", language) : ""),
  ],
];

const firstCommand = (code: string): string =>
  (linesOf(code.replace(/\\\n\s*/g, " ")).find((l) => !/^(?:#|set -|export \w+=|\w+=\S*$|cd |if |for |while |then|do$|fi$|done|\})/.test(l)) ?? "").replace(/^\$ /, "");

const CHANGES = /\b(create(?: or replace)?(?: unique)?(?: materialized)? \w+|alter table|drop \w+|insert into|update|delete from)\s+(?:if (?:not )?exists\s+)?(?:concurrently\s+)?([\w.[\]"`]+)/i;

/** Languages where the interesting name isn't a definition. */
const BY_LANGUAGE: Record<string, (code: string) => string> = {
  sql(code) {
    const change = /^\s*(?:with|select)\b/i.test(code) ? null : CHANGES.exec(code);
    if (change) return `${change[1][0].toUpperCase()}${change[1].slice(1).toLowerCase()} ${change[2].replace(/["`[\]]/g, "")}`;
    const steps = new Set([...code.matchAll(/(?:\bwith(?: recursive)?|,)\s+(\w+)\s+as\s*\(/gi)].map((m) => m[1].toLowerCase()));
    const tables = [...new Set([...code.matchAll(/\b(?:from|join)\s+([\w."`]+)/gi)].map((m) => m[1].replace(/["`]/g, "")))].filter((t) => !steps.has(t.toLowerCase()));
    return tables.length ? `Select from ${tables.slice(0, 3).join(", ")}` : "";
  },
  bash: firstCommand,
  powershell: firstCommand,
  dockerfile(code) {
    const base = /^FROM (\S+)/im.exec(code)?.[1];
    return base ? `Image from ${base}` : "";
  },
  yaml(code) {
    const kind = /^kind: *(\S+)/m.exec(code)?.[1];
    const name = (kind ? /^metadata:\s*\n(?: +[^\n]*\n)*? +name: *["']?([^"'\n#]+)/m : /^name: *["']?([^"'\n#]+)/m).exec(code)?.[1]?.trim();
    if (kind) return name ? `${kind} ${name}` : kind;
    return name ?? [...code.matchAll(/^([\w.-]+):/gm)].slice(0, 4).map((m) => m[1]).join(", ");
  },
  json(code) {
    let keys: string[] = [];
    try {
      const value = JSON.parse(code);
      if (typeof value?.name === "string") return value.name;
      if (value && !Array.isArray(value)) keys = Object.keys(value);
    } catch {
      // Part of a file: its least indented keys.
      const found = [...code.matchAll(/^([ \t]*)"([^"\n]+)"\s*:/gm)];
      const least = Math.min(...found.map((m) => m[1].length));
      keys = found.filter((m) => m[1].length === least).map((m) => m[2]);
    }
    return keys.slice(0, 4).join(", ");
  },
  css: (code) => (linesOf(code).find((l) => l.includes("{") && !l.startsWith("{") && !/^[/*]/.test(l)) ?? "").split("{")[0].trim(),
  html: (code) => /<title>([^<]+)</i.exec(code)?.[1] ?? /<h[1-3]\b[^>]*>([^<]+)</i.exec(code)?.[1] ?? "",
  markdown: (code) => /^#{1,6} +([^\n]+)/m.exec(code)?.[1].replace(/[*_`]|\s#+\s*$/g, "") ?? "",
  graphql: (code) => /^\s*((?:query|mutation|subscription|fragment|type|input|enum|interface) \w+)/m.exec(code)?.[1] ?? "",
};
BY_LANGUAGE.scss = BY_LANGUAGE.css;

/** Empty when there is nothing to go on. */
export function titleFromCode(code: string, language: string): string {
  const text = code.trim();
  if (!text) return "";
  const id = normalizeLanguage(language);
  const comment = id === "markdown" || id === "plaintext" ? "" : fromComment(text);
  if (comment) return oneLine(comment);
  const own = BY_LANGUAGE[id];
  if (own) {
    const title = oneLine(own(code));
    if (title) return title;
  } else if (id !== "plaintext") {
    let best: { at: number; title: string } | null = null;
    for (const [pattern, title] of DEFINITIONS) {
      const m = pattern.exec(text);
      const found = m && title(m, id, text);
      if (found && (!best || m.index < best.at)) best = { at: m.index, title: found };
    }
    if (best) return oneLine(best.title);
  }
  const line = linesOf(text).find((l) => /[\p{L}\d]/u.test(l) && !/^(?:import|from|package|using|use|require|#include|@\w+$)\b/.test(l)) ?? linesOf(text)[0];
  return oneLine(line.replace(/\s*[{([;,:]+$/, ""));
}
