/** Short share links: a frozen copy of one snippet, with an expiry date and a kill switch. */
import { PRO_LIMITS } from "@kuracode/config/plans";
import { toSharedSnippet, type SharedSnippet } from "@kuracode/config/share-link";
import { getAppUrls } from "@kuracode/config/urls";
import { query } from "./db.ts";
import { HttpError, epochMs, normalizeCode, num, randomCode } from "./http.ts";

const ID_GROUPS = 3;
const EXPIRY_DAYS = new Set([1, 7, 30]);
const LIVE = "revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())";

export interface Share {
  id: string;
  url: string;
  title: string;
  language: string;
  createdAt: number;
  expiresAt: number | null;
  views: number;
}

const COLUMNS = `id, title, language, views, ${epochMs("created_at")} AS "createdAt", ${epochMs("expires_at")} AS "expiresAt"`;
const toShare = (r: any): Share => ({
  id: r.id, url: getAppUrls().shareUrl(r.id), title: r.title, language: r.language,
  createdAt: Number(r.createdAt), expiresAt: num(r.expiresAt), views: Number(r.views),
});

export async function createShare(userId: string, body: any): Promise<Share> {
  const snippet = toSharedSnippet(body?.snippet);
  if (!snippet) throw new HttpError(400, "There is no code to share.");
  const days = body?.expiresInDays ?? null;
  if (days !== null && !EXPIRY_DAYS.has(days)) throw new HttpError(400, "expiresInDays must be 1, 7, 30 or null.");
  const [{ count }] = await query<{ count: unknown }>(`SELECT count(*) AS count FROM public.shares WHERE user_id = $1 AND ${LIVE}`, [userId]);
  if (Number(count) >= PRO_LIMITS.activeShares) {
    throw new HttpError(409, `You have ${PRO_LIMITS.activeShares} active links. Revoke one to create another.`, "limit_reached");
  }
  const [row] = await query(
    `INSERT INTO public.shares (id, user_id, title, code, language, source_url, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW() + $7::int * INTERVAL '1 day') RETURNING ${COLUMNS}`,
    [randomCode(ID_GROUPS), userId, snippet.title, snippet.code, snippet.language, snippet.sourceUrl, days]
  );
  return toShare(row);
}

export async function listShares(userId: string): Promise<{ shares: Share[] }> {
  const rows = await query(`SELECT ${COLUMNS} FROM public.shares WHERE user_id = $1 AND ${LIVE} ORDER BY created_at DESC`, [userId]);
  return { shares: rows.map(toShare) };
}

export async function openShare(id: string): Promise<{ snippet: SharedSnippet; expiresAt: number | null }> {
  const [row] = await query<any>(
    `UPDATE public.shares SET views = views + 1 WHERE id = $1 AND ${LIVE}
     RETURNING title, code, language, source_url, ${epochMs("expires_at")} AS "expiresAt"`,
    [normalizeCode(id, ID_GROUPS)]
  );
  // One answer for wrong, expired and revoked: nothing to learn from guessing.
  if (!row) throw new HttpError(404, "This link has expired, was revoked, or never existed.", "not_found");
  return { snippet: { title: row.title, code: row.code, language: row.language, sourceUrl: row.source_url }, expiresAt: num(row.expiresAt) };
}

export async function revokeShare(userId: string, id: string): Promise<void> {
  await query("UPDATE public.shares SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL", [normalizeCode(id, ID_GROUPS), userId]);
}
