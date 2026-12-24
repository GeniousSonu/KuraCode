/** Live-update pings through Supabase Realtime Broadcast (docs/LIVE.md, section 3). */
import type { RealtimeConfig } from "@kuracode/config/realtime";
import { hmacHex } from "./device-auth.ts";

function project(): { url: string; key: string } | null {
  if (process.env.DISABLE_REALTIME || process.env.DISABLE_DB_CLOUD) return null;
  const url = (process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_ANON_KEY || process.env.PUBLIC_SUPABASE_ANON_KEY || "";
  return url && key ? { url, key } : null;
}

/** Private because it can't be guessed: only this server can compute it from a user id. */
const topicFor = (userId: string): string => `kc-${hmacHex(`realtime:${userId}`).slice(0, 40)}`;

export function realtimeFor(userId: string): RealtimeConfig | null {
  const p = project();
  if (!p) return null;
  return { url: `${p.url.replace(/^http/, "ws")}/realtime/v1/websocket?apikey=${encodeURIComponent(p.key)}&vsn=1.0.0`, topic: topicFor(userId) };
}

/** Tells every device of these accounts to pull. Best effort: clients also poll. */
export async function pingUsers(userIds: Iterable<string>, from: string | null): Promise<void> {
  const p = project();
  const messages = [...new Set(userIds)].map((id) => ({ topic: topicFor(id), event: "changed", payload: { from }, private: false }));
  if (!p || messages.length === 0) return;
  try {
    const res = await fetch(`${p.url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: p.key, "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
      signal: AbortSignal.timeout(2_000),
    });
    if (!res.ok) console.warn(`[KuraCode API] realtime ping refused: HTTP ${res.status}`);
  } catch (err: any) {
    console.warn("[KuraCode API] realtime ping failed:", err?.message);
  }
}
