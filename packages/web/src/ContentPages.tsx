import React from 'react';
import { getAppUrls, SUPPORT_EMAIL } from '@kuracode/config/urls';
import { WEB_APP_VERSION } from './version';

const appUrls = getAppUrls();
const supportEmail = SUPPORT_EMAIL;

interface PageProps {
  onNavigate: (path: string) => void;
}

interface PageShellProps {
  title: string;
  subtitle?: string;
  badge?: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

export const PageShell: React.FC<PageShellProps> = ({
  title,
  subtitle,
  badge,
  onNavigate,
  children,
}) => {
  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: 'var(--bg-app, #0c0d10)',
        color: 'var(--text-primary, #f1f5f9)',
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        padding: '32px 16px',
        lineHeight: 1.6,
      }}
    >
      <main style={{ maxWidth: 840, margin: '0 auto' }}>
        {/* Navigation Bar */}
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 40,
            borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            paddingBottom: 16,
          }}
        >
          <div
            onClick={() => onNavigate('/')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              cursor: 'pointer',
            }}
            title="KuraCode Home"
          >
            <img
              src="/favicon.svg"
              alt="KuraCode Logo"
              width={26}
              height={26}
              style={{ display: 'block' }}
            />
            <span style={{ fontWeight: 600, fontSize: 16, letterSpacing: '-0.01em' }}>
              KuraCode
            </span>
            {badge && (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  padding: '2px 8px',
                  borderRadius: 4,
                  backgroundColor: 'rgba(0, 185, 108, 0.12)',
                  color: 'var(--brand-primary, #00b96c)',
                  border: '1px solid rgba(0, 185, 108, 0.25)',
                }}
              >
                {badge}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              style={{
                padding: '6px 14px',
                borderRadius: 6,
                border: '1px solid var(--border-default, rgba(255,255,255,0.14))',
                backgroundColor: 'transparent',
                color: 'var(--text-secondary, #94a3b8)',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Open Workspace
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/download')}
              style={{
                padding: '6px 14px',
                borderRadius: 6,
                border: 'none',
                backgroundColor: 'var(--brand-primary, #00b96c)',
                color: '#04130a',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Get Extension
            </button>
          </div>
        </header>

        {/* Page Header */}
        <section style={{ marginBottom: 36 }}>
          <h1
            style={{
              fontSize: 28,
              fontWeight: 700,
              margin: '0 0 8px 0',
              letterSpacing: '-0.02em',
              color: 'var(--text-primary, #f1f5f9)',
            }}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              style={{
                fontSize: 15,
                color: 'var(--text-secondary, #94a3b8)',
                margin: 0,
                maxWidth: 680,
              }}
            >
              {subtitle}
            </p>
          )}
        </section>

        {/* Content Body */}
        <div style={{ marginBottom: 64 }}>{children}</div>

        {/* Global Footer */}
        <footer
          style={{
            borderTop: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            paddingTop: 24,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 16,
            fontSize: 12,
            color: 'var(--text-secondary, #94a3b8)',
          }}
        >
          <div>
            &copy; {new Date().getFullYear()} KuraCode v{WEB_APP_VERSION}. All rights reserved.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            <span
              onClick={() => onNavigate('/download')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Extension
            </span>
            <span
              onClick={() => onNavigate('/docs')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Docs
            </span>
            <span
              onClick={() => onNavigate('/changelog')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Changelog
            </span>
            <span
              onClick={() => onNavigate('/privacy')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Privacy
            </span>
            <span
              onClick={() => onNavigate('/terms')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Terms
            </span>
            <span
              onClick={() => onNavigate('/support')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Support
            </span>
            <span
              onClick={() => onNavigate('/permissions')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Permissions
            </span>
            <span
              onClick={() => onNavigate('/security')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Security
            </span>
            <span
              onClick={() => onNavigate('/data')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Your Data
            </span>
            <span
              onClick={() => onNavigate('/demo')}
              style={{ cursor: 'pointer', color: 'var(--text-secondary, #94a3b8)' }}
            >
              Demo
            </span>
          </div>
        </footer>
      </main>
    </div>
  );
};

/* -------------------------------------------------------------
 * 1. Documentation Page (/docs)
 * ------------------------------------------------------------- */
export const DocsPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="KuraCode Documentation"
      subtitle="The complete guide to capturing, cleaning, organizing, and syncing developer code snippets."
      badge="Guide"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
        {/* 1. What is KuraCode & Why It Was Built */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            What is KuraCode?
          </h2>
          <p style={{ margin: '0 0 14px 0', color: 'var(--text-secondary, #94a3b8)', fontSize: 14, lineHeight: 1.6 }}>
            KuraCode is a purposeful, offline-first snippet workspace built specifically for software engineers, systems developers, and researchers.
            Instead of scattering hard-earned snippets across temporary scratchpads, Slack DMs, browser bookmarks, or intrusive clipboard history tools, KuraCode gives you a permanent, beautifully organized snippet notebook that lives right in your browser.
          </p>
          <div
            style={{
              background: 'rgba(0, 185, 108, 0.05)',
              border: '1px solid rgba(0, 185, 108, 0.2)',
              borderRadius: 6,
              padding: '12px 16px',
              fontSize: 13,
              color: 'var(--text-secondary, #94a3b8)',
            }}
          >
            <strong style={{ color: '#00b96c' }}>Our Core Principle:</strong> KuraCode only saves snippets you explicitly choose to save, and keeps them until you choose to delete them. There is <strong>zero automatic background clipboard snooping</strong>. Your passwords, tokens, and private clips are never recorded.
          </div>
        </section>

        {/* 2. Quickstart Guide */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 16px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Get Started in 3 Minutes
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: '50%', background: 'rgba(0, 185, 108, 0.15)', color: '#00b96c', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>
                1
              </span>
              <div>
                <h3 style={{ fontSize: 14, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                  Install the Browser Extension (Optional but Recommended)
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)' }}>
                  Head to <span onClick={() => onNavigate('/download')} style={{ color: '#00b96c', cursor: 'pointer', textDecoration: 'underline' }}>Get Extension</span> to install KuraCode on Chrome, Edge, or Firefox. This enables instant inline buttons on code blocks and global keyboard capture.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: '50%', background: 'rgba(0, 185, 108, 0.15)', color: '#00b96c', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>
                2
              </span>
              <div>
                <h3 style={{ fontSize: 14, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                  Save Your First Snippet
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)' }}>
                  Click <strong>New snippet</strong> in the dashboard topbar, paste your code, and add a descriptive title and tags. Or highlight code on any web page and press <kbd style={{ padding: '2px 6px', backgroundColor: '#21262d', borderRadius: 4, border: '1px solid #30363d', fontSize: 11 }}>Ctrl+Shift+S</kbd>.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: '50%', background: 'rgba(0, 185, 108, 0.15)', color: '#00b96c', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>
                3
              </span>
              <div>
                <h3 style={{ fontSize: 14, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                  Search and Retrieve Instantly
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)' }}>
                  Press <kbd style={{ padding: '2px 6px', backgroundColor: '#21262d', borderRadius: 4, border: '1px solid #30363d', fontSize: 11 }}>⌘K</kbd> / <kbd style={{ padding: '2px 6px', backgroundColor: '#21262d', borderRadius: 4, border: '1px solid #30363d', fontSize: 11 }}>Ctrl+K</kbd> anywhere on the dashboard to fuzzy search across titles, programming languages, tags, and code syntax. One click copies the snippet directly to your clipboard.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Core Architecture & Guarantees */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Core Technical Guarantees
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 16,
              marginTop: 16,
            }}
          >
            <div
              style={{
                padding: 16,
                backgroundColor: 'rgba(255,255,255,0.02)',
                borderRadius: 6,
                border: '1px solid var(--border-subtle, rgba(255,255,255,0.06))',
              }}
            >
              <h3 style={{ fontSize: 14, margin: '0 0 6px 0', color: '#00b96c' }}>Offline-First Storage</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.5 }}>
                Stored locally in <code>chrome.storage.local</code> and browser <code>localStorage</code>. Read and write operations never block on external network calls.
              </p>
            </div>

            <div
              style={{
                padding: 16,
                backgroundColor: 'rgba(255,255,255,0.02)',
                borderRadius: 6,
                border: '1px solid var(--border-subtle, rgba(255,255,255,0.06))',
              }}
            >
              <h3 style={{ fontSize: 14, margin: '0 0 6px 0', color: '#00b96c' }}>Heuristic Code Cleaning</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.5 }}>
                When capturing from documentation sites, KuraCode automatically detects and strips line numbers, gutter symbols, shell prompts (<code>$ </code>), and duplicate copy button text.
              </p>
            </div>

            <div
              style={{
                padding: 16,
                backgroundColor: 'rgba(255,255,255,0.02)',
                borderRadius: 6,
                border: '1px solid var(--border-subtle, rgba(255,255,255,0.06))',
              }}
            >
              <h3 style={{ fontSize: 14, margin: '0 0 6px 0', color: '#00b96c' }}>Multi-Workspace Isolation</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.5 }}>
                Keep client work, open source code, and personal projects separated with dedicated workspaces. The protected Personal Space guarantees you can never accidentally lock yourself out.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Snippet Capture Methods */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 16px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            How to Capture Snippets
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h3 style={{ fontSize: 14, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                1. Global Shortcut (<kbd style={{ padding: '2px 6px', backgroundColor: '#21262d', borderRadius: 4, border: '1px solid #30363d', fontSize: 11 }}>Ctrl+Shift+S</kbd> / <kbd style={{ padding: '2px 6px', backgroundColor: '#21262d', borderRadius: 4, border: '1px solid #30363d', fontSize: 11 }}>Cmd+Shift+S</kbd>)
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)' }}>
                Highlight any text or code block on any website and press the shortcut. The KuraCode capture popover opens with cleaned code, syntax auto-detected, and page origin URL prefilled.
              </p>
            </div>

            <div>
              <h3 style={{ fontSize: 14, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                2. Right-Click Context Menu
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)' }}>
                Select code, right-click, and choose <strong>&ldquo;Save to KuraCode&rdquo;</strong>.
              </p>
            </div>

            <div>
              <h3 style={{ fontSize: 14, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                3. Inline Save Buttons on Code Blocks
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)' }}>
                Hovering over <code>&lt;pre&gt;&lt;code&gt;</code> blocks on developer documentation sites (GitHub, StackOverflow, MDN, Claude, ChatGPT) renders a subtle Save button that stays clear of native copy buttons.
              </p>
            </div>

            <div>
              <h3 style={{ fontSize: 14, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                4. Dashboard &ldquo;New snippet&rdquo; with Clipboard Helper
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #94a3b8)' }}>
                From the dashboard, click <strong>New snippet</strong>. Use the <em>Paste from clipboard</em> helper button to populate code with a single click.
              </p>
            </div>
          </div>
        </section>

        {/* 5. Workspaces & Data Management */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Workspaces & Data Management
          </h2>
          <p style={{ margin: '0 0 14px 0', color: 'var(--text-secondary, #94a3b8)', fontSize: 13, lineHeight: 1.5 }}>
            Workspaces provide clean sandboxes for different domains of your work.
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13, color: 'var(--text-secondary, #94a3b8)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li>
              <strong>Personal Space:</strong> The default workspace. It is protected and cannot be deleted, ensuring your primary library is always intact.
            </li>
            <li>
              <strong>Creating Workspaces:</strong> Use the <code>+</code> button next to the workspace selector in the topbar or open Workspace Settings to create a new named workspace.
            </li>
            <li>
              <strong>Safe deletion:</strong> Deleting a workspace hides it (and its snippets) on all your devices; you can restore it from Workspace settings.
            </li>
            <li>
              <strong>Complete Data Portability:</strong> Export your workspace snippets at any time to formatted JSON or clean Markdown files.
            </li>
          </ul>
        </section>

        {/* 6. Keyboard Shortcuts Reference Table */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 16px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Keyboard Shortcuts Reference
          </h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.08))', textAlign: 'left' }}>
                <th style={{ padding: '8px 12px', color: 'var(--text-secondary, #94a3b8)' }}>Shortcut</th>
                <th style={{ padding: '8px 12px', color: 'var(--text-secondary, #94a3b8)' }}>Context</th>
                <th style={{ padding: '8px 12px', color: 'var(--text-secondary, #94a3b8)' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.04))' }}>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#00b96c' }}>Ctrl/Cmd + Shift + S</td>
                <td style={{ padding: '10px 12px' }}>Browser Extension</td>
                <td style={{ padding: '10px 12px', color: 'var(--text-secondary, #94a3b8)' }}>Capture selected code block</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.04))' }}>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#00b96c' }}>Ctrl/Cmd + K</td>
                <td style={{ padding: '10px 12px' }}>Web Dashboard</td>
                <td style={{ padding: '10px 12px', color: 'var(--text-secondary, #94a3b8)' }}>Focus global snippet search</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.04))' }}>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#00b96c' }}>Esc</td>
                <td style={{ padding: '10px 12px' }}>Modals & Popovers</td>
                <td style={{ padding: '10px 12px', color: 'var(--text-secondary, #94a3b8)' }}>Dismiss dialog or close search</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 2. Changelog Page (/changelog)
 * ------------------------------------------------------------- */
export const ChangelogPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="Changelog"
      subtitle="Release notes, improvements, and updates across all KuraCode releases."
      badge="Releases"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
        {/* v0.9.0 */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ fontSize: 18, margin: 0, color: 'var(--text-primary, #f1f5f9)' }}>
              v0.9.0 — Sync Protocol v2, Security Hardening & Web Workspace Editing
            </h2>
            <span style={{ fontSize: 12, color: '#00b96c', fontWeight: 600 }}>Latest Release</span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary, #94a3b8)', margin: '0 0 16px 0' }}>
            December 14, 2026
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: 'var(--text-secondary, #94a3b8)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li>
              <strong>Sync Protocol v2:</strong> Incremental revision cursors, client edit-clock conflict resolution, batched upserts, permanent-delete tombstones, and preserved tags/source URL/page title metadata.
            </li>
            <li>
              <strong>Automatic Background Sync & Token Refresh:</strong> Added MV3 <code>alarms</code> background sync scheduling, proactive 1-hour access-token refresh, and Postgres-backed device sign-in sessions.
            </li>
            <li>
              <strong>Tenant Isolation & Credential Safety:</strong> Strict SQL user scoping on all reads/writes, HS256/Supabase token verification, and local-only pinning for snippets matching credentials.
            </li>
            <li>
              <strong>Web App Editing & Accessibility:</strong> Edit, inspect, and pin snippets directly in the web dashboard, rename or restore workspaces, WCAG AA contrast, and responsive 375px layout.
            </li>
          </ul>
        </section>

        {/* v0.8.0 */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            v0.8.0 — PostgreSQL Persistence & Sync Health Diagnostics
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary, #94a3b8)', margin: '0 0 16px 0' }}>
            November 21, 2026
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: 'var(--text-secondary, #94a3b8)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li>Rebuilt server sync persistence on PostgreSQL and stateless signed device tokens.</li>
            <li>Added monotonic sync checkpoints and content-free Sync Health Diagnostics export.</li>
          </ul>
        </section>

        {/* v0.7.0 */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            v0.7.0 — Workspace Isolation & Collection Sync
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary, #94a3b8)', margin: '0 0 16px 0' }}>
            November 15, 2026
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: 'var(--text-secondary, #94a3b8)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li>Strict per-workspace isolation across extension and web surfaces.</li>
            <li>Bidirectional propagation for workspace creation, renames, tags, pins, and moves.</li>
          </ul>
        </section>

        {/* v0.3.4 */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            v0.3.4 — Visual Redesign, Design System Unification & Resilient Deployment
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary, #94a3b8)', margin: '0 0 16px 0' }}>
            November 11, 2026
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: 'var(--text-secondary, #94a3b8)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li>
              <strong>Complete Dashboard Visual Redesign:</strong> Unified brand dark palette (`#0c0d10`, `#161b22`, `#00b96c`), streamlined navigation bar, redesigned User Menu popover, and eliminated clutter.
            </li>
            <li>
              <strong>Quick Save Snippet Composer:</strong> Added integrated code composer on the main dashboard with syntax language tag selection and `⌘+Enter` instant saving.
            </li>
            <li>
              <strong>Workspace Deletion Safeguards:</strong> Added immutable protection for Personal Space and confirmation dialog requiring the workspace name before deleting custom workspaces.
            </li>
            <li>
              <strong>Standalone Vercel API Backend:</strong> Deployed `kuracode-api` with pre-bundled ES modules for rock-solid RFC 8628 authentication and health checks.
            </li>
            <li>
              <strong>Dynamic Health Handlers:</strong> Replaced static responses with true dynamic `/healthz` clock and live `/readyz` Supabase dependency status checks.
            </li>
          </ul>
        </section>

        {/* v0.3.3 */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            v0.3.3 — Dual-Host Extension Connectivity & Diagnostics
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary, #94a3b8)', margin: '0 0 16px 0' }}>
            November 10, 2026
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: 'var(--text-secondary, #94a3b8)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li>
              <strong>Dual-Host Fallback Engine:</strong> Extension client probes `{appUrls.apiBaseUrl}` and automatically falls back to `{appUrls.appBaseUrl}`.
            </li>
            <li>
              <strong>Client Connectivity Diagnostics:</strong> Built-in diagnostic export tool to inspect HTTP errors and network states.
            </li>
          </ul>
        </section>

        {/* v0.3.2 */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            v0.3.2 — Firefox MV3 Strict Isolation & CSP Hardening
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary, #94a3b8)', margin: '0 0 16px 0' }}>
            November 9, 2026
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: 'var(--text-secondary, #94a3b8)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li>Firefox Manifest V3 compatibility without background service worker dependencies.</li>
            <li>Content Security Policy hardened for extension storage isolation.</li>
          </ul>
        </section>

        {/* v0.3.0 */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 18, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            v0.3.0 — Initial Multi-Surface Developer Workspace
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary, #94a3b8)', margin: '0 0 16px 0' }}>
            November 5, 2026
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: 'var(--text-secondary, #94a3b8)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li>Offline-first snippet capture and local browser storage.</li>
            <li>Heuristic cleaning engine for removing line numbers and prompts.</li>
            <li>Workspace management, Markdown export, and optional Supabase cloud sync.</li>
          </ul>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 3. Privacy Policy Page (/privacy)
 * ------------------------------------------------------------- */
export const PrivacyPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="Privacy Policy"
      subtitle="KuraCode is built on a local-first foundation. Your code snippets remain on your machine unless you choose to sync."
      badge="Privacy"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontSize: 14, color: 'var(--text-secondary, #94a3b8)' }}>
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            1. Core Privacy Principle: Local-First & Explicit Actions Only
          </h2>
          <p style={{ margin: '0 0 12px 0' }}>
            All snippets, tags, collections, and preferences are stored inside your browser's isolated local storage (`chrome.storage.local` or web `localStorage`).
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li><strong>Zero Automatic Clipboard Recording:</strong> KuraCode does NOT listen to or monitor your system clipboard in the background. Clipboard access is only requested when you explicitly click "+ Save clipboard" or paste into the capture window.</li>
            <li><strong>No Third-Party Tracking:</strong> Zero analytics scripts, tracking beacons, advertising pixels, or telemetry collectors are included.</li>
            <li><strong>Credentials Stay Local:</strong> When a snippet looks like it contains an API key, token, or private key, the extension marks it local-only and never uploads it, even when sync is on.</li>
            <li><strong>No Selling of Data:</strong> We do not sell, rent, monetize, or trade developer code snippets or user data under any circumstances.</li>
          </ul>
        </section>

        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            2. Information We Handle
          </h2>
          <p style={{ margin: '0 0 10px 0' }}>
            When you explicitly save a snippet, KuraCode saves:
          </p>
          <ul style={{ margin: '0 0 16px 0', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>Cleaned code content and user-edited title/description</li>
            <li>Source page domain URL and title (for citation and provenance)</li>
            <li>Nearest heading context from the source webpage</li>
            <li>User-created tags, timestamps, and workspace assignments</li>
          </ul>
          <p style={{ margin: '0 0 10px 0' }}>
            <strong>Data We Never Collect:</strong>
          </p>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>Passwords, credentials, or session cookies</li>
            <li>Payment or financial information</li>
            <li>Full browsing history or search queries</li>
          </ul>
        </section>

        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            3. Contact for Privacy Inquiries
          </h2>
          <p style={{ margin: 0 }}>
            If you have any questions regarding your data privacy or would like to request data deletion, contact us directly at <a href={`mailto:${supportEmail}`} style={{ color: '#00b96c', textDecoration: 'none' }}>{supportEmail}</a>.
          </p>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 4. Terms of Service Page (/terms)
 * ------------------------------------------------------------- */
export const TermsPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="Terms of Service"
      subtitle="Usage conditions, licensing, and responsibilities for KuraCode."
      badge="Legal"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontSize: 14, color: 'var(--text-secondary, #94a3b8)' }}>
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            1. License & Usage
          </h2>
          <p style={{ margin: '0 0 12px 0' }}>
            KuraCode is provided free of charge for personal, educational, and commercial development use under the permissive MIT License.
          </p>
          <p style={{ margin: 0 }}>
            You retain 100% intellectual property ownership of all code snippets, notes, and metadata you create, save, or import into KuraCode.
          </p>
        </section>

        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            2. Disclaimer of Warranty
          </h2>
          <p style={{ margin: 0 }}>
            KuraCode is provided "as is", without warranty of any kind, express or implied. In no event shall the authors or copyright holders be liable for any claim, damages, or other liability arising from the use of the software.
          </p>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 5. Support Page (/support)
 * ------------------------------------------------------------- */
export const SupportPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="KuraCode Support"
      subtitle="Help center, troubleshooting guides, and direct assistance."
      badge="Support"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 16px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Frequently Asked Questions
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 14 }}>
            <div>
              <h3 style={{ fontSize: 15, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                Do I need to create an account to use KuraCode?
              </h3>
              <p style={{ margin: 0, color: 'var(--text-secondary, #94a3b8)' }}>
                No. KuraCode works completely offline out of the box. All your snippets are saved locally in your browser. Signing in is only necessary if you wish to sync workspaces across devices.
              </p>
            </div>
            <div>
              <h3 style={{ fontSize: 15, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                How do I export my snippets?
              </h3>
              <p style={{ margin: 0, color: 'var(--text-secondary, #94a3b8)' }}>
                Open Workspace settings (the icon next to the workspace picker), then choose "Export Markdown" or "Export JSON".
              </p>
            </div>
            <div>
              <h3 style={{ fontSize: 15, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                Why does KuraCode strip line numbers and prompts?
              </h3>
              <p style={{ margin: 0, color: 'var(--text-secondary, #94a3b8)' }}>
                Many programming blogs, documentation sites, and tutorials include gutter line numbers or shell symbols (like `$ `) in their code blocks. KuraCode's cleaner automatically removes this noise so you get ready-to-run code.
              </p>
            </div>
          </div>
        </section>

        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Contact Support
          </h2>
          <p style={{ margin: '0 0 16px 0', color: 'var(--text-secondary, #94a3b8)', fontSize: 14 }}>
            Encountered a bug or have questions? Contact support directly:
          </p>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 16 }}>
            <a
              href={`mailto:${supportEmail}`}
              style={{
                display: 'inline-block',
                padding: '8px 18px',
                borderRadius: 6,
                backgroundColor: 'var(--brand-primary, #00b96c)',
                color: '#04130a',
                fontSize: 13,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Email {supportEmail}
            </a>
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.6 }}>
            <p style={{ margin: '0 0 6px 0', fontWeight: 600, color: 'var(--text-primary, #f1f5f9)' }}>
              What to include in a support report:
            </p>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              <li>Browser name and version</li>
              <li>KuraCode extension or web app version</li>
              <li>Clear steps to reproduce the issue</li>
              <li>Diagnostics file from Settings &gt; Diagnostics (redacted; never includes snippet code or secrets)</li>
            </ul>
          </div>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 6. Permissions Justification Page (/permissions)
 * ------------------------------------------------------------- */
export const PermissionsPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="Browser Permissions Justification"
      subtitle="Full transparent audit of every permission requested by the KuraCode extension and its exact functional justification."
      badge="Security"
      onNavigate={onNavigate}
    >
      <section
        style={{
          background: 'var(--bg-surface, #14171c)',
          border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
          borderRadius: 8,
          padding: 24,
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.08))', textAlign: 'left' }}>
              <th style={{ padding: '8px 12px', color: 'var(--text-secondary, #94a3b8)' }}>Permission</th>
              <th style={{ padding: '8px 12px', color: 'var(--text-secondary, #94a3b8)' }}>Scope</th>
              <th style={{ padding: '8px 12px', color: 'var(--text-secondary, #94a3b8)' }}>Exact Technical Purpose</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.04))' }}>
              <td style={{ padding: '12px', fontFamily: 'monospace', color: '#00b96c' }}>storage, unlimitedStorage</td>
              <td style={{ padding: '12px' }}>This device</td>
              <td style={{ padding: '12px', color: 'var(--text-secondary, #94a3b8)' }}>
                Keep your snippets, workspaces, and settings in chrome.storage.local, without the default 10 MB cap.
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.04))' }}>
              <td style={{ padding: '12px', fontFamily: 'monospace', color: '#00b96c' }}>contextMenus</td>
              <td style={{ padding: '12px' }}>Browser UI</td>
              <td style={{ padding: '12px', color: 'var(--text-secondary, #94a3b8)' }}>
                Add “Save selection to KuraCode” to the right-click menu when text is selected.
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.04))' }}>
              <td style={{ padding: '12px', fontFamily: 'monospace', color: '#00b96c' }}>activeTab</td>
              <td style={{ padding: '12px' }}>Current tab</td>
              <td style={{ padding: '12px', color: 'var(--text-secondary, #94a3b8)' }}>
                Read the selection you asked to save (with its URL, page title, and nearest heading) when you press the shortcut or use the menu.
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.04))' }}>
              <td style={{ padding: '12px', fontFamily: 'monospace', color: '#00b96c' }}>clipboardWrite</td>
              <td style={{ padding: '12px' }}>Clipboard (write only)</td>
              <td style={{ padding: '12px', color: 'var(--text-secondary, #94a3b8)' }}>
                Copy a snippet to your clipboard when you click Copy. KuraCode never reads or watches your clipboard in the background.
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.04))' }}>
              <td style={{ padding: '12px', fontFamily: 'monospace', color: '#00b96c' }}>alarms</td>
              <td style={{ padding: '12px' }}>Background</td>
              <td style={{ padding: '12px', color: 'var(--text-secondary, #94a3b8)' }}>
                Wake up once a minute to sync with your account while you are signed in. Does nothing when you are signed out.
              </td>
            </tr>
            <tr>
              <td style={{ padding: '12px', fontFamily: 'monospace', color: '#00b96c' }}>Content script and host access on all sites</td>
              <td style={{ padding: '12px' }}>Every page you visit</td>
              <td style={{ padding: '12px', color: 'var(--text-secondary, #94a3b8)' }}>
                Shows the small Save button on code blocks. It reads a code block only when you click Save, and sends nothing anywhere unless you are signed in to sync. You can turn the button off per site or everywhere in Settings.
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 7. Security Page (/security)
 * ------------------------------------------------------------- */
