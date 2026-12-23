/**
 * Sync engine: last-writer-wins replication of snippets and workspaces.
 *
 * Protocol (v2):
 *  - Every record carries `updatedAt` (client clock, ms). The server keeps it as
 *    `client_updated_at` and only accepts a write when it is strictly newer, so a
 *    stale device can never overwrite a fresher edit.
 *  - Every accepted write gets a new `rev` from one global sequence. Clients pull
 *    `rev > cursor` and keep the returned cursor: pulls are incremental.
 *  - Permanent deletes are tombstones (`purged: true`, content cleared) so they
 *    propagate to other devices instead of being resurrected by them.
 *  - Every statement is scoped to the authenticated user; a write that targets a
 *    row owned by someone else is silently dropped by the WHERE clause.
 *
 * ponytail: rev order can briefly differ from commit order under concurrent
 * writers for the same user, so a pull may skip a row committed late. Clients
 * do a full pull (cursor 0) on startup, which heals it.
 */
import { getPersonalWorkspaceId } from "@kuracode/config/hash";
import { PERSONAL_WORKSPACE_NAME } from "@kuracode/config";
import { hasDb, query } from "./db.ts";

export interface SnippetRecord {
  id: string;
  workspaceId: string;
  title: string;
  code: string;
  raw: string;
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
  rev?: number;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  ownerId: string;
  isPersonal: boolean;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
  rev?: number;
}

export const SYNC_LIMITS = {
  batch: 500,
  pullPage: 500,
  code: 256 * 1024,
  title: 300,
  tags: 30,
  tag: 48,
  text: 2048,
};

const ORIGINS = new Set(["selection", "code_block", "paste", "import", "desktop_hotkey", "shared_import"]);
const LEGACY_PERSONAL_IDS = new Set(["ws_personal", "ws-personal", "personal"]);
const ID_RE = /^[\w.:-]{1,128}$/;
// Clients with a clock far in the future would win every conflict forever.
const MAX_CLOCK_SKEW_MS = 60_000;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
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

type Rejection = { id: string; reason: string };

function cleanSnippet(x: any, personalWsId: string, knownWs: Set<string>): SnippetRecord | Rejection | null {
  if (!x || typeof x !== "object" || typeof x.id !== "string" || !ID_RE.test(x.id)) return null;
  const purged = x.purged === true;
  const code = purged ? "" : str(x.code, Infinity);
  if (code.length > SYNC_LIMITS.code) return { id: x.id, reason: "code_too_large" };
  const createdAt = ms(x.createdAt) ?? Date.now();
  const wsRaw = typeof x.workspaceId === "string" ? x.workspaceId : "";
  const context = x.context && typeof x.context === "object" ? x.context : {};
  return {
    id: x.id,
    workspaceId: wsRaw && knownWs.has(wsRaw) && !LEGACY_PERSONAL_IDS.has(wsRaw) ? wsRaw : personalWsId,
    title: purged ? "" : str(x.title, SYNC_LIMITS.title) || "Untitled",
    code,
    raw: purged ? "" : str(x.raw, SYNC_LIMITS.code) || code,
    language: str(x.language, 40) || "plaintext",
    tags: purged || !Array.isArray(x.tags)
      ? []
      : [...new Set(x.tags.filter((t: unknown) => typeof t === "string" && t.trim()).map((t: string) => t.trim().slice(0, SYNC_LIMITS.tag)))].slice(0, SYNC_LIMITS.tags) as string[],
    domain: purged ? "" : str(x.domain ?? context.domain, 255),
    sourceUrl: purged ? "" : str(x.sourceUrl ?? context.sourceUrl, SYNC_LIMITS.text),
    pageTitle: purged ? "" : str(x.pageTitle ?? context.pageTitle, 500),
    pinned: !purged && Boolean(x.pinned),
    origin: ORIGINS.has(x.origin) ? x.origin : "paste",
    contentHash: purged ? "" : str(x.contentHash, 80),
    deletedAt: purged ? (ms(x.deletedAt) ?? Date.now()) : ms(x.deletedAt),
    purged,
    createdAt,
    updatedAt: clock(x.updatedAt, createdAt),
  };
}

