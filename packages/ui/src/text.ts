import { titleFromCode } from "@kuracode/config/auto-title";
import { detectLanguage } from "@kuracode/config/detect";
import { normalizeLanguage } from "@kuracode/config/highlight";
import { containsSecrets } from "@kuracode/config/secret-scanner";

/** The dot in front of a language. */
export const DOTS: Record<string, string> = {
  javascript: "#f1e05a", typescript: "#4c8dd6", python: "#4b8bbe", go: "#22b8d6", rust: "#dea584", java: "#c2873a", kotlin: "#a97bff", swift: "#f05138", c: "#8a8f98", cpp: "#f34b7d",
  csharp: "#3aa655", php: "#7a86c4", ruby: "#d0463b", html: "#e34c26", css: "#8a63d2", scss: "#c6538c", sql: "#e08e45", bash: "#7ac943", powershell: "#2f7fd1", json: "#9aa4b2",
  yaml: "#d05b5b", toml: "#b06a3b", dockerfile: "#3b8eea", markdown: "#7c8896", graphql: "#e10098", lua: "#5a67d8", ini: "#9aa4b2", plaintext: "#7c8896",
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Short and scannable in a list: "now", "5m", "3h", "2d", then a date. */
export function timeAgo(ms: number, now = Date.now()): string {
  if (!ms || ms < 1e11) return ""; // unknown: migrated from versions that didn't store it
  const age = Math.max(0, now - ms);
  if (age < MINUTE) return "now";
  if (age < HOUR) return `${Math.floor(age / MINUTE)}m`;
  if (age < DAY) return `${Math.floor(age / HOUR)}h`;
  if (age < 7 * DAY) return `${Math.floor(age / DAY)}d`;
  const sameYear = new Date(ms).getFullYear() === new Date(now).getFullYear();
  return new Date(ms).toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { year: "numeric", month: "short", day: "numeric" });
}

/** The same inside a sentence: "just now", "5m ago", "on Dec 2". */
export function agoText(ms: number): string {
  const ago = timeAgo(ms);
  return ago === "now" ? "just now" : /^\d+[mhd]$/.test(ago) ? `${ago} ago` : `on ${ago}`;
}

export const fullTime = (ms: number): string => (ms > 1e11 ? new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");

export const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const guessLanguage = (code: string): string => (code.trim() ? normalizeLanguage(detectLanguage(null, code.slice(0, 20_000), "plaintext")) : "plaintext");

/** Never a credential that happens to be in the code. */
export function guessTitle(code: string, language: string): string {
  const title = titleFromCode(code.slice(0, 20_000), language);
  return !title || containsSecrets(title) ? "Untitled snippet" : title;
}

/** A link that scrolls to the code on its page, where the browser can. A wrong guess just opens the page. */
export function linkToCode(url: string, code: string): string {
  const line = code.split("\n").map((l) => l.trim()).find((l) => l.length >= 8 && l.length <= 120);
  return !line || url.includes("#:~:") ? url : `${url}${url.includes("#") ? "" : "#"}:~:text=${encodeURIComponent(line).replace(/-/g, "%2D")}`;
}

export const parseTags = (input: string): string[] => [...new Set(input.split(/[,\s]+/).map((t) => t.replace(/^#+/, "").trim().slice(0, 48)).filter(Boolean))].slice(0, 30);

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
export const MOD = isMac ? "⌘" : "Ctrl";

export const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "snippets";
