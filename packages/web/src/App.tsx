import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { getAppUrls } from '@kuracode/config/urls';
import { getPersonalWorkspaceId } from '@kuracode/config/hash';
import { SetupWizard } from './SetupWizard';
import { Modal } from './components/Modal';
import {
  ActivityIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipboardIcon,
  CloseIcon,
  CopyIcon,
  EditIcon,
  EmptyBoxIcon,
  ExtensionIcon,
  LogoIcon,
  PinIcon,
  PlusIcon,
  RestoreIcon,
  SearchIcon,
  TrashIcon,
  UserIcon,
  WorkspaceIcon,
} from './components/Icons';
import { RETURN_TO_KEY, getAccessToken, isCloudConfigured, signInWithGitHub, signOut, supabase, type User } from './lib/supabase';
import { triggerGoogleGisSignIn } from './lib/google-gis';
import {
  LOCAL_PERSONAL_ID,
  clearLocalLibrary,
  download,
  loadActiveWorkspaceId,
  loadSnippets,
  loadSyncState,
  loadTombstones,
  loadWorkspaces,
  newId,
  newSnippet,
  parseTags,
  relativeTime,
  sameCode,
  saveActiveWorkspaceId,
  saveSnippets,
  saveSyncState,
  saveTombstones,
  saveWorkspaces,
  slugify,
  type PurgeTombstone,
  type Snippet,
  type Workspace,
} from './lib/library';
import { SyncAuthError, mergeSnippets, mergeWorkspaces, runSync } from './lib/sync';
import { WEB_APP_VERSION } from './version';

// ---------------------------------------------------------------------------
// Routing (no router dependency: pushState + a route table)
// ---------------------------------------------------------------------------

type PageComponent = React.ComponentType<{ onNavigate: (p: string) => void }>;
const page = (name: keyof typeof import('./ContentPages')) =>
  lazy(() => import('./ContentPages').then((m) => ({ default: m[name] as PageComponent })));

const CONTENT_ROUTES: Record<string, { title: string; Component: PageComponent }> = {
  '/docs': { title: 'Documentation', Component: page('DocsPage') },
  '/changelog': { title: 'Changelog', Component: page('ChangelogPage') },
  '/privacy': { title: 'Privacy', Component: page('PrivacyPage') },
  '/terms': { title: 'Terms', Component: page('TermsPage') },
  '/support': { title: 'Support', Component: page('SupportPage') },
  '/permissions': { title: 'Permissions', Component: page('PermissionsPage') },
  '/security': { title: 'Security', Component: page('SecurityPage') },
  '/data': { title: 'Your data', Component: page('DataPage') },
  '/about': { title: 'About', Component: page('AboutPage') },
  '/demo': { title: 'Demo', Component: page('DemoPage') },
  '/welcome': { title: 'Welcome', Component: page('WelcomePage') },
  '/update': { title: "What's new", Component: page('UpdatePage') },
  '/review': { title: 'Review notes', Component: page('ReviewPage') },
  '/review-notes': { title: 'Review notes', Component: page('ReviewPage') },
};
const DownloadPage = lazy(() => import('./DownloadPage').then((m) => ({ default: m.DownloadPage })));
const DeviceApprove = lazy(() => import('./DeviceApprove').then((m) => ({ default: m.DeviceApprove })));

const normalizePath = (p: string) => p.replace(/\/+$/, '') || '/';