function cleanWorkspace(x: any, userId: string): WorkspaceRecord | null {
  if (!x || typeof x !== "object" || typeof x.id !== "string" || !ID_RE.test(x.id)) return null;
  // Personal workspaces are server-owned; never let a client create one (or squat on its id).
  if (x.isPersonal || LEGACY_PERSONAL_IDS.has(x.id) || x.id.startsWith("ws_personal")) return null;
  const createdAt = ms(x.createdAt) ?? Date.now();
  return {
    id: x.id,
    name: str(x.name, 120).trim() || "Untitled workspace",
    ownerId: userId,
    isPersonal: false,
    deletedAt: ms(x.deletedAt),
    createdAt,
    updatedAt: clock(x.updatedAt, createdAt),
  };
}

/** Keep one record per id (the newest) — a batch may not touch a row twice. */
function dedupe<T extends { id: string; updatedAt: number }>(rows: T[]): T[] {
  const byId = new Map<string, T>();
  for (const r of rows) {
    const cur = byId.get(r.id);
    if (!cur || r.updatedAt > cur.updatedAt) byId.set(r.id, r);
  }
  return [...byId.values()];
}

// ---------------------------------------------------------------------------
// In-memory store for local dev / tests (no DATABASE_URL). Mirrors the SQL rules.
// ---------------------------------------------------------------------------

const mem = {
  rev: 0,
  snippets: new Map<string, SnippetRecord & { userId: string }>(),
  workspaces: new Map<string, WorkspaceRecord>(),
};

function memEnsurePersonal(userId: string, id: string) {
  if (!mem.workspaces.has(id)) {
    mem.workspaces.set(id, { id, name: PERSONAL_WORKSPACE_NAME, ownerId: userId, isPersonal: true, deletedAt: null, createdAt: Date.now(), updatedAt: 0, rev: ++mem.rev });
  }
}

// ---------------------------------------------------------------------------
// SQL
// ---------------------------------------------------------------------------

// The server is the only writer of the personal workspace's name, so the shared
// constant is bound here as a parameter rather than inlined in the SQL.
const ENSURE_PERSONAL_SQL = `
  INSERT INTO public.workspaces (id, name, owner_id, is_personal, client_updated_at)
  VALUES ($1, $3, $2, TRUE, 0)
  ON CONFLICT (id) DO NOTHING`;

const UPSERT_WORKSPACES_SQL = `
  INSERT INTO public.workspaces AS w
    (id, name, owner_id, is_personal, deleted_at, client_updated_at, created_at, updated_at, rev)
  SELECT x.id, x.name, $1, FALSE,
         CASE WHEN x."deletedAt" IS NULL THEN NULL ELSE to_timestamp(x."deletedAt" / 1000.0) END,
         x."updatedAt", to_timestamp(x."createdAt" / 1000.0), NOW(), nextval('public.kuracode_sync_rev')
  FROM jsonb_to_recordset($2::jsonb) AS x(id text, name text, "deletedAt" bigint, "updatedAt" bigint, "createdAt" bigint)
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    deleted_at = EXCLUDED.deleted_at,
    client_updated_at = EXCLUDED.client_updated_at,
    updated_at = NOW(),
    rev = nextval('public.kuracode_sync_rev')
  WHERE w.owner_id = EXCLUDED.owner_id
    AND w.is_personal = FALSE
    AND w.client_updated_at < EXCLUDED.client_updated_at
  RETURNING id`;

const UPSERT_SNIPPETS_SQL = `
  INSERT INTO public.snippets AS s
    (id, user_id, workspace_id, title, code, raw, language, tags, domain, source_url, page_title,
     pinned, origin, content_hash, deleted_at, purged_at, client_updated_at, created_at, updated_at, rev)
  SELECT x.id, $1, x."workspaceId", x.title, x.code, x.raw, x.language, x.tags, x.domain, x."sourceUrl", x."pageTitle",
         x.pinned, x.origin, x."contentHash",
         CASE WHEN x."deletedAt" IS NULL THEN NULL ELSE to_timestamp(x."deletedAt" / 1000.0) END,
         CASE WHEN x.purged THEN NOW() ELSE NULL END,
         x."updatedAt", to_timestamp(x."createdAt" / 1000.0), NOW(), nextval('public.kuracode_sync_rev')
  FROM jsonb_to_recordset($2::jsonb) AS x(
    id text, "workspaceId" text, title text, code text, raw text, language text, tags text[],
    domain text, "sourceUrl" text, "pageTitle" text, pinned boolean, origin text, "contentHash" text,
    "deletedAt" bigint, purged boolean, "updatedAt" bigint, "createdAt" bigint)
  ON CONFLICT (id) DO UPDATE SET
    workspace_id = EXCLUDED.workspace_id,
    title = EXCLUDED.title,
    code = EXCLUDED.code,
    raw = EXCLUDED.raw,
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
    rev = nextval('public.kuracode_sync_rev')
  WHERE s.user_id = EXCLUDED.user_id
    AND s.purged_at IS NULL
    AND s.client_updated_at < EXCLUDED.client_updated_at
  RETURNING id`;

