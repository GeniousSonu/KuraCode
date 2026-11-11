import { useEffect, useMemo, useState } from 'react';
import { SetupWizard } from './SetupWizard';
import { DownloadPage } from './DownloadPage';
import { DeviceApprove } from './DeviceApprove';
import { isCloudConfigured, isGoogleConfigured, isGitHubConfigured, signInWithGoogle, signInWithGitHub, signOut, supabase, type User } from './lib/supabase';
import { isFirebaseConfigured, analyticsPromise } from './lib/firebase';
import { logEvent } from 'firebase/analytics';
import { WEB_APP_VERSION } from './version';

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
}

const INITIAL_SNIPPETS: Snippet[] = [
  {
    id: 'snip_1',
    title: 'Retry an async function with backoff',
    language: 'typescript',
    code: `async function withRetry<T>(\n  fn: () => Promise<T>,\n  { retries = 3, delay = 200 } = {},\n): Promise<T> {\n  for (let i = 0; i < retries; i++) {\n    try { return await fn(); } catch (e) {\n      if (i === retries - 1) throw e;\n      await new Promise((r) => setTimeout(r, delay * 2 ** i));\n    }\n  }\n  throw new Error('unreachable');\n}`,
    tags: ['async', 'retry', 'utility'],
    domain: 'stackoverflow.com',
    updatedAt: '2h ago',
  },
  {
    id: 'snip_2',
    title: 'Debounce function (zero dependencies)',
    language: 'javascript',
    code: `function debounce<T extends (...args: any[]) => void>(fn: T, wait = 200) {\n  let t: ReturnType<typeof setTimeout>;\n  return (...args: Parameters<T>) => {\n    clearTimeout(t);\n    t = setTimeout(() => fn(...args), wait);\n  };\n}`,
    tags: ['debounce', 'utility'],
    domain: 'developer.mozilla.org',
    updatedAt: '1d ago',
  },
  {
    id: 'snip_3',
    title: 'CSS Glassmorphism Container with Border Glow',
    language: 'css',
    code: `.glass-panel {\n  background: rgba(18, 22, 28, 0.72);\n  backdrop-filter: blur(16px);\n  -webkit-backdrop-filter: blur(16px);\n  border: 1px solid rgba(255, 255, 255, 0.08);\n  border-radius: 12px;\n  box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.37);\n}`,
    tags: ['css', 'styling', 'glassmorphism'],
    domain: 'developer.mozilla.org',
    updatedAt: '3d ago',
  },
];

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
  const [showSetup, setShowSetup] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [dupModal, setDupModal] = useState<{ existing: Snippet; candidate: { title: string; code: string; language: string } } | null>(null);
  const [moveModal, setMoveModal] = useState<{ snippet: Snippet } | null>(null);
  const [moveGroupName, setMoveGroupName] = useState('');
  const [pasteSaveInput, setPasteSaveInput] = useState('');
  const [toast, setToast] = useState<{ message: string; type?: 'info' | 'success' | 'warning'; undo?: () => void; action?: { label: string; onClick: () => void } } | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeWorkspace, setActiveWorkspace] = useState('Personal Space');
  const [workspaces, setWorkspaces] = useState<Array<{ id: string; name: string; isPersonal: boolean; ownerId: string; deletedAt?: number | null }>>(() => {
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
      { id: 'ws_team', name: 'Team Workspace', isPersonal: false, ownerId: 'current' },
    ];
  });
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [wsDeleteConfirmInput, setWsDeleteConfirmInput] = useState('');
  const [currentPath, setCurrentPath] = useState(() => {
    return typeof window !== 'undefined' ? window.location.pathname : '/';
  });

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

  // Form state for new snippet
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
      const { error } = await signInWithGoogle();
      if (error) alert(`Sign-in error: ${error.message}`);
    } catch (e: any) {
      alert(`Unexpected error: ${e.message}`);
    } finally {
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

  const handleLogout = async () => {
    setAuthLoading(true);
    try {
      await signOut();
      setUser(null);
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

  const handleSaveSnippetContent = (text: string, title?: string) => {
    const norm = normalize(text);
    const existing = snippets.find((s) => !s.deletedAt && normalize(s.code) === norm);
    if (existing) {
      setDupModal({
        existing,
        candidate: {
          title: title || 'Saved snippet',
          code: text,
          language: 'typescript',
        },
      });
      return;
    }
    const newSnippet: Snippet = {
      id: `snip_${Date.now()}`,
      title: title || 'Saved snippet',
      language: 'typescript',
      code: text,
      tags: [],
      domain: 'clipboard',
      updatedAt: 'Just now',
      origin: 'paste',
    };
    setSnippets((prev) => [newSnippet, ...prev]);
    showToast(
      `Saved to Unsorted (${activeWorkspace})`,
      'success',
      () => {
        setSnippets((prev) =>
          prev.map((s) => (s.id === newSnippet.id ? { ...s, deletedAt: new Date().toISOString() } : s))
        );
      },
      {
        label: 'Move to group',
        onClick: () => {
          setMoveGroupName('');
          setMoveModal({ snippet: newSnippet });
        },
      }
    );
  };

  const handleSaveClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('Clipboard is empty', 'warning');
        return;
      }
      handleSaveSnippetContent(text);
    } catch {
      showToast('Clipboard permission required', 'warning');
    }
  };

  const handleSoftDelete = (id: string) => {
    setSnippets((prev) =>
      prev.map((s) => (s.id === id ? { ...s, deletedAt: new Date().toISOString() } : s))
    );
    showToast('Moved to Trash', 'info', () => {
      setSnippets((prev) =>
        prev.map((s) => (s.id === id ? { ...s, deletedAt: undefined } : s))
      );
    });
  };

  const handleRestore = (id: string) => {
    setSnippets((prev) =>
      prev.map((s) => (s.id === id ? { ...s, deletedAt: undefined } : s))
    );
    showToast(`Restored snippet to ${activeWorkspace}`, 'success');
  };

  const handlePermanentDelete = (id: string) => {
    setSnippets((prev) => prev.filter((s) => s.id !== id));
    showToast('Permanently deleted snippet', 'info');
  };

  const handleEmptyTrash = () => {
    if (confirm('Permanently delete all items in Trash? This cannot be undone.')) {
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
    };

    setSnippets([newSnippet, ...snippets]);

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

  const activeSnippets = useMemo(() => {
    return snippets.filter((s) => !s.deletedAt);
  }, [snippets]);

  const trashSnippets = useMemo(() => {
    return snippets.filter((s) => Boolean(s.deletedAt));
  }, [snippets]);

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
    return <DownloadPage onNavigateHome={() => navigateTo('/library')} />;
  }

  if (currentPath.startsWith('/device')) {
    return <DeviceApprove user={user} onNavigateHome={() => navigateTo('/library')} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="brand" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px', color: '#00b96c' }}>◧</span>
            <span>KuraCode</span>
          </div>

          <span
            className="pill"
            style={{
              fontSize: '11px',
              padding: '2px 8px',
              color: isCloudConfigured ? '#3fb950' : '#8b949e',
              borderColor: isCloudConfigured ? '#3fb95044' : '#30363d',
              background: isCloudConfigured ? '#3fb95015' : 'transparent',
            }}
          >
            {isCloudConfigured ? '☁ Cloud Connected' : '⚡ Local-Only Mode'}
          </span>

          {isFirebaseConfigured && (
            <span
              className="pill"
              style={{
                fontSize: '11px',
                padding: '2px 8px',
                color: '#ffca28',
                borderColor: '#ffca2844',
                background: '#ffca2815',
              }}
            >
              🔥 Firebase
            </span>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <select
              value={activeWorkspace}
              onChange={(e) => setActiveWorkspace(e.target.value)}
              style={{
                background: '#161b22',
                border: '1px solid #30363d',
                borderRadius: '6px',
                color: '#c9d1d9',
                padding: '4px 8px',
                fontSize: '12px',
                fontFamily: 'inherit',
                cursor: 'pointer',
              }}
            >
              {workspaces
                .filter((w) => !w.deletedAt)
                .map((w) => (
                  <option key={w.id} value={w.name}>
                    {w.name} {w.isPersonal ? '(Personal)' : '(Shared)'}
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setWsDeleteConfirmInput('');
                setShowWorkspaceModal(true);
              }}
              style={{
                background: '#21262d',
                border: '1px solid #30363d',
                borderRadius: '6px',
                color: '#c9d1d9',
                padding: '4px 6px',
                fontSize: '12px',
                cursor: 'pointer',
              }}
              title="Workspace Settings & Danger Zone"
            >
              ⚙
            </button>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '11px',
              color: '#8b949e',
              borderLeft: '1px solid #30363d',
              paddingLeft: '8px',
            }}
            title="Synced snippets count / Free limit"
          >
            <span>{activeSnippets.length} / 500</span>
            <div
              style={{
                width: '42px',
                height: '5px',
                background: '#21262d',
                borderRadius: '3px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, Math.round((activeSnippets.length / 500) * 100))}%`,
                  height: '100%',
                  background: '#00b96c',
                }}
              />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            className="ghost-btn"
            type="button"
            onClick={() => navigateTo('/download')}
            style={{
              fontSize: '12px',
              background: 'transparent',
              border: '1px solid #30363d',
              color: '#38bdf8',
              padding: '6px 12px',
              borderRadius: '6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>🧩</span> Get Extension
          </button>

          <button
            className="ghost-btn"
            type="button"
            onClick={() => setShowSetup(!showSetup)}
            style={{
              fontSize: '12px',
              background: 'transparent',
              border: '1px solid #30363d',
              color: '#c9d1d9',
              padding: '6px 12px',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            {showSetup ? 'Hide Setup' : 'Service Status'}
          </button>

          {user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '12px', color: '#8b949e' }}>
                {user.email || 'Authenticated'}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                disabled={authLoading}
                style={{
                  fontSize: '12px',
                  background: '#21262d',
                  border: '1px solid #30363d',
                  color: '#f85149',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {(isGitHubConfigured || isCloudConfigured) && (
                <button
                  type="button"
                  onClick={handleGitHubLogin}
                  disabled={authLoading}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    background: '#24292e',
                    border: '1px solid #444d56',
                    color: '#ffffff',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
                  </svg>
                  <span>{authLoading ? 'Signing in...' : 'GitHub'}</span>
                </button>
              )}
              {(isGoogleConfigured || isCloudConfigured) && (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={authLoading}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    background: '#ffffff',
                    border: '1px solid #dadce0',
                    color: '#3c4043',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 18 18">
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
                  <span>{authLoading ? 'Signing in...' : 'Google'}</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleSaveClipboard}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              background: '#21262d',
              border: '1px solid #30363d',
              color: '#00b96c',
              padding: '6px 12px',
              borderRadius: '6px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            <span>📋</span> + Save clipboard
          </button>

          <button
            className="primary-btn"
            type="button"
            onClick={() => setShowNewModal(true)}
          >
            + New snippet
          </button>
        </div>
      </header>

      <main className="content">
        {showSetup && <SetupWizard />}

        <div className="toolbar" style={{ marginTop: '20px' }}>
          <input
            className="search"
            type="search"
            placeholder="Search snippets… (title, code, tags, domain)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="filter-row">
            <button
              className={`pill ${activeFilterTab === 'all' && language === 'all' ? 'pill-active' : ''}`}
              type="button"
              onClick={() => {
                setActiveFilterTab('all');
                setLanguage('all');
              }}
            >
              All ({activeSnippets.length})
            </button>
            <button
              className={`pill ${activeFilterTab === 'unsorted' ? 'pill-active' : ''}`}
              type="button"
              onClick={() => setActiveFilterTab('unsorted')}
            >
              Unsorted ({activeSnippets.filter((s) => !s.tags || s.tags.length === 0).length})
            </button>
            {activeFilterTab !== 'trash' &&
              languages.map((lang) => (
                <button
                  key={lang}
                  className={`pill ${activeFilterTab === 'all' && language === lang ? 'pill-active' : ''}`}
                  type="button"
                  onClick={() => {
                    setActiveFilterTab('all');
                    setLanguage(lang);
                  }}
                >
                  {lang}
                </button>
              ))}
            <button
              className={`pill ${activeFilterTab === 'trash' ? 'pill-active' : ''}`}
              type="button"
              style={{ marginLeft: 'auto', color: activeFilterTab === 'trash' ? '#f85149' : '#8b949e' }}
              onClick={() => setActiveFilterTab('trash')}
            >
              Trash ({trashSnippets.length})
            </button>
          </div>
        </div>

        {activeFilterTab === 'trash' && trashSnippets.length > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#21262d',
              border: '1px solid #30363d',
              padding: '10px 16px',
              borderRadius: '6px',
              marginTop: '16px',
            }}
          >
            <span style={{ fontSize: '12px', color: '#8b949e' }}>
              Items in Trash are permanently deleted after 30 days.
            </span>
            <button
              type="button"
              onClick={handleEmptyTrash}
              style={{
                background: '#f8514922',
                border: '1px solid #f8514966',
                color: '#f85149',
                fontSize: '12px',
                padding: '4px 12px',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Empty trash
            </button>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="empty" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
            <div className="empty-icon" aria-hidden="true">
              ◧
            </div>
            <p className="empty-title">
              {activeFilterTab === 'trash'
                ? 'Trash is empty.'
                : query
                  ? 'No matching snippets.'
                  : `No snippets in ${activeWorkspace}.`}
            </p>
            <p className="empty-sub">
              {activeFilterTab === 'trash'
                ? 'Deleted snippets stay here for 30 days before permanent deletion.'
                : 'KuraCode saves only what you choose to save. Zero automatic clipboard recording.'}
            </p>

            {activeFilterTab !== 'trash' && !query && (
              <div
                style={{
                  width: '100%',
                  maxWidth: '440px',
                  background: '#161b22',
                  border: '1px solid #30363d',
                  borderRadius: '8px',
                  padding: '16px',
                  boxSizing: 'border-box',
                }}
              >
                <textarea
                  rows={3}
                  placeholder="Paste code or text here to save as a snippet..."
                  value={pasteSaveInput}
                  onChange={(e) => setPasteSaveInput(e.target.value)}
                  style={{
                    width: '100%',
                    background: '#0d1117',
                    border: '1px solid #30363d',
                    borderRadius: '4px',
                    color: '#c9d1d9',
                    fontFamily: 'monospace',
                    fontSize: '12px',
                    padding: '8px',
                    resize: 'vertical',
                    boxSizing: 'border-box',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
                  <span style={{ fontSize: '11px', color: '#8b949e' }}>Saved to Unsorted</span>
                  <button
                    type="button"
                    className="primary-btn"
                    style={{ fontSize: '12px', padding: '6px 14px' }}
                    onClick={() => {
                      if (pasteSaveInput.trim()) {
                        handleSaveSnippetContent(pasteSaveInput);
                        setPasteSaveInput('');
                      }
                    }}
                  >
                    Save snippet
                  </button>
                </div>
                <p style={{ fontSize: '11px', color: '#8b949e', marginTop: '12px', textAlign: 'center', lineHeight: 1.4 }}>
                  Select text and press <strong>Ctrl+Shift+S (⌘⇧S)</strong>, right-click, click the inline Save button, or paste above.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="grid">
            {visible.map((s) => (
              <article key={s.id} className="card" style={{ position: 'relative' }}>
                <div className="card-top">
                  <h3 className="card-title">{s.title}</h3>
                  <span className="pill" style={{ textTransform: 'uppercase', fontSize: '10px' }}>
                    {s.language}
                  </span>
                </div>

                <div className="tags">
                  {s.tags.map((t) => (
                    <span key={t} className="tag">
                      #{t}
                    </span>
                  ))}
                </div>

                <pre className="code">{s.code}</pre>

                <div
                  className="meta"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '8px',
                  }}
                >
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <span className="domain">{s.domain}</span>
                    <span>·</span>
                    <span>{s.updatedAt}</span>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    {activeFilterTab === 'trash' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRestore(s.id)}
                          style={{
                            background: '#21262d',
                            border: '1px solid #30363d',
                            color: '#00b96c',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePermanentDelete(s.id)}
                          style={{
                            background: 'transparent',
                            border: '1px solid #f8514944',
                            color: '#f85149',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          Delete permanently
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(s.id, s.code)}
                          style={{
                            background: copiedId === s.id ? '#00b96c' : '#21262d',
                            border: '1px solid #30363d',
                            color: '#fff',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            cursor: 'pointer',
                            transition: 'background 0.2s',
                          }}
                        >
                          {copiedId === s.id ? '✔ Copied' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSoftDelete(s.id)}
                          title="Move to Trash"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#8b949e',
                            fontSize: '13px',
                            cursor: 'pointer',
                            padding: '2px 6px',
                          }}
                        >
                          ✕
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

      {/* Duplicate Alert Modal (DUP-1, DUP-2) */}
      {dupModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '16px',
          }}
          onClick={() => setDupModal(null)}
        >
          <div
            style={{
              background: '#161b22',
              border: '1px solid #30363d',
              borderRadius: '12px',
              padding: '20px',
              width: '100%',
              maxWidth: '440px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.6)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#f1f5f9' }}>Already saved</h3>
              <button
                type="button"
                onClick={() => setDupModal(null)}
                style={{ background: 'transparent', border: 'none', color: '#8b949e', fontSize: '16px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: '12.5px', color: '#8b949e', margin: '0 0 12px 0' }}>
              A snippet with identical content already exists in <strong>{activeWorkspace}</strong>:
            </p>
            <div style={{ background: '#0d1117', border: '1px solid #30363d', borderRadius: '6px', padding: '10px 12px', marginBottom: '16px' }}>
              <div style={{ fontWeight: 600, fontSize: '13px', color: '#f1f5f9' }}>{dupModal.existing.title}</div>
              <div style={{ fontSize: '11px', color: '#8b949e', marginTop: '4px' }}>
                {dupModal.existing.language} · Saved {dupModal.existing.updatedAt}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setDupModal(null)}
                style={{ background: 'transparent', border: '1px solid #30363d', color: '#c9d1d9', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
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
                style={{ background: '#21262d', border: '1px solid #30363d', color: '#c9d1d9', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
              >
                Save anyway
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuery(dupModal.existing.title);
                  setActiveFilterTab('all');
                  setDupModal(null);
                }}
                style={{ background: '#00b96c', border: 'none', color: '#fff', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer' }}
              >
                Open
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move to Group Modal */}
      {moveModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '16px',
          }}
          onClick={() => setMoveModal(null)}
        >
          <div
            style={{
              background: '#161b22',
              border: '1px solid #30363d',
              borderRadius: '12px',
              padding: '20px',
              width: '100%',
              maxWidth: '400px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.6)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#f1f5f9' }}>Move to Group</h3>
              <button
                type="button"
                onClick={() => setMoveModal(null)}
                style={{ background: 'transparent', border: 'none', color: '#8b949e', fontSize: '16px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <label style={{ display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '6px' }}>
              Group / Collection Tag
            </label>
            <input
              type="text"
              placeholder="e.g. Utilities, Auth, Frontend"
              value={moveGroupName}
              onChange={(e) => setMoveGroupName(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                background: '#0d1117',
                border: '1px solid #30363d',
                borderRadius: '6px',
                color: '#c9d1d9',
                fontSize: '13px',
                boxSizing: 'border-box',
                marginBottom: '16px',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setMoveModal(null)}
                style={{ background: 'transparent', border: '1px solid #30363d', color: '#c9d1d9', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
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
                style={{ background: '#00b96c', border: 'none', color: '#fff', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer' }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workspace Settings & Danger Zone Modal (STEP 4) */}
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
          setWorkspaces((prev) =>
            prev.map((w) => (w.id === targetId ? { ...w, deletedAt: now } : w))
          );
          setActiveWorkspace('Personal Space');
          setShowWorkspaceModal(false);
          showToast(
            `Workspace "${targetName}" moved to Trash (14-day grace period)`,
            'warning',
            () => {
              setWorkspaces((prev) =>
                prev.map((w) => (w.id === targetId ? { ...w, deletedAt: null } : w))
              );
              showToast(`Restored workspace "${targetName}"`, 'success');
            }
          );
        };

        return (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.75)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
            }}
            onClick={() => setShowWorkspaceModal(false)}
          >
            <div
              style={{
                background: '#161b22',
                border: '1px solid #30363d',
                borderRadius: '8px',
                padding: '20px',
                width: '100%',
                maxWidth: '480px',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#f1f5f9' }}>
                  Workspace Settings: {currentWs.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowWorkspaceModal(false)}
                  style={{ background: 'transparent', border: 'none', color: '#8b949e', fontSize: '16px', cursor: 'pointer' }}
                >
                  ✕
                </button>
              </div>

              <div style={{ fontSize: '13px', color: '#8b949e', marginBottom: '16px' }}>
                <span><strong>{wsSnippets.length}</strong> active snippet{wsSnippets.length === 1 ? '' : 's'}</span> ·
                <span style={{ marginLeft: '6px' }}>Type: {isPersonal ? 'Personal Default' : 'Team / Multi-tenant'}</span>
              </div>

              {/* Export First */}
              <div style={{ background: '#0d1117', border: '1px solid #30363d', borderRadius: '6px', padding: '12px', marginBottom: '16px' }}>
                <div style={{ fontWeight: 600, fontSize: '13px', color: '#f1f5f9', marginBottom: '4px' }}>Export First</div>
                <p style={{ fontSize: '12px', color: '#8b949e', margin: '0 0 10px 0' }}>
                  One-click backup download of all snippets in this workspace.
                </p>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    style={{ background: '#21262d', border: '1px solid #30363d', color: '#c9d1d9', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
                  >
                    Export JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMd}
                    style={{ background: '#21262d', border: '1px solid #30363d', color: '#c9d1d9', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
                  >
                    Export Markdown
                  </button>
                </div>
              </div>

              {/* Danger Zone */}
              <div style={{ border: '1px solid #ef4444', background: '#ef44440d', borderRadius: '6px', padding: '12px', marginBottom: '16px' }}>
                <div style={{ fontWeight: 600, fontSize: '13px', color: '#ef4444', marginBottom: '6px' }}>Danger Zone</div>
                {isPersonal ? (
                  <div style={{ fontSize: '12.5px', color: '#8b949e' }}>
                    <span style={{ padding: '2px 6px', background: '#30363d', borderRadius: '4px', fontSize: '11px', color: '#c9d1d9', marginRight: '6px' }}>
                      Protected
                    </span>
                    Personal Workspace — Default space cannot be deleted.
                  </div>
                ) : !isOwner ? (
                  <div>
                    <p style={{ fontSize: '12px', color: '#8b949e', margin: '0 0 10px 0' }}>
                      Only the workspace owner can delete this workspace. As a member, you can leave.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveWorkspace('Personal Space');
                        setShowWorkspaceModal(false);
                        showToast(`Left workspace "${currentWs.name}"`, 'info');
                      }}
                      style={{ background: '#ef4444', border: 'none', color: '#fff', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
                    >
                      Leave Workspace
                    </button>
                  </div>
                ) : (
                  <div>
                    <p style={{ fontSize: '12px', color: '#8b949e', margin: '0 0 10px 0' }}>
                      Deleting this workspace removes access for all members and places it into a 14-day Trash grace period.
                    </p>
                    <label style={{ display: 'block', fontSize: '12px', color: '#c9d1d9', marginBottom: '6px' }}>
                      To confirm, please type <strong>{currentWs.name}</strong> below:
                    </label>
                    <input
                      type="text"
                      value={wsDeleteConfirmInput}
                      onChange={(e) => setWsDeleteConfirmInput(e.target.value)}
                      placeholder="Type workspace name to confirm"
                      style={{
                        width: '100%',
                        padding: '6px 10px',
                        background: '#0d1117',
                        border: '1px solid #30363d',
                        borderRadius: '6px',
                        color: '#c9d1d9',
                        fontSize: '12px',
                        boxSizing: 'border-box',
                        marginBottom: '10px',
                      }}
                    />
                    <button
                      type="button"
                      disabled={wsDeleteConfirmInput.trim() !== currentWs.name}
                      onClick={handleDeleteWorkspace}
                      style={{
                        background: wsDeleteConfirmInput.trim() === currentWs.name ? '#ef4444' : '#21262d',
                        border: '1px solid #30363d',
                        color: wsDeleteConfirmInput.trim() === currentWs.name ? '#fff' : '#8b949e',
                        padding: '6px 14px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: wsDeleteConfirmInput.trim() === currentWs.name ? 'pointer' : 'not-allowed',
                      }}
                    >
                      Delete permanently
                    </button>
                  </div>
                )}
              </div>

              {/* Recently Deleted Workspaces (Trash) */}
              {trashWorkspaces.length > 0 && (
                <div style={{ background: '#0d1117', border: '1px solid #30363d', borderRadius: '6px', padding: '12px' }}>
                  <div style={{ fontWeight: 600, fontSize: '12.5px', color: '#f1f5f9', marginBottom: '8px' }}>
                    Recently Deleted (14-Day Trash)
                  </div>
                  {trashWorkspaces.map((tws) => {
                    const daysLeft = Math.max(1, Math.ceil((14 * 86400000 - (Date.now() - (tws.deletedAt || 0))) / 86400000));
                    return (
                      <div
                        key={tws.id}
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderTop: '1px solid #21262d' }}
                      >
                        <div>
                          <div style={{ fontSize: '12px', fontWeight: 500, color: '#f1f5f9' }}>{tws.name}</div>
                          <div style={{ fontSize: '11px', color: '#f59e0b' }}>{daysLeft} days remaining</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setWorkspaces((prev) =>
                              prev.map((w) => (w.id === tws.id ? { ...w, deletedAt: null } : w))
                            );
                            showToast(`Restored workspace "${tws.name}"`, 'success');
                          }}
                          style={{ background: '#21262d', border: '1px solid #30363d', color: '#00b96c', padding: '4px 10px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                        >
                          Restore
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Floating Toast Notification */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            background: '#161b22',
            border: `1px solid ${toast.type === 'success' ? '#00b96c' : toast.type === 'warning' ? '#f59e0b' : '#30363d'}`,
            borderRadius: '8px',
            padding: '10px 16px',
            color: '#f1f5f9',
            fontSize: '12.5px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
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
                color: '#38bdf8',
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
                color: '#00b96c',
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
      {showNewModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px',
          }}
          onClick={() => setShowNewModal(false)}
        >
          <div
            style={{
              background: '#161b22',
              border: '1px solid #30363d',
              borderRadius: '12px',
              padding: '24px',
              width: '100%',
              maxWidth: '560px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Create New Snippet</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#8b949e',
                  fontSize: '16px',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSnippet} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '6px' }}>
                  Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Debounce utility function"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    background: '#0d1117',
                    border: '1px solid #30363d',
                    borderRadius: '6px',
                    color: '#c9d1d9',
                    fontSize: '13px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '6px' }}>
                    Language
                  </label>
                  <select
                    value={newLang}
                    onChange={(e) => setNewLang(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      background: '#0d1117',
                      border: '1px solid #30363d',
                      borderRadius: '6px',
                      color: '#c9d1d9',
                      fontSize: '13px',
                      boxSizing: 'border-box',
                    }}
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

                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '6px' }}>
                    Domain / Source
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. developer.mozilla.org or my-app"
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      background: '#0d1117',
                      border: '1px solid #30363d',
                      borderRadius: '6px',
                      color: '#c9d1d9',
                      fontSize: '13px',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '6px' }}>
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  placeholder="e.g. async, helper, web"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    background: '#0d1117',
                    border: '1px solid #30363d',
                    borderRadius: '6px',
                    color: '#c9d1d9',
                    fontSize: '13px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#8b949e', marginBottom: '6px' }}>
                  Code Content
                </label>
                <textarea
                  required
                  rows={8}
                  placeholder="Paste or write snippet code here..."
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    background: '#0d1117',
                    border: '1px solid #30363d',
                    borderRadius: '6px',
                    color: '#c9d1d9',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    fontSize: '12.5px',
                    lineHeight: '1.5',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  style={{
                    background: 'transparent',
                    border: '1px solid #30363d',
                    color: '#c9d1d9',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    background: '#00b96c',
                    border: 'none',
                    color: '#fff',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    fontSize: '13px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  Save Snippet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer
        className="footer"
        style={{
          textAlign: 'center',
          padding: '20px',
          color: '#8b949e',
          fontSize: '12px',
          borderTop: '1px solid #21262d',
          marginTop: '32px',
        }}
      >
        <span>
          KuraCode v{WEB_APP_VERSION} · Zero-Border Senior Developer Snippet Hub & Offline-First Workspace
        </span>
      </footer>
    </div>
  );
}
