/**
 * Rate limits, per IP address. Upstash Redis shares the counts between serverless
 * instances; without it, or when it is down, each instance counts for itself.
 */
import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { HttpError } from "./http.ts";

interface Count {
  allowed: boolean;
  /** Seconds until the next attempt can succeed. */
  wait: number;
}

const PAUSE_MS = 15_000;
let attempts = new Map<string, number[]>();
let pausedUntil = 0;

function countHere(key: string, max: number, windowSeconds: number): Count {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((t) => t > now - windowSeconds * 1000);
  const allowed = recent.length < max;
  if (allowed) recent.push(now);
  attempts.delete(key); // so that the first key of the map is the one unused for longest
  attempts.set(key, recent);
  if (attempts.size > 10_000) attempts.delete(attempts.keys().next().value!);
  return { allowed, wait: Math.ceil((recent[0] + windowSeconds * 1000 - now) / 1000) };
}

/** Null when Upstash isn't set up or doesn't answer. After a failure it is left alone for a while, so nobody waits for it. */
async function countShared(key: string, max: number, windowSeconds: number): Promise<Count | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || process.env.DISABLE_RATELIMIT_REDIS || Date.now() < pausedUntil) return null;
  try {
    const name = `ratelimit:${key}`;
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      // NX: the time is set once, so a counter always ends.
      body: JSON.stringify([["INCR", name], ["EXPIRE", name, windowSeconds, "NX"], ["TTL", name]]),
      signal: AbortSignal.timeout(2000),
    });
    const answers = (await res.json()) as Array<{ result?: number; error?: string }>;
    const count = Array.isArray(answers) ? answers[0]?.result : undefined;
    if (typeof count !== "number") throw new Error(`HTTP ${res.status} ${JSON.stringify(answers).slice(0, 200)}`);
    const left = answers[2]?.result ?? 0;
    return { allowed: count <= max, wait: left > 0 ? left : windowSeconds };
  } catch (err) {
    pausedUntil = Date.now() + PAUSE_MS;
    console.warn("[KuraCode API] Upstash doesn't answer, counting per instance:", (err as Error).message);
    return null;
  }
}

/** Vercel sets x-real-ip itself, so a client can't spoof it. Stored only as a hash. */
function clientKey(req: IncomingMessage): string {
  const ip = String(req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown");
  return createHash("sha256").update(`kuracode:${ip}`).digest("hex").slice(0, 20);
}

export async function rateLimit(req: IncomingMessage, name: string, max: number, windowSeconds: number): Promise<void> {
  const key = `${name}:${clientKey(req)}`;
  const { allowed, wait } = (await countShared(key, max, windowSeconds)) ?? countHere(key, max, windowSeconds);
  if (!allowed) throw new HttpError(429, "Too many attempts. Wait a moment, then try again.", "rate_limited", Math.max(1, wait));
}

/** Test hook. */
export function resetRateLimitsForTests(): void {
  attempts = new Map();
  pausedUntil = 0;
}
