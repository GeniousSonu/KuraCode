/**
 * The client half of sync (docs/LIVE.md, section 3), shared by the web app and the extension.
 *
 * This file owns the protocol: what is sent, in what order, and what the answers mean. A host
 * owns storage. The split keeps one set of rules for "never lose a change":
 *
 *  - A record is `dirty` from the moment it is edited until the server has answered for exactly
 *    that version. An edit made while a push is in flight stays dirty and goes out next time.
 *  - A record the server refuses is reported once and stays on the device. It isn't retried
 *    until it changes, so one bad record can't loop or block the others.
 *  - Pulled records never overwrite a newer local edit.
 */
import type { Entitlements } from "./plans.ts";
import type { RealtimeConfig } from "./realtime.ts";

export interface WireSnippet {
  id: string;
  workspaceId: string;
  title: string;
  code: string;
  raw: string;
  note: string;
  heading: string;
  language: string;
  tags: string[];
  domain: string;
  sourceUrl: string;
  pageTitle: string;
  pinned: boolean;
  origin: string;
  contentHash?: string;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
  /** Only on records from the server. */
  authorId?: string;
  purged?: boolean;
}

/** A permanent delete on its way to the server. */
export interface WireTombstone {
  id: string;
  purged: true;
  updatedAt: number;
}

export interface WireWorkspace {
  id: string;
  name: string;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
  /** Only on records from the server. */
  ownerId?: string;
  isPersonal?: boolean;
  role?: "owner" | "admin" | "editor" | "viewer";
  shared?: boolean;
  memberCount?: number;
}

/** `id_taken`: another account already uses this id. The client files the snippet under a new one. */
export type RejectReason = "code_too_large" | "read_only" | "limit_reached" | "id_taken";

/** Saved between runs. Start with `newSyncState(userId)` for every new account. */
export interface SyncState {
  userId: string;
  cursor: number;
  scope: string;
}

export const newSyncState = (userId: string): SyncState => ({ userId, cursor: 0, scope: "" });

export interface PulledChanges {
  snippets: WireSnippet[];
  workspaces: WireWorkspace[];
  personalWorkspaceId: string;
  /**
   * Set when the account's workspaces or roles changed. Drop local copies of every workspace
   * that isn't in this list and isn't still waiting to be uploaded, with its snippets.
   */
  keepWorkspaceIds: string[] | null;
}

export class ApiError extends Error {
  status: number;
  code: string | null;
  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface SyncHost {
  /** An authenticated API call. Rejects with ApiError for HTTP errors, anything else for network failures. */
  call(path: string, init?: { method?: string; body?: unknown }): Promise<any>;
  /** Everything dirty, except snippets that must stay on this device. */
  outgoing(): Promise<{ snippets: Array<WireSnippet | WireTombstone>; workspaces: WireWorkspace[] }>;
  /**
   * The server answered for these versions. Clear `dirty` where `updatedAt` still matches
   * (tombstones: forget them), and remember the reason on the rejected ones. `stale` lost to a
   * version the server already had; the pull that follows brings it.
   */
  settle(sent: Array<{ id: string; updatedAt: number }>, rejected: Map<string, RejectReason>, stale: Set<string>): Promise<void>;
  /** Merge in one atomic step, together with saving `state`. Newer `updatedAt` wins; `purged` removes. */
  merge(changes: PulledChanges, state: SyncState): Promise<void>;
}

export interface SyncResult {
  state: SyncState;
  entitlements: Entitlements;
  realtime: RealtimeConfig | null;
  /** False when the plan doesn't include uploads: changes stay on the device, downloads still ran. */
  uploaded: boolean;
}

const PUSH_CHUNK = 200;
/** Well under the API's 2 MB body limit, so a few big snippets can't make a push fail. */
const PUSH_BYTES = 1_200_000;
const MAX_PAGES = 1_000;

function* chunks<T>(records: T[]): Generator<T[]> {
  let chunk: T[] = [];
  let bytes = 0;
  for (const record of records) {
    // UTF-8 can need three bytes per UTF-16 unit; escaping rarely adds more than that saves.
    const size = JSON.stringify(record).length * 1.5;
    if (chunk.length && (chunk.length >= PUSH_CHUNK || bytes + size > PUSH_BYTES)) {
      yield chunk;
      chunk = [];
      bytes = 0;
    }
    chunk.push(record);
    bytes += size;
  }
  if (chunk.length) yield chunk;
}

/** One complete round: upload what changed here, then download what changed elsewhere. */
export async function syncOnce(host: SyncHost, state: SyncState, clientId: string): Promise<SyncResult> {
  let uploaded = true;
  const { snippets, workspaces } = await host.outgoing();
  try {
    // Workspaces first, so snippets can be filed into new ones.
    for (const batch of chunks(workspaces)) await push(host, clientId, [], batch);
    for (const batch of chunks(snippets)) await push(host, clientId, batch, []);
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 402)) throw err;
    uploaded = false;
  }

  let { cursor, scope } = state;
  for (let page = 0; ; page++) {
    const data = await host.call(`/api/sync/pull?cursor=${cursor}&scope=${encodeURIComponent(scope)}`);
    // Only go on while the server makes progress. After a reset it starts again from zero.
    const next = Number(data.cursor);
    const from = data.reset === true ? 0 : cursor;
    const more = data.hasMore === true && Number.isFinite(next) && next > from && page < MAX_PAGES;
    cursor = Number.isFinite(next) ? next : cursor;
    scope = typeof data.scope === "string" ? data.scope : scope;
    const nextState = { userId: state.userId, cursor, scope };
    await host.merge(
      {
        snippets: data.snippets ?? [],
        workspaces: data.workspaces ?? [],
        personalWorkspaceId: data.personalWorkspaceId,
        keepWorkspaceIds: data.reset === true && Array.isArray(data.workspaceIds) ? data.workspaceIds : null,
      },
      nextState
    );
    if (!more) return { state: nextState, entitlements: data.entitlements, realtime: data.realtime ?? null, uploaded };
  }
}

async function push(host: SyncHost, clientId: string, snippets: Array<WireSnippet | WireTombstone>, workspaces: WireWorkspace[]): Promise<void> {
  const answer = await host.call("/api/sync/push", { method: "POST", body: { clientId, snippets, workspaces } });
  const rejected = new Map<string, RejectReason>((answer.rejected ?? []).map((r: { id: string; reason: RejectReason }) => [r.id, r.reason]));
  await host.settle([...snippets, ...workspaces].map(({ id, updatedAt }) => ({ id, updatedAt })), rejected, new Set(answer.stale ?? []));
}

/** JSON over fetch with a timeout and readable errors. Hosts add their own token handling around it. */
export async function apiFetch(base: string, path: string, token: string | null, init: { method?: string; body?: unknown } = {}, timeoutMs = 20_000): Promise<any> {
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? "GET",
    headers: {
      ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error || `The server answered with an error (HTTP ${res.status}).`, data?.code ?? null);
  if (data === null) throw new ApiError(res.status, "The server sent an unreadable answer.");
  return data;
}
