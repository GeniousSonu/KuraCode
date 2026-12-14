/**
 * The web app's local library: types, localStorage persistence (with migration
 * from the pre-0.9 format that stored display strings as timestamps), and helpers.
 */
import { computeContentHash } from '@kuracode/config/hash';

export interface Snippet {
  id: string;
  title: string;
  language: string;
  code: string;
  tags: string[];
  domain: string;
  sourceUrl?: string;
  pageTitle?: string;
  origin?: string;
  workspaceId: string;
  pinned?: boolean;
  createdAt: number;
  /** Last edit (ms). Orders conflicting edits during sync. */
  updatedAt: number;
  deletedAt: number | null;
}

export interface Workspace {
  id: string;
  name: string;
  isPersonal: boolean;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

/** Stand-in id for the personal workspace before sign-in; replaced by the account's real id. */
export const LOCAL_PERSONAL_ID = 'ws_personal';

const KEYS = {
  snippets: 'kuracode_snippets',
  workspaces: 'kuracode_workspaces',
  activeWorkspace: 'kuracode_active_ws_id',
  purged: 'kuracode_purged',
  sync: 'kuracode_sync_state_v2',
} as const;

const toMs = (v: unknown): number => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const parsed = Date.parse(v);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or storage disabled: the in-memory state still works for this session.
  }
}

export function loadSnippets(): Snippet[] {
  const raw = read<any[]>(KEYS.snippets, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s) => s && typeof s.id === 'string')
    .map((s) => ({
      id: s.id,
      title: String(s.title ?? 'Untitled'),
      language: String(s.language ?? 'plaintext'),
      code: String(s.code ?? ''),
      tags: Array.isArray(s.tags) ? s.tags.filter((t: unknown) => typeof t === 'string') : [],
      domain: String(s.domain ?? ''),
      sourceUrl: s.sourceUrl,
      pageTitle: s.pageTitle,
      origin: s.origin,
      workspaceId: s.workspaceId || LOCAL_PERSONAL_ID,
      pinned: Boolean(s.pinned),
      createdAt: toMs(s.createdAt),
      // Legacy rows stored "Just now"/"10:42 AM" here. 1 = oldest possible clock: the row still
      // uploads if the server lacks it, but never overwrites a real edit made elsewhere.
      updatedAt: toMs(s.updatedAt) || 1,
      deletedAt: s.deletedAt ? toMs(s.deletedAt) || Date.now() : null,
    }));
}

export function loadWorkspaces(): Workspace[] {
  const raw = read<any[]>(KEYS.workspaces, []);
  const list: Workspace[] = Array.isArray(raw)
    ? raw
        .filter((w) => w && typeof w.id === 'string')
        .map((w) => ({
          id: w.id,
          name: String(w.name ?? 'Untitled workspace'),
          isPersonal: Boolean(w.isPersonal),
          ownerId: String(w.ownerId ?? ''),
          createdAt: toMs(w.createdAt),
          updatedAt: toMs(w.updatedAt) || 1,
          deletedAt: w.deletedAt ? toMs(w.deletedAt) || Date.now() : null,
        }))
    : [];
  if (!list.some((w) => w.isPersonal)) {
    list.unshift({ id: LOCAL_PERSONAL_ID, name: 'Personal Space', isPersonal: true, ownerId: '', createdAt: 0, updatedAt: 0, deletedAt: null });
  }
  return list;
}

export const saveSnippets = (list: Snippet[]) => write(KEYS.snippets, list);
export const saveWorkspaces = (list: Workspace[]) => write(KEYS.workspaces, list);
export const loadActiveWorkspaceId = () => localStorage.getItem(KEYS.activeWorkspace) || LOCAL_PERSONAL_ID;
export const saveActiveWorkspaceId = (id: string) => localStorage.setItem(KEYS.activeWorkspace, id);

export interface PurgeTombstone {
  id: string;
  purgedAt: number;
}
export const loadTombstones = () => read<PurgeTombstone[]>(KEYS.purged, []);
export const saveTombstones = (list: PurgeTombstone[]) => write(KEYS.purged, list.slice(-5000));

export interface SyncState {
  userId: string;
  cursor: number;
  lastPushedAt: number;
}
export const loadSyncState = () => read<SyncState | null>(KEYS.sync, null);
export const saveSyncState = (s: SyncState) => write(KEYS.sync, s);

/** Clears everything this app keeps in localStorage (used on sign-out so the next person starts clean). */
export function clearLocalLibrary(): void {
  for (const key of Object.values(KEYS)) localStorage.removeItem(key);
  localStorage.removeItem('kuracode.auth_user'); // legacy fake-session key from <0.9
}

export function newId(): string {
  return crypto.randomUUID();
}

export function newSnippet(fields: Pick<Snippet, 'title' | 'code' | 'language' | 'tags' | 'domain' | 'workspaceId'> & { origin?: string }): Snippet {
  const now = Date.now();
  return { id: newId(), pinned: false, origin: 'paste', ...fields, createdAt: now, updatedAt: now, deletedAt: null };
}

/** Same content regardless of line endings and trailing whitespace. */
export const sameCode = (a: string, b: string) => computeContentHash(a) === computeContentHash(b);

export function parseTags(input: string): string[] {
  return [...new Set(input.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 30);
}

const rtf = typeof Intl !== 'undefined' && 'RelativeTimeFormat' in Intl ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }) : null;

export function relativeTime(ms: number, now = Date.now()): string {
  if (!ms || ms < 1e11) return ''; // unknown (migrated legacy) timestamps
  const diff = Math.round((ms - now) / 1000);
  const abs = Math.abs(diff);
  if (abs < 45) return 'just now';
  if (!rtf) return new Date(ms).toLocaleDateString();
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86_400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 30 * 86_400) return rtf.format(Math.round(diff / 86_400), 'day');
  return new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function download(filename: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workspace';