const EPOCH_MS = (col: string) => `(EXTRACT(EPOCH FROM ${col}) * 1000)::bigint`;

const PULL_SNIPPETS_SQL = `
  SELECT id, workspace_id AS "workspaceId", title, code, raw, language, tags, domain,
         source_url AS "sourceUrl", page_title AS "pageTitle", pinned, origin, content_hash AS "contentHash",
         ${EPOCH_MS("deleted_at")} AS "deletedAt", (purged_at IS NOT NULL) AS purged,
         client_updated_at AS "updatedAt", ${EPOCH_MS("created_at")} AS "createdAt", rev
  FROM public.snippets
  WHERE user_id = $1 AND rev > $2
  ORDER BY rev
  LIMIT $3`;

const PULL_WORKSPACES_SQL = `
  SELECT id, name, owner_id AS "ownerId", is_personal AS "isPersonal",
         ${EPOCH_MS("deleted_at")} AS "deletedAt", client_updated_at AS "updatedAt",
         ${EPOCH_MS("created_at")} AS "createdAt", rev
  FROM public.workspaces
  WHERE owner_id = $1 AND rev > $2
    -- a legacy auth.users trigger also creates a 'Personal' row; only the canonical one is shown
    AND (is_personal = FALSE OR id = $3)
  ORDER BY rev`;

