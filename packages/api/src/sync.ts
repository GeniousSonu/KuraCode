/**
 * Sync engine: last-writer-wins replication of snippets and workspaces (docs/LIVE.md, section 3).
 *
 *  - Every record carries `updatedAt` (client clock, ms). A write is accepted only when it is
 *    strictly newer than the stored one, so a stale device can't overwrite a fresher edit.
 *  - Every accepted write gets a new `rev` from one global sequence, and clients pull `rev >
 *    cursor`. Writers take a lock before drawing a rev, so revs commit in order and a pull can
 *    never step over a row that commits late.
 *  - Permanent deletes are tombstones (`purged: true`, content cleared) so they propagate.
 *  - What a caller may read or change comes from listAccess(); every statement is scoped to it.
 */
import { createHash } from "node:crypto";
import { computeContentHash, getPersonalWorkspaceId } from "@kuracode/config/hash";
import { PRO_LIMITS, SNIPPET_ORIGINS } from "@kuracode/config/plans";
import type { RejectReason } from "@kuracode/config/sync-protocol";
import { PERSONAL_WORKSPACE_NAME } from "@kuracode/config/workspaces";
import { getUsage } from "./account.ts";
import { query } from "./db.ts";
import { getEntitlements, requirePro } from "./entitlements.ts";
import { HttpError, epochMs, num, str } from "./http.ts";
import { pingUsers, realtimeFor } from "./realtime.ts";
import { canEdit, isShared, listAccess, memberIds, type Access } from "./workspaces.ts";

export interface SnippetRecord {
  id: string;
  workspaceId: string;
  title: string;
  code: string;
  /** "" = same as code. Null = the client didn't send it, so keep what is stored. */
  raw: string | null;
  note: string | null;
  heading: string | null;
  language: string;
  tags: string[];
  domain: string;
  sourceUrl: string;
  pageTitle: string;
  pinned: boolean;
  origin: string;
  contentHash: string;
  deletedAt: number | null;
  purged: boolean;
  createdAt: number;
  updatedAt: number;
}

