/**
 * Upstash SDK Clients & Service Integrations
 * Provides typed clients for Redis, Ratelimit, QStash, Workflow, and Vector.
 */
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import { Client as QStashClient } from "@upstash/qstash";
import { Index as VectorIndex } from "@upstash/vector";

export { Redis } from "@upstash/redis";
export { Ratelimit } from "@upstash/ratelimit";
export { Client as QStashClient } from "@upstash/qstash";
export { Index as VectorIndex } from "@upstash/vector";

export interface UpstashConfig {
  redisUrl?: string;
  redisToken?: string;
  qstashToken?: string;
  vectorUrl?: string;
  vectorToken?: string;
}

/**
 * Creates an Upstash Redis client.
 * Falls back to UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN env vars.
 */
export function createRedisClient(config?: { url?: string; token?: string }) {
  const url = config?.url || (typeof process !== "undefined" ? process.env?.UPSTASH_REDIS_REST_URL : undefined);
  const token = config?.token || (typeof process !== "undefined" ? process.env?.UPSTASH_REDIS_REST_TOKEN : undefined);

  if (!url || !token) {
    return null;
  }

  return new Redis({ url, token });
}

/**
 * Creates an Upstash Ratelimit instance backed by Redis.
 */
export function createRatelimiter(redis: Redis, requests = 10, window = "10 s" as `${number} ms` | `${number} s` | `${number} m` | `${number} h` | `${number} d`) {
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(requests, window),
    analytics: true,
  });
}

/**
 * Creates an Upstash QStash client.
 */
export function createQStashClient(config?: { token?: string }) {
  const token = config?.token || (typeof process !== "undefined" ? process.env?.QSTASH_TOKEN : undefined);
  if (!token) {
    return null;
  }
  return new QStashClient({ token });
}

/**
 * Creates an Upstash Vector client for vector indexing / embeddings search.
 */
export function createVectorIndex(config?: { url?: string; token?: string }) {
  const url = config?.url || (typeof process !== "undefined" ? process.env?.UPSTASH_VECTOR_REST_URL : undefined);
  const token = config?.token || (typeof process !== "undefined" ? process.env?.UPSTASH_VECTOR_REST_TOKEN : undefined);

  if (!url || !token) {
    return null;
  }

  return new VectorIndex({ url, token });
}
