/** Finding snippets. Pure, so 10,000 of them can be filtered on every keystroke. */
import { normalizeLanguage } from "@kuracode/config/highlight";
import type { Prefs, Snippet } from "./types.ts";

export type View = "all" | "pinned" | "untagged" | "trash";
export type FilterKey = "tag" | "lang" | "from";

export interface Query {
  words: string[];
  tag: string[];
  lang: string[];
  from: string[];
}

const PART = /(?:(tag|lang|from):)?(?:"([^"]*)"|(\S+))/gi;

/** `debounce tag:ui lang:ts from:mdn "exact words"`. Every part has to match. */
export function parseQuery(input: string): Query {
  const q: Query = { words: [], tag: [], lang: [], from: [] };
  for (const [, key, quoted, bare] of input.matchAll(PART)) {
    const value = (quoted ?? bare ?? "").toLowerCase().trim();
    if (!value) continue;
    if (!key) q.words.push(value);
    else if (key.toLowerCase() === "lang") q.lang.push(normalizeLanguage(value));
    else q[key.toLowerCase() as "tag" | "from"].push(value.replace(/^#/, ""));
  }
  return q;
}

const token = (key: FilterKey, value: string) => `${key}:${/\s/.test(value) ? `"${value}"` : value}`;

export function hasFilter(input: string, key: FilterKey, value: string): boolean {
  return parseQuery(input)[key].includes(key === "lang" ? normalizeLanguage(value) : value.toLowerCase());
}

/** Clicking a tag in the sidebar writes the same filter a person could type. */
export function toggleFilter(input: string, key: FilterKey, value: string): string {
  const part = token(key, value);
  const parts = input.match(PART) ?? [];
  const without = parts.filter((p) => p.toLowerCase() !== part.toLowerCase());
  return (without.length === parts.length ? [...parts, part] : without).join(" ");
}

// Snippets are replaced, never edited in place, so the lowercase text can be kept per object.
const texts = new WeakMap<Snippet, string>();
function searchable(s: Snippet): string {
  let text = texts.get(s);
  if (text === undefined) {
    text = [s.title, s.tags.map((t) => `#${t}`).join(" "), s.note, s.domain, s.pageTitle, s.heading, s.language, s.code].join("\n").toLowerCase();
    texts.set(s, text);
  }
  return text;
}

export function matches(s: Snippet, q: Query): boolean {
  return (
    q.lang.every((l) => normalizeLanguage(s.language) === l) &&
    q.tag.every((t) => s.tags.some((x) => x.toLowerCase() === t)) &&
    q.from.every((f) => s.domain.toLowerCase().includes(f) || s.sourceUrl.toLowerCase().includes(f)) &&
    (q.words.length === 0 || q.words.every((w) => searchable(s).includes(w)))
  );
}

export function inView(s: Snippet, view: View): boolean {
  if (view === "trash") return s.deletedAt !== null;
  if (s.deletedAt !== null) return false;
  return view === "all" || (view === "pinned" ? s.pinned : s.tags.length === 0);
}

export function sortSnippets(list: Snippet[], sort: Prefs["sort"], view: View): Snippet[] {
  const by: Record<Prefs["sort"], (a: Snippet, b: Snippet) => number> = {
    recent: (a, b) => b.updatedAt - a.updatedAt,
    oldest: (a, b) => a.updatedAt - b.updatedAt,
    title: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" }),
  };
  if (view === "trash") return [...list].sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0));
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || by[sort](a, b));
}

/** The one line of code a row shows: where the search matched, or the first line that says something. */
export function previewLine(s: Snippet, words: string[]): string {
  const lines = s.code.length > 20_000 ? s.code.slice(0, 20_000).split("\n") : s.code.split("\n");
  if (words.length) {
    const hit = lines.find((l) => words.some((w) => l.toLowerCase().includes(w)));
    if (hit) return hit.trim();
  }
  const title = s.title.trim().toLowerCase();
  const useful = lines.map((l) => l.trim()).filter((l) => l && !/^(\/\/|#(?!include|!)|--|\/\*|\*|<!--|["']{3})/.test(l) && !/^[{}()[\];]+$/.test(l));
  return useful.find((l) => l.toLowerCase() !== title) ?? useful[0] ?? lines.find((l) => l.trim())?.trim() ?? "";
}

/** Splits text around the searched words, for highlighting. */
export function mark(text: string, words: string[]): Array<{ text: string; hit: boolean }> {
  const real = words.filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (real.length === 0) return [{ text, hit: false }];
  return text.split(new RegExp(`(${real.join("|")})`, "gi")).map((part, i) => ({ text: part, hit: i % 2 === 1 })).filter((p) => p.text);
}
