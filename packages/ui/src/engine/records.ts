/**
 * What a device stores, and how it maps to the UI, the API and older versions.
 *
 * Every record is its own key, so saving one snippet never rewrites the others:
 *
 *   kura/owner            who is signed in on this device, or null
 *   kura/prefs            display settings
 *   kura/client           this browser's id in sync pings
 *   kura/<who>/s/<id>     snippet        <who> is an account id, or "local" while signed out
 *   kura/<who>/w/<id>     workspace
 *   kura/<who>/t/<id>     deleted for good here, the server hasn't been told yet (when, ms)
 *   kura/<who>/sync       how far this device has synced
 *   kura/<who>/active     open workspace
 *   kura/local/from       the account the signed-out library was kept from, so it never joins a different one
 *   kura/local/mail/<id>  the email address of an account that left something here. Whoever deletes an account and
 *                         makes a new one has another id
 */
import { computeContentHash, getPersonalWorkspaceId } from "@kuracode/config/hash";
import { normalizeLanguage } from "@kuracode/config/highlight";
import { SNIPPET_ORIGINS, type Entitlements } from "@kuracode/config/plans";
import { containsSecrets } from "@kuracode/config/secret-scanner";
import type { SyncState, WireSnippet, WireWorkspace } from "@kuracode/config/sync-protocol";
import { PERSONAL_WORKSPACE_NAME } from "@kuracode/config/workspaces";
import { guessLanguage, guessTitle } from "../text.ts";
import type { KeyValue } from "./kv.ts";
import type { Prefs, Snippet, SnippetDraft, Workspace } from "../types.ts";

export interface Person { id: string; name: string; email: string }

export interface StoredSnippet extends Snippet {
  /** The server doesn't have this version. `localOnly` says why when it isn't going to be sent. */
  dirty: boolean;
  /** The text before clean-up, when that changed something. */
  raw?: string;
  /** In the signed-out library: the account it was kept from, once somebody else has left something there too. */
  of?: string;
}

export interface StoredWorkspace extends Workspace {
  dirty: boolean;
  /** The server refused it (too many workspaces). Tried again after the next edit. */
  refused?: boolean;
  /** As for a snippet. */
  of?: string;
}

export interface SyncPosition extends SyncState {
  lastSyncedAt: number | null;
  entitlements: Entitlements | null;
}

export const LOCAL = "local";
export const LOCAL_PERSONAL_ID = "ws_personal";
export const personalIdOf = (who: string): string => (who === LOCAL ? LOCAL_PERSONAL_ID : getPersonalWorkspaceId(who));

export const DEFAULT_PREFS: Prefs = { theme: "system", wrap: true, lineNumbers: true, tabSize: 2, sort: "recent", duplicates: "ask", trashDays: 30 };

export const newId = (): string => crypto.randomUUID();

export const personalWorkspace = (who: string): StoredWorkspace => ({
  id: personalIdOf(who), name: PERSONAL_WORKSPACE_NAME, isPersonal: true, role: "owner", shared: false, memberCount: 1, createdAt: 0, updatedAt: 0, deletedAt: null, dirty: false,
});

/** Everything that would be uploaded counts: a source link can carry a token too. */
export const holdsSecret = (s: Pick<StoredSnippet, "code" | "title" | "note" | "sourceUrl" | "raw">): boolean =>
  containsSecrets([s.code, s.title, s.note, s.sourceUrl, s.raw ?? ""].join("\n"));

/** A record after an edit on this device: newer than what it replaces, and due for upload unless it holds a secret. */
export function edited(s: StoredSnippet, previous?: StoredSnippet): StoredSnippet {
  return { ...s, updatedAt: Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1), dirty: true, localOnly: holdsSecret(s) ? "secret" : null };
}

