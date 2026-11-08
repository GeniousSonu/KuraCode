import React, { useState } from 'react';
import { getAppUrls } from '@kuracode/config/urls';
import { WEB_APP_VERSION } from './version';

interface DownloadPageProps {
  onNavigateHome: () => void;
}

interface BrowserItem {
  id: string;
  name: string;
  status: 'Available' | 'Coming soon';
  storeUrl?: string;
  storeName: string;
  icon: React.ReactNode;
}

export const DownloadPage: React.FC<DownloadPageProps> = ({ onNavigateHome }) => {
  const urls = getAppUrls();
  const [copiedSha, setCopiedSha] = useState<string | null>(null);

  const copyChecksum = (sha: string, id: string) => {
    navigator.clipboard.writeText(sha);
    setCopiedSha(id);
    setTimeout(() => setCopiedSha(null), 2000);
  };

  const browsers: BrowserItem[] = [
    {
      id: 'chrome',
      name: 'Google Chrome',
      status: 'Coming soon',
      storeName: 'Chrome Web Store',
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
      id: 'edge',
      name: 'Microsoft Edge',
      status: 'Coming soon',
      storeUrl: 'https://microsoftedge.microsoft.com/addons/detail/kuracode/0RDCKDW32D90',
      storeName: 'Edge Add-ons',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10c4.14 0 7.7-2.52 9.24-6.14-.38.09-.78.14-1.24.14-3.53 0-6.4-2.87-6.4-6.4 0-.8.15-1.56.42-2.27C13.34 7.12 12.69 7 12 7c-2.76 0-5 2.24-5 5 0 2.22 1.45 4.1 3.47 4.74.1.03.2.06.31.08C9.64 16.94 8.7 16.5 8 15.5c-.7-.99-1-2.2-1-3.5 0-3.31 2.69-6 6-6 .93 0 1.8.21 2.58.59C14.73 3.9 13.43 2 12 2z" fill="currentColor" />
        </svg>
      ),
    },
    {
      id: 'firefox',
      name: 'Mozilla Firefox',
      status: 'Coming soon',
      storeName: 'Firefox Add-ons',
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

        {/* Page Title & Concise Intro (Max 18 words) */}
        <section style={{ marginBottom: 40 }}>
          <h1 style={{
            fontSize: 28,
            fontWeight: 700,
            margin: '0 0 8px 0',
            letterSpacing: '-0.02em',
          }}>
            Download KuraCode
          </h1>
          <p style={{
            fontSize: 15,
            color: 'var(--text-secondary, #94a3b8)',
            margin: 0,
            maxWidth: 580,
          }}>
            The offline-first snippet manager and workspace for modern web development.
          </p>
        </section>

        {/* Main Element: Browser List (One row each) */}
        <section aria-label="Available browsers" style={{
          background: 'var(--bg-surface, #14171c)',
          border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
          borderRadius: 8,
          marginBottom: 20,
          overflow: 'hidden',
        }}>
          {browsers.map((b, idx) => (
            <div
              key={b.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderBottom: idx < browsers.length - 1 ? '1px solid var(--border-subtle, rgba(255,255,255,0.08))' : 'none',
                gap: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ color: 'var(--brand-primary, #00b96c)', display: 'flex' }}>
                  {b.icon}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{b.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary, #94a3b8)' }}>{b.storeName}</div>
                </div>
              </div>

              <div>
                {b.status === 'Available' && b.storeUrl ? (
                  <a
                    href={b.storeUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '6px 14px',
                      borderRadius: 6,
                      background: 'var(--brand-primary, #00b96c)',
                      color: '#ffffff',
                      textDecoration: 'none',
                      fontSize: 13,
                      fontWeight: 500,
                    }}
                  >
                    Install
                  </a>
                ) : (
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '4px 10px',
                      borderRadius: 4,
                      background: 'rgba(255, 255, 255, 0.08)',
                      color: 'var(--text-secondary, #94a3b8)',
                      fontSize: 12,
                      fontWeight: 500,
                    }}
                  >
                    Coming soon
                  </span>
                )}
              </div>
            </div>
          ))}
        </section>

        {/* Secondary Browsers Note */}
        <p style={{
          fontSize: 13,
          color: 'var(--text-secondary, #94a3b8)',
          margin: '0 0 32px 4px',
        }}>
          For Brave, Opera, Vivaldi, and Arc, use the Chrome version. Safari: Planned.
        </p>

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
            <span style={{ color: 'var(--text-secondary, #94a3b8)', marginRight: 6 }}>Release date</span>
            <span style={{ color: 'var(--text-primary, #f1f5f9)' }}>November 2026</span>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary, #94a3b8)', marginRight: 6 }}>Compatibility</span>
            <span>Chromium 114+, Firefox 115+</span>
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

        {/* Three Short Reassurance Facts */}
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

        {/* Manual Install for Testers (Collapsed by default) */}
        <section aria-label="Manual tester builds" style={{ marginBottom: 48 }}>
          <details style={{
            background: 'var(--bg-surface, #14171c)',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            borderRadius: 6,
            padding: '12px 16px',
            fontSize: 13,
          }}>
            <summary style={{
              fontWeight: 500,
              cursor: 'pointer',
              color: 'var(--text-secondary, #94a3b8)',
              outline: 'none',
            }}>
              Manual install for testers (v{WEB_APP_VERSION})
            </summary>

            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border-subtle, rgba(255,255,255,0.08))' }}>
              <p style={{ margin: '0 0 16px 0', fontSize: 12, color: 'var(--text-secondary, #94a3b8)' }}>
                For testing only. Sideloaded extensions do not update automatically.
              </p>

              {/* Package Downloads */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginBottom: 16 }}>
                <div style={{
                  padding: 12,
                  background: 'var(--bg-app, #0c0d10)',
                  border: '1px solid var(--border-default, rgba(255,255,255,0.14))',
                  borderRadius: 6,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Chrome / Brave</span>
                    <a
                      href={`/downloads/kuracode-chrome-${WEB_APP_VERSION}.zip`}
                      download
                      style={{ color: 'var(--brand-primary, #00b96c)', textDecoration: 'none', fontSize: 12, fontWeight: 500 }}
                    >
                      Download ZIP
                    </a>
                  </div>
                  <div style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--text-secondary, #94a3b8)', wordBreak: 'break-all' }}>
                    SHA256: 500b62a81fad8f8c5699be530a34fd1ee7d4e047808e11d1bc301f47fe8b2125
                  </div>
                  <button
                    onClick={() => copyChecksum('500b62a81fad8f8c5699be530a34fd1ee7d4e047808e11d1bc301f47fe8b2125', 'chrome')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary, #94a3b8)',
                      cursor: 'pointer',
                      fontSize: 11,
                      padding: 0,
                      marginTop: 4,
                      textDecoration: 'underline',
                    }}
                  >
                    {copiedSha === 'chrome' ? 'Copied' : 'Copy checksum'}
                  </button>
                </div>

                <div style={{
                  padding: 12,
                  background: 'var(--bg-app, #0c0d10)',
                  border: '1px solid var(--border-default, rgba(255,255,255,0.14))',
                  borderRadius: 6,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Microsoft Edge</span>
                    <a
                      href={`/downloads/kuracode-edge-${WEB_APP_VERSION}.zip`}
                      download
                      style={{ color: 'var(--brand-primary, #00b96c)', textDecoration: 'none', fontSize: 12, fontWeight: 500 }}
                    >
                      Download ZIP
                    </a>
                  </div>
                  <div style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--text-secondary, #94a3b8)', wordBreak: 'break-all' }}>
                    SHA256: 53774a15945a33da0e6b2c98419ead7ea747359bf3c4b6a5526c449eb81424ea
                  </div>
                  <button
                    onClick={() => copyChecksum('53774a15945a33da0e6b2c98419ead7ea747359bf3c4b6a5526c449eb81424ea', 'edge')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary, #94a3b8)',
                      cursor: 'pointer',
                      fontSize: 11,
                      padding: 0,
                      marginTop: 4,
                      textDecoration: 'underline',
                    }}
                  >
                    {copiedSha === 'edge' ? 'Copied' : 'Copy checksum'}
                  </button>
                </div>

                <div style={{
                  padding: 12,
                  background: 'var(--bg-app, #0c0d10)',
                  border: '1px solid var(--border-default, rgba(255,255,255,0.14))',
                  borderRadius: 6,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Firefox Developer / Nightly</span>
                    <a
                      href={`/downloads/kuracode-firefox-${WEB_APP_VERSION}.zip`}
                      download
                      style={{ color: 'var(--brand-primary, #00b96c)', textDecoration: 'none', fontSize: 12, fontWeight: 500 }}
                    >
                      Download ZIP
                    </a>
                  </div>
                  <div style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--text-secondary, #94a3b8)', wordBreak: 'break-all' }}>
                    SHA256: 485c277e1f6db6405000328b82515e778eb40ebd6099a21cd6b1fc0482e08bf2
                  </div>
                  <button
                    onClick={() => copyChecksum('485c277e1f6db6405000328b82515e778eb40ebd6099a21cd6b1fc0482e08bf2', 'firefox')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary, #94a3b8)',
                      cursor: 'pointer',
                      fontSize: 11,
                      padding: 0,
                      marginTop: 4,
                      textDecoration: 'underline',
                    }}
                  >
                    {copiedSha === 'firefox' ? 'Copied' : 'Copy checksum'}
                  </button>
                </div>
              </div>

              {/* Instructions */}
              <div style={{ fontSize: 12, color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.6 }}>
                <div><strong>Chromium steps:</strong> Unpack the archive &rarr; Navigate to <code>chrome://extensions</code> &rarr; Enable Developer mode &rarr; Click <em>Load unpacked</em> &rarr; Select the folder.</div>
                <div style={{ marginTop: 4 }}><strong>Firefox steps:</strong> Navigate to <code>about:debugging#/runtime/this-firefox</code> &rarr; Click <em>Load Temporary Add-on...</em> &rarr; Select the downloaded zip file.</div>
              </div>
            </div>
          </details>
        </section>

        {/* Footer (Strictly: Install guide, Privacy, Terms, Support) */}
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
