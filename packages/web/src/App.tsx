import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SetupWizard } from './SetupWizard';
import { DownloadPage } from './DownloadPage';
import { DeviceApprove } from './DeviceApprove';
import {
  DocsPage,
  ChangelogPage,
  PrivacyPage,
  TermsPage,
  SupportPage,
  PermissionsPage,
  SecurityPage,
  DataPage,
  AboutPage,
  DemoPage,
  WelcomePage,
  UpdatePage,
  ReviewPage,
} from './ContentPages';
import {
  isCloudConfigured,
  signInWithGitHub,
  signOut,
  supabase,
  type User,
} from './lib/supabase';
import { triggerGoogleGisSignIn } from './lib/google-gis';
import { analyticsPromise } from './lib/firebase';
import { logEvent } from 'firebase/analytics';
import { WEB_APP_VERSION } from './version';
import {
  LogoIcon,
  SearchIcon,
  PlusIcon,
  ClipboardIcon,
  ExtensionIcon,
  WorkspaceIcon,
  TrashIcon,
  CheckIcon,
  CopyIcon,
  ChevronDownIcon,
  CloseIcon,
  RestoreIcon,
  EmptyBoxIcon,
  UserIcon,
  ActivityIcon,
} from './components/Icons';

import { getAppUrls } from '@kuracode/config/urls';
import { getPersonalWorkspaceId } from '@kuracode/config/hash';

interface Snippet {
  id: string;
  title: string;
  language: string;
  code: string;
  tags: string[];
  domain: string;
  updatedAt: string;
  origin?: string;
  deletedAt?: string | null;
  contentHash?: string;
  workspaceId?: string;
  pinned?: boolean;
}

const INITIAL_SNIPPETS: Snippet[] = [];

