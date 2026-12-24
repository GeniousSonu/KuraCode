/** Account overview, signed-in devices, erasure, and the daily housekeeping. */
import { query } from "./db.ts";
import { endAllSignIns, type AuthUser } from "./device-auth.ts";
import { getEntitlements, upgradeUrl } from "./entitlements.ts";
import { HttpError, epochMs, num } from "./http.ts";
import { pingUsers } from "./realtime.ts";
import { listAccess, memberIds } from "./workspaces.ts";

/** Stored size, so compression counts in the user's favour. */
export async function getUsage(userId: string): Promise<{ snippets: number; bytes: number }> {
  const [row] = await query<{ snippets: unknown; bytes: unknown }>(
    `SELECT count(*) AS snippets, coalesce(sum(pg_column_size(code) + coalesce(pg_column_size(raw), 0)), 0) AS bytes
     FROM public.snippets WHERE user_id = $1 AND purged_at IS NULL`,
    [userId]
  );
  return { snippets: Number(row.snippets), bytes: Number(row.bytes) };
}

export async function getAccount(user: AuthUser, deviceId: string) {
  const [entitlements, usage, devices] = await Promise.all([
    getEntitlements(user.id),
    getUsage(user.id),
    query<any>(
      `SELECT id, device_name AS name, platform, ${epochMs("last_seen_at")} AS "lastSeenAt", ${epochMs("created_at")} AS "createdAt"
       FROM public.devices WHERE user_id = $1 AND revoked = FALSE AND last_seen_at > NOW() - INTERVAL '30 days' ORDER BY last_seen_at DESC`,
      [user.id]
    ),
  ]);
  return {
    user, entitlements, usage, upgradeUrl: upgradeUrl(),
    devices: devices.map((d) => ({ ...d, lastSeenAt: num(d.lastSeenAt), createdAt: num(d.createdAt), current: d.id === deviceId })),
  };
}

export async function deleteAccount(user: AuthUser, body: any): Promise<{ success: true; signInRemoved: boolean }> {
  if (!user.email || String(body?.confirm ?? "").trim().toLowerCase() !== user.email.toLowerCase()) {
    throw new HttpError(400, "Type your account's email address to confirm.", "confirmation_required");
  }
  const everyoneAffected = await memberIds((await listAccess(user.id)).map((a) => a.id));
  // First the door, then the house: a browser that is still signed in would fill the account again.
  await endAllSignIns(user.id);
  await query("DELETE FROM public.share_codes WHERE created_by = $1", [user.id]); // from versions before 0.10
  await query("SELECT public.erase_account($1)", [user.id]);
  await pingUsers(everyoneAffected, null);
  return { success: true, signInRemoved: await removeSignIn(user.id) };
}

/**
 * Deletes the sign-in record itself (id, email address, name), with its sessions. On Supabase the API's database
 * user may do that. If it may not, the service-role key can. Without that too, the app tells the person to write to support.
 */
async function removeSignIn(userId: string): Promise<boolean> {
  try {
    if ((await query("DELETE FROM auth.users WHERE id::text = $1 RETURNING id", [userId])).length) return true;
  } catch (err) {
    console.warn("[KuraCode API] the database didn't let go of a sign-in record:", (err as Error).message);
  }
  const url = (process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return false;
  const res = await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(5_000),
  }).catch(() => null);
  return Boolean(res?.ok);
}

/**
 * Real database activity, so Supabase's free plan doesn't pause the project, plus clean-up.
 * Public because it does the same harmless thing for everyone, at most once an hour.
 */
export async function runMaintenance(): Promise<{ ran: boolean; beats: number; lastRunAt: number }> {
  const [beat] = await query<any>(
    `UPDATE public.keepalive_heartbeat SET last_beat_at = NOW(), beat_count = beat_count + 1, source = 'api'
     WHERE id = 1 AND last_beat_at < NOW() - INTERVAL '1 hour' RETURNING beat_count, ${epochMs("last_beat_at")} AS at`
  );
  if (beat) {
    await query("DELETE FROM public.device_auth_sessions WHERE expires_at < NOW() - INTERVAL '1 day'");
    await query("DELETE FROM public.shares WHERE coalesce(revoked_at, expires_at) < NOW() - INTERVAL '30 days'");
    await query("DELETE FROM public.invitations WHERE coalesce(revoked_at, expires_at) < NOW() - INTERVAL '30 days'");
    // Except the notes that an account was deleted (endAllSignIns): a browser may come back after months.
    await query("DELETE FROM public.devices WHERE last_seen_at < NOW() - INTERVAL '60 days' AND id NOT LIKE 'erased:%'");
    return { ran: true, beats: Number(beat.beat_count), lastRunAt: Number(beat.at) };
  }
  const [last] = await query<any>(`SELECT beat_count, ${epochMs("last_beat_at")} AS at FROM public.keepalive_heartbeat WHERE id = 1`);
  return { ran: false, beats: Number(last?.beat_count ?? 0), lastRunAt: Number(last?.at ?? 0) };
}
