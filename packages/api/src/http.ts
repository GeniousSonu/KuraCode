/** Shared request helpers. */
import { randomBytes } from "node:crypto";

export class HttpError extends Error {
  status: number;
  code?: string;
  retryAfter?: number;
  constructor(status: number, message: string, code?: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

/** bigint columns arrive as strings; NULL stays null. */
export const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export const epochMs = (col: string): string => `(EXTRACT(EPOCH FROM ${col}) * 1000)::bigint`;

// No 0/O, 1/I/L, U or vowels: easy to read aloud, and never spells a word.
const CODE_ALPHABET = "BCDFGHJKMNPQRSTVWXYZ23456789";

/** `groups` blocks of four characters, about 19 bits each. */
export function randomCode(groups: number): string {
  let out = "";
  while (out.length < groups * 4) {
    // Rejection sampling keeps every character equally likely.
    for (const b of randomBytes(16)) {
      if (b < 252 && out.length < groups * 4) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
    }
  }
  return out.match(/.{4}/g)!.join("-");
}

/** What a person typed or pasted, back in canonical form ("" when it can't be a code). */
export function normalizeCode(input: unknown, groups: number): string {
  const raw = str(input, 64).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return raw.length === groups * 4 ? raw.match(/.{4}/g)!.join("-") : "";
}