interface WorkspaceRecord {
  id: string;
  name: string;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export const SYNC_LIMITS = {
  batch: 500,
  pullPage: 500,
  code: 256 * 1024,
  note: 10_000,
  title: 300,
  tags: 30,
  tag: 48,
  text: 2048,
};

const ORIGINS = new Set<string>(SNIPPET_ORIGINS);
const LEGACY_PERSONAL_IDS = new Set(["ws_personal", "ws-personal", "personal"]);
const ID_RE = /^[\w.:-]{1,128}$/;
// Clients with a clock far in the future would win every conflict forever.
const MAX_CLOCK_SKEW_MS = 60_000;

/** Null when the client didn't send the field at all. */
const optional = (v: unknown, max: number): string | null => (typeof v === "string" ? v.slice(0, max) : null);
const ms = (v: unknown): number | null => {
  const n = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : typeof v === "number" ? v : NaN;
  if (Number.isFinite(n) && n > 0) return Math.round(n);
  if (typeof v === "string") {
    const parsed = Date.parse(v);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};
const clock = (v: unknown, fallback: number) => Math.min(ms(v) ?? fallback, Date.now() + MAX_CLOCK_SKEW_MS);

type Rejection = { id: string; reason: RejectReason };

function cleanSnippet(x: any, personalWsId: string, knownWs: Set<string>): SnippetRecord | Rejection | null {
  if (!x || typeof x !== "object" || typeof x.id !== "string" || !ID_RE.test(x.id)) return null;
  const purged = x.purged === true;
  const code = purged ? "" : str(x.code, Infinity);
  if (code.length > SYNC_LIMITS.code) return { id: x.id, reason: "code_too_large" };
  const raw = purged ? "" : optional(x.raw, SYNC_LIMITS.code);
  const createdAt = ms(x.createdAt) ?? Date.now();
  const wsRaw = typeof x.workspaceId === "string" ? x.workspaceId : "";
  const context = x.context && typeof x.context === "object" ? x.context : {};
  return {
    id: x.id,
    workspaceId: wsRaw && knownWs.has(wsRaw) && !LEGACY_PERSONAL_IDS.has(wsRaw) ? wsRaw : personalWsId,
    title: purged ? "" : str(x.title, SYNC_LIMITS.title) || "Untitled",
    code,
    raw: raw === code ? "" : raw,
    note: purged ? "" : optional(x.note, SYNC_LIMITS.note),
    heading: purged ? "" : optional(x.heading ?? context.heading, 500),
    language: str(x.language, 40) || "plaintext",
    tags: purged || !Array.isArray(x.tags)
      ? []
      : [...new Set(x.tags.filter((t: unknown) => typeof t === "string" && t.trim()).map((t: string) => t.trim().slice(0, SYNC_LIMITS.tag)))].slice(0, SYNC_LIMITS.tags) as string[],
    domain: purged ? "" : str(x.domain ?? context.domain, 255),
    sourceUrl: purged ? "" : str(x.sourceUrl ?? context.sourceUrl, SYNC_LIMITS.text),
    pageTitle: purged ? "" : str(x.pageTitle ?? context.pageTitle, 500),
    pinned: !purged && Boolean(x.pinned),
    origin: ORIGINS.has(x.origin) ? x.origin : "paste",
    contentHash: purged ? "" : str(x.contentHash, 80) || computeContentHash(code),
    deletedAt: purged ? (ms(x.deletedAt) ?? Date.now()) : ms(x.deletedAt),
    purged,
    createdAt,
    updatedAt: clock(x.updatedAt, createdAt),
  };
}

function cleanWorkspace(x: any): WorkspaceRecord | null {
  if (!x || typeof x !== "object" || typeof x.id !== "string" || !ID_RE.test(x.id)) return null;
  // Personal workspaces are server-owned; never let a client create one (or squat on its id).
  if (x.isPersonal || LEGACY_PERSONAL_IDS.has(x.id) || x.id.startsWith("ws_personal")) return null;
  const createdAt = ms(x.createdAt) ?? Date.now();
  return {
    id: x.id,
    name: str(x.name, 120).trim() || "Untitled workspace",
    deletedAt: ms(x.deletedAt),
    createdAt,
    updatedAt: clock(x.updatedAt, createdAt),
  };
}

/** Keep one record per id (the newest): a batch may not touch a row twice. */
function dedupe<T extends { id: string; updatedAt: number }>(rows: T[]): T[] {
  const byId = new Map<string, T>();
  for (const r of rows) {
    const cur = byId.get(r.id);
    if (!cur || r.updatedAt > cur.updatedAt) byId.set(r.id, r);
  }
  return [...byId.values()];
}

// ---------------------------------------------------------------------------
// SQL
// ---------------------------------------------------------------------------

/** Held until the statement commits. Every rev is drawn while holding it, so revs commit in order. */
const REV_LOCK = "rev_lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(727002))";
const NEXT_REV = "nextval('public.kuracode_sync_rev')";
const toTimestamp = (col: string) => `CASE WHEN ${col} IS NULL THEN NULL ELSE to_timestamp(${col} / 1000.0) END`;

// The server is the only writer of the personal workspace's name.
const ENSURE_PERSONAL_SQL = `
  INSERT INTO public.workspaces (id, name, owner_id, is_personal, client_updated_at)
  VALUES ($1, $3, $2, TRUE, 0)
  ON CONFLICT (id) DO NOTHING`;

/** $1 caller, $2 records, $3 workspaces the caller administers. */
const UPSERT_WORKSPACES_SQL = `
  WITH ${REV_LOCK}
  INSERT INTO public.workspaces AS w
    (id, name, owner_id, is_personal, deleted_at, client_updated_at, created_at, updated_at, rev)
  SELECT x.id, x.name, $1, FALSE, ${toTimestamp('x."deletedAt"')}, x."updatedAt", to_timestamp(x."createdAt" / 1000.0), NOW(), ${NEXT_REV}
  FROM rev_lock, jsonb_to_recordset($2::jsonb) AS x(id text, name text, "deletedAt" bigint, "updatedAt" bigint, "createdAt" bigint)
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    -- Admins may rename a workspace; only its owner may delete or restore it.
    deleted_at = CASE WHEN w.owner_id = $1 THEN EXCLUDED.deleted_at ELSE w.deleted_at END,
    client_updated_at = EXCLUDED.client_updated_at,
    updated_at = NOW(),
    rev = ${NEXT_REV}
  WHERE w.is_personal = FALSE
    AND (w.owner_id = $1 OR w.id = ANY($3::text[]))
    AND w.client_updated_at < EXCLUDED.client_updated_at
  RETURNING id`;

/** $1 caller, $2 records, $3 workspaces the caller may edit, $4 workspaces with other members. */
const UPSERT_SNIPPETS_SQL = `
  WITH ${REV_LOCK}
  INSERT INTO public.snippets AS s
    (id, user_id, workspace_id, title, code, raw, note, heading, language, tags, domain, source_url, page_title,
     pinned, origin, content_hash, deleted_at, purged_at, client_updated_at, created_at, updated_at, rev)
  SELECT x.id, $1, x."workspaceId", x.title, x.code, x.raw, x.note, x.heading, x.language, x.tags, x.domain, x."sourceUrl", x."pageTitle",
         x.pinned, x.origin, x."contentHash", ${toTimestamp('x."deletedAt"')}, CASE WHEN x.purged THEN NOW() ELSE NULL END,
         x."updatedAt", to_timestamp(x."createdAt" / 1000.0), NOW(), ${NEXT_REV}
  FROM rev_lock, jsonb_to_recordset($2::jsonb) AS x(
    id text, "workspaceId" text, title text, code text, raw text, note text, heading text, language text, tags text[],
    domain text, "sourceUrl" text, "pageTitle" text, pinned boolean, origin text, "contentHash" text,
    "deletedAt" bigint, purged boolean, "updatedAt" bigint, "createdAt" bigint)
  ON CONFLICT (id) DO UPDATE SET
    -- A tombstone carries no workspace; it applies wherever the snippet is.
    workspace_id = CASE WHEN EXCLUDED.purged_at IS NULL THEN EXCLUDED.workspace_id ELSE s.workspace_id END,
    title = EXCLUDED.title,
    code = EXCLUDED.code,
    raw = COALESCE(EXCLUDED.raw, s.raw),
    note = COALESCE(EXCLUDED.note, s.note),
    heading = COALESCE(EXCLUDED.heading, s.heading),
    language = EXCLUDED.language,
    tags = EXCLUDED.tags,
    domain = EXCLUDED.domain,
    source_url = EXCLUDED.source_url,
    page_title = EXCLUDED.page_title,
    pinned = EXCLUDED.pinned,
    origin = EXCLUDED.origin,
    content_hash = EXCLUDED.content_hash,
    deleted_at = EXCLUDED.deleted_at,
    purged_at = EXCLUDED.purged_at,
    client_updated_at = EXCLUDED.client_updated_at,
    updated_at = NOW(),
    rev = ${NEXT_REV}
  WHERE s.purged_at IS NULL
    AND s.client_updated_at < EXCLUDED.client_updated_at
    -- Theirs to change: it is in a workspace they may edit, or it is their own and not in a
    -- team they have left or can only read.
    AND (s.workspace_id = ANY($3::text[]) OR (s.user_id = $1 AND NOT EXISTS (
      SELECT 1 FROM public.workspace_members m
      WHERE m.workspace_id = s.workspace_id AND m.user_id = $1 AND (m.left_at IS NOT NULL OR m.role = 'viewer'))))
    -- Moving across a shared boundary would leave stale copies with teammates; clients copy instead.
    AND (EXCLUDED.purged_at IS NOT NULL OR s.workspace_id IS NOT DISTINCT FROM EXCLUDED.workspace_id
         OR NOT (COALESCE(s.workspace_id, '') = ANY($4::text[]) OR EXCLUDED.workspace_id = ANY($4::text[])))
  RETURNING id, workspace_id AS "workspaceId"`;

/** Snippets ($1) may read: in a workspace they can reach, or their own unless it is in a team they left. */
const readableIn = (workspaces: string) => `
    (s.workspace_id = ANY(${workspaces}::text[]) OR (s.user_id = $1 AND NOT EXISTS (
      SELECT 1 FROM public.workspace_members m
      WHERE m.workspace_id = s.workspace_id AND m.user_id = $1 AND m.left_at IS NOT NULL)))`;

/** $1 caller, $2 ids, $3 workspaces the caller can reach. */
const READABLE_IDS_SQL = `SELECT id FROM public.snippets s WHERE id = ANY($2::text[]) AND ${readableIn("$3")}`;

const PULL_SNIPPETS_SQL = `
  SELECT id, user_id AS "authorId", workspace_id AS "workspaceId", title, code, COALESCE(NULLIF(raw, ''), code) AS raw,
         COALESCE(note, '') AS note, COALESCE(heading, '') AS heading, language, tags, domain,
         source_url AS "sourceUrl", page_title AS "pageTitle", pinned, origin, content_hash AS "contentHash",
         ${epochMs("deleted_at")} AS "deletedAt", (purged_at IS NOT NULL) AS purged,
         client_updated_at AS "updatedAt", ${epochMs("created_at")} AS "createdAt", rev
  FROM public.snippets s
  WHERE rev > $2
    AND ${readableIn("$4")}
  ORDER BY rev
  LIMIT $3`;

const PULL_WORKSPACES_SQL = `
  SELECT id, name, owner_id AS "ownerId", is_personal AS "isPersonal",
         ${epochMs("deleted_at")} AS "deletedAt", client_updated_at AS "updatedAt",
         ${epochMs("created_at")} AS "createdAt", rev
  FROM public.workspaces WHERE id = ANY($1::text[]) AND rev > $2 ORDER BY rev`;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** What the caller can reach, creating their personal space on first use. */
async function loadAccess(userId: string, personalWsId: string): Promise<Access[]> {
  const list = await listAccess(userId);
  if (list.some((a) => a.id === personalWsId)) return list;
  await query(ENSURE_PERSONAL_SQL, [personalWsId, userId, PERSONAL_WORKSPACE_NAME]);
  return listAccess(userId);
}

export async function pushChanges(userId: string, body: any) {
  const personalWsId = getPersonalWorkspaceId(userId);
  const rawSnippets: unknown[] = Array.isArray(body?.snippets) ? body.snippets : [];
  const rawWorkspaces: unknown[] = Array.isArray(body?.workspaces) ? body.workspaces : [];
  if (rawSnippets.length + rawWorkspaces.length > SYNC_LIMITS.batch) {
    throw new HttpError(413, `At most ${SYNC_LIMITS.batch} records per push`);
  }
  const entitlements = await requirePro(userId);
  let access = await loadAccess(userId, personalWsId);
  const accepted = new Set<string>();
  const touched = new Set<string>();
  const rejected: Rejection[] = [];

  const workspaces = dedupe(rawWorkspaces.map(cleanWorkspace).filter((w): w is WorkspaceRecord => w !== null));
  if (workspaces.length) {
    const known = new Set(access.map((a) => a.id));
    let room = PRO_LIMITS.workspaces - access.filter((a) => a.role === "owner" && !a.deleted).length;
    const allowed = workspaces.filter((w) => {
      if (known.has(w.id) || room-- > 0) return true;
      rejected.push({ id: w.id, reason: "limit_reached" });
      return false;
    });
    const administered = access.filter((a) => a.role === "owner" || a.role === "admin").map((a) => a.id);
    for (const { id } of await query<{ id: string }>(UPSERT_WORKSPACES_SQL, [userId, JSON.stringify(allowed), administered])) {
      accepted.add(id);
      touched.add(id);
    }
    if (accepted.size) access = await listAccess(userId);
  }

  const known = new Set(access.map((a) => a.id));
  const readOnly = new Set(access.filter((a) => !canEdit(a)).map((a) => a.id));
  const shared = access.filter(isShared).map((a) => a.id);
  const cleaned: SnippetRecord[] = [];
  for (const item of rawSnippets) {
    const record = cleanSnippet(item, personalWsId, known);
    if (!record) continue;
    if ("reason" in record) rejected.push(record);
    else if (readOnly.has(record.workspaceId)) rejected.push({ id: record.id, reason: "read_only" });
    else cleaned.push(record);
  }
  const snippets = await withinQuota(userId, dedupe(cleaned), entitlements.maxSyncedSnippets, rejected);
  if (snippets.length) {
    const editable = access.filter(canEdit).map((a) => a.id);
    for (const row of await query<{ id: string; workspaceId: string }>(UPSERT_SNIPPETS_SQL, [userId, JSON.stringify(snippets), editable, shared])) {
      accepted.add(row.id);
      touched.add(row.workspaceId);
    }
  }

  if (accepted.size) {
    const teammates = await memberIds(shared.filter((id) => touched.has(id)));
    await pingUsers([userId, ...teammates], str(body?.clientId, 64) || null);
  }
  const missed = snippets.filter((s) => !accepted.has(s.id));
  const readable = new Set(
    missed.length
      ? (await query<{ id: string }>(READABLE_IDS_SQL, [userId, missed.map((s) => s.id), [...known]])).map((r) => r.id)
      : []
  );
  // Already stored in this or a newer version. Clients keep their own text as a copy when it differs.
  const stale = missed.filter((s) => readable.has(s.id)).map((s) => s.id);
  // The id is someone else's snippet. Clients file their text under a new one.
  for (const s of missed) if (!s.purged && !readable.has(s.id)) rejected.push({ id: s.id, reason: "id_taken" });
  return { success: true, accepted: accepted.size, rejected, stale, serverTime: Date.now() };
}

/** What an account has can always be changed and deleted. New snippets need room, and nothing grows in an account that is full. */
async function withinQuota(userId: string, records: SnippetRecord[], maxSnippets: number, rejected: Rejection[]): Promise<SnippetRecord[]> {
  if (!records.some((r) => !r.purged)) return records;
  const usage = await getUsage(userId);
  const size = (r: SnippetRecord) => r.code.length + (r.raw?.length ?? 0);
  const incoming = records.reduce((sum, r) => sum + size(r), 0);
  if (usage.snippets + records.length <= maxSnippets && usage.bytes + incoming <= PRO_LIMITS.storageBytes) return records;

  const stored = new Map(
    (await query<{ id: string; size: unknown }>("SELECT id, length(code) + coalesce(length(raw), 0) AS size FROM public.snippets WHERE id = ANY($1::text[])", [records.map((r) => r.id)])).map((r) => [r.id, Number(r.size)])
  );
  const full = usage.bytes >= PRO_LIMITS.storageBytes;
  let room = full ? 0 : Math.max(0, maxSnippets - usage.snippets);
  return records.filter((r) => {
    const before = stored.get(r.id);
    if (r.purged || (before === undefined ? room-- > 0 : !full || size(r) <= before)) return true;
    rejected.push({ id: r.id, reason: "limit_reached" });
    return false;
  });
}

export async function pullChanges(userId: string, cursorParam: unknown, scopeParam: unknown = null) {
  const personalWsId = getPersonalWorkspaceId(userId);
  const access = await loadAccess(userId, personalWsId);
  // Older accounts have a second, never-shown personal row. Its snippets belong in the real one.
  const visible = access.filter((a) => !a.isPersonal || a.id === personalWsId);
  const byId = new Map(visible.map((a) => [a.id, a]));

  const scope = createHash("sha256").update(visible.map((a) => `${a.id}:${a.role}`).sort().join("\n")).digest("hex").slice(0, 16);
  const clientScope = str(scopeParam, 32);
  // Clients from before 0.10 send no scope and do a full pull on every start instead.
  const reset = clientScope !== "" && clientScope !== scope;
  const cursor = reset ? 0 : Math.max(0, Math.floor(Number(cursorParam) || 0));

  const limit = SYNC_LIMITS.pullPage;
  const [entitlements, snippetRows, workspaceRows] = await Promise.all([
    getEntitlements(userId),
    query<any>(PULL_SNIPPETS_SQL, [userId, cursor, limit, access.map((a) => a.id)]),
    query<any>(PULL_WORKSPACES_SQL, [[...byId.keys()], cursor]),
  ]);

  const snippets = snippetRows.map((r) => ({
    ...r,
    workspaceId: byId.has(r.workspaceId) ? r.workspaceId : personalWsId,
    tags: r.tags ?? [],
    deletedAt: num(r.deletedAt),
    updatedAt: Number(r.updatedAt),
    createdAt: Number(r.createdAt),
    rev: Number(r.rev),
  }));
  const workspaces = workspaceRows.map((r) => {
    const a = byId.get(r.id)!;
    return {
      ...r,
      role: a.role,
      shared: isShared(a),
      memberCount: a.memberCount,
      deletedAt: num(r.deletedAt),
      updatedAt: Number(r.updatedAt),
      createdAt: Number(r.createdAt),
      rev: Number(r.rev),
    };
  });

  const hasMore = snippets.length === limit;
  const nextCursor = hasMore
    ? snippets[snippets.length - 1].rev
    : Math.max(cursor, ...snippets.map((s) => s.rev), ...workspaces.map((w) => w.rev));

  return {
    snippets,
    workspaces,
    personalWorkspaceId: personalWsId,
    cursor: nextCursor,
    hasMore,
    serverTime: Date.now(),
    scope,
    reset,
    workspaceIds: visible.filter((a) => !a.deleted).map((a) => a.id),
    realtime: entitlements.cloudSync ? realtimeFor(userId) : null,
    entitlements,
  };
}

/** Content-free counts for the "Sync health" panels. */
export async function syncDiagnostics(userId: string) {
  const [[s], [w]] = await Promise.all([
    query<any>(
      `SELECT count(*) FILTER (WHERE deleted_at IS NULL) AS active,
              count(*) FILTER (WHERE deleted_at IS NOT NULL AND purged_at IS NULL) AS trashed,
              coalesce(max(rev), 0) AS rev
       FROM public.snippets WHERE user_id = $1`,
      [userId]
    ),
    query<any>("SELECT count(*) FILTER (WHERE deleted_at IS NULL) AS active FROM public.workspaces WHERE owner_id = $1", [userId]),
  ]);
  return {
    databaseConnected: true,
    activeSnippets: Number(s.active),
    trashedSnippets: Number(s.trashed),
    workspaces: Number(w.active),
    latestRev: Number(s.rev),
    serverTime: Date.now(),
  };
}