export function fromDraft(d: SnippetDraft & { raw?: string; licenseHint?: string }, workspaceId: string): StoredSnippet {
  const language = d.language ? normalizeLanguage(d.language) : guessLanguage(d.code);
  const now = Date.now();
  return edited({
    id: newId(),
    workspaceId,
    title: d.title?.trim() || guessTitle(d.code, language),
    code: d.code,
    language,
    tags: [...new Set(d.tags ?? [])],
    note: d.note ?? "",
    pinned: d.pinned ?? false,
    domain: d.domain ?? "",
    sourceUrl: d.sourceUrl ?? "",
    pageTitle: d.pageTitle ?? "",
    heading: d.heading ?? "",
    licenseHint: d.licenseHint ?? "",
    origin: d.origin ?? "paste",
    createdAt: d.createdAt ?? now,
    updatedAt: 0,
    deletedAt: null,
    localOnly: null,
    dirty: true,
    ...(d.raw && d.raw !== d.code ? { raw: d.raw } : {}),
  });
}

// ---- The API ------------------------------------------------------------------------------------

export const toWire = (s: StoredSnippet): WireSnippet => ({
  id: s.id, workspaceId: s.workspaceId, title: s.title, code: s.code, raw: s.raw ?? "", note: s.note, heading: s.heading, language: s.language, tags: s.tags,
  domain: s.domain, sourceUrl: s.sourceUrl, pageTitle: s.pageTitle, pinned: s.pinned, origin: s.origin, contentHash: computeContentHash(s.code),
  deletedAt: s.deletedAt, createdAt: s.createdAt, updatedAt: s.updatedAt,
});

export const fromWire = (r: WireSnippet, current?: StoredSnippet): StoredSnippet => ({
  id: r.id, workspaceId: r.workspaceId, title: r.title, code: r.code, language: normalizeLanguage(r.language), tags: r.tags ?? [], note: r.note ?? "", pinned: Boolean(r.pinned),
  domain: r.domain ?? "", sourceUrl: r.sourceUrl ?? "", pageTitle: r.pageTitle ?? "", heading: r.heading ?? "", licenseHint: current?.licenseHint ?? "",
  origin: originOf(r.origin), createdAt: r.createdAt, updatedAt: r.updatedAt, deletedAt: r.deletedAt ?? null, localOnly: null, dirty: false,
  ...(r.raw && r.raw !== r.code ? { raw: r.raw } : {}),
});

export const workspaceToWire = (w: StoredWorkspace): WireWorkspace => ({ id: w.id, name: w.name, createdAt: w.createdAt, updatedAt: w.updatedAt, deletedAt: w.deletedAt });

export function workspaceFromWire(r: WireWorkspace, current?: StoredWorkspace): StoredWorkspace {
  // What the account may do there always comes from the server, even while a rename is still on its way up.
  const access = { role: r.role ?? "owner", shared: r.shared ?? false, memberCount: r.memberCount ?? 1 };
  if (current?.dirty && current.updatedAt >= r.updatedAt) return { ...current, ...access };
  return { id: r.id, name: r.name, isPersonal: Boolean(r.isPersonal), ...access, createdAt: r.createdAt, updatedAt: r.updatedAt, deletedAt: r.deletedAt ?? null, dirty: false };
}

const originOf = (v: unknown): Snippet["origin"] => (SNIPPET_ORIGINS.includes(v as Snippet["origin"]) ? (v as Snippet["origin"]) : "paste");

// ---- Versions before 0.10 -----------------------------------------------------------------------

export interface LegacyLibrary {
  snippets: unknown;
  workspaces?: unknown;
  /** `{ id, purgedAt }[]` */
  purged?: unknown;
  activeWorkspaceId?: unknown;
  /** The account this data was synced with, if any, and when it last uploaded (ms). */
  owner: Person | null;
  uploadedAt?: number;
  prefs?: Partial<Prefs>;
}

const text = (...values: unknown[]): string => values.find((v): v is string => typeof v === "string" && v !== "") ?? "";
/** Some old rows hold "Just now" or "10:42 AM" where a time should be. 0 = unknown. */
const time = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const rows = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object" && typeof x.id === "string" && x.id) : []);
const looksPersonal = (id: unknown): boolean => typeof id !== "string" || id === "" || /^ws[_-]personal/.test(id);

