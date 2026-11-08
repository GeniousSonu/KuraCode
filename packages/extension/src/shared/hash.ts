/**
 * Deterministic Content Hashing & Whitespace Normalization (DUP-1)
 *
 * Normalizes line endings and surrounding whitespace for comparison only;
 * stored snippet text retains byte-exact code layout.
 */

import type { Snippet } from "./types";

/**
 * Normalizes whitespace and line endings for comparison only:
 * - Converts CRLF and CR to LF
 * - Trims trailing whitespace from each line
 * - Trims leading and trailing empty lines
 * - Does NOT alter tabs/indentation on code lines
 */
export function normalizeContentForHash(text: string): string {
  if (!text) return "";
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd());

  // Trim leading and trailing empty lines while preserving indentation of code lines
  while (lines.length > 0 && lines[0].trim() === "") {
    lines.shift();
  }
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") {
    lines.pop();
  }

  return lines.join("\n");
}

/**
 * Computes a deterministic 64-bit FNV-1a hash formatted as hex with 'h_' prefix.
 * Synchronous, zero-dependency, works identically in node, browser, and workers.
 */
export function computeContentHash(text: string): string {
  const normalized = normalizeContentForHash(text);
  if (!normalized) return "h_empty";

  let h1 = 0x811c9dc5;
  let h2 = 0x84222325;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch >> 8), 0x01000193);
  }

  const part1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const part2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `h_${part1}${part2}`;
}

/**
 * Checks if a snippet with identical normalized content exists within the target workspace.
 * Ignores soft-deleted snippets in Trash.
 */
export function findDuplicateInWorkspace(
  text: string,
  targetWorkspaceId: string | null,
  snippets: Snippet[]
): Snippet | undefined {
  const hash = computeContentHash(text);
  if (hash === "h_empty") return undefined;

  const targetWs = targetWorkspaceId ?? null;

  return snippets.find((s) => {
    if (s.deletedAt) return false; // Ignore items in Trash
    const sWs = s.workspaceId ?? null;
    if (sWs !== targetWs) return false; // Workspace-scoped only

    // Match by contentHash, or compute on the fly if legacy snippet lacked contentHash
    const sHash = s.contentHash || computeContentHash(s.code || s.raw || "");
    return sHash === hash;
  });
}