// pg returns bigint as string; normalise numeric columns.
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
function rowToSnippet(r: any): SnippetRecord {
  return { ...r, tags: r.tags ?? [], deletedAt: num(r.deletedAt), updatedAt: Number(r.updatedAt), createdAt: Number(r.createdAt), rev: Number(r.rev) };
}
function rowToWorkspace(r: any): WorkspaceRecord {
  return { ...r, deletedAt: num(r.deletedAt), updatedAt: Number(r.updatedAt), createdAt: Number(r.createdAt), rev: Number(r.rev) };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export class PayloadTooLargeError extends Error {}

export async function pushChanges(userId: string, body: any) {
  const personalWsId = getPersonalWorkspaceId(userId);
  const rawSnippets: unknown[] = Array.isArray(body?.snippets) ? body.snippets : [];
  const rawWorkspaces: unknown[] = Array.isArray(body?.workspaces) ? body.workspaces : [];
  if (rawSnippets.length + rawWorkspaces.length > SYNC_LIMITS.batch) {
    throw new PayloadTooLargeError(`At most ${SYNC_LIMITS.batch} records per push`);
  }

  const workspaces = dedupe(rawWorkspaces.map((w) => cleanWorkspace(w, userId)).filter((w): w is WorkspaceRecord => w !== null));
  const rejected: Rejection[] = [];
  let accepted: string[] = [];

  if (hasDb()) {
    await query(ENSURE_PERSONAL_SQL, [personalWsId, userId, PERSONAL_WORKSPACE_NAME]);
    if (workspaces.length) accepted.push(...(await query<{ id: string }>(UPSERT_WORKSPACES_SQL, [userId, JSON.stringify(workspaces)])).map((r) => r.id));
    const owned = await query<{ id: string }>(`SELECT id FROM public.workspaces WHERE owner_id = $1`, [userId]);
    const known = new Set(owned.map((r) => r.id));
    const snippets = collectSnippets(rawSnippets, personalWsId, known, rejected);
    if (snippets.length) accepted.push(...(await query<{ id: string }>(UPSERT_SNIPPETS_SQL, [userId, JSON.stringify(snippets)])).map((r) => r.id));
  } else {
    memEnsurePersonal(userId, personalWsId);
    for (const w of workspaces) {
      const cur = mem.workspaces.get(w.id);
      if (cur && (cur.ownerId !== userId || cur.isPersonal || cur.updatedAt >= w.updatedAt)) continue;
      mem.workspaces.set(w.id, { ...w, rev: ++mem.rev });
      accepted.push(w.id);
    }
    const known = new Set([...mem.workspaces.values()].filter((w) => w.ownerId === userId).map((w) => w.id));
    for (const s of collectSnippets(rawSnippets, personalWsId, known, rejected)) {
      const cur = mem.snippets.get(s.id);
      if (cur && (cur.userId !== userId || cur.purged || cur.updatedAt >= s.updatedAt)) continue;
      mem.snippets.set(s.id, { ...s, userId, rev: ++mem.rev });
      accepted.push(s.id);
    }
  }

  accepted = [...new Set(accepted)];
  return { success: true, accepted: accepted.length, rejected, serverTime: Date.now() };
}

function collectSnippets(raw: unknown[], personalWsId: string, known: Set<string>, rejected: Rejection[]): SnippetRecord[] {
  const out: SnippetRecord[] = [];
  for (const item of raw) {
    const r = cleanSnippet(item, personalWsId, known);
    if (!r) continue;
    if ("reason" in r) rejected.push(r);
    else out.push(r);
  }
  return dedupe(out);
}

export async function pullChanges(userId: string, cursorParam: unknown) {
  const personalWsId = getPersonalWorkspaceId(userId);
  const cursor = Math.max(0, Math.floor(Number(cursorParam) || 0));
  const limit = SYNC_LIMITS.pullPage;
  let snippets: SnippetRecord[];
  let workspaces: WorkspaceRecord[];

  if (hasDb()) {
    await query(ENSURE_PERSONAL_SQL, [personalWsId, userId, PERSONAL_WORKSPACE_NAME]);
    [snippets, workspaces] = await Promise.all([
      query(PULL_SNIPPETS_SQL, [userId, cursor, limit]).then((rows) => rows.map(rowToSnippet)),
      query(PULL_WORKSPACES_SQL, [userId, cursor, personalWsId]).then((rows) => rows.map(rowToWorkspace)),
    ]);
  } else {
    memEnsurePersonal(userId, personalWsId);
    snippets = [...mem.snippets.values()]
      .filter((s) => s.userId === userId && (s.rev ?? 0) > cursor)
      .sort((a, b) => (a.rev ?? 0) - (b.rev ?? 0))
      .slice(0, limit)
      .map(({ userId: _u, ...s }) => s);
    workspaces = [...mem.workspaces.values()].filter((w) => w.ownerId === userId && (w.rev ?? 0) > cursor);
  }

  const hasMore = snippets.length === limit;
  const nextCursor = hasMore
    ? snippets[snippets.length - 1].rev!
    : Math.max(cursor, ...snippets.map((s) => s.rev ?? 0), ...workspaces.map((w) => w.rev ?? 0));

  return { snippets, workspaces, personalWorkspaceId: personalWsId, cursor: nextCursor, hasMore, serverTime: Date.now() };
}

/** Content-free counts for the "Sync health" panels. */
export async function syncDiagnostics(userId: string) {
  if (!hasDb()) {
    const mine = [...mem.snippets.values()].filter((s) => s.userId === userId);
    return {
      databaseConnected: false,
      activeSnippets: mine.filter((s) => !s.deletedAt).length,
      trashedSnippets: mine.filter((s) => s.deletedAt && !s.purged).length,
      workspaces: [...mem.workspaces.values()].filter((w) => w.ownerId === userId && !w.deletedAt).length,
      latestRev: mem.rev,
      serverTime: Date.now(),
    };
  }
  const [s] = await query<any>(
    `SELECT count(*) FILTER (WHERE deleted_at IS NULL) AS active,
            count(*) FILTER (WHERE deleted_at IS NOT NULL AND purged_at IS NULL) AS trashed,
            coalesce(max(rev), 0) AS rev
     FROM public.snippets WHERE user_id = $1`,
    [userId]
  );
  const [w] = await query<any>(
    `SELECT count(*) FILTER (WHERE deleted_at IS NULL) AS active FROM public.workspaces WHERE owner_id = $1`,
    [userId]
  );
  return {
    databaseConnected: true,
    activeSnippets: Number(s.active),
    trashedSnippets: Number(s.trashed),
    workspaces: Number(w.active),
    latestRev: Number(s.rev),
    serverTime: Date.now(),
  };
}

/** Test hook. */
export function resetMemoryStoreForTests() {
  mem.rev = 0;
  mem.snippets.clear();
  mem.workspaces.clear();
}