export default function App() {
  const [snippets, setSnippets] = useState<Snippet[]>(() => {
    try {
      const saved = localStorage.getItem('kuracode_snippets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return INITIAL_SNIPPETS;
  });

  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('all');
  const [activeFilterTab, setActiveFilterTab] = useState<'all' | 'unsorted' | 'trash'>('all');
  const [showSetup] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).has('setup');
    }
    return false;
  });
  const [showNewModal, setShowNewModal] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [dupModal, setDupModal] = useState<{
    existing: Snippet;
    candidate: { title: string; code: string; language: string };
  } | null>(null);
  const [moveModal, setMoveModal] = useState<{ snippet: Snippet } | null>(null);
  const [moveGroupName, setMoveGroupName] = useState('');
  const [toast, setToast] = useState<{
    message: string;
    type?: 'info' | 'success' | 'warning';
    undo?: () => void;
    action?: { label: string; onClick: () => void };
  } | null>(null);
  const [user, setUser] = useState<User | null>(() => {
    if (typeof localStorage !== 'undefined') {
      try {
        const localUser = localStorage.getItem('kuracode.auth_user');
        if (localUser) {
          const parsed = JSON.parse(localUser);
          if (parsed && parsed.email) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return null;
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const personalWsId = user ? getPersonalWorkspaceId(user.id) : 'ws_personal';
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    try {
      const stored = localStorage.getItem('kuracode_active_ws_id');
      if (stored) return stored;
    } catch {
      // fallback
    }
    return 'ws_personal';
  });

  const [workspaces, setWorkspaces] = useState<
    Array<{ id: string; name: string; isPersonal: boolean; ownerId: string; deletedAt?: number | null }>
  >(() => {
    try {
      const stored = localStorage.getItem('kuracode_workspaces');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return [
      { id: 'ws_personal', name: 'Personal Space', isPersonal: true, ownerId: 'current' },
    ];
  });

  const currentWs = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces.find((w) => w.isPersonal) || workspaces[0];
  const activeWorkspace = currentWs ? currentWs.name : 'Personal Space';

  useEffect(() => {
    try {
      localStorage.setItem('kuracode_active_ws_id', activeWorkspaceId);
    } catch {
      // ignore
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (user && personalWsId) {
      setWorkspaces((prev) => {
        const hasPersonal = prev.some((w) => w.id === personalWsId || (w.isPersonal && w.id === 'ws_personal'));
        if (!hasPersonal) {
          return [{ id: personalWsId, name: 'Personal Space', isPersonal: true, ownerId: user.id }, ...prev.filter((w) => !w.isPersonal)];
        }
        return prev.map((w) => (w.isPersonal ? { ...w, id: personalWsId, ownerId: user.id } : w));
      });
      if (activeWorkspaceId === 'ws_personal') {
        setActiveWorkspaceId(personalWsId);
      }
    }
  }, [user, personalWsId]);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [showSyncHealthModal, setShowSyncHealthModal] = useState(false);
  const [syncHealthLoading, setSyncHealthLoading] = useState(false);
  const [syncHealthData, setSyncHealthData] = useState<any>(null);
  const [showCreateWsModal, setShowCreateWsModal] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [wsDeleteConfirmInput, setWsDeleteConfirmInput] = useState('');
  const [currentPath, setCurrentPath] = useState(() => {
    return typeof window !== 'undefined' ? window.location.pathname : '/';
  });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (path: string) => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', path);
      setCurrentPath(path);
    }
  };

  // Close user dropdown menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    if (showUserMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showUserMenu]);

  // Global keyboard shortcut: Cmd/Ctrl + K to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Form state for new snippet modal
  const [newTitle, setNewTitle] = useState('');
  const [newLang, setNewLang] = useState('typescript');
  const [newCode, setNewCode] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newDomain, setNewDomain] = useState('');

  // Persist snippets to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem('kuracode_snippets', JSON.stringify(snippets));
    } catch {
      // ignore
    }
  }, [snippets]);

  // Persist workspaces to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem('kuracode_workspaces', JSON.stringify(workspaces));
    } catch {
      // ignore
    }
  }, [workspaces]);

  // Auth state listener & Firebase Analytics page view
  useEffect(() => {
    if (analyticsPromise) {
      analyticsPromise.then((analytics) => {
        if (analytics) {
          logEvent(analytics, 'page_view', {
            page_title: 'KuraCode Dashboard',
            page_location: window.location.href,
          });
        }
      });
    }

    const localUser = typeof localStorage !== 'undefined' ? localStorage.getItem('kuracode.auth_user') : null;
    if (localUser) {
      try {
        const parsed = JSON.parse(localUser);
        if (parsed && parsed.email) {
          setUser(parsed);
          return;
        }
      } catch {
        // ignore
      }
    }

    if (!supabase) return;

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    try {
      await triggerGoogleGisSignIn({
        onSuccess: () => {
          setShowAuthModal(false);
          setAuthLoading(false);
        },
        onError: (err) => {
          alert(`Sign-in error: ${err.message}`);
          setAuthLoading(false);
        },
        onFallback: () => {
          // Fallback to OAuth redirect initiated
        },
      });
    } catch (e: any) {
      alert(`Unexpected error: ${e.message}`);
      setAuthLoading(false);
    }
  };

  const handleGitHubLogin = async () => {
    setAuthLoading(true);
    try {
      const { error } = await signInWithGitHub();
      if (error) alert(`Sign-in error: ${error.message}`);
    } catch (e: any) {
      alert(`Unexpected error: ${e.message}`);
    } finally {
      setAuthLoading(false);
    }
  };

  // --- REAL-TIME BIDIRECTIONAL SYNC (TASK FIX-WORKSPACE-SYNC-001) ---
  const syncPush = async (items: Snippet[]) => {
    if (!user) return;
    try {
      const sessionData = supabase ? await supabase.auth.getSession() : null;
      const token = sessionData?.data?.session?.access_token || `web_${user.id}_token`;
      const apiUrl = getAppUrls().apiBaseUrl;
      const payload = items.map((s) => ({
        id: s.id,
        title: s.title,
        language: s.language,
        code: s.code,
        tags: s.tags || [],
        domain: s.domain || 'web',
        workspaceId: s.workspaceId || personalWsId,
        pinned: Boolean(s.pinned),
        deletedAt: s.deletedAt ? new Date(s.deletedAt).getTime() : null,
        updatedAt: Date.now(),
      }));

      await fetch(`${apiUrl}/api/sync/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ snippets: payload }),
      });
    } catch {
      // Sync errors should not block local UI
    }
  };

  const syncPushWorkspaces = async (wsList: typeof workspaces) => {
    if (!user) return;
    try {
      const sessionData = supabase ? await supabase.auth.getSession() : null;
      const token = sessionData?.data?.session?.access_token || `web_${user.id}_token`;
      const apiUrl = getAppUrls().apiBaseUrl;
      await fetch(`${apiUrl}/api/sync/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          workspaces: wsList.map((w) => ({
            id: w.id === 'ws_personal' ? personalWsId : w.id,
            name: w.name,
            ownerId: user.id,
            isPersonal: Boolean(w.isPersonal || w.id === personalWsId || w.id === 'ws_personal'),
            deletedAt: w.deletedAt || null,
          })),
        }),
      });
    } catch {
      // Sync errors should not block local UI
    }
  };

  const syncPull = async () => {
    if (!user) return;
    try {
      const sessionData = supabase ? await supabase.auth.getSession() : null;
      const token = sessionData?.data?.session?.access_token || `web_${user.id}_token`;
      const apiUrl = getAppUrls().apiBaseUrl;

      const res = await fetch(`${apiUrl}/api/sync/pull`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) return;
      const data = await res.json();

      // Merge workspaces
      if (Array.isArray(data.workspaces)) {
        setWorkspaces((prev) => {
          const wsMap = new Map<string, (typeof prev)[0]>();
          for (const w of prev) {
            const canonicalId = w.id === 'ws_personal' ? personalWsId : w.id;
            wsMap.set(canonicalId, { ...w, id: canonicalId });
          }
          let wsChanged = false;
          for (const rw of data.workspaces) {
            if (!rw || !rw.id) continue;
            const existing = wsMap.get(rw.id);
            if (!existing) {
              wsMap.set(rw.id, {
                id: rw.id,
                name: rw.name || 'Untitled Workspace',
                isPersonal: Boolean(rw.isPersonal || rw.id === personalWsId),
                ownerId: rw.ownerId || user.id,
                deletedAt: rw.deletedAt || null,
              });
              wsChanged = true;
            } else if (rw.deletedAt !== existing.deletedAt || rw.name !== existing.name) {
              existing.deletedAt = rw.deletedAt || null;
              existing.name = rw.name || existing.name;
              wsChanged = true;
            }
          }
          return wsChanged ? Array.from(wsMap.values()) : prev;
        });
      }

      if (!Array.isArray(data.snippets)) return;

      setSnippets((prev) => {
        const localMap = new Map<string, Snippet>();
        for (const s of prev) {
          localMap.set(s.id, s);
        }

        let changed = false;
        for (const r of data.snippets) {
          const existing = localMap.get(r.id);
          const rUpdated = typeof r.updatedAt === 'number' ? r.updatedAt : Date.now();
          const rDeleted = r.deletedAt ? new Date(r.deletedAt).toISOString() : null;

          if (!existing) {
            localMap.set(r.id, {
              id: r.id,
              title: r.title || 'Untitled',
              language: r.language || 'plaintext',
              code: r.code || '',
              tags: Array.isArray(r.tags) ? r.tags : [],
              domain: r.domain || 'cloud',
              updatedAt: new Date(rUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              workspaceId: r.workspaceId || personalWsId,
              deletedAt: rDeleted,
              pinned: Boolean(r.pinned),
              origin: r.origin || 'paste',
            });
            changed = true;
          } else if (rDeleted && !existing.deletedAt) {
            existing.deletedAt = rDeleted;
            changed = true;
          } else if (!rDeleted && existing.deletedAt) {
            existing.deletedAt = null;
            changed = true;
          } else if (
            r.title !== existing.title ||
            r.code !== existing.code ||
            r.language !== existing.language ||
            Boolean(r.pinned) !== Boolean(existing.pinned) ||
            (r.workspaceId || personalWsId) !== (existing.workspaceId || personalWsId) ||
            JSON.stringify(r.tags || []) !== JSON.stringify(existing.tags || [])
          ) {
            existing.title = r.title || existing.title;
            existing.code = r.code || existing.code;
            existing.language = r.language || existing.language;
            existing.tags = Array.isArray(r.tags) ? r.tags : existing.tags;
            existing.pinned = Boolean(r.pinned);
            existing.workspaceId = r.workspaceId || existing.workspaceId || personalWsId;
            changed = true;
          }
        }

        return changed ? Array.from(localMap.values()) : prev;
      });
    } catch {
      // ignore network errors
    }
  };

  useEffect(() => {
    if (!user) return;
    void syncPull();

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void syncPull();
      }
    }, 1500);

    const onFocus = () => void syncPull();
    window.addEventListener('focus', onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [user]);

  const fetchSyncHealthDiagnostics = async () => {
    setSyncHealthLoading(true);
    try {
      const apiUrl = getAppUrls().apiBaseUrl;
      const sessionData = supabase ? await supabase.auth.getSession() : null;
      const token = sessionData?.data?.session?.access_token || (user ? `web_${user.id}_token` : '');
      let serverDiag: any = null;
      if (token) {
        try {
          const res = await fetch(`${apiUrl}/api/sync/diagnostics`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) serverDiag = await res.json();
        } catch {
          serverDiag = { error: 'Failed to reach /api/sync/diagnostics' };
        }
      }
      setSyncHealthData({
        status: 'connected',
        apiUrl,
        authenticated: Boolean(user),
        userIdHash: user ? `usr_hash_${user.id.slice(0, 8)}` : null,
        personalWorkspaceId: personalWsId,
        activeWorkspaceId,
        activeSnippetCount: snippets.filter((s) => !s.deletedAt).length,
        activeWorkspaceCount: workspaces.filter((w) => !w.deletedAt).length,
        server: serverDiag,
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      setSyncHealthData({
        status: 'error',
        error: err.message,
        timestamp: new Date().toISOString(),
      });
    } finally {
      setSyncHealthLoading(false);
    }
  };

  const handleLogout = async () => {
    setAuthLoading(true);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('kuracode.auth_user');
      }
      await signOut();
      setUser(null);
      setSnippets([]);
    } finally {
      setAuthLoading(false);
    }
  };

  const showToast = (
    message: string,
    type: 'info' | 'success' | 'warning' = 'info',
    undo?: () => void,
    action?: { label: string; onClick: () => void }
  ) => {
    setToast({ message, type, undo, action });
  };

  useEffect(() => {
    if (!toast) return;
    const duration = toast.undo || toast.action ? 8000 : 2500;
    const timer = setTimeout(() => setToast(null), duration);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleCopyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // fallback
    }
  };

  const normalize = (t: string) =>
    t
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map((l) => l.trimEnd())
      .join('\n')
      .trim();

  const handleSoftDelete = (id: string) => {
    const target = snippets.find((s) => s.id === id);
    if (target) {
      void syncPush([{ ...target, deletedAt: new Date().toISOString() }]);
    }
    setSnippets((prev) =>
      prev.map((s) => (s.id === id ? { ...s, deletedAt: new Date().toISOString() } : s))
    );
    showToast('Moved to Trash', 'info', () => {
      if (target) {
        void syncPush([{ ...target, deletedAt: null }]);
      }
      setSnippets((prev) =>
        prev.map((s) => (s.id === id ? { ...s, deletedAt: undefined } : s))
      );
    });
  };

  const handleRestore = (id: string) => {
    const target = snippets.find((s) => s.id === id);
    if (target) {
      void syncPush([{ ...target, deletedAt: null }]);
    }
    setSnippets((prev) =>
      prev.map((s) => (s.id === id ? { ...s, deletedAt: undefined } : s))
    );
    showToast(`Restored snippet to ${activeWorkspace}`, 'success');
  };

  const handlePermanentDelete = (id: string) => {
    const target = snippets.find((s) => s.id === id);
    if (target) {
      void syncPush([{ ...target, deletedAt: new Date().toISOString() }]);
    }
    setSnippets((prev) => prev.filter((s) => s.id !== id));
    showToast('Permanently deleted snippet', 'info');
  };

  const handleEmptyTrash = () => {
    if (confirm('Permanently delete all items in Trash? This cannot be undone.')) {
      const trashed = snippets.filter((s) => Boolean(s.deletedAt));
      if (trashed.length > 0) {
        void syncPush(trashed.map((t) => ({ ...t, deletedAt: new Date().toISOString() })));
      }
      setSnippets((prev) => prev.filter((s) => !s.deletedAt));
      showToast('Trash emptied', 'info');
    }
  };

  const handleCreateSnippet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newCode.trim()) return;

    const norm = normalize(newCode);
    const existing = snippets.find((s) => !s.deletedAt && normalize(s.code) === norm);
    if (existing) {
      setDupModal({
        existing,
        candidate: {
          title: newTitle.trim(),
          code: newCode.trim(),
          language: newLang,
        },
      });
      return;
    }

    const newSnippet: Snippet = {
      id: `snip_${Date.now()}`,
      title: newTitle.trim(),
      language: newLang,
      code: newCode.trim(),
      tags: newTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      domain: newDomain.trim() || 'local',
      updatedAt: 'Just now',
      origin: 'code_block',
      workspaceId: activeWorkspaceId || personalWsId,
    };

    setSnippets([newSnippet, ...snippets]);
    void syncPush([newSnippet]);

    if (analyticsPromise) {
      analyticsPromise.then((analytics) => {
        if (analytics) {
          logEvent(analytics, 'create_snippet', {
            snippet_language: newLang,
          });
        }
      });
    }

    // Reset and close
    setNewTitle('');
    setNewCode('');
    setNewTags('');
    setNewDomain('');
    setShowNewModal(false);
  };

  const handleCreateWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newWsName.trim();
    if (!trimmed) return;
    const exists = workspaces.some(
      (w) => !w.deletedAt && w.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      showToast(`A workspace named "${trimmed}" already exists`, 'warning');
      return;
    }
    const newWs = {
      id: `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      isPersonal: false,
      ownerId: user?.id || 'current',
      deletedAt: null,
    };
    const nextWorkspaces = [...workspaces, newWs];
    setWorkspaces(nextWorkspaces);
    setActiveWorkspaceId(newWs.id);
    setNewWsName('');
    setShowCreateWsModal(false);
    showToast(`Created workspace "${trimmed}"`, 'success');
    void syncPushWorkspaces(nextWorkspaces);
  };

  const activeSnippets = useMemo(() => {
    return snippets.filter((s) => {
      if (s.deletedAt) return false;
      const sWs = s.workspaceId || personalWsId;
      return sWs === activeWorkspaceId;
    });
  }, [snippets, activeWorkspaceId, personalWsId]);

  const trashSnippets = useMemo(() => {
    return snippets.filter((s) => {
      if (!s.deletedAt) return false;
      const sWs = s.workspaceId || personalWsId;
      return sWs === activeWorkspaceId;
    });
  }, [snippets, activeWorkspaceId, personalWsId]);

  const languages = useMemo(() => {
    return Array.from(new Set(activeSnippets.map((s) => s.language))).sort();
  }, [activeSnippets]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = activeFilterTab === 'trash' ? trashSnippets : activeSnippets;
    return source.filter((s) => {
      if (activeFilterTab === 'unsorted' && s.tags && s.tags.length > 0) return false;
      if (activeFilterTab !== 'trash' && language !== 'all' && s.language !== language) return false;
      if (!q) return true;
      return [s.title, s.code, s.tags.join(' '), s.domain]
        .join('\n')
        .toLowerCase()
        .includes(q);
    });
  }, [activeSnippets, trashSnippets, activeFilterTab, query, language]);

  if (currentPath === '/download') {
    return <DownloadPage onNavigateHome={() => navigateTo('/')} />;
  }

  if (currentPath.startsWith('/device')) {
    return <DeviceApprove user={user} onNavigateHome={() => navigateTo('/')} />;
  }

  if (currentPath === '/docs' || currentPath.startsWith('/docs/')) {
    return <DocsPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/changelog') {
    return <ChangelogPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/privacy') {
    return <PrivacyPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/terms') {
    return <TermsPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/support') {
    return <SupportPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/permissions') {
    return <PermissionsPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/security') {
    return <SecurityPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/data') {
    return <DataPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/about') {
    return <AboutPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/demo') {
    return <DemoPage onNavigate={navigateTo} />;
  }

  if (currentPath === '/welcome') {
    return <WelcomePage onNavigate={navigateTo} />;
  }

  if (currentPath === '/update') {
    return <UpdatePage onNavigate={navigateTo} />;
  }

  if (currentPath === '/review' || currentPath === '/review-notes') {
    return <ReviewPage onNavigate={navigateTo} />;
  }

  return (
    <div className="app">
      {/* Header & Navigation */}
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-link" onClick={() => navigateTo('/')} title="KuraCode Home">
            <LogoIcon size={22} />
            <span className="brand-title">KuraCode</span>
          </div>

          <div className="nav-divider" aria-hidden="true" />

          <div className="workspace-control">
            <select
              value={activeWorkspaceId}
              onChange={(e) => {
                if (e.target.value === '__new_workspace__') {
                  setNewWsName('');
                  setShowCreateWsModal(true);
                } else {
                  setActiveWorkspaceId(e.target.value);
                }
              }}
              className="workspace-select-btn"
              aria-label="Active workspace"
            >
              {workspaces
                .filter((w) => !w.deletedAt)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              <option value="__new_workspace__">+ New Workspace...</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setNewWsName('');
                setShowCreateWsModal(true);
              }}
              className="workspace-add-btn"
              title="Create New Workspace"
              aria-label="Create New Workspace"
            >
              <PlusIcon size={13} />
            </button>
            <button
              type="button"
              onClick={() => {
                setWsDeleteConfirmInput('');
                setShowWorkspaceModal(true);
              }}
              className="workspace-settings-btn"
              title="Workspace Settings & Danger Zone"
              aria-label="Workspace Settings"
            >
              <WorkspaceIcon size={14} />
            </button>
          </div>

          <div className="snippet-meter" title="Active snippet storage capacity (Free tier: 500 snippets)">
            <span>{activeSnippets.length} / 500 Snippets</span>
            <div className="meter-bar" aria-hidden="true">
              <div
                className="meter-fill"
                style={{ width: `${Math.min(100, Math.round((activeSnippets.length / 500) * 100))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="topbar-right">
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => navigateTo('/download')}
            title="Get KuraCode Browser Extension"
          >
            <ExtensionIcon size={14} />
            <span>Get Extension</span>
          </button>

          <button
            className="btn btn-primary"
            type="button"
            onClick={() => setShowNewModal(true)}
            title="Create a new code snippet"
          >
            <PlusIcon size={14} />
            <span>New snippet</span>
          </button>

          {user ? (
            <div className="user-menu-wrapper" ref={userMenuRef}>
              <button
                type="button"
                className="avatar-btn"
                onClick={() => setShowUserMenu(!showUserMenu)}
                aria-expanded={showUserMenu}
                aria-label="Account menu"
              >
                <div className="avatar-circle">
                  {user.email ? user.email[0].toUpperCase() : 'U'}
                </div>
                <ChevronDownIcon size={12} style={{ color: 'var(--kura-text-secondary)' }} />
              </button>

              {showUserMenu && (
                <div className="dropdown-menu">
                  <div className="dropdown-header">
                    <div className="dropdown-email">{user.email || 'Authenticated user'}</div>
                    <div className="dropdown-status">
                      <span className={`status-dot ${isCloudConfigured ? '' : 'status-dot-local'}`} />
                      <span>{isCloudConfigured ? 'Cloud Connected' : 'Local-Only Mode'}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowUserMenu(false);
                      setShowWorkspaceModal(true);
                    }}
                  >
                    <WorkspaceIcon size={14} />
                    <span>Workspace Settings</span>
                  </button>

                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowUserMenu(false);
                      setShowSyncHealthModal(true);
                      void fetchSyncHealthDiagnostics();
                    }}
                  >
                    <ActivityIcon size={14} />
                    <span>Sync Health & Diagnostics</span>
                  </button>

                  <div className="dropdown-divider" />

                  <button
                    type="button"
                    className="dropdown-item danger"
                    onClick={() => {
                      setShowUserMenu(false);
                      handleLogout();
                    }}
                    disabled={authLoading}
                  >
                    <CloseIcon size={14} />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              disabled={authLoading}
              className="btn btn-secondary"
              title="Sign in with GitHub or Google for cloud sync"
            >
              <UserIcon size={14} />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="content">
        {showSetup && <SetupWizard />}

        {/* Toolbar: Search & Segmented Filtering */}
        <div className="toolbar">
          <div className="search-container">
            <SearchIcon size={15} className="search-icon" />
            <input
              ref={searchInputRef}
              className="search"
              type="search"
              placeholder="Search snippets by title, syntax, tags, or domain..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search snippets"
            />
            {query ? (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setQuery('')}
                title="Clear search"
                aria-label="Clear search"
              >
                <CloseIcon size={14} />
              </button>
            ) : (
              <kbd className="search-kbd">⌘K</kbd>
            )}
          </div>

          <div className="filter-row">
            <div className="segmented-group">
              <button
                className={`segmented-btn ${activeFilterTab === 'all' && language === 'all' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveFilterTab('all');
                  setLanguage('all');
                }}
              >
                <span>All</span>
                <span className="count-badge">{activeSnippets.length}</span>
              </button>
              <button
                className={`segmented-btn ${activeFilterTab === 'unsorted' ? 'active' : ''}`}
                type="button"
                onClick={() => setActiveFilterTab('unsorted')}
              >
                <span>Unsorted</span>
                <span className="count-badge">
                  {activeSnippets.filter((s) => !s.tags || s.tags.length === 0).length}
                </span>
              </button>
              {activeFilterTab !== 'trash' &&
                languages.map((lang) => (
                  <button
                    key={lang}
                    className={`segmented-btn ${activeFilterTab === 'all' && language === lang ? 'active' : ''}`}
                    type="button"
                    onClick={() => {
                      setActiveFilterTab('all');
                      setLanguage(lang);
                    }}
                  >
                    <span>{lang}</span>
                    <span className="count-badge">
                      {activeSnippets.filter((s) => s.language === lang).length}
                    </span>
                  </button>
                ))}
            </div>

            <button
              className={`segmented-btn ${activeFilterTab === 'trash' ? 'active' : ''}`}
              type="button"
              style={{
                marginLeft: 'auto',
                color: activeFilterTab === 'trash' ? 'var(--kura-danger)' : 'var(--kura-text-secondary)',
              }}
              onClick={() => setActiveFilterTab('trash')}
            >
              <TrashIcon size={13} />
              <span>Trash</span>
              <span className="count-badge">{trashSnippets.length}</span>
            </button>
          </div>
        </div>

        {/* Trash Notice & Action Bar */}
        {activeFilterTab === 'trash' && trashSnippets.length > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--kura-bg-elevated)',
              border: '1px solid var(--kura-border)',
              padding: '10px 16px',
              borderRadius: '6px',
              marginBottom: '20px',
            }}
          >
            <span style={{ fontSize: '12px', color: 'var(--kura-text-secondary)' }}>
              Items in Trash are permanently deleted after 30 days.
            </span>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={handleEmptyTrash}
            >
              <TrashIcon size={12} />
              <span>Empty trash</span>
            </button>
          </div>
        )}

        {/* Main Content Canvas: Empty State vs Snippet Grid */}
        {visible.length === 0 ? (
          <section className="empty-state-section" aria-label="Empty state">
            {activeFilterTab === 'trash' ? (
              <div className="empty-state-hero">
                <div className="empty-state-icon-box">
                  <TrashIcon size={24} style={{ color: 'var(--kura-text-muted)' }} />
                </div>
                <h3 className="empty-title">Trash is empty</h3>
                <p className="empty-sub">
                  Deleted snippets stay here for 30 days before permanent deletion.
                </p>
              </div>
            ) : query ? (
              <div className="empty-state-hero">
                <div className="empty-state-icon-box">
                  <SearchIcon size={24} style={{ color: 'var(--kura-text-muted)' }} />
                </div>
                <h3 className="empty-title">No matching snippets</h3>
                <p className="empty-sub">
                  No snippets matched &ldquo;{query}&rdquo;. Check for typos or try searching with different syntax tags.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setQuery('')}
                  style={{ marginTop: '8px' }}
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="empty-state-hero">
                <div className="empty-state-icon-box">
                  <EmptyBoxIcon size={32} />
                </div>
                <h3 className="empty-title">
                  {`No snippets in ${activeWorkspace}`}
                </h3>
                <p className="empty-sub">
                  KuraCode saves only what you explicitly choose to save. Zero automatic clipboard tracking.
                </p>
                <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setShowNewModal(true)}
                  >
                    <PlusIcon size={14} />
                    <span>Create snippet</span>
                  </button>
                </div>
                <div style={{ marginTop: '12px', fontSize: '11px', color: 'var(--kura-text-muted)' }}>
                  Tip: Capture code instantly on any website with <kbd style={{ fontFamily: 'var(--font-code)', fontSize: '11px', padding: '2px 5px', background: 'var(--kura-bg-subtle)', border: '1px solid var(--kura-border)', borderRadius: '4px' }}>Ctrl+Shift+S</kbd> using the KuraCode extension.
                </div>
              </div>
            )}
          </section>
        ) : (
          <div className="grid">
            {visible.map((s) => (
              <article key={s.id} className="card">
                <div className="card-top">
                  <h3 className="card-title">{s.title}</h3>
                  <span className="lang-badge">{s.language}</span>
                </div>

                {s.tags && s.tags.length > 0 && (
                  <div className="tags">
                    {s.tags.map((t) => (
                      <span key={t} className="tag">
                        #{t}
                      </span>
                    ))}
                  </div>
                )}

                <pre className="code">{s.code}</pre>

                <div className="meta">
                  <div className="meta-info">
                    <span className="domain" title={s.domain}>
                      {s.domain}
                    </span>
                    <span>&middot;</span>
                    <span>{s.updatedAt}</span>
                  </div>

                  <div className="meta-actions">
                    {activeFilterTab === 'trash' ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleRestore(s.id)}
                          title="Restore snippet"
                        >
                          <RestoreIcon size={12} />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handlePermanentDelete(s.id)}
                          title="Permanently delete snippet"
                        >
                          <span>Delete permanently</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleCopyCode(s.id, s.code)}
                          title="Copy snippet code"
                        >
                          {copiedId === s.id ? (
                            <>
                              <CheckIcon size={12} style={{ color: 'var(--kura-accent)' }} />
                              <span style={{ color: 'var(--kura-accent)' }}>Copied</span>
                            </>
                          ) : (
                            <>
                              <CopyIcon size={12} />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleSoftDelete(s.id)}
                          title="Move to Trash"
                          aria-label="Move to Trash"
                          style={{ padding: '4px 6px' }}
                        >
                          <TrashIcon size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Duplicate Alert Modal */}
      {dupModal && (
        <div className="modal-backdrop" onClick={() => setDupModal(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Already Saved</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setDupModal(null)}
                aria-label="Close dialog"
              >
                <CloseIcon size={16} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '13px', color: 'var(--kura-text-secondary)', margin: 0 }}>
                A snippet with identical content already exists in <strong>{activeWorkspace}</strong>:
              </p>
              <div
                style={{
                  background: 'var(--kura-bg-base)',
                  border: '1px solid var(--kura-border)',
                  borderRadius: '6px',
                  padding: '12px',
                }}
              >
                <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--kura-text-primary)' }}>
                  {dupModal.existing.title}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--kura-text-muted)', marginTop: '4px' }}>
                  {dupModal.existing.language} &middot; Saved {dupModal.existing.updatedAt}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDupModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  const candidate = dupModal.candidate;
                  const newSnippet: Snippet = {
                    id: `snip_${Date.now()}`,
                    title: `${candidate.title} (Duplicate)`,
                    language: candidate.language,
                    code: candidate.code,
                    tags: [],
                    domain: 'clipboard',
                    updatedAt: 'Just now',
                    origin: 'paste',
                  };
                  setSnippets((prev) => [newSnippet, ...prev]);
                  setDupModal(null);
                  showToast('Saved duplicate snippet', 'success');
                }}
              >
                Save anyway
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setQuery(dupModal.existing.title);
                  setActiveFilterTab('all');
                  setDupModal(null);
                }}
              >
                Open existing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move to Group Modal */}
      {moveModal && (
        <div className="modal-backdrop" onClick={() => setMoveModal(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Move to Group</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setMoveModal(null)}
                aria-label="Close dialog"
              >
                <CloseIcon size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Group / Collection Tag</label>
                <input
                  type="text"
                  placeholder="e.g. Utilities, Auth, Frontend"
                  value={moveGroupName}
                  onChange={(e) => setMoveGroupName(e.target.value)}
                  className="form-input"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setMoveModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const tag = moveGroupName.trim();
                  if (tag && moveModal.snippet) {
                    setSnippets((prev) =>
                      prev.map((s) =>
                        s.id === moveModal.snippet.id
                          ? { ...s, tags: Array.from(new Set([...s.tags, tag])) }
                          : s
                      )
                    );
                    showToast(`Moved to "${tag}"`, 'success');
                  }
                  setMoveModal(null);
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workspace Settings & Danger Zone Modal */}
      {showWorkspaceModal && (() => {
        const currentWs = workspaces.find((w) => w.name === activeWorkspace) || workspaces[0];
        const isPersonal = currentWs?.isPersonal || currentWs?.name === 'Personal Space';
        const isOwner = currentWs?.ownerId === 'current' || !currentWs?.ownerId;
        const wsSnippets = snippets.filter((s) => !s.deletedAt);
        const trashWorkspaces = workspaces.filter((w) => w.deletedAt);

        const handleExportJson = () => {
          const data = {
            workspace: currentWs.name,
            exportedAt: new Date().toISOString(),
            totalSnippets: wsSnippets.length,
            snippets: wsSnippets,
          };
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${currentWs.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-snippets.json`;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          }, 100);
          showToast('Workspace snippets exported as JSON', 'success');
        };

        const handleExportMd = () => {
          let md = `# Workspace: ${currentWs.name}\n\nExported: ${new Date().toISOString()}\nTotal Snippets: ${wsSnippets.length}\n\n---\n\n`;
          for (const s of wsSnippets) {
            md += `## ${s.title}\n\n- **Language**: ${s.language}\n- **Origin**: ${s.origin || 'paste'}\n- **Updated**: ${s.updatedAt}\n\n\`\`\`${s.language}\n${s.code}\n\`\`\`\n\n---\n\n`;
          }
          const blob = new Blob([md], { type: 'text/markdown' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${currentWs.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-snippets.md`;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          }, 100);
          showToast('Workspace snippets exported as Markdown', 'success');
        };

        const handleDeleteWorkspace = () => {
          if (isPersonal) return;
          const targetId = currentWs.id;
          const targetName = currentWs.name;
          const now = Date.now();
          const nextWorkspaces = workspaces.map((w) =>
            w.id === targetId ? { ...w, deletedAt: now } : w
          );
          setWorkspaces(nextWorkspaces);
          setActiveWorkspaceId(personalWsId);
          setShowWorkspaceModal(false);
          void syncPushWorkspaces(nextWorkspaces);
          showToast(
            `Workspace "${targetName}" moved to Trash (14-day grace period)`,
            'warning',
            () => {
              const restored = workspaces.map((w) =>
                w.id === targetId ? { ...w, deletedAt: null } : w
              );
              setWorkspaces(restored);
              void syncPushWorkspaces(restored);
              showToast(`Restored workspace "${targetName}"`, 'success');
            }
          );
        };

        return (
          <div className="modal-backdrop" onClick={() => setShowWorkspaceModal(false)}>
            <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
              <div className="modal-header">
                <h3 className="modal-title">Workspace Settings: {currentWs.name}</h3>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setShowWorkspaceModal(false)}
                  aria-label="Close dialog"
                >
                  <CloseIcon size={16} />
                </button>
              </div>

              <div className="modal-body">
                <div style={{ fontSize: '12px', color: 'var(--kura-text-secondary)' }}>
                  <span>
                    <strong>{wsSnippets.length}</strong> active snippet{wsSnippets.length === 1 ? '' : 's'}
                  </span>{' '}
                  &middot; <span>Type: {isPersonal ? 'Personal Default' : 'Team / Multi-tenant'}</span>
                </div>

                {/* Workspaces Switch & Management */}
                <div
                  style={{
                    background: 'var(--kura-bg-base)',
                    border: '1px solid var(--kura-border)',
                    borderRadius: '8px',
                    padding: '14px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--kura-text-primary)' }}>
                      All Workspaces
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setShowWorkspaceModal(false);
                        setNewWsName('');
                        setShowCreateWsModal(true);
                      }}
                    >
                      <PlusIcon size={12} />
                      <span>Create Workspace</span>
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {workspaces
                      .filter((w) => !w.deletedAt)
                      .map((w) => (
                        <div
                          key={w.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            background: w.id === activeWorkspaceId ? 'var(--kura-bg-subtle)' : 'transparent',
                            border: `1px solid ${w.id === activeWorkspaceId ? 'var(--kura-accent-border)' : 'var(--kura-border-subtle)'}`,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '13px', fontWeight: w.id === activeWorkspaceId ? 600 : 400, color: 'var(--kura-text-primary)' }}>
                              {w.name}
                            </span>
                            {w.isPersonal && (
                              <span style={{ fontSize: '10px', padding: '1px 5px', background: 'rgba(0,185,108,0.1)', color: 'var(--kura-accent)', borderRadius: '4px' }}>
                                Personal
                              </span>
                            )}
                            {w.id === activeWorkspaceId && (
                              <span style={{ fontSize: '10px', padding: '1px 5px', background: 'var(--kura-accent-subtle)', color: 'var(--kura-accent)', borderRadius: '4px', fontWeight: 600 }}>
                                Active
                              </span>
                            )}
                          </div>
                          {w.id !== activeWorkspaceId && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setActiveWorkspaceId(w.id);
                                showToast(`Switched to "${w.name}"`, 'info');
                              }}
                              style={{ padding: '2px 8px', height: '24px', fontSize: '11px' }}
                            >
                              Switch
                            </button>
                          )}
                        </div>
                      ))}
                  </div>
                </div>

                {/* Export Options */}
                <div
                  style={{
                    background: 'var(--kura-bg-base)',
                    border: '1px solid var(--kura-border)',
                    borderRadius: '8px',
                    padding: '14px',
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--kura-text-primary)', marginBottom: '4px' }}>
                    Export Workspace Data
                  </div>
                  <p style={{ fontSize: '12px', color: 'var(--kura-text-secondary)', margin: '0 0 12px 0' }}>
                    Download a full backup of all snippets in this workspace.
                  </p>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleExportJson}
                    >
                      Export JSON
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleExportMd}
                    >
                      Export Markdown
                    </button>
                  </div>
                </div>

                {/* Danger Zone */}
                <div
                  style={{
                    border: '1px solid var(--kura-danger-border)',
                    background: 'var(--kura-danger-subtle)',
                    borderRadius: '8px',
                    padding: '14px',
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--kura-danger)', marginBottom: '6px' }}>
                    Danger Zone
                  </div>
                  {isPersonal ? (
                    <div style={{ fontSize: '12px', color: 'var(--kura-text-secondary)' }}>
                      <span
                        style={{
                          padding: '2px 6px',
                          background: 'var(--kura-bg-subtle)',
                          borderRadius: '4px',
                          fontSize: '11px',
                          color: 'var(--kura-text-primary)',
                          marginRight: '6px',
                        }}
                      >
                        Protected
                      </span>
                      Personal Workspace &mdash; Default space cannot be deleted.
                    </div>
                  ) : !isOwner ? (
                    <div>
                      <p style={{ fontSize: '12px', color: 'var(--kura-text-secondary)', margin: '0 0 10px 0' }}>
                        Only the workspace owner can delete this workspace. As a member, you can leave.
                      </p>
                      <button
                        type="button"
                        className="btn btn-danger-solid btn-sm"
                        onClick={() => {
                          setActiveWorkspaceId(personalWsId);
                          setShowWorkspaceModal(false);
                          showToast(`Left workspace "${currentWs.name}"`, 'info');
                        }}
                      >
                        Leave Workspace
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p style={{ fontSize: '12px', color: 'var(--kura-text-secondary)', margin: '0 0 10px 0' }}>
                        Deleting this workspace removes access for all members and places it into a 14-day Trash grace period.
                      </p>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          background: 'var(--kura-bg-elevated)',
                          borderRadius: '6px',
                          marginBottom: '10px',
                          fontSize: '12px',
                        }}
                      >
                        <span>Contains <strong>{wsSnippets.length}</strong> {wsSnippets.length === 1 ? 'snippet' : 'snippets'}</span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleExportJson}
                        >
                          Export first (JSON)
                        </button>
                      </div>
                      <label style={{ display: 'block', fontSize: '12px', color: 'var(--kura-text-primary)', marginBottom: '6px' }}>
                        To confirm, please type <strong>{currentWs.name}</strong> below:
                      </label>
                      <input
                        type="text"
                        value={wsDeleteConfirmInput}
                        onChange={(e) => setWsDeleteConfirmInput(e.target.value)}
                        placeholder="Type workspace name to confirm"
                        className="form-input"
                        style={{ marginBottom: '10px' }}
                      />
                      <button
                        type="button"
                        disabled={wsDeleteConfirmInput.trim() !== currentWs.name}
                        onClick={handleDeleteWorkspace}
                        className={wsDeleteConfirmInput.trim() === currentWs.name ? 'btn btn-danger-solid btn-sm' : 'btn btn-secondary btn-sm'}
                        style={{ opacity: wsDeleteConfirmInput.trim() === currentWs.name ? 1 : 0.6 }}
                      >
                        Delete permanently
                      </button>
                    </div>
                  )}
                </div>

                {/* Recently Deleted Workspaces */}
                {trashWorkspaces.length > 0 && (
                  <div
                    style={{
                      background: 'var(--kura-bg-base)',
                      border: '1px solid var(--kura-border)',
                      borderRadius: '8px',
                      padding: '12px',
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: '12px', color: 'var(--kura-text-primary)', marginBottom: '8px' }}>
                      Recently Deleted (14-Day Trash)
                    </div>
                    {trashWorkspaces.map((tws) => {
                      const daysLeft = Math.max(
                        1,
                        Math.ceil((14 * 86400000 - (Date.now() - (tws.deletedAt || 0))) / 86400000)
                      );
                      return (
                        <div
                          key={tws.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 0',
                            borderTop: '1px solid var(--kura-border-subtle)',
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--kura-text-primary)' }}>
                              {tws.name}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--kura-warning)' }}>
                              {daysLeft} days remaining
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setWorkspaces((prev) =>
                                prev.map((w) => (w.id === tws.id ? { ...w, deletedAt: null } : w))
                              );
                              showToast(`Restored workspace "${tws.name}"`, 'success');
                            }}
                          >
                            <RestoreIcon size={12} />
                            <span>Restore</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Sync Health & Diagnostics Modal */}
      {showSyncHealthModal && (
        <div className="modal-backdrop" onClick={() => setShowSyncHealthModal(false)}>
          <div
            className="modal"
            style={{ maxWidth: '580px', width: '100%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ActivityIcon size={16} />
                <h3 className="modal-title">Sync Health & Diagnostics</h3>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowSyncHealthModal(false)}
                aria-label="Close"
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ fontSize: '12px', color: 'var(--kura-text-secondary)', lineHeight: 1.5 }}>
                End-to-end telemetry and verification metrics across the Web App, Extension, and Cloud API.
                Contains zero code or snippet contents.
              </div>

              {syncHealthLoading ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--kura-text-muted)', fontSize: '13px' }}>
                  Gathering cloud telemetry...
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div
                    style={{
                      background: 'var(--kura-bg-base)',
                      border: '1px solid var(--kura-border)',
                      borderRadius: '8px',
                      padding: '12px',
                      fontSize: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ color: 'var(--kura-text-secondary)' }}>Cloud API Host:</span>
                      <span style={{ fontFamily: 'var(--kura-font-mono)', color: 'var(--kura-accent)' }}>
                        {syncHealthData?.apiUrl || getAppUrls().apiBaseUrl}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ color: 'var(--kura-text-secondary)' }}>Authentication:</span>
                      <span style={{ color: user ? 'var(--kura-accent)' : 'var(--kura-warning)' }}>
                        {user ? `Signed In (${user.email || 'OAuth'})` : 'Local-Only Mode'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ color: 'var(--kura-text-secondary)' }}>Personal Space:</span>
                      <span style={{ fontFamily: 'var(--kura-font-mono)' }}>
                        {personalWsId.slice(0, 16)}...
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--kura-text-secondary)' }}>Local Library:</span>
                      <span>
                        {snippets.filter((s) => !s.deletedAt).length} snippets across {workspaces.filter((w) => !w.deletedAt).length} workspaces
                      </span>
                    </div>
                  </div>

                  {syncHealthData?.server && (
                    <div
                      style={{
                        background: 'var(--kura-bg-base)',
                        border: '1px solid var(--kura-border)',
                        borderRadius: '8px',
                        padding: '12px',
                        fontSize: '12px',
                      }}
                    >
                      <div style={{ fontWeight: 600, color: 'var(--kura-text-primary)', marginBottom: '6px' }}>
                        Server-Side Database State
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <span style={{ color: 'var(--kura-text-secondary)' }}>PostgreSQL DB:</span>
                        <span style={{ color: syncHealthData.server.databaseConnected ? 'var(--kura-accent)' : 'var(--kura-warning)' }}>
                          {syncHealthData.server.databaseConnected ? 'Connected (Pool Active)' : 'In-Memory Fallback'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <span style={{ color: 'var(--kura-text-secondary)' }}>Server Workspaces:</span>
                        <span>{syncHealthData.server.activeWorkspacesCount}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--kura-text-secondary)' }}>Accepted Pushes:</span>
                        <span>{syncHealthData.server.acceptedPushes}</span>
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        const json = JSON.stringify(syncHealthData, null, 2);
                        try {
                          await navigator.clipboard.writeText(json);
                          showToast('Diagnostics copied to clipboard (0 code strings)', 'success');
                        } catch {
                          showToast('Failed to copy to clipboard', 'warning');
                        }
                      }}
                      style={{ flex: 1 }}
                    >
                      <CopyIcon size={14} />
                      <span>Copy Diagnostics JSON</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        void syncPull();
                        void fetchSyncHealthDiagnostics();
                        showToast('Sync refreshed', 'info');
                      }}
                    >
                      <span>Trigger Sync</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            background: 'var(--kura-bg-elevated)',
            border: `1px solid ${
              toast.type === 'success'
                ? 'var(--kura-accent)'
                : toast.type === 'warning'
                ? 'var(--kura-warning)'
                : 'var(--kura-border)'
            }`,
            borderRadius: '8px',
            padding: '10px 16px',
            color: 'var(--kura-text-primary)',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            boxShadow: 'var(--shadow-elevation-2)',
            zIndex: 1200,
          }}
        >
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick();
                setToast(null);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--kura-accent)',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '12px',
                padding: 0,
                textDecoration: 'underline',
              }}
            >
              {toast.action.label}
            </button>
          )}
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--kura-accent)',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '12px',
                padding: 0,
                textDecoration: 'underline',
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}

      {/* Create New Snippet Modal */}
      {showNewModal && (
        <div className="modal-backdrop" onClick={() => setShowNewModal(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Create New Snippet</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowNewModal(false)}
                aria-label="Close dialog"
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateSnippet}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Debounce utility function"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">Language</label>
                    <select
                      value={newLang}
                      onChange={(e) => setNewLang(e.target.value)}
                      className="form-input"
                    >
                      <option value="typescript">TypeScript</option>
                      <option value="javascript">JavaScript</option>
                      <option value="python">Python</option>
                      <option value="rust">Rust</option>
                      <option value="go">Go</option>
                      <option value="css">CSS</option>
                      <option value="html">HTML</option>
                      <option value="sql">SQL</option>
                      <option value="bash">Bash / Shell</option>
                      <option value="json">JSON</option>
                      <option value="markdown">Markdown</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Domain / Source</label>
                    <input
                      type="text"
                      placeholder="e.g. developer.mozilla.org or my-app"
                      value={newDomain}
                      onChange={(e) => setNewDomain(e.target.value)}
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Tags (comma-separated)</label>
                  <input
                    type="text"
                    placeholder="e.g. async, helper, web"
                    value={newTags}
                    onChange={(e) => setNewTags(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                    <label className="form-label" style={{ margin: 0 }}>Code Content</label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        try {
                          const text = await navigator.clipboard.readText();
                          if (text.trim()) {
                            setNewCode(text);
                            showToast('Pasted from clipboard', 'info');
                          } else {
                            showToast('Clipboard is empty', 'warning');
                          }
                        } catch {
                          showToast('Clipboard access denied', 'warning');
                        }
                      }}
                      style={{ fontSize: '11px', height: '24px', padding: '2px 8px' }}
                    >
                      <ClipboardIcon size={12} />
                      <span>Paste from clipboard</span>
                    </button>
                  </div>
                  <textarea
                    required
                    rows={8}
                    placeholder="Paste or write snippet code here..."
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    className="composer-textarea"
                    style={{ minHeight: '140px' }}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowNewModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary primary-btn"
                >
                  <PlusIcon size={14} />
                  <span>Save Snippet</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Workspace Modal */}
      {showCreateWsModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateWsModal(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Create Workspace</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowCreateWsModal(false)}
                aria-label="Close dialog"
              >
                <CloseIcon size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateWorkspace}>
              <div className="modal-body">
                <p style={{ fontSize: '13px', color: 'var(--kura-text-secondary)', margin: 0 }}>
                  Create an independent space to organize snippets by project, client, or team context.
                </p>
                <div className="form-group">
                  <label className="form-label">Workspace Name</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="e.g. Backend API, Client Alpha, Personal Sandbox"
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCreateWsModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary primary-btn"
                  disabled={!newWsName.trim()}
                >
                  <PlusIcon size={14} />
                  <span>Create Workspace</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sign In Modal */}
      {showAuthModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Sign In to KuraCode</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowAuthModal(false)}
                aria-label="Close dialog"
              >
                <CloseIcon size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ gap: '14px' }}>
              <p style={{ fontSize: '13px', color: 'var(--kura-text-secondary)', margin: 0, lineHeight: 1.5 }}>
                Sign in to synchronize your snippets across browsers and devices. KuraCode is <strong>offline-first</strong>: all features work locally without an account.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={async () => {
                    await handleGitHubLogin();
                    setShowAuthModal(false);
                  }}
                  disabled={authLoading}
                  className="btn btn-secondary"
                  style={{ width: '100%', height: '38px', justifyContent: 'center', fontWeight: 500, fontSize: '13px' }}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                  </svg>
                  <span>{authLoading ? 'Signing in...' : 'Continue with GitHub'}</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await handleGoogleLogin();
                    setShowAuthModal(false);
                  }}
                  disabled={authLoading}
                  className="btn btn-secondary"
                  style={{ width: '100%', height: '38px', justifyContent: 'center', fontWeight: 500, fontSize: '13px' }}
                >
                  <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.616z"
                    />
                    <path
                      fill="#34A853"
                      d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M3.964 10.707c-.18-.54-.282-1.117-.282-1.707s.102-1.167.282-1.707V4.961H.957C.347 6.173 0 7.548 0 9s.347 2.827.957 4.039l3.007-2.332z"
                    />
                    <path
                      fill="#EA4335"
                      d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.961L3.964 7.293C4.672 5.166 6.656 3.58 9 3.58z"
                    />
                  </svg>
                  <span>{authLoading ? 'Signing in...' : 'Continue with Google'}</span>
                </button>
              </div>

              <div style={{ textAlign: 'center', marginTop: '4px' }}>
                <span style={{ fontSize: '11px', color: 'var(--kura-text-muted)' }}>
                  By signing in, you agree to KuraCode&apos;s Terms of Service and Privacy Policy.
                </span>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowAuthModal(false)}
              >
                Continue Offline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="footer">
        <span>
          &copy; {new Date().getFullYear()} KuraCode v{WEB_APP_VERSION} &middot; Offline-First Developer Snippet Workspace
        </span>
        <div className="footer-links">
          <button type="button" className="footer-link" onClick={() => navigateTo('/docs')}>
            Documentation
          </button>
          <button type="button" className="footer-link" onClick={() => navigateTo('/changelog')}>
            Changelog
          </button>
          <button type="button" className="footer-link" onClick={() => navigateTo('/privacy')}>
            Privacy
          </button>
          <button type="button" className="footer-link" onClick={() => navigateTo('/terms')}>
            Terms
          </button>
          <button type="button" className="footer-link" onClick={() => navigateTo('/support')}>
            Support
          </button>
          <button type="button" className="footer-link" onClick={() => navigateTo('/demo')}>
            Demo
          </button>
        </div>
      </footer>
    </div>
  );
}
