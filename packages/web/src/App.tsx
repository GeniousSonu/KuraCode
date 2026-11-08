import { useEffect, useMemo, useState } from 'react';
import { SetupWizard } from './SetupWizard';
import { DownloadPage } from './DownloadPage';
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
  const [showSetup, setShowSetup] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeWorkspace, setActiveWorkspace] = useState('Personal Space');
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

  const handleCopyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // fallback
    }
  };

  const handleDeleteSnippet = (id: string) => {
    setSnippets((prev) => prev.filter((s) => s.id !== id));
  };

  const handleCreateSnippet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newCode.trim()) return;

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

  const languages = useMemo(() => {
    return Array.from(new Set(snippets.map((s) => s.language))).sort();
  }, [snippets]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snippets.filter((s) => {
      if (language !== 'all' && s.language !== language) return false;
      if (!q) return true;
      return [s.title, s.code, s.tags.join(' '), s.domain]
        .join('\n')
        .toLowerCase()
        .includes(q);
    });
  }, [snippets, query, language]);

  if (currentPath === '/download') {
    return <DownloadPage onNavigateHome={() => navigateTo('/library')} />;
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
            <option value="Personal Space">Personal Space (Local / Private)</option>
            <option value="Team Workspace">Team Workspace (Shared)</option>
          </select>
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
              className={`pill ${language === 'all' ? 'pill-active' : ''}`}
              type="button"
              onClick={() => setLanguage('all')}
            >
              All ({snippets.length})
            </button>
            {languages.map((lang) => (
              <button
                key={lang}
                className={`pill ${language === lang ? 'pill-active' : ''}`}
                type="button"
                onClick={() => setLanguage(lang)}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="empty">
            <div className="empty-icon" aria-hidden="true">
              ◧
            </div>
            <p className="empty-title">No snippets match your filter.</p>
            <p className="empty-sub">
              Create a new snippet using the "+ New snippet" button above or capture with the extension.
            </p>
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
                      onClick={() => handleDeleteSnippet(s.id)}
                      title="Delete snippet"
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
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* New Snippet Modal */}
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
