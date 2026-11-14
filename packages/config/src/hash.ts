/**
 * Deterministic Content Hashing & Whitespace Normalization (DUP-1)
 *
 * Normalizes line endings and surrounding whitespace for comparison only;
 * stored snippet text retains byte-exact code layout.
 */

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

  const p1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const p2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `h_${p1}${p2}`;
}

/**
 * Deterministically derives the personal workspace ID from a user ID.
 * Produces an invariant 16-hex hash prefix 'ws_personal_' across all platforms
 * (Node.js API, web app, extension background and popup).
 */
export function getPersonalWorkspaceId(userId: string): string {
  if (!userId) return "ws_personal_default";
  let h1 = 0x811c9dc5;
  let h2 = 0x84222325;

  for (let i = 0; i < userId.length; i++) {
    const ch = userId.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch >> 8), 0x01000193);
  }

  const p1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const p2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `ws_personal_${p1}${p2}`;
}