export const SecurityPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="Security Disclosures & Practices"
      subtitle="Our security standards, local sandboxing guarantees, and vulnerability reporting process."
      badge="Security"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontSize: 14, color: 'var(--text-secondary, #94a3b8)' }}>
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Local Sandboxing & Isolation
          </h2>
          <p style={{ margin: '0 0 12px 0' }}>
            KuraCode operates under strict Content Security Policies (CSP) and local sandbox isolation. Extension scripts run inside sandboxed contexts without access to unauthorized web resources.
          </p>
          <p style={{ margin: 0 }}>
            Every production build executes automated secret-scanning audits (`scripts/verify-client-secrets.ts`) to ensure zero backend credentials, server secrets, or private keys are bundled into client assets.
          </p>
        </section>

        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Responsible Vulnerability Disclosure
          </h2>
          <p style={{ margin: '0 0 16px 0' }}>
            If you believe you have discovered a security vulnerability in KuraCode, please report it privately:
          </p>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <a
              href={`mailto:${supportEmail}`}
              style={{
                display: 'inline-block',
                padding: '8px 18px',
                borderRadius: 6,
                backgroundColor: 'var(--brand-primary, #00b96c)',
                color: '#04130a',
                fontSize: 13,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Email {supportEmail}
            </a>
          </div>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 8. Your Data Page (/data)
 * ------------------------------------------------------------- */
export const DataPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="Your Data & Rights"
      subtitle="Complete data portability, local control, and erasure mechanisms."
      badge="Ownership"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontSize: 14, color: 'var(--text-secondary, #94a3b8)' }}>
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Full Data Portability
          </h2>
          <p style={{ margin: '0 0 12px 0' }}>
            You have total ownership over your data. You can export any workspace at any time as standard, formatted Markdown.
          </p>
          <p style={{ margin: 0 }}>
            Because the export is standard Markdown, you can freely import your snippets into Obsidian, Notion, GitHub, or any local folder.
          </p>
        </section>

        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Right to Deletion & Data Erasure
          </h2>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li><strong>Local Data:</strong> Clear your browser data or uninstall the extension to permanently delete all local storage records.</li>
            <li><strong>Snippet Deletion:</strong> Individual snippets can be moved to Trash and permanently erased.</li>
            <li><strong>Workspace Deletion:</strong> Delete a custom workspace by typing its name to confirm. Deleted workspaces can be restored from Workspace settings.</li>
            <li><strong>Cloud Account Erasure:</strong> If you created a cloud account, you can request immediate and complete database deletion by contacting support.</li>
          </ul>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 8.5 Authoritative About Page (/about)
 * ------------------------------------------------------------- */