/** The records of an older web app or extension library, ready to store. */
export function fromLegacy(old: LegacyLibrary): Record<string, unknown> {
  const who = old.owner?.id ?? LOCAL;
  const personal = personalIdOf(who);
  const put: Record<string, unknown> = { "kura/owner": old.owner };
  const uploaded = (updatedAt: number): boolean => old.owner !== null && updatedAt < (old.uploadedAt ?? 0);
  const known = new Set<string>();
  for (const w of rows(old.workspaces)) {
    if (w.isPersonal || looksPersonal(w.id)) continue;
    known.add(w.id);
    const createdAt = time(w.createdAt);
    const updatedAt = time(w.updatedAt) || createdAt || 1;
    put[`kura/${who}/w/${w.id}`] = {
      id: w.id, name: text(w.name) || "Untitled workspace", isPersonal: false, role: "owner", shared: false, memberCount: 1,
      createdAt, updatedAt, deletedAt: time(w.deletedAt) || null, dirty: !uploaded(updatedAt),
    } satisfies StoredWorkspace;
  }
  for (const s of rows(old.snippets)) {
    const context = s.context ?? {};
    const code = text(s.code, s.raw);
    if (!code) continue;
    const createdAt = time(s.createdAt) || time(context.capturedAt);
    // 1 = the oldest possible edit: it uploads when the server lacks it and never beats a real edit made elsewhere.
    const updatedAt = time(s.updatedAt) || createdAt || 1;
    const record: StoredSnippet = {
      id: s.id,
      // Anything filed in a workspace that no longer exists would be invisible. It goes to the personal space.
      workspaceId: known.has(s.workspaceId) ? s.workspaceId : personal,
      title: text(s.title) || guessTitle(code, "plaintext"),
      code,
      language: normalizeLanguage(text(s.language) || "plaintext"),
      // Groups became tags.
      tags: [...new Set([...(Array.isArray(s.tags) ? s.tags : []), s.collection].filter((t): t is string => typeof t === "string" && t.trim() !== "").map((t) => t.trim()))],
      note: text(s.note),
      pinned: Boolean(s.pinned || s.favorite),
      domain: text(s.domain, context.domain),
      sourceUrl: text(s.sourceUrl, context.sourceUrl),
      pageTitle: text(s.pageTitle, context.pageTitle),
      heading: text(s.heading, context.heading),
      licenseHint: text(s.licenseHint, context.licenseHint),
      origin: originOf(s.origin ?? context.origin),
      createdAt,
      updatedAt,
      deletedAt: s.deletedAt ? time(s.deletedAt) || Date.now() : null,
      localOnly: null,
      dirty: true,
      ...(text(s.raw) && s.raw !== code ? { raw: s.raw } : {}),
    };
    const secret = holdsSecret(record);
    put[`kura/${who}/s/${s.id}`] = { ...record, dirty: secret || Boolean(s.localOnly) || !uploaded(updatedAt), localOnly: secret ? "secret" : null };
  }
  if (old.owner) for (const t of rows(old.purged)) put[`kura/${who}/t/${t.id}`] = time(t.purgedAt) || Date.now();
  if (typeof old.activeWorkspaceId === "string" && known.has(old.activeWorkspaceId)) put[`kura/${who}/active`] = old.activeWorkspaceId;
  if (old.prefs) put["kura/prefs"] = old.prefs;
  return put;
}

/** Stores an older version's library without undoing anything newer, so running it twice does no harm. */
export async function upgrade(kv: KeyValue, old: LegacyLibrary): Promise<void> {
  const put = fromLegacy(old) as Record<string, any>;
  const have = (await kv.get(Object.keys(put))) as Record<string, any>;
  for (const [key, value] of Object.entries(have)) if (!(value?.updatedAt < put[key]?.updatedAt)) delete put[key];
  await kv.write(put, []);
}
