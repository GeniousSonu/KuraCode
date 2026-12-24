/**
 * What language is this, or is it prose? Used when code is captured from a page, pasted into
 * the composer or imported.
 *
 *  1. The page usually says: `language-ts`, `highlight-source-shell`, `brush: js`, `data-lang`.
 *  2. Some formats are certain from their shape: JSON, YAML, .env files, a shebang line.
 *  3. Otherwise every language collects points for what it writes (detect-clues.ts) and the most
 *     points win. No single pattern decides, so `export function` can't turn into a shell command.
 *
 * Measured by packages/config/test/detect.test.ts on samples written without knowing these rules.
 */
import { CLUES } from "./detect-clues.ts";
import { languageFromPage } from "./detect-page.ts";
import { normalizeLanguage } from "./highlight.ts";

const COMMON_ENGLISH_WORDS = new Set([
  "the", "be", "to", "of", "and", "a", "in", "that", "have", "i",
  "it", "for", "not", "on", "with", "he", "as", "you", "do", "at",
  "this", "but", "his", "by", "from", "they", "we", "say", "her",
  "she", "or", "an", "will", "my", "one", "all", "would", "there",
  "their", "what", "so", "up", "out", "if", "about", "who", "get",
  "which", "go", "me", "when", "make", "can", "like", "time", "no",
  "just", "him", "know", "take", "people", "into", "year", "your",
  "good", "some", "could", "them", "see", "other", "than", "then",
  "now", "look", "only", "come", "its", "over", "think", "also",
  "back", "after", "use", "two", "how", "our", "work", "first",
  "well", "way", "even", "new", "want", "because", "any", "these",
  "give", "day", "most", "us", "is", "are", "was", "were", "has",
  "had", "been", "designed", "created", "scale", "storage", "please",
  "thanks", "notes", "summary", "check", "documentation", "guide",
  "meeting", "report", "overview", "agenda", "feature", "features",
  "update", "reminder", "findings", "investigating", "announced"
]);

/**
 * Classifies whether text is natural language prose vs source code (D4).
 */
