/**
 * Rate limits, per IP address. Upstash Redis shares the counts between serverless
 * instances; without it, or when it is down, each instance counts for itself.
 */
import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { MemoryRateLimiter, UpstashRedisAdapter, type IRateLimiter } from "@kuracode/adapters";
import { HttpError } from "./http.ts";

let memory = new MemoryRateLimiter();
let redis: IRateLimiter | null | undefined;

function shared(): IRateLimiter | null {
  if (redis === undefined) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    redis = url && token && !process.env.DISABLE_RATELIMIT_REDIS ? new UpstashRedisAdapter({ url, token }) : null;
  }
  return redis;
}

/** Vercel sets x-real-ip itself, so a client can't spoof it. Stored only as a hash. */
function clientKey(req: IncomingMessage): string {
  const ip = String(req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown");
  return createHash("sha256").update(`kuracode:${ip}`).digest("hex").slice(0, 20);
}

export async function rateLimit(req: IncomingMessage, name: string, max: number, windowSeconds: number): Promise<void> {
  const key = `${name}:${clientKey(req)}`;
  const store = shared();
  const result =
    (store && (await store.limit(key, max, windowSeconds).catch(() => null))) || (await memory.limit(key, max, windowSeconds));
  if (!result.success) {
    throw new HttpError(429, "Too many attempts. Wait a moment, then try again.", "rate_limited", Math.max(1, Math.ceil(result.resetMs / 1000)));
  }
}

/** Test hook. */
export function resetRateLimitsForTests(): void {
  memory = new MemoryRateLimiter();
  redis = undefined;
}