function usePath() {
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  useEffect(() => {
    const onPop = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const navigate = useCallback((to: string, opts: { replace?: boolean } = {}) => {
    window.history[opts.replace ? 'replaceState' : 'pushState']({}, '', to);
    setPath(normalizePath(new URL(to, window.location.origin).pathname));
    window.scrollTo(0, 0);
  }, []);
  return { path, navigate };
}

/** In-app link that keeps middle-click / open-in-new-tab working. */
function Link({ to, navigate, className, children }: { to: string; navigate: (p: string) => void; className?: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };
  return (
    <a href={to} onClick={onClick} className={className}>
      {children}
    </a>
  );
}

// ---------------------------------------------------------------------------
// App shell
// ---------------------------------------------------------------------------

export default function App() {
  const { path, navigate } = usePath();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);

  useEffect(() => {
    localStorage.removeItem('kuracode.auth_user'); // legacy unverified "session" from <0.9; never trusted again
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  // Finish an OAuth round trip: go back to where sign-in started.
  useEffect(() => {
    if (path !== '/auth/callback' || !authReady) return;
    const returnTo = sessionStorage.getItem(RETURN_TO_KEY);
    sessionStorage.removeItem(RETURN_TO_KEY);
    navigate(returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/', { replace: true });
  }, [path, authReady, navigate]);

  const content = CONTENT_ROUTES[path] ?? (path.startsWith('/docs/') ? CONTENT_ROUTES['/docs'] : undefined);
  useEffect(() => {
    if (path === '/download') return; // DownloadPage sets its own, more specific title
    const title = content?.title ?? (path === '/device' ? 'Approve sign-in' : null);
    document.title = title ? `${title} · KuraCode` : 'KuraCode';
  }, [path, content]);

  const fallback = (
    <div className="page-loading" role="status">
      Loading…
    </div>
  );
  if (content) {
    const { Component } = content;
    return (
      <Suspense fallback={fallback}>
        <Component onNavigate={navigate} />
      </Suspense>
    );
  }
  if (path === '/download') {
    return (
      <Suspense fallback={fallback}>
        <DownloadPage onNavigateHome={() => navigate('/')} />
      </Suspense>
    );
  }
  if (path === '/device') {
    return (
      <Suspense fallback={fallback}>
        <DeviceApprove user={user} authReady={authReady} onNavigateHome={() => navigate('/')} />
      </Suspense>
    );
  }
  if (path !== '/' && path !== '/auth/callback') {
    return (
      <main className="not-found">
        <LogoIcon size={32} />
        <h1>Page not found</h1>
        <p>There is nothing at {path}.</p>
        <Link to="/" navigate={navigate} className="btn btn-primary">
          Go to your library
        </Link>
      </main>
    );
  }
  return <Dashboard user={user} navigate={navigate} />;
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

type Tab = 'all' | 'unsorted' | 'trash';
type Draft = { id?: string; title: string; language: string; tags: string; domain: string; code: string };
type Toast = { id: number; message: string; tone?: 'info' | 'success' | 'warning'; action?: { label: string; run: () => void } };
type ModalState =
  | { kind: 'form' }
  | { kind: 'duplicate'; existing: Snippet }
  | { kind: 'view'; id: string }
  | { kind: 'confirm'; title: string; body: ReactNode; confirmLabel: string; onConfirm: () => void }
  | { kind: 'workspace' }
  | { kind: 'createWorkspace' }
  | { kind: 'auth' }
  | { kind: 'sync' }
  | null;
type SyncUi = { state: 'idle' | 'syncing' | 'synced' | 'offline' | 'error'; lastSyncedAt: number | null; error: string | null };
type Notify = (message: string, tone?: Toast['tone'], action?: Toast['action']) => void;

const LANGUAGES = ['typescript', 'javascript', 'python', 'go', 'rust', 'java', 'kotlin', 'swift', 'c', 'cpp', 'csharp', 'php', 'ruby', 'html', 'css', 'scss', 'sql', 'bash', 'powershell', 'json', 'yaml', 'toml', 'dockerfile', 'markdown', 'plaintext'];
const EMPTY_DRAFT: Draft = { title: '', language: 'typescript', tags: '', domain: '', code: '' };
const SYNC_INTERVAL_MS = 30_000;

const deriveTitle = (code: string) =>
  code
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean)
    ?.replace(/[{}();]+$/g, '')
    .slice(0, 60) || 'Untitled snippet';

function Dashboard({ user, navigate }: { user: User | null; navigate: (p: string) => void }) {
  const apiBase = getAppUrls().apiBaseUrl;
  const personalWsId = user ? getPersonalWorkspaceId(user.id) : LOCAL_PERSONAL_ID;

  const [snippets, setSnippets] = useState<Snippet[]>(loadSnippets);
  const [workspaces, setWorkspaces] = useState<Workspace[]>(loadWorkspaces);
  const [tombstones, setTombstones] = useState<PurgeTombstone[]>(loadTombstones);
  const [rawActiveWsId, setActiveWorkspaceId] = useState(loadActiveWorkspaceId);
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('all');
  const [tab, setTab] = useState<Tab>('all');
  const [modal, setModal] = useState<ModalState>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [toast, setToast] = useState<Toast | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sync, setSync] = useState<SyncUi>({ state: 'idle', lastSyncedAt: null, error: null });
  const [, forceTick] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const showSetup = useMemo(() => new URLSearchParams(window.location.search).has('setup'), []);
  const wsOf = useCallback((s: Snippet) => (s.workspaceId === LOCAL_PERSONAL_ID ? personalWsId : s.workspaceId), [personalWsId]);
  const liveWorkspaces = useMemo(() => workspaces.filter((w) => !w.deletedAt), [workspaces]);
  const activeWsId = liveWorkspaces.some((w) => w.id === rawActiveWsId) ? rawActiveWsId : personalWsId;
  const activeWs = liveWorkspaces.find((w) => w.id === activeWsId) ?? liveWorkspaces.find((w) => w.isPersonal);
  const activeWsName = activeWs?.name ?? 'Personal Space';

  // ---- persistence --------------------------------------------------------
  useEffect(() => saveSnippets(snippets), [snippets]);
  useEffect(() => saveWorkspaces(workspaces), [workspaces]);
  useEffect(() => saveTombstones(tombstones), [tombstones]);
  useEffect(() => saveActiveWorkspaceId(activeWsId), [activeWsId]);

  // Keep relative timestamps fresh.
  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  // Adopt the account's personal workspace id as soon as we know who is signed in.
  useEffect(() => {
    if (user) setWorkspaces((prev) => mergeWorkspaces(prev, [], personalWsId, user.id) ?? prev);
  }, [user, personalWsId]);

  // ---- toast --------------------------------------------------------------
  const notify: Notify = useCallback((message, tone = 'info', action) => setToast({ id: Date.now(), message, tone, action }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), toast.action ? 10_000 : 3_000);
    return () => clearTimeout(t);
  }, [toast]);

  // ---- sync -----------------------------------------------------------------
  const latest = useRef({ snippets, workspaces, tombstones });
  latest.current = { snippets, workspaces, tombstones };
  const syncing = useRef(false);
  const rerun = useRef(false);
  const fullPullDone = useRef(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const syncNow = useCallback(async (): Promise<void> => {
    if (!user) return;
    if (syncing.current) {
      rerun.current = true;
      return;
    }
    syncing.current = true;
    setSync((s) => ({ ...s, state: 'syncing' }));
    try {
      const token = await getAccessToken();
      if (!token) throw new SyncAuthError('Your session expired. Sign in again to keep syncing.');
      const { snippets: localSnippets, workspaces: localWorkspaces, tombstones: localTombstones } = latest.current;
      const result = await runSync({
        apiBase,
        token,
        userId: user.id,
        personalWsId,
        snippets: localSnippets,
        workspaces: localWorkspaces,
        tombstones: localTombstones,
        state: loadSyncState(),
        full: !fullPullDone.current,
      });
      fullPullDone.current = true;
      saveSyncState(result.state);
      const acked = new Set(result.pushedTombstoneIds);
      if (acked.size) setTombstones((prev) => prev.filter((t) => !acked.has(t.id)));
      setSnippets((prev) => mergeSnippets(prev, result.remoteSnippets, personalWsId) ?? prev);
      setWorkspaces((prev) => mergeWorkspaces(prev, result.remoteWorkspaces, personalWsId, user.id) ?? prev);
      setSync({ state: 'synced', lastSyncedAt: Date.now(), error: null });
    } catch (err: any) {
      const offline = !navigator.onLine || err instanceof TypeError;
      setSync((s) => ({
        ...s,
        state: offline ? 'offline' : 'error',
        error: offline ? 'Offline: changes are saved here and will sync when you reconnect.' : err.message,
      }));
    } finally {
      syncing.current = false;
      if (rerun.current) {
        rerun.current = false;
        void syncNowRef.current();
      }
    }
  }, [user, apiBase, personalWsId]);
  const syncNowRef = useRef(syncNow);
  syncNowRef.current = syncNow;

  /** Debounced sync after a local edit. */
  const scheduleSync = useCallback(() => {
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => void syncNowRef.current(), 1200);
  }, []);

  useEffect(() => {
    if (!user) return;
    fullPullDone.current = false;
    void syncNowRef.current();
    const tick = () => {
      if (document.visibilityState === 'visible') void syncNowRef.current();
    };
    const interval = setInterval(tick, SYNC_INTERVAL_MS);
    window.addEventListener('focus', tick);
    window.addEventListener('online', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', tick);
      window.removeEventListener('online', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [user]);

  // ---- local mutations (every one bumps updatedAt and schedules a sync) ----------
  const editSnippets = useCallback(
    (fn: (prev: Snippet[]) => Snippet[]) => {
      setSnippets(fn);
      scheduleSync();
    },
    [scheduleSync]
  );
  const patchSnippet = (id: string, patch: Partial<Snippet>) =>
    editSnippets((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Math.max(Date.now(), s.updatedAt + 1) } : s)));

  const editWorkspaces = useCallback(
    (fn: (prev: Workspace[]) => Workspace[]) => {
      setWorkspaces(fn);
      scheduleSync();
    },
    [scheduleSync]
  );
  const patchWorkspace = (id: string, patch: Partial<Workspace>) =>
    editWorkspaces((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch, updatedAt: Math.max(Date.now(), w.updatedAt + 1) } : w)));

  // ---- keyboard & menus ---------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: globalThis.MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  // ---- derived lists --------------------------------------------------------------
  const inActiveWs = useMemo(() => snippets.filter((s) => wsOf(s) === activeWsId), [snippets, wsOf, activeWsId]);
  const activeSnippets = useMemo(() => inActiveWs.filter((s) => !s.deletedAt), [inActiveWs]);
  const trashSnippets = useMemo(() => inActiveWs.filter((s) => s.deletedAt), [inActiveWs]);
  const languages = useMemo(() => [...new Set(activeSnippets.map((s) => s.language))].sort(), [activeSnippets]);
  const effectiveLanguage = tab === 'trash' || !languages.includes(language) ? 'all' : language;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = tab === 'trash' ? trashSnippets : activeSnippets;
    return source
      .filter((s) => tab !== 'unsorted' || s.tags.length === 0)
      .filter((s) => effectiveLanguage === 'all' || s.language === effectiveLanguage)
      .filter((s) => !q || [s.title, s.code, s.language, s.domain, s.tags.join(' ')].join('\n').toLowerCase().includes(q))
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt);
  }, [activeSnippets, trashSnippets, tab, effectiveLanguage, query]);

  // ---- actions ----------------------------------------------------------------
  const openNew = () => {
    setDraft(EMPTY_DRAFT);
    setModal({ kind: 'form' });
  };
  const openEdit = (s: Snippet) => {
    setDraft({ id: s.id, title: s.title, language: s.language, tags: s.tags.join(', '), domain: s.domain, code: s.code });
    setModal({ kind: 'form' });
  };

  const commitDraft = (allowDuplicate = false) => {
    const code = draft.code.replace(/\s+$/, '');
    if (!code.trim()) return;
    const fields = {
      title: draft.title.trim() || deriveTitle(code),
      language: draft.language,
      tags: parseTags(draft.tags),
      domain: draft.domain.trim(),
      code,
    };
    if (draft.id) {
      patchSnippet(draft.id, fields);
      setModal(null);
      notify('Snippet updated', 'success');
      return;
    }
    const existing = allowDuplicate ? undefined : activeSnippets.find((s) => sameCode(s.code, code));
    if (existing) {
      setModal({ kind: 'duplicate', existing });
      return;
    }
    const created = newSnippet({ ...fields, workspaceId: activeWsId, origin: 'paste' });
    editSnippets((prev) => [created, ...prev]);
    setModal(null);
    setTab('all');
    notify(`Saved to ${activeWsName}`, 'success');
  };

  const copy = async (s: Snippet) => {
    try {
      await navigator.clipboard.writeText(s.code);
      setCopiedId(s.id);
      setTimeout(() => setCopiedId((cur) => (cur === s.id ? null : cur)), 1500);
    } catch {
      notify('Copy failed. Your browser blocked clipboard access.', 'warning');
    }
  };

  const moveToTrash = (s: Snippet) => {
    patchSnippet(s.id, { deletedAt: Date.now() });
    notify('Moved to Trash', 'info', { label: 'Undo', run: () => patchSnippet(s.id, { deletedAt: null }) });
  };

  const purge = (ids: string[]) => {
    const now = Date.now();
    const set = new Set(ids);
    editSnippets((prev) => prev.filter((s) => !set.has(s.id)));
    setTombstones((prev) => [...prev, ...ids.map((id) => ({ id, purgedAt: now }))]);
  };

  const confirmPurge = (targets: Snippet[]) =>
    setModal({
      kind: 'confirm',
      title: targets.length === 1 ? 'Delete permanently?' : `Delete ${targets.length} snippets permanently?`,
      body: (
        <p className="modal-text">
          {targets.length === 1 ? <>&ldquo;{targets[0].title}&rdquo; will be removed</> : 'They will be removed'} from every device signed in to your
          account. This can&apos;t be undone.
        </p>
      ),
      confirmLabel: 'Delete permanently',
      onConfirm: () => {
        purge(targets.map((t) => t.id));
        notify(targets.length === 1 ? 'Deleted permanently' : `${targets.length} snippets deleted`, 'info');
      },
    });

  const exportWorkspace = (format: 'json' | 'md') => {
    const name = slugify(activeWsName);
    if (format === 'json') {
      const data = { workspace: activeWsName, exportedAt: new Date().toISOString(), snippets: activeSnippets };
      download(`${name}-snippets.json`, JSON.stringify(data, null, 2), 'application/json');
    } else {
      // A fence longer than any backtick run inside the code keeps the Markdown valid.
      const fence = (code: string) => '`'.repeat(Math.max(3, ...(code.match(/`+/g) ?? []).map((m) => m.length + 1)));
      const md = [`# ${activeWsName}`, '', `Exported ${new Date().toLocaleString()} · ${activeSnippets.length} snippets`, ''];
      for (const s of activeSnippets) {
        const f = fence(s.code);
        const source = s.sourceUrl || s.domain;
        md.push(`## ${s.title}`, '', `- Language: ${s.language}`);
        if (s.tags.length) md.push(`- Tags: ${s.tags.join(', ')}`);
        if (source) md.push(`- Source: ${source}`);
        md.push('', `${f}${s.language}`, s.code, f, '');
      }
      download(`${name}-snippets.md`, md.join('\n'), 'text/markdown');
    }
    notify(`Exported ${activeSnippets.length} snippets`, 'success');
  };

  const createWorkspace = (name: string): boolean => {
    const trimmed = name.trim();
    if (!trimmed) return false;
    if (liveWorkspaces.some((w) => w.name.toLowerCase() === trimmed.toLowerCase())) {
      notify(`You already have a workspace named "${trimmed}"`, 'warning');
      return false;
    }
    const now = Date.now();
    const ws: Workspace = { id: `ws_${newId()}`, name: trimmed, isPersonal: false, ownerId: user?.id ?? '', createdAt: now, updatedAt: now, deletedAt: null };
    editWorkspaces((prev) => [...prev, ws]);
    setActiveWorkspaceId(ws.id);
    setTab('all');
    notify(`Created "${trimmed}"`, 'success');
    return true;
  };

  const deleteWorkspace = (ws: Workspace) => {
    patchWorkspace(ws.id, { deletedAt: Date.now() });
    setActiveWorkspaceId(personalWsId);
    setModal(null);
    notify(`Deleted "${ws.name}"`, 'warning', { label: 'Undo', run: () => patchWorkspace(ws.id, { deletedAt: null }) });
  };

  const signInWith = async (provider: 'google' | 'github', setError: (m: string | null) => void, setBusy: (b: boolean) => void) => {
    setError(null);
    setBusy(true);
    if (provider === 'github') {
      const { error } = await signInWithGitHub();
      if (error) {
        setError(error.message);
        setBusy(false);
      }
      return; // on success the browser navigates to GitHub
    }
    await triggerGoogleGisSignIn({
      onSuccess: () => {
        setBusy(false);
        setModal(null);
      },
      onError: (err) => {
        setError(err.message);
        setBusy(false);
      },
    });
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    clearTimeout(syncTimer.current);
    await syncNowRef.current(); // flush local edits before forgetting them
    await signOut();
    clearLocalLibrary();
    setSnippets([]);
    setWorkspaces(loadWorkspaces());
    setTombstones([]);
    setActiveWorkspaceId(LOCAL_PERSONAL_ID);
    setSync({ state: 'idle', lastSyncedAt: null, error: null });
    notify('Signed out. Your snippets stay safe in your account.', 'info');
  };

  const viewing = modal?.kind === 'view' ? snippets.find((s) => s.id === modal.id) : undefined;
  const syncLabel = {
    syncing: 'Syncing…',
    synced: `Synced ${relativeTime(sync.lastSyncedAt ?? 0)}`,
    offline: 'Offline',
    error: 'Sync paused',
    idle: 'Connecting…',
  }[sync.state];

  // ---- render ---------------------------------------------------------------
  return (
    <div className="app">
      <a href="#library" className="skip-link">
        Skip to snippets
      </a>
      <header className="topbar">
        <div className="topbar-left">
          <Link to="/" navigate={navigate} className="brand-link">
            <LogoIcon size={22} />
            <span className="brand-title">KuraCode</span>
          </Link>
          <div className="nav-divider" aria-hidden="true" />
          <div className="workspace-control">
            <select
              value={activeWsId}
              onChange={(e) => {
                if (e.target.value === '__new__') {
                  setModal({ kind: 'createWorkspace' });
                } else {
                  setActiveWorkspaceId(e.target.value);
                  setTab('all');
                }
              }}
              className="workspace-select-btn"
              aria-label="Active workspace"
            >
              {liveWorkspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
              <option value="__new__">+ New workspace…</option>
            </select>
            <button type="button" onClick={() => setModal({ kind: 'createWorkspace' })} className="workspace-add-btn" title="New workspace" aria-label="New workspace">
              <PlusIcon size={13} />
            </button>
            <button type="button" onClick={() => setModal({ kind: 'workspace' })} className="workspace-settings-btn" title="Workspace settings" aria-label="Workspace settings">
              <WorkspaceIcon size={14} />
            </button>
          </div>
        </div>

        <div className="topbar-right">
          {user && (
            <button type="button" className={`sync-pill sync-${sync.state}`} onClick={() => setModal({ kind: 'sync' })} title={sync.error ?? 'Sync status'}>
              <span className="status-dot" aria-hidden="true" />
              <span className="sync-pill-label">{syncLabel}</span>
            </button>
          )}
          <Link to="/download" navigate={navigate} className="btn btn-secondary hide-sm">
            <ExtensionIcon size={14} />
            <span>Get Extension</span>
          </Link>
          <button className="btn btn-primary" type="button" onClick={openNew} aria-label="New snippet">
            <PlusIcon size={14} />
            <span className="btn-label">New snippet</span>
          </button>
          {user ? (
            <div className="user-menu-wrapper" ref={menuRef}>
              <button type="button" className="avatar-btn" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-haspopup="menu" aria-label="Account menu">
                <span className="avatar-circle">{(user.email?.[0] ?? 'U').toUpperCase()}</span>
                <ChevronDownIcon size={12} style={{ color: 'var(--kura-text-secondary)' }} />
              </button>
              {menuOpen && (
                <div className="dropdown-menu" role="menu">
                  <div className="dropdown-header">
                    <div className="dropdown-email">{user.email || 'Signed in'}</div>
                    <div className="dropdown-status">
                      <span className="status-dot" />
                      <span>Cloud Connected</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setModal({ kind: 'workspace' });
                    }}
                  >
                    <WorkspaceIcon size={14} />
                    <span>Workspace Settings</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setModal({ kind: 'sync' });
                    }}
                  >
                    <ActivityIcon size={14} />
                    <span>Sync status</span>
                  </button>
                  <div className="dropdown-divider" />
                  <button type="button" role="menuitem" className="dropdown-item danger" onClick={handleSignOut}>
                    <CloseIcon size={14} />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : isCloudConfigured ? (
            <button type="button" onClick={() => setModal({ kind: 'auth' })} className="btn btn-secondary" aria-label="Sign in">
              <UserIcon size={14} />
              <span className="btn-label">Sign in</span>
            </button>
          ) : null}
        </div>
      </header>

      <main className="content" id="library" tabIndex={-1}>
        {showSetup && <SetupWizard />}

        <div className="toolbar">
          <div className="search-container">
            <SearchIcon size={15} className="search-icon" />
            <input
              ref={searchRef}
              className="search"
              type="search"
              placeholder="Search title, code, language, tags, or source…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search snippets"
            />
            {query ? (
              <button type="button" className="search-clear-btn" onClick={() => setQuery('')} aria-label="Clear search">
                <CloseIcon size={14} />
              </button>
            ) : (
              <kbd className="search-kbd" aria-hidden="true">
                {/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'}
              </kbd>
            )}
          </div>

          <div className="filter-row" role="toolbar" aria-label="Filter snippets">
            <div className="segmented-group">
              <FilterButton
                active={tab === 'all' && effectiveLanguage === 'all'}
                count={activeSnippets.length}
                onClick={() => {
                  setTab('all');
                  setLanguage('all');
                }}
              >
                All
              </FilterButton>
              <FilterButton
                active={tab === 'unsorted'}
                count={activeSnippets.filter((s) => s.tags.length === 0).length}
                title="Snippets without tags"
                onClick={() => {
                  setTab('unsorted');
                  setLanguage('all');
                }}
              >
                Untagged
              </FilterButton>
              {tab !== 'trash' &&
                languages.map((lang) => (
                  <FilterButton
                    key={lang}
                    active={effectiveLanguage === lang}
                    count={activeSnippets.filter((s) => s.language === lang).length}
                    onClick={() => {
                      setTab('all');
                      setLanguage(lang);
                    }}
                  >
                    {lang}
                  </FilterButton>
                ))}
            </div>
            <FilterButton active={tab === 'trash'} count={trashSnippets.length} className="trash-tab" onClick={() => setTab('trash')}>
              <TrashIcon size={13} />
              Trash
            </FilterButton>
          </div>
        </div>

        {tab === 'trash' && trashSnippets.length > 0 && (
          <div className="notice-bar">
            <span>Restore snippets, or delete them permanently from all your devices.</span>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => confirmPurge(trashSnippets)}>
              <TrashIcon size={12} />
              <span>Empty Trash</span>
            </button>
          </div>
        )}

        {visible.length === 0 ? (
          <EmptyState
            tab={tab}
            query={query}
            workspaceName={activeWsName}
            hasSnippets={activeSnippets.length > 0}
            onClearSearch={() => setQuery('')}
            onCreate={openNew}
            downloadLink={
              <Link to="/download" navigate={navigate} className="btn btn-secondary">
                <ExtensionIcon size={14} />
                <span>Get the extension</span>
              </Link>
            }
          />
        ) : (
          <div className="grid">
            {visible.map((s) => (
              <SnippetCard
                key={s.id}
                snippet={s}
                inTrash={tab === 'trash'}
                copied={copiedId === s.id}
                onOpen={() => setModal({ kind: 'view', id: s.id })}
                onCopy={() => copy(s)}
                onEdit={() => openEdit(s)}
                onPin={() => patchSnippet(s.id, { pinned: !s.pinned })}
                onTrash={() => moveToTrash(s)}
                onRestore={() => {
                  patchSnippet(s.id, { deletedAt: null });
                  notify(`Restored to ${activeWsName}`, 'success');
                }}
                onPurge={() => confirmPurge([s])}
                onTag={(t) => {
                  setQuery(t);
                  setTab('all');
                }}
              />
            ))}
          </div>
        )}
      </main>

      {modal?.kind === 'form' && (
        <Modal title={draft.id ? 'Edit Snippet' : 'Create New Snippet'} onClose={() => setModal(null)} width={600}>
          <SnippetForm draft={draft} setDraft={setDraft} onSubmit={() => commitDraft()} onCancel={() => setModal(null)} notify={notify} />
        </Modal>
      )}

      {modal?.kind === 'duplicate' && (
        <Modal title="Already saved" onClose={() => setModal({ kind: 'form' })} width={440}>
          <div className="modal-body">
            <p className="modal-text">
              <strong>{activeWsName}</strong> already has a snippet with this exact code:
            </p>
            <div className="callout">
              <div className="callout-title">{modal.existing.title}</div>
              <div className="callout-sub">
                {modal.existing.language} · saved {relativeTime(modal.existing.createdAt || modal.existing.updatedAt) || 'earlier'}
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModal({ kind: 'form' })}>
              Back
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => commitDraft(true)}>
              Save anyway
            </button>
            <button type="button" className="btn btn-primary" data-autofocus onClick={() => setModal({ kind: 'view', id: modal.existing.id })}>
              Open existing
            </button>
          </div>
        </Modal>
      )}

      {viewing && (
        <Modal title={viewing.title} onClose={() => setModal(null)} width={760}>
          <div className="modal-body">
            <div className="view-meta">
              <span className="lang-badge">{viewing.language}</span>
              {viewing.tags.map((t) => (
                <span key={t} className="tag">
                  #{t}
                </span>
              ))}
              {viewing.sourceUrl ? (
                <a href={viewing.sourceUrl} target="_blank" rel="noopener noreferrer" className="domain">
                  {viewing.pageTitle || viewing.domain || viewing.sourceUrl}
                </a>
              ) : (
                viewing.domain && <span className="domain">{viewing.domain}</span>
              )}
              <span className="muted">updated {relativeTime(viewing.updatedAt) || 'earlier'}</span>
            </div>
            <pre className="code code-full" tabIndex={0}>
              {viewing.code}
            </pre>
          </div>
          <div className="modal-footer">
            {!viewing.deletedAt && (
              <button type="button" className="btn btn-secondary" onClick={() => openEdit(viewing)}>
                <EditIcon size={13} />
                <span>Edit</span>
              </button>
            )}
            <button type="button" className="btn btn-primary" data-autofocus onClick={() => copy(viewing)}>
              {copiedId === viewing.id ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              <span>{copiedId === viewing.id ? 'Copied' : 'Copy code'}</span>
            </button>
          </div>
        </Modal>
      )}

      {modal?.kind === 'confirm' && (
        <Modal title={modal.title} onClose={() => setModal(null)} width={420}>
          <div className="modal-body">{modal.body}</div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" data-autofocus onClick={() => setModal(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger-solid"
              onClick={() => {
                modal.onConfirm();
                setModal(null);
              }}
            >
              {modal.confirmLabel}
            </button>
          </div>
        </Modal>
      )}

      {modal?.kind === 'createWorkspace' && (
        <CreateWorkspaceModal
          onClose={() => setModal(null)}
          onCreate={(name) => {
            if (createWorkspace(name)) setModal(null);
          }}
        />
      )}

      {modal?.kind === 'workspace' && activeWs && (
        <WorkspaceModal
          workspace={activeWs}
          workspaces={workspaces}
          snippetCount={activeSnippets.length}
          activeId={activeWsId}
          onClose={() => setModal(null)}
          onSwitch={(id) => {
            setActiveWorkspaceId(id);
            setTab('all');
          }}
          onCreate={() => setModal({ kind: 'createWorkspace' })}
          onRename={(name) => {
            patchWorkspace(activeWs.id, { name });
            notify('Workspace renamed', 'success');
          }}
          onExport={exportWorkspace}
          onDelete={() => deleteWorkspace(activeWs)}
          onRestore={(ws) => {
            patchWorkspace(ws.id, { deletedAt: null });
            notify(`Restored "${ws.name}"`, 'success');
          }}
        />
      )}

      {modal?.kind === 'auth' && <AuthModal onClose={() => setModal(null)} signInWith={signInWith} />}

      {modal?.kind === 'sync' && user && (
        <SyncModal
          apiBase={apiBase}
          sync={sync}
          localCounts={{ snippets: snippets.filter((s) => !s.deletedAt).length, workspaces: liveWorkspaces.length, pendingDeletes: tombstones.length }}
          onSyncNow={() => void syncNow()}
          onClose={() => setModal(null)}
          notify={notify}
        />
      )}

      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div className={`toast toast-${toast.tone ?? 'info'}`} key={toast.id}>
            <span>{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  toast.action!.run();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
            <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="Dismiss notification">
              <CloseIcon size={12} />
            </button>
          </div>
        )}
      </div>

      <footer className="footer">
        <span>
          © {new Date().getFullYear()} KuraCode v{WEB_APP_VERSION}
        </span>
        <nav className="footer-links" aria-label="Footer">
          {[
            ['/docs', 'Documentation'],
            ['/changelog', 'Changelog'],
            ['/privacy', 'Privacy'],
            ['/terms', 'Terms'],
            ['/support', 'Support'],
          ].map(([to, label]) => (
            <Link key={to} to={to} navigate={navigate} className="footer-link">
              {label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Presentational pieces
// ---------------------------------------------------------------------------

function FilterButton({ active, count, onClick, title, className, children }: { active: boolean; count: number; onClick: () => void; title?: string; className?: string; children: ReactNode }) {
  return (
    <button className={`segmented-btn ${className ?? ''} ${active ? 'active' : ''}`} type="button" aria-pressed={active} onClick={onClick} title={title}>
      {children}
      <span className="count-badge">{count}</span>
    </button>
  );
}

function EmptyState(props: { tab: Tab; query: string; workspaceName: string; hasSnippets: boolean; onClearSearch: () => void; onCreate: () => void; downloadLink: ReactNode }) {
  const { tab, query } = props;
  let icon: ReactNode = <EmptyBoxIcon size={32} />;
  let title: ReactNode;
  let body: ReactNode;
  let actions: ReactNode = null;
  if (tab === 'trash') {
    icon = <TrashIcon size={24} />;
    title = 'Trash is empty';
    body = 'Snippets you delete land here first, so nothing disappears by accident.';
  } else if (query) {
    icon = <SearchIcon size={24} />;
    title = <>No matches for &ldquo;{query}&rdquo;</>;
    body = 'Search looks at titles, code, language, tags, and source.';
    actions = (
      <button type="button" className="btn btn-secondary btn-sm" onClick={props.onClearSearch}>
        Clear search
      </button>
    );
  } else if (tab === 'unsorted' && props.hasSnippets) {
    title = 'Everything here is tagged';
    body = 'Snippets without tags show up here so you can file them later.';
  } else {
    title = `No snippets in ${props.workspaceName}`;
    body = 'Paste code you want to keep, or capture it from any page with the browser extension.';
    actions = (
      <>
        <button type="button" className="btn btn-primary" onClick={props.onCreate}>
          <PlusIcon size={14} />
          <span>Create snippet</span>
        </button>
        {props.downloadLink}
      </>
    );
  }
  return (
    <section className="empty-state-section" aria-live="polite">
      <div className="empty-state-hero">
        <div className="empty-state-icon-box">{icon}</div>
        <h3 className="empty-title">{title}</h3>
        <p className="empty-sub">{body}</p>
        {actions && <div className="empty-actions">{actions}</div>}
      </div>
    </section>
  );
}

function SnippetCard(props: {
  snippet: Snippet;
  inTrash: boolean;
  copied: boolean;
  onOpen: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onPin: () => void;
  onTrash: () => void;
  onRestore: () => void;
  onPurge: () => void;
  onTag: (tag: string) => void;
}) {
  const s = props.snippet;
  const when = s.deletedAt ?? s.updatedAt;
  return (
    <article className={`card ${s.pinned ? 'card-pinned' : ''}`}>
      <div className="card-top">
        <h3 className="card-title">
          <button type="button" className="card-title-btn" onClick={props.onOpen}>
            {s.title}
          </button>
        </h3>
        {s.pinned && <PinIcon size={12} className="pin-mark" />}
        <span className="lang-badge">{s.language}</span>
      </div>
      {s.tags.length > 0 && (
        <div className="tags">
          {s.tags.map((t) => (
            <button key={t} type="button" className="tag" onClick={() => props.onTag(t)} title={`Search for ${t}`}>
              #{t}
            </button>
          ))}
        </div>
      )}
      <pre className="code">{s.code}</pre>
      <div className="meta">
        <div className="meta-info">
          {s.domain &&
            (s.sourceUrl ? (
              <a className="domain" href={s.sourceUrl} target="_blank" rel="noopener noreferrer" title={s.pageTitle || s.sourceUrl}>
                {s.domain}
              </a>
            ) : (
              <span className="domain">{s.domain}</span>
            ))}
          {s.domain && relativeTime(when) && <span aria-hidden="true">·</span>}
          {relativeTime(when) && <time dateTime={new Date(when).toISOString()}>{relativeTime(when)}</time>}
        </div>
        <div className="meta-actions">
          {props.inTrash ? (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={props.onRestore}>
                <RestoreIcon size={12} />
                <span>Restore</span>
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={props.onPurge}>
                Delete permanently
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={props.onCopy} aria-label={`Copy ${s.title}`}>
                {props.copied ? <CheckIcon size={12} style={{ color: 'var(--kura-accent)' }} /> : <CopyIcon size={12} />}
                <span>{props.copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button type="button" className="btn btn-ghost btn-icon-sm" onClick={props.onPin} aria-label={s.pinned ? `Unpin ${s.title}` : `Pin ${s.title}`} aria-pressed={Boolean(s.pinned)} title={s.pinned ? 'Unpin' : 'Pin to top'}>
                <PinIcon size={13} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon-sm" onClick={props.onEdit} aria-label={`Edit ${s.title}`} title="Edit">
                <EditIcon size={13} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon-sm" onClick={props.onTrash} aria-label={`Move ${s.title} to Trash`} title="Move to Trash">
                <TrashIcon size={13} />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Dialog bodies
// ---------------------------------------------------------------------------

function SnippetForm({ draft, setDraft, onSubmit, onCancel, notify }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; onSubmit: () => void; onCancel: () => void; notify: Notify }) {
  const set = (key: keyof Draft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value }));
  const languages = LANGUAGES.includes(draft.language) ? LANGUAGES : [draft.language, ...LANGUAGES];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form onSubmit={submit}>
      <div className="modal-body">
        <div className="form-group">
          <label className="form-label" htmlFor="snippet-code">
            Code
          </label>
          <textarea
            id="snippet-code"
            required
            rows={10}
            spellCheck={false}
            placeholder="Paste or write the code you want to keep…"
            value={draft.code}
            onChange={set('code')}
            className="composer-textarea"
            data-autofocus={draft.id ? undefined : true}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(e);
            }}
          />
          <div className="form-hint-row">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                try {
                  const text = await navigator.clipboard.readText();
                  if (text.trim()) setDraft((d) => ({ ...d, code: text }));
                  else notify('Your clipboard is empty', 'warning');
                } catch {
                  notify('Clipboard access was blocked. Paste with Ctrl/⌘+V instead.', 'warning');
                }
              }}
            >
              <ClipboardIcon size={12} />
              <span>Paste from clipboard</span>
            </button>
            <span className="form-hint">Ctrl/⌘ + Enter to save</span>
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="snippet-title">
            Title <span className="optional">(optional)</span>
          </label>
          <input
            id="snippet-title"
            type="text"
            placeholder="e.g. Debounce utility function"
            value={draft.title}
            onChange={set('title')}
            className="form-input"
            maxLength={300}
            data-autofocus={draft.id ? true : undefined}
          />
        </div>
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="snippet-language">
              Language
            </label>
            <select id="snippet-language" value={draft.language} onChange={set('language')} className="form-input">
              {languages.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="snippet-source">
              Source <span className="optional">(optional)</span>
            </label>
            <input id="snippet-source" type="text" placeholder="e.g. developer.mozilla.org" value={draft.domain} onChange={set('domain')} className="form-input" />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="snippet-tags">
            Tags <span className="optional">(comma-separated)</span>
          </label>
          <input id="snippet-tags" type="text" placeholder="e.g. async, helper, web" value={draft.tags} onChange={set('tags')} className="form-input" />
        </div>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={!draft.code.trim()}>
          <CheckIcon size={14} />
          <span>{draft.id ? 'Save changes' : 'Save Snippet'}</span>
        </button>
      </div>
    </form>
  );
}

function CreateWorkspaceModal({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <Modal title="Create Workspace" onClose={onClose} width={420}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCreate(name);
        }}
      >
        <div className="modal-body">
          <p className="modal-text">Keep snippets for a project, client, or topic in their own space.</p>
          <div className="form-group">
            <label className="form-label" htmlFor="ws-name">
              Workspace name
            </label>
            <input id="ws-name" type="text" required maxLength={120} placeholder="e.g. Backend API" value={name} onChange={(e) => setName(e.target.value)} className="form-input" />
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
            <PlusIcon size={14} />
            <span>Create Workspace</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}

function WorkspaceModal(props: {
  workspace: Workspace;
  workspaces: Workspace[];
  snippetCount: number;
  activeId: string;
  onClose: () => void;
  onSwitch: (id: string) => void;
  onCreate: () => void;
  onRename: (name: string) => void;
  onExport: (format: 'json' | 'md') => void;
  onDelete: () => void;
  onRestore: (ws: Workspace) => void;
}) {
  const { workspace: ws, snippetCount } = props;
  const [name, setName] = useState(ws.name);
  const [confirmText, setConfirmText] = useState('');
  useEffect(() => setName(ws.name), [ws.id, ws.name]);
  const live = props.workspaces.filter((w) => !w.deletedAt);
  const deleted = props.workspaces.filter((w) => w.deletedAt);
  const plural = snippetCount === 1 ? '' : 's';

  return (
    <Modal title="Workspace settings" onClose={props.onClose} width={520}>
      <div className="modal-body">
        <section className="panel">
          <div className="panel-head">
            <h3 className="panel-title">Your workspaces</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={props.onCreate}>
              <PlusIcon size={12} />
              <span>New</span>
            </button>
          </div>
          <ul className="ws-list">
            {live.map((w) => (
              <li key={w.id} className={w.id === props.activeId ? 'ws-row active' : 'ws-row'}>
                <span className="ws-name">{w.name}</span>
                {w.isPersonal && <span className="badge">Personal</span>}
                {w.id === props.activeId ? (
                  <span className="badge badge-accent">Current</span>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => props.onSwitch(w.id)}>
                    Switch
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        {!ws.isPersonal && (
          <section className="panel">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim() && name.trim() !== ws.name) props.onRename(name.trim());
              }}
            >
              <label className="form-label" htmlFor="ws-rename">
                Name
              </label>
              <div className="inline-row">
                <input id="ws-rename" className="form-input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
                <button type="submit" className="btn btn-secondary" disabled={!name.trim() || name.trim() === ws.name}>
                  Rename
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="panel">
          <h3 className="panel-title">Export “{ws.name}”</h3>
          <p className="panel-text">
            Download the {snippetCount} snippet{plural} in this workspace.
          </p>
          <div className="inline-row">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => props.onExport('json')} disabled={!snippetCount}>
              Export JSON
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => props.onExport('md')} disabled={!snippetCount}>
              Export Markdown
            </button>
          </div>
        </section>

        <section className="panel panel-danger">
          <h3 className="panel-title">Delete workspace</h3>
          {ws.isPersonal ? (
            <p className="panel-text">Your personal space can&apos;t be deleted.</p>
          ) : (
            <>
              <p className="panel-text">
                Hides “{ws.name}” and its {snippetCount} snippet{plural} on all your devices. You can restore it afterwards.
              </p>
              <label className="form-label" htmlFor="ws-delete-confirm">
                Type <strong>{ws.name}</strong> to confirm
              </label>
              <div className="inline-row">
                <input id="ws-delete-confirm" className="form-input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
                <button type="button" className="btn btn-danger-solid" disabled={confirmText.trim() !== ws.name.trim()} onClick={props.onDelete}>
                  Delete
                </button>
              </div>
            </>
          )}
        </section>

        {deleted.length > 0 && (
          <section className="panel">
            <h3 className="panel-title">Recently deleted</h3>
            <ul className="ws-list">
              {deleted.map((w) => (
                <li key={w.id} className="ws-row">
                  <span className="ws-name">{w.name}</span>
                  <span className="muted">deleted {relativeTime(w.deletedAt ?? 0)}</span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => props.onRestore(w)}>
                    <RestoreIcon size={12} />
                    <span>Restore</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}

function AuthModal({ onClose, signInWith }: { onClose: () => void; signInWith: (p: 'google' | 'github', setError: (m: string | null) => void, setBusy: (b: boolean) => void) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Sign in to KuraCode" onClose={onClose} width={420}>
      <div className="modal-body">
        <p className="modal-text">Sign in to sync your snippets between this site and the browser extension. Everything also works offline without an account.</p>
        <div className="auth-buttons">
          <button type="button" onClick={() => signInWith('github', setError, setBusy)} disabled={busy} className="btn btn-secondary btn-block">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
            <span>Continue with GitHub</span>
          </button>
          <button type="button" onClick={() => signInWith('google', setError, setBusy)} disabled={busy} className="btn btn-secondary btn-block">
            <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
              <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.616z" />
              <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z" />
              <path fill="#FBBC05" d="M3.964 10.707c-.18-.54-.282-1.117-.282-1.707s.102-1.167.282-1.707V4.961H.957C.347 6.173 0 7.548 0 9s.347 2.827.957 4.039l3.007-2.332z" />
              <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.961L3.964 7.293C4.672 5.166 6.656 3.58 9 3.58z" />
            </svg>
            <span>Continue with Google</span>
          </button>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <p className="fine-print">By signing in you agree to the Terms of Service and Privacy Policy.</p>
      </div>
    </Modal>
  );
}

function SyncModal({
  apiBase,
  sync,
  localCounts,
  onSyncNow,
  onClose,
  notify,
}: {
  apiBase: string;
  sync: SyncUi;
  localCounts: { snippets: number; workspaces: number; pendingDeletes: number };
  onSyncNow: () => void;
  onClose: () => void;
  notify: Notify;
}) {
  const [server, setServer] = useState<any>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getAccessToken();
        const res = await fetch(`${apiBase}/api/sync/diagnostics`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!cancelled) setServer(data);
      } catch (err: any) {
        if (!cancelled) setServerError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase, sync.lastSyncedAt]);

  const report = { app: `web ${WEB_APP_VERSION}`, apiBase, sync, local: localCounts, server: server ?? { error: serverError }, at: new Date().toISOString() };
  const statusText = sync.state === 'synced' ? `Up to date · ${relativeTime(sync.lastSyncedAt ?? 0)}` : sync.state === 'syncing' ? 'Syncing…' : (sync.error ?? 'Waiting');
  const rows: Array<[string, ReactNode]> = [
    ['Status', statusText],
    ['On this device', `${localCounts.snippets} snippets · ${localCounts.workspaces} workspaces${localCounts.pendingDeletes ? ` · ${localCounts.pendingDeletes} deletes pending` : ''}`],
    ['In your account', server ? `${server.activeSnippets} snippets · ${server.trashedSnippets} in Trash · ${server.workspaces} workspaces` : serverError ? `Unavailable (${serverError})` : 'Checking…'],
    ['Server', apiBase],
  ];
  return (
    <Modal title="Sync status" onClose={onClose} width={520}>
      <div className="modal-body">
        <dl className="kv">
          {rows.map(([k, v]) => (
            <div key={k} className="kv-row">
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="fine-print">The report below contains counts and status only, never code or titles.</p>
      </div>
      <div className="modal-footer">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
              notify('Sync report copied', 'success');
            } catch {
              notify('Copy failed: clipboard access was blocked', 'warning');
            }
          }}
        >
          <CopyIcon size={13} />
          <span>Copy report</span>
        </button>
        <button type="button" className="btn btn-primary" onClick={onSyncNow} disabled={sync.state === 'syncing'} data-autofocus>
          <ActivityIcon size={13} />
          <span>{sync.state === 'syncing' ? 'Syncing…' : 'Sync now'}</span>
        </button>
      </div>
    </Modal>
  );
}