export function isProseText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;

  // Single word or simple title without code syntax (like "Feature")
  if (/^[a-zA-Z0-9_\s-]+$/.test(trimmed) && trimmed.split(/\s+/).length <= 2 && trimmed.length < 35) {
    // If it mentions an explicit language name in a short hint (e.g. "python example"), not prose
    if (/\b(python|typescript|javascript|bash|shell|rust|golang|csharp|php|ruby|swift|kotlin|dockerfile)\b/i.test(trimmed)) {
      return false;
    }
    // Unless it's an explicit code statement
    if (!/^(const|let|var|def|fn|func|class|package|import)\b/.test(trimmed)) {
      return true;
    }
  }

  // Strong code delimiters that do not occur in natural prose
  const hasStrongCodeDelimiters =
    /[;{}][\r\n]/.test(trimmed) ||
    /=>/.test(trimmed) ||
    /\b(function|def|fn|class|struct|interface|const|let|var|package|pub|fmt\.|System\.out|console\.log)\b/.test(trimmed) ||
    /<\/[a-zA-Z0-9]+>/.test(trimmed) ||
    /^\s*(SELECT\s+(?:\*|[\w."]+\s*(?:,|\bFROM))|INSERT\s+INTO|CREATE\s+TABLE|DELETE\s+FROM|UPDATE\s+\w+\s+SET)\b/im.test(trimmed);

  if (hasStrongCodeDelimiters) {
    return false;
  }

  // Tokenize words
  const words = trimmed.toLowerCase().match(/\b[a-z]{2,}\b/g) || [];
  if (words.length === 0) return true;

  let stopWordCount = 0;
  for (const w of words) {
    if (COMMON_ENGLISH_WORDS.has(w)) {
      stopWordCount++;
    }
  }

  const stopWordRatio = stopWordCount / words.length;
  const hasSentencePunctuation = /[.!?](\s+|$)/.test(trimmed);

  // If >= 18% stop words and sentence punctuation, or >= 25% stop words overall
  if ((words.length >= 4 && stopWordRatio >= 0.16 && hasSentencePunctuation) || (words.length >= 5 && stopWordRatio >= 0.24)) {
    return true;
  }

  // Markdown prose headers or bullet lists
  if (/^#{1,6}\s+[A-Z]/m.test(trimmed) && stopWordRatio >= 0.12) {
    return true;
  }

  return false;
}

/** Formats that are certain from their shape alone. */
function byShape(text: string): string | undefined {
  const t = text.trim();
  const shebang = /^#![^\n]*\b(bash|sh|zsh|python3?|node|deno|ruby|php|lua|pwsh)\b/.exec(t);
  if (shebang) return normalizeLanguage(shebang[1]);
  if (/^[[{]/.test(t) && /[\]}]$/.test(t)) {
    try {
      JSON.parse(t);
      return "json";
    } catch {
      // JavaScript, or JSON with something extra
    }
  }
  const lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
  if (/"\s*:/.test(t) && lines.every((l) => /^(?:"[^"]*"\s*:.*[^;]|"[^"]*",?|[{}[\]]+,?)$/.test(l))) return "json";

  // `name = value` all the way down: .env, ini or TOML.
  const settings = lines.filter((l) => !/^[#;]/.test(l));
  if (!settings.length) return undefined;
  if (settings.every((l) => /^[A-Z][A-Z\d_]*=[^=]*.*$/.test(l) && !/\$\(|;$/.test(l))) return "ini";
  const section = /^\[\[?[\w."' :/@*-]+\]\]?$/;
  const pair = /^[\w."'-]+ ?= ?/;
  if (/;\s*$|^\s*(?:const|let|var|local)\b/m.test(t) || !settings.some((l) => pair.test(l))) return undefined;
  const sections = settings.some((l) => section.test(l));
  // Inside sections a bare word is a switch that is on.
  if (!settings.every((l) => section.test(l) || pair.test(l) || /^(?:["'{\d].*|[\]}],?)$/.test(l) || (sections && /^[\w-]+$/.test(l)))) return undefined;
  const pairs = settings.filter((l) => pair.test(l));
  const typed = pairs.filter((l) => /= ?(?:["'[{]|[\d][\d_.:TZ+-]*(?:\s*#.*)?$|(?:true|false)(?:\s*#.*)?$)/.test(l)).length;
  const toml = typed === pairs.length && !pairs.some((l) => /^[\w."'-]+=/.test(l));
  if (sections) return toml ? "toml" : "ini";
  return toml && pairs.length > 1 && !/\w\(/.test(t) && pairs.some((l) => /= (?:"|\{|\[")/.test(l)) ? "toml" : undefined;
}

/** `key: value` and `- item` all the way down, and nothing a programming language would add. */
function isYaml(text: string): boolean {
  const key = /^\s*(?:- )*["']?[\w./${}*@-]+(?: [\w-]+)?["']?:(?:\s|$)/;
  let keys = 0;
  let block = -1;
  for (const line of text.split("\n")) {
    if (!line.trim() || /^\s*#/.test(line) || line.startsWith("---")) continue;
    const indent = line.search(/\S/);
    if (block >= 0 && indent > block) continue; // the text of a `|` block
    block = key.test(line) && /[|>][+-]?\s*$/.test(line) ? indent : -1;
    if (/[;{]\s*$/.test(line)) return false;
    if (key.test(line)) keys++;
    else if (!/^\s*- \S/.test(line)) return false;
  }
  return keys > 1;
}

/** A rule inside a rule. Around it only `@media` and the like are plain CSS. */
function hasNestedRules(text: string): boolean {
  const open: string[] = [];
  for (const [part, head] of text.matchAll(/([^{};]*)\{|\}/g)) {
    if (part === "}") open.pop();
    else if (open.push(head.trim()) > 1 && !open[open.length - 2].startsWith("@")) return true;
  }
  return false;
}

function byClues(text: string): { language: string; points: number } {
  const points: Record<string, number> = {};
  for (const [language, clues] of Object.entries(CLUES)) points[language] = clues.reduce((sum, [pattern, worth]) => (pattern.test(text) ? sum + worth : sum), 0);
  // These three add to the language they extend, once there is a real sign of them.
  points.typescript = points.typescript >= 4 ? points.typescript + points.javascript : 0;
  points.cpp = points.cpp >= 5 ? points.cpp + points.c : 0;
  if (points.css && /[\w-]\s*:[^:;{}\n]+;/.test(text) && hasNestedRules(text)) points.scss += 8;
  points.scss = points.scss >= 7 ? points.scss + points.css : 0;
  if (points.dockerfile < 14) points.dockerfile = 0;
  if (/^\s*<(?:!doctype|html|template|script|style|head|body|svg|\?xml)\b/i.test(text)) points.html += 40; // whatever else is in it
  else if (/\bclassName=|\bon[A-Z]\w+=\{|=\{[^{]|=> \(?\s*</.test(text)) points.html = 0; // a component, not a page
  const [language, best] = Object.entries(points).reduce((a, b) => (b[1] > a[1] ? b : a));
  return { language, points: best };
}

/** Enough points to settle it even when the text also reads like a sentence. */
const CERTAIN = 9;
const LIKELY = 4;

export function detectLanguage(element: Element | null, text = "", fallback = "text"): string {
  const page = languageFromPage(element);
  if (page && page !== "plaintext") return page;
  const sample = text.slice(0, 8_000); // plenty to tell, and it runs on every keystroke in the composer
  if (!sample.trim()) return fallback;
  const shape = byShape(sample) ?? (isYaml(sample) ? "yaml" : undefined);
  if (shape) return shape;
  const { language, points } = byClues(sample);
  if (language === "plaintext" || points < LIKELY || (points < CERTAIN && isProseText(sample))) return fallback;
  return language;
}
