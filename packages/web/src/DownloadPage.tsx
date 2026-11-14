import React, { useState } from 'react';
import { getAppUrls } from '@kuracode/config/urls';
import { WEB_APP_VERSION } from './version';
import checksums from './checksums.json';

interface DownloadPageProps {
  onNavigateHome: () => void;
}

export const DownloadPage: React.FC<DownloadPageProps> = ({ onNavigateHome }) => {
  const urls = getAppUrls();
  const [copiedSha, setCopiedSha] = useState<string | null>(null);

  const copyChecksum = (sha: string, id: string) => {
    navigator.clipboard.writeText(sha);
    setCopiedSha(id);
    setTimeout(() => setCopiedSha(null), 2000);
  };

  const downloads = [
    {
      id: 'chrome',
      name: 'Chromium (Chrome, Edge, Brave, Opera, Arc)',
      filename: `kuracode-chrome-${WEB_APP_VERSION}.zip`,
      sha: checksums.chrome,
      instructions: 'Navigate to chrome://extensions (or edge://extensions) \u2192 Enable Developer mode \u2192 Click Load unpacked \u2192 Select unzipped folder.',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="4" fill="currentColor" />
          <line x1="12" y1="2" x2="12" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <line x1="3.34" y1="17" x2="8.54" y2="14" stroke="currentColor" strokeWidth="1.5" />
          <line x1="20.66" y1="17" x2="15.46" y2="14" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      ),
    },
    {
      id: 'firefox',
      name: 'Mozilla Firefox',
      filename: `kuracode-firefox-${WEB_APP_VERSION}.zip`,
      sha: checksums.firefox,
      instructions: 'Navigate to about:debugging#/runtime/this-firefox \u2192 Click Load Temporary Add-on... \u2192 Select the downloaded zip file.',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 2c1.78 0 3.42.59 4.75 1.58A7.94 7.94 0 0012 4.5c-2.07 0-3.95.78-5.38 2.06A8.006 8.006 0 0112 4zm-7.6 5.25a7.97 7.97 0 013.1-3.69C6.54 6.7 6 8.28 6 10c0 1.13.24 2.2.66 3.17A7.95 7.95 0 014.4 9.25zM12 20a7.96 7.96 0 01-5.74-2.42c.86-.53 1.87-.83 2.94-.83 2.65 0 4.84 1.73 5.56 4.12-.87.72-1.89 1.13-2.76 1.13zm6.6-4.58c-.5.83-1.18 1.54-1.98 2.08-.22-1.74-1.28-3.21-2.78-3.95 1.63-.42 2.96-1.52 3.65-3 .73 1.48 1.11 3.14 1.11 4.87z" fill="currentColor" />
        </svg>
      ),
    },
  ];

  return (
    <div className="download-page-root" style={{
      minHeight: '100vh',
      backgroundColor: 'var(--bg-app, #0c0d10)',
      color: 'var(--text-primary, #f1f5f9)',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      padding: '32px 16px',
      lineHeight: 1.5,
    }}>
      <main style={{ maxWidth: 760, margin: '0 auto' }}>
        {/* Navigation Bar */}
        <header style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 48,
          borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
          paddingBottom: 16,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img
              src="/favicon.svg"
              alt="KuraCode Logo"
              width={28}
              height={28}
              style={{ display: 'block' }}
            />
            <span style={{ fontWeight: 600, fontSize: 16, letterSpacing: '-0.01em' }}>
              KuraCode
            </span>
          </div>

          <button
            onClick={onNavigateHome}
            style={{
              padding: '8px 14px',
              borderRadius: 6,
              background: 'transparent',
              border: '1px solid var(--border-default, rgba(255,255,255,0.14))',
              color: 'var(--text-secondary, #94a3b8)',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
              transition: 'background 0.15s, color 0.15s',
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.color = 'var(--text-primary, #f1f5f9)';
              e.currentTarget.style.borderColor = 'var(--text-primary, #f1f5f9)';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.color = 'var(--text-secondary, #94a3b8)';
              e.currentTarget.style.borderColor = 'var(--border-default, rgba(255,255,255,0.14))';
            }}
          >
            Open workspace
          </button>
        </header>

        {/* Page Title & Concise Intro */}
        <section style={{ marginBottom: 36 }}>
          <h1 style={{
            fontSize: 28,
            fontWeight: 700,
            margin: '0 0 8px 0',
            letterSpacing: '-0.02em',
          }}>
            Download KuraCode Extension
          </h1>
          <p style={{
            fontSize: 15,
            color: 'var(--text-secondary, #94a3b8)',
            margin: 0,
            maxWidth: 580,
          }}>
            Offline-first snippet capture and developer workspace for modern browsers.
          </p>
        </section>

        {/* Available Packages */}
        <section aria-label="Available packages" style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          marginBottom: 32,
        }}>
          {downloads.map((pkg) => (
            <div
              key={pkg.id}
              style={{
                background: 'var(--bg-surface, #14171c)',
                border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
                borderRadius: 8,
                padding: '20px 24px',
              }}
            >
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                marginBottom: 12,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ color: 'var(--brand-primary, #00b96c)', display: 'flex' }}>
                    {pkg.icon}
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{pkg.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary, #94a3b8)' }}>{pkg.filename}</div>
                  </div>
                </div>

                <a
                  href={`/downloads/${pkg.filename}`}
                  download
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '8px 18px',
                    borderRadius: 6,
                    background: 'var(--brand-primary, #00b96c)',
                    color: '#04130a',
                    textDecoration: 'none',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  Download ZIP
                </a>
              </div>

              <div style={{
                background: 'var(--bg-app, #0c0d10)',
                border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
                borderRadius: 6,
                padding: '10px 14px',
                fontSize: 12,
                marginBottom: 12,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ color: 'var(--text-secondary, #94a3b8)', fontWeight: 500 }}>SHA256 Checksum</span>
                  <button
                    onClick={() => copyChecksum(pkg.sha, pkg.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--brand-primary, #00b96c)',
                      cursor: 'pointer',
                      fontSize: 11,
                      padding: 0,
                      fontWeight: 500,
                    }}
                  >
                    {copiedSha === pkg.id ? 'Copied!' : 'Copy checksum'}
                  </button>
                </div>
                <div style={{ fontFamily: 'monospace', color: 'var(--text-secondary, #94a3b8)', wordBreak: 'break-all', fontSize: 11 }}>
                  {pkg.sha}
                </div>
              </div>

              <div style={{ fontSize: 12, color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.5 }}>
                <strong style={{ color: 'var(--text-primary, #f1f5f9)' }}>Install: </strong>
                {pkg.instructions}
              </div>
            </div>
          ))}
        </section>

        {/* Compact Info Strip */}
        <section aria-label="Version information" style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 20,
          padding: '12px 16px',
          background: 'var(--bg-surface, #14171c)',
          border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
          borderRadius: 6,
          fontSize: 12,
          color: 'var(--text-secondary, #94a3b8)',
          marginBottom: 32,
        }}>
          <div>
            <span style={{ color: 'var(--text-secondary, #94a3b8)', marginRight: 6 }}>Version</span>
            <span style={{ color: 'var(--text-primary, #f1f5f9)', fontWeight: 500 }}>v{WEB_APP_VERSION}</span>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary, #94a3b8)', marginRight: 6 }}>Compatibility</span>
            <span>Chromium 114+, Firefox 115+</span>
          </div>
          <div>
            <a
              href="/downloads/SHA256SUMS.txt"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--text-secondary, #94a3b8)', textDecoration: 'underline' }}
            >
              SHA256SUMS.txt
            </a>
          </div>
          <div style={{ marginLeft: 'auto' }}>
            <a
              href={urls.changelogUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--brand-primary, #00b96c)', textDecoration: 'none', fontWeight: 500 }}
            >
              What&apos;s new
            </a>
          </div>
        </section>

        {/* Privacy and Storage Guarantees */}
        <section aria-label="Privacy and storage guarantees" style={{
          borderTop: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
          paddingTop: 24,
          marginBottom: 32,
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Works offline</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary, #94a3b8)' }}>
                Runs locally on your device with no mandatory account creation.
              </div>
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Private by default</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary, #94a3b8)' }}>
                Nothing leaves your machine unless you explicitly turn on cloud sync or sharing.
              </div>
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>No advertising</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary, #94a3b8)' }}>
                Zero ad trackers, tracking cookies, or commercial telemetry scripts.
              </div>
            </div>
          </div>
          <div style={{ marginTop: 14, fontSize: 12 }}>
            <a
              href={urls.privacyUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--text-secondary, #94a3b8)', textDecoration: 'underline', marginRight: 16 }}
            >
              Privacy Policy
            </a>
            <a
              href={urls.permissionsUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--text-secondary, #94a3b8)', textDecoration: 'underline' }}
            >
              Browser Permissions
            </a>
          </div>
        </section>

        {/* Footer */}
        <footer style={{
          borderTop: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
          paddingTop: 24,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          fontSize: 12,
          color: 'var(--text-secondary, #94a3b8)',
        }}>
          <div>&copy; {new Date().getFullYear()} KuraCode. All rights reserved.</div>
          <div style={{ display: 'flex', gap: 16 }}>
            <a
              href={urls.installUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--text-secondary, #94a3b8)', textDecoration: 'none' }}
            >
              Install guide
            </a>
            <a
              href={urls.privacyUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--text-secondary, #94a3b8)', textDecoration: 'none' }}
            >
              Privacy
            </a>
            <a
              href={urls.termsUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--text-secondary, #94a3b8)', textDecoration: 'none' }}
            >
              Terms
            </a>
            <a
              href={urls.supportUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--text-secondary, #94a3b8)', textDecoration: 'none' }}
            >
              Support
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
};