export const AboutPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="About KuraCode"
      subtitle="KuraCode is an offline-first code snippet manager and browser workspace for developers."
      badge="About"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, fontSize: 14 }}>
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            What is KuraCode?
          </h2>
          <p style={{ margin: '0 0 12px 0', color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.6 }}>
            KuraCode is an offline-first code snippet manager and developer workspace. It captures code from web pages with source URL, title, and heading context intact, stripping distracting line numbers and command prompts.
          </p>
          <p style={{ margin: 0, color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.6 }}>
            Designed for engineers, technical writers, and students, KuraCode operates in a local browser sandbox with zero background clipboard tracking.
          </p>
        </section>

        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Core Specifications
          </h2>
          <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--text-secondary, #94a3b8)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li><strong>Browser Support:</strong> Chromium 114+ (Chrome, Edge, Brave, Opera, Arc) and Firefox 115+.</li>
            <li><strong>Storage Architecture:</strong> 100% local by default; optional cloud sync via PostgreSQL/Supabase with Row-Level Security.</li>
            <li><strong>Privacy Guarantee:</strong> Zero analytics trackers, zero advertising scripts, and zero clipboard logging.</li>
            <li><strong>Contact:</strong> Direct engineering inquiries to <a href={`mailto:${supportEmail}`} style={{ color: '#00b96c', textDecoration: 'none' }}>{supportEmail}</a>.</li>
          </ul>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 9. Interactive Demo Page (/demo)
 * ------------------------------------------------------------- */
