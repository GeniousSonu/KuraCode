/**
 * Free sharing: the snippet travels inside the link itself.
 *
 *   https://app.example/s#1<base64url(deflate(json))>
 *
 * Browsers never send the part after `#` to a server, so nobody but the people who have
 * the link can read the code. It needs no account and works offline. Short, revocable
 * links with an expiry date are the Pro version (packages/api/src/shares.ts).
 */

export interface SharedSnippet {
  title: string;
  code: string;
  language: string;
  sourceUrl: string;
}

/** Longer links get cut off by chat apps and some proxies. */
export const MAX_LINK_CHARS = 8_000;
const MAX_CODE_CHARS = 256 * 1024;
const VERSION = "1";

export class LinkTooLongError extends Error {
  constructor() {
    super("This snippet is too long to fit inside a link.");
    this.name = "LinkTooLongError";
  }
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Only http(s) survives, so a shared "source" can never be a javascript: URL. */
export function safeHttpUrl(value: unknown): string {
  try {
    const url = new URL(text(value, 2048));
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

/** Cleans anything that came from outside: a link, the API, an imported file. */
export function toSharedSnippet(raw: unknown): SharedSnippet | null {
  const s = raw as Partial<Record<keyof SharedSnippet, unknown>> | null;
  if (!s || typeof s !== "object" || typeof s.code !== "string" || !s.code.trim()) return null;
  return {
    title: text(s.title, 300) || "Shared snippet",
    code: text(s.code, MAX_CODE_CHARS),
    language: text(s.language, 40) || "plaintext",
    sourceUrl: safeHttpUrl(s.sourceUrl),
  };
}

async function pump(bytes: Uint8Array, transform: CompressionStream | DecompressionStream, maxBytes: number): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(transform as unknown as ReadableWritablePair<Uint8Array, Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("Too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** The `#` part of a share link. Throws LinkTooLongError when it wouldn't survive being pasted around. */
export async function encodeShare(snippet: SharedSnippet): Promise<string> {
  const json = JSON.stringify([snippet.title, snippet.language, snippet.code, snippet.sourceUrl]);
  const packed = await pump(new TextEncoder().encode(json), new CompressionStream("deflate-raw"), Infinity);
  if (packed.length > MAX_LINK_CHARS) throw new LinkTooLongError();
  const encoded = VERSION + btoa(String.fromCharCode(...packed)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  if (encoded.length > MAX_LINK_CHARS) throw new LinkTooLongError();
  return encoded;
}

/** Null for anything that isn't a complete, readable share link. */
export async function decodeShare(fragment: string): Promise<SharedSnippet | null> {
  const body = fragment.replace(/^#/, "");
  if (body[0] !== VERSION || body.length > MAX_LINK_CHARS * 2) return null;
  try {
    const packed = Uint8Array.from(atob(body.slice(1).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    // Capped while inflating, so a tiny link can't expand into gigabytes.
    const json = new TextDecoder().decode(await pump(packed, new DecompressionStream("deflate-raw"), MAX_CODE_CHARS * 4));
    const [title, language, code, sourceUrl] = JSON.parse(json) as unknown[];
    return toSharedSnippet({ title, language, code, sourceUrl });
  } catch {
    return null;
  }
}
