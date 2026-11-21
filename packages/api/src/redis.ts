/**
 * Serverless Upstash Redis Client for KuraCode API
 * Clean HTTP-based Redis REST client with zero native dependencies.
 */

function getRedisConfig(): { url: string; token: string } | null {
  const rawUrl = process.env.UPSTASH_REDIS_REST_URL || "";
  const rawToken = process.env.UPSTASH_REDIS_REST_TOKEN || "";
  const url = rawUrl.trim().replace(/^["']|["']$/g, "");
  const token = rawToken.trim().replace(/^["']|["']$/g, "");
  if (!url || !token) return null;
  return { url, token };
}

export async function redisGet<T = any>(key: string): Promise<T | null> {
  const cfg = getRedisConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.result === null || data.result === undefined) return null;
    try {
      return JSON.parse(data.result);
    } catch {
      return data.result as T;
    }
  } catch {
    return null;
  }
}

export async function redisSet(key: string, value: any, ttlSeconds?: number): Promise<boolean> {
  const cfg = getRedisConfig();
  if (!cfg) return false;
  try {
    const valStr = typeof value === "string" ? value : JSON.stringify(value);
    const ttlQuery = ttlSeconds ? `?EX=${ttlSeconds}` : "";
    const res = await fetch(`${cfg.url}/set/${encodeURIComponent(key)}/${encodeURIComponent(valStr)}${ttlQuery}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function redisDel(key: string): Promise<boolean> {
  const cfg = getRedisConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/del/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}