export const DemoPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="Interactive Snippet Capture Playground"
      subtitle="Select and test KuraCode's noise-cleaning engine across different languages, line gutters, and prompts."
      badge="Playground"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div
          style={{
            padding: 16,
            borderRadius: 6,
            backgroundColor: 'rgba(0, 185, 108, 0.08)',
            border: '1px solid rgba(0, 185, 108, 0.2)',
            fontSize: 13,
            color: 'var(--text-secondary, #94a3b8)',
          }}
        >
          <strong style={{ color: '#00b96c' }}>How to test:</strong> Highlight any code block below and press <kbd style={{ padding: '2px 6px', backgroundColor: '#21262d', borderRadius: 4, border: '1px solid #30363d', fontSize: 12 }}>Ctrl/Cmd+Shift+S</kbd> or right-click &rarr; "Save to KuraCode". Notice how line numbers and shell prompts are stripped automatically!
        </div>

        {/* 1. JavaScript */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 20,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary, #f1f5f9)' }}>
              1. JavaScript (Clean block)
            </span>
            <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#00b96c' }}>javascript</span>
          </div>
          <pre style={{ margin: 0, padding: 14, backgroundColor: '#090b0e', borderRadius: 6, border: '1px solid #21262d', overflowX: 'auto', fontSize: 13, fontFamily: 'monospace', color: '#e6edf3' }}>
            <code>{`function greet(name) {
  const message = \`Hello, \${name}!\`;
  console.log(message);
  return message;
}
greet("KuraCode Developer");`}</code>
          </pre>
        </section>

        {/* 2. Python with line numbers */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 20,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary, #f1f5f9)' }}>
              2. Python (With Line Number Gutters)
            </span>
            <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#00b96c' }}>python (gutter test)</span>
          </div>
          <pre style={{ margin: 0, padding: 14, backgroundColor: '#090b0e', borderRadius: 6, border: '1px solid #21262d', overflowX: 'auto', fontSize: 13, fontFamily: 'monospace', color: '#e6edf3' }}>
            <code>{`1  def fibonacci(n: int) -> int:
2      a, b = 0, 1
3      for _ in range(n):
4          a, b = b, a + b
5      return a
6  
7  print([fibonacci(i) for i in range(10)])`}</code>
          </pre>
        </section>

        {/* 3. SQL with $ prompts */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 20,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary, #f1f5f9)' }}>
              3. SQL (With Shell $ Prompt)
            </span>
            <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#00b96c' }}>sql (prompt test)</span>
          </div>
          <pre style={{ margin: 0, padding: 14, backgroundColor: '#090b0e', borderRadius: 6, border: '1px solid #21262d', overflowX: 'auto', fontSize: 13, fontFamily: 'monospace', color: '#e6edf3' }}>
            <code>{`$ SELECT u.id, u.email, COUNT(s.id) AS snippet_count
$ FROM users u
$ LEFT JOIN snippets s ON s.user_id = u.id
$ GROUP BY u.id, u.email
$ ORDER BY snippet_count DESC;`}</code>
          </pre>
        </section>

        {/* 4. Bash with shebang */}
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 20,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary, #f1f5f9)' }}>
              4. Bash Script
            </span>
            <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#00b96c' }}>bash</span>
          </div>
          <pre style={{ margin: 0, padding: 14, backgroundColor: '#090b0e', borderRadius: 6, border: '1px solid #21262d', overflowX: 'auto', fontSize: 13, fontFamily: 'monospace', color: '#e6edf3' }}>
            <code>{`#!/usr/bin/env bash
set -euo pipefail

echo "Deploying verified bundle..."
pnpm build && pnpm verify`}</code>
          </pre>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 10. Welcome Page (/welcome)
 * ------------------------------------------------------------- */
export const WelcomePage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="Welcome to KuraCode"
      subtitle="Your offline-first snippet manager and developer workspace is ready."
      badge="Getting Started"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, fontSize: 14 }}>
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 16px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            3 Steps to Set Up Your Snippet Workflow
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 16 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', backgroundColor: '#00b96c', color: '#04130a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>
                1
              </div>
              <div>
                <h3 style={{ fontSize: 15, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                  Pin the KuraCode Extension
                </h3>
                <p style={{ margin: 0, color: 'var(--text-secondary, #94a3b8)' }}>
                  Click the puzzle icon in your browser toolbar and pin KuraCode for 1-click access to your workspace.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 16 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', backgroundColor: '#00b96c', color: '#04130a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>
                2
              </div>
              <div>
                <h3 style={{ fontSize: 15, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                  Try a Capture on the Playground
                </h3>
                <p style={{ margin: 0, color: 'var(--text-secondary, #94a3b8)' }}>
                  Visit the <span onClick={() => onNavigate('/demo')} style={{ color: '#00b96c', cursor: 'pointer', textDecoration: 'underline' }}>Interactive Demo</span> to test selecting code and saving with `Ctrl/Cmd+Shift+S`.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 16 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', backgroundColor: '#00b96c', color: '#04130a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>
                3
              </div>
              <div>
                <h3 style={{ fontSize: 15, margin: '0 0 4px 0', color: 'var(--text-primary, #f1f5f9)' }}>
                  Organize with Workspaces
                </h3>
                <p style={{ margin: 0, color: 'var(--text-secondary, #94a3b8)' }}>
                  Your snippets are safely kept in your Personal Space. Create custom project workspaces whenever you want isolated collections.
                </p>
              </div>
            </div>
          </div>
        </section>

        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            style={{
              padding: '10px 24px',
              borderRadius: 6,
              border: 'none',
              backgroundColor: 'var(--brand-primary, #00b96c)',
              color: '#04130a',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Go to Your Workspace
          </button>
        </div>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 11. Update Page (/update)
 * ------------------------------------------------------------- */
export const UpdatePage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title={`What's New in KuraCode v${WEB_APP_VERSION}`}
      subtitle="Overview of recent performance optimizations, design improvements, and backend reliability."
      badge="Updated"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, fontSize: 14, color: 'var(--text-secondary, #94a3b8)' }}>
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            Highlights in v{WEB_APP_VERSION}
          </h2>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <li>
              <strong>Sync Protocol v2 & Background Alarms:</strong> Incremental cursor sync, token refresh before expiry, preserved tags and provenance, and 1-minute MV3 background sync while signed in.
            </li>
            <li>
              <strong>Tenant Isolation & Credential Guard:</strong> Verified API token auth, strict SQL user scoping, and automatic local-only protection for snippets containing secrets.
            </li>
            <li>
              <strong>Web App Snippet Editing & Pinning:</strong> View, edit, and pin snippets, rename or restore workspaces, accessible dialogs, and WCAG AA contrast improvements.
            </li>
            <li>
              <strong>Cleaner & Capture Fixes:</strong> Preserves shell/Python `#` comments and data numbers, prevents blocking saves on concurrent hotkeys, and respects all Options settings.
            </li>
          </ul>
        </section>
      </div>
    </PageShell>
  );
};

/* -------------------------------------------------------------
 * 12. Review Notes Page (/review)
 * ------------------------------------------------------------- */
export const ReviewPage: React.FC<PageProps> = ({ onNavigate }) => {
  return (
    <PageShell
      title="Store Reviewer Documentation"
      subtitle="Technical overview, permission justification, and testing guidance for store reviewers."
      badge="Review"
      onNavigate={onNavigate}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, fontSize: 14, color: 'var(--text-secondary, #94a3b8)' }}>
        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            1. Zero-Account Functional Testing
          </h2>
          <p style={{ margin: '0 0 12px 0' }}>
            KuraCode requires no account creation, credit card, or remote login to evaluate:
          </p>
          <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>Load the unpacked extension in developer mode.</li>
            <li>Navigate to the bundled demo page (`test-pages/demo.html` or `/demo`).</li>
            <li>Highlight any code block and press `Ctrl/Cmd+Shift+S`.</li>
            <li>Verify that line numbers or `$` prompts are cleaned, and click Save.</li>
            <li>Open the extension popup or web dashboard to see the saved snippet.</li>
          </ol>
        </section>

        <section
          style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 8,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 16, margin: '0 0 12px 0', color: 'var(--text-primary, #f1f5f9)' }}>
            2. Host Permissions & Device Code Authentication
          </h2>
          <p style={{ margin: 0 }}>
            The content script runs on all pages so it can place the inline Save button on code blocks; it reads a block only when the user clicks Save. Network access is limited in practice to `{appUrls.apiBaseUrl}` for RFC 8628 sign-in and, only for signed-in users, syncing snippets to their own account. Snippets that look like they contain credentials are never synced.
          </p>
        </section>
      </div>
    </PageShell>
  );
};
