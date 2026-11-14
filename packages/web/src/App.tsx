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
  DemoPage,
  WelcomePage,
  UpdatePage,
  ReviewPage,
} from './ContentPages';
import {
  isCloudConfigured,
  isGoogleConfigured,
  isGitHubConfigured,
  signInWithGoogle,
  signInWithGitHub,
  signOut,
  supabase,
  type User,
} from './lib/supabase';
import { analyticsPromise } from './lib/firebase';
import { logEvent } from 'firebase/analytics';
import { WEB_APP_VERSION } from './version';
import {
  LogoIcon,
  SearchIcon,
  PlusIcon,
  ClipboardIcon,
  ExtensionIcon,
  SettingsIcon,
  TrashIcon,
  CheckIcon,
  CopyIcon,
  ChevronDownIcon,
  CodeIcon,
  CloudIcon,
  CloseIcon,
  RestoreIcon,
  EmptyBoxIcon,
} from './components/Icons';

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
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [dupModal, setDupModal] = useState<{
    existing: Snippet;
    candidate: { title: string; code: string; language: string };
  } | null>(null);
  const [moveModal, setMoveModal] = useState<{ snippet: Snippet } | null>(null);
  const [moveGroupName, setMoveGroupName] = useState('');
  const [pasteSaveInput, setPasteSaveInput] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteLang, setPasteLang] = useState('typescript');
  const [toast, setToast] = useState<{
    message: string;
    type?: 'info' | 'success' | 'warning';
    undo?: () => void;
    action?: { label: string; onClick: () => void };
  } | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeWorkspace, setActiveWorkspace] = useState('Personal Space');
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
      { id: 'ws_team', name: 'Team Workspace', isPersonal: false, ownerId: 'current' },
    ];
  });
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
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

  const handleSaveSnippetContent = (text: string, title?: string, lang: string = 'typescript') => {
    const norm = normalize(text);
    const existing = snippets.find((s) => !s.deletedAt && normalize(s.code) === norm);
    if (existing) {
      setDupModal({
        existing,
        candidate: {
          title: title || 'Saved snippet',
          code: text,
          language: lang,
        },
      });
      return;
    }
    const newSnippet: Snippet = {
      id: `snip_${Date.now()}`,
      title: title || 'Saved snippet',
      language: lang,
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
              value={activeWorkspace}
              onChange={(e) => setActiveWorkspace(e.target.value)}
              className="workspace-select-btn"
              aria-label="Active workspace"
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
              className="workspace-settings-btn"
              title="Workspace Settings & Danger Zone"
              aria-label="Workspace Settings"
            >
              <SettingsIcon size={14} />
            </button>
          </div>

          <div className="snippet-meter" title="Active snippets / free tier limit">
            <span>{activeSnippets.length} / 500</span>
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
            className="btn btn-secondary"
            type="button"
            onClick={handleSaveClipboard}
            title="Quick save snippet from system clipboard"
          >
            <ClipboardIcon size={14} />
            <span>Save clipboard</span>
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
                    <SettingsIcon size={14} />
                    <span>Workspace Settings</span>
                  </button>

                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowUserMenu(false);
                      setShowSetup(!showSetup);
                    }}
                  >
                    <CloudIcon size={14} />
                    <span>{showSetup ? 'Hide Cloud Setup' : 'Service & Cloud Setup'}</span>
                  </button>

                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowUserMenu(false);
                      navigateTo('/download');
                    }}
                  >
                    <ExtensionIcon size={14} />
                    <span>Browser Extension</span>
                  </button>

                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowUserMenu(false);
                      navigateTo('/docs');
                    }}
                  >
                    <CodeIcon size={14} />
                    <span>Documentation</span>
                  </button>

                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowUserMenu(false);
                      navigateTo('/support');
                    }}
                  >
                    <SettingsIcon size={14} />
                    <span>Help & Support</span>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {(isGitHubConfigured || isCloudConfigured) && (
                <button
                  type="button"
                  onClick={handleGitHubLogin}
                  disabled={authLoading}
                  className="btn btn-secondary"
                  style={{ fontWeight: 500 }}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                  </svg>
                  <span>{authLoading ? 'Signing in...' : 'GitHub'}</span>
                </button>
              )}
              {(isGoogleConfigured || isCloudConfigured) && (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={authLoading}
                  className="btn btn-secondary"
                  style={{ fontWeight: 500 }}
                >
                  <svg width="14" height="14" viewBox="0 0 18 18" aria-hidden="true">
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
              <>
                <div className="empty-state-hero">
                  <div className="empty-state-icon-box">
                    <EmptyBoxIcon size={32} />
                  </div>
                  <h3 className="empty-title">
                    {`No snippets in ${activeWorkspace}.`}
                  </h3>
                  <p className="empty-sub">
                    KuraCode saves only what you choose to save. Zero automatic clipboard recording.
                  </p>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => navigateTo('/download')}
                    >
                      <ExtensionIcon size={13} />
                      <span>Get Extension (Ctrl+Shift+S)</span>
                    </button>
                  </div>
                </div>

                {/* Quick Save Composer Card */}
                <div className="composer-card">
                  <div className="composer-header">
                    <div className="composer-heading">
                      <CodeIcon size={15} style={{ color: 'var(--kura-accent)' }} />
                      <span>Quick Save Snippet</span>
                    </div>
                    <select
                      value={pasteLang}
                      onChange={(e) => setPasteLang(e.target.value)}
                      className="composer-select"
                      aria-label="Code language"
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

                  <div className="composer-body">
                    <input
                      type="text"
                      placeholder="Snippet title (optional)"
                      value={pasteTitle}
                      onChange={(e) => setPasteTitle(e.target.value)}
                      className="composer-title-input"
                    />
                    <textarea
                      rows={4}
                      placeholder="// Paste code or text here to save as a snippet...&#10;function helloWorld() {&#10;  return 'KuraCode';&#10;}"
                      value={pasteSaveInput}
                      onChange={(e) => setPasteSaveInput(e.target.value)}
                      className="composer-textarea"
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          if (pasteSaveInput.trim()) {
                            handleSaveSnippetContent(pasteSaveInput, pasteTitle || undefined, pasteLang);
                            setPasteSaveInput('');
                            setPasteTitle('');
                          }
                        }
                      }}
                    />
                  </div>

                  <div className="composer-footer">
                    <span className="composer-hint">
                      Target: <strong>{activeWorkspace}</strong> &middot; Saved to Unsorted &middot; <kbd style={{ fontFamily: 'var(--font-code)', fontSize: '10px' }}>⌘+Enter</kbd>
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm primary-btn"
                      disabled={!pasteSaveInput.trim()}
                      onClick={() => {
                        if (pasteSaveInput.trim()) {
                          handleSaveSnippetContent(pasteSaveInput, pasteTitle || undefined, pasteLang);
                          setPasteSaveInput('');
                          setPasteTitle('');
                        }
                      }}
                    >
                      <PlusIcon size={13} />
                      <span>Save snippet</span>
                    </button>
                  </div>
                </div>
              </>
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
                          setActiveWorkspace('Personal Space');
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
                  <label className="form-label">Code Content</label>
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

      {/* Footer */}
      <footer className="footer">
        <span>
          &copy; {new Date().getFullYear()} KuraCode v{WEB_APP_VERSION} &middot; Offline-First Developer Snippet Workspace
        </span>
        <div className="footer-links">
          <button type="button" className="footer-link" onClick={() => navigateTo('/download')}>
            Extension
          </button>
          <button type="button" className="footer-link" onClick={() => navigateTo('/docs')}>
            Docs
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
          <button type="button" className="footer-link" onClick={() => setShowSetup(!showSetup)}>
            Cloud Setup
          </button>
        </div>
      </footer>
    </div>
  );
}
