import React, { useState } from 'react';
import { WEB_APP_VERSION } from './version';

interface DownloadPageProps {
  onNavigateHome: () => void;
}

export const DownloadPage: React.FC<DownloadPageProps> = ({ onNavigateHome }) => {
  const [copiedStep, setCopiedStep] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedStep(id);
    setTimeout(() => setCopiedStep(null), 2000);
  };

  const releaseBase = `https://github.com/GeniousSonu/KuraCode/releases/download/v${WEB_APP_VERSION}`;

  return (
    <div style={{ minHeight: '100vh', background: '#0a0d12', color: '#f0f4f8', padding: '24px 16px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        {/* Navigation Bar */}
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 40, borderBottom: '1px solid #1e2633', paddingBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: 'linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 18,
              color: '#ffffff'
            }}>
              K
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>KuraCode</h1>
                <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 999, background: '#1e293b', color: '#93c5fd', border: '1px solid #3b82f633' }}>
                  v{WEB_APP_VERSION}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>Downloads & Extension Distribution</p>
            </div>
          </div>

          <button
            onClick={onNavigateHome}
            style={{
              padding: '8px 16px',
              borderRadius: 6,
              background: '#1e2633',
              border: '1px solid #334155',
              color: '#e2e8f0',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              transition: 'background 0.2s',
            }}
          >
            ← Back to Workspace
          </button>
        </header>

        {/* Hero Section */}
        <div style={{ textAlign: 'center', marginBottom: 48 }}>
          <h2 style={{ fontSize: 32, fontWeight: 800, margin: '0 0 12px 0', letterSpacing: '-0.03em', background: 'linear-gradient(180deg, #ffffff 0%, #94a3b8 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Get the KuraCode Browser Extension
          </h2>
          <p style={{ maxWidth: 640, margin: '0 auto', fontSize: 15, color: '#94a3b8', lineHeight: 1.6 }}>
            Capture snippets from GitHub, StackOverflow, and the web with one click. Sync securely across your devices with row-level security and offline-first storage.
          </p>
        </div>

        {/* Section 1: Official Stores (Honest status: Coming Soon) */}
        <section style={{ marginBottom: 48 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>Official Web Stores</span>
            <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 4, background: '#334155', color: '#cbd5e1', fontWeight: 500 }}>
              Store Reviews in Progress
            </span>
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            {/* Chrome Store Card */}
            <div style={{ background: '#121720', border: '1px solid #1e2633', borderRadius: 12, padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ fontSize: 24 }}>🌐</div>
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#f59e0b', background: '#78350f33', padding: '3px 8px', borderRadius: 4, border: '1px solid #f59e0b44' }}>
                    Coming Soon
                  </span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: 16, fontWeight: 600 }}>Chrome Web Store</h4>
                <p style={{ margin: 0, fontSize: 13, color: '#94a3b8', lineHeight: 1.5 }}>
                  Google Chrome, Brave, Arc, Opera, and Vivaldi. Manifest V3 compliant with zero analytics in background worker.
                </p>
              </div>
              <div style={{ marginTop: 20 }}>
                <button
                  disabled
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 6,
                    background: '#1a2230',
                    color: '#64748b',
                    border: '1px solid #2a3547',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'not-allowed',
                  }}
                >
                  Chrome Store Link (In Review)
                </button>
              </div>
            </div>

            {/* Microsoft Edge Card */}
            <div style={{ background: '#121720', border: '1px solid #1e2633', borderRadius: 12, padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ fontSize: 24 }}>🌊</div>
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#f59e0b', background: '#78350f33', padding: '3px 8px', borderRadius: 4, border: '1px solid #f59e0b44' }}>
                    Coming Soon
                  </span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: 16, fontWeight: 600 }}>Microsoft Edge Add-ons</h4>
                <p style={{ margin: 0, fontSize: 13, color: '#94a3b8', lineHeight: 1.5 }}>
                  Microsoft Edge Partner Center submission. Optimized for Edge vertical tabs and collections.
                </p>
              </div>
              <div style={{ marginTop: 20 }}>
                <button
                  disabled
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 6,
                    background: '#1a2230',
                    color: '#64748b',
                    border: '1px solid #2a3547',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'not-allowed',
                  }}
                >
                  Edge Add-ons Link (In Review)
                </button>
              </div>
            </div>

            {/* Firefox AMO Card */}
            <div style={{ background: '#121720', border: '1px solid #1e2633', borderRadius: 12, padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ fontSize: 24 }}>🦊</div>
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#f59e0b', background: '#78350f33', padding: '3px 8px', borderRadius: 4, border: '1px solid #f59e0b44' }}>
                    Coming Soon
                  </span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: 16, fontWeight: 600 }}>Firefox Add-ons (AMO)</h4>
                <p style={{ margin: 0, fontSize: 13, color: '#94a3b8', lineHeight: 1.5 }}>
                  Mozilla Add-ons listing with background script compatibility and privacy-first manifest configuration.
                </p>
              </div>
              <div style={{ marginTop: 20 }}>
                <button
                  disabled
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 6,
                    background: '#1a2230',
                    color: '#64748b',
                    border: '1px solid #2a3547',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'not-allowed',
                  }}
                >
                  Firefox AMO Link (In Review)
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: For Testers / Manual Install */}
        <section style={{ marginBottom: 48, background: '#0e131b', border: '1px solid #1e2633', borderRadius: 12, padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: '#38bdf8' }}>
                For Testers & Developers: Manual Install (v{WEB_APP_VERSION})
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: 13, color: '#94a3b8' }}>
                Pre-packaged verified release builds ready for sideloading in developer mode.
              </p>
            </div>
            <a
              href={`https://github.com/GeniousSonu/KuraCode/releases/tag/v${WEB_APP_VERSION}`}
              target="_blank"
              rel="noreferrer"
              style={{
                fontSize: 12,
                color: '#60a5fa',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '6px 12px',
                borderRadius: 4,
                background: '#1e293b'
              }}
            >
              View GitHub Release ↗
            </a>
          </div>

          {/* Download Buttons */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 28 }}>
            <a
              href={`${releaseBase}/kuracode-chrome-v${WEB_APP_VERSION}.zip`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '14px 18px',
                borderRadius: 8,
                background: '#1e293b',
                border: '1px solid #334155',
                color: '#f8fafc',
                textDecoration: 'none',
                transition: 'border-color 0.2s',
              }}
            >
              <div style={{ fontSize: 24 }}>📦</div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>kuracode-chrome-v{WEB_APP_VERSION}.zip</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>For Chrome, Edge, Brave, Arc (MV3)</div>
              </div>
            </a>

            <a
              href={`${releaseBase}/kuracode-firefox-v${WEB_APP_VERSION}.zip`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '14px 18px',
                borderRadius: 8,
                background: '#1e293b',
                border: '1px solid #334155',
                color: '#f8fafc',
                textDecoration: 'none',
                transition: 'border-color 0.2s',
              }}
            >
              <div style={{ fontSize: 24 }}>🦊</div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>kuracode-firefox-v{WEB_APP_VERSION}.zip</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>For Firefox (AMO / Developer Edition)</div>
              </div>
            </a>
          </div>

          {/* Sideload Instructions Tabs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
            {/* Chromium Steps */}
            <div style={{ background: '#121720', borderRadius: 8, padding: 18, border: '1px solid #1e2633' }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: 14, fontWeight: 600, color: '#93c5fd' }}>
                How to Install in Chrome / Edge / Brave:
              </h4>
              <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, color: '#cbd5e1', lineHeight: 1.7 }}>
                <li>Download and extract <code>kuracode-chrome-v{WEB_APP_VERSION}.zip</code>.</li>
                <li>
                  Navigate to{' '}
                  <code
                    style={{ cursor: 'pointer', background: '#1e293b', padding: '2px 6px', borderRadius: 4 }}
                    onClick={() => copyToClipboard('chrome://extensions', 'chrome-url')}
                  >
                    chrome://extensions
                  </code>{' '}
                  {copiedStep === 'chrome-url' && <span style={{ color: '#4ade80', fontSize: 11 }}>Copied!</span>}
                </li>
                <li>Toggle <strong>Developer mode</strong> in the top-right corner.</li>
                <li>Click <strong>Load unpacked</strong> button in the top-left.</li>
                <li>Select the extracted folder containing <code>manifest.json</code>.</li>
              </ol>
            </div>

            {/* Firefox Steps */}
            <div style={{ background: '#121720', borderRadius: 8, padding: 18, border: '1px solid #1e2633' }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: 14, fontWeight: 600, color: '#f472b6' }}>
                How to Install in Firefox:
              </h4>
              <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, color: '#cbd5e1', lineHeight: 1.7 }}>
                <li>Download <code>kuracode-firefox-v{WEB_APP_VERSION}.zip</code>.</li>
                <li>
                  Navigate to{' '}
                  <code
                    style={{ cursor: 'pointer', background: '#1e293b', padding: '2px 6px', borderRadius: 4 }}
                    onClick={() => copyToClipboard('about:debugging#/runtime/this-firefox', 'ff-url')}
                  >
                    about:debugging#/runtime/this-firefox
                  </code>{' '}
                  {copiedStep === 'ff-url' && <span style={{ color: '#4ade80', fontSize: 11 }}>Copied!</span>}
                </li>
                <li>Click <strong>Load Temporary Add-on...</strong></li>
                <li>Select the downloaded zip file or the unzipped <code>manifest.json</code>.</li>
              </ol>
            </div>
          </div>
        </section>

        {/* Section 3: Plugins Marketplace (Planned v0.3.0) */}
        <section style={{ background: '#0e131b', border: '1px dashed #334155', borderRadius: 12, padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <span style={{ fontSize: 20 }}>🧩</span>
            <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>
              Plugins & Integrations Marketplace
            </h3>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#a78bfa', background: '#581c8733', padding: '3px 8px', borderRadius: 4, border: '1px solid #8b5cf644' }}>
              Planned for v0.3.0
            </span>
          </div>
          <p style={{ margin: '0 0 16px 0', fontSize: 14, color: '#94a3b8', lineHeight: 1.6 }}>
            The upcoming KuraCode Plugin SDK will allow developers to publish and install community extensions:
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div style={{ padding: 14, background: '#121720', borderRadius: 8, border: '1px solid #1e2633' }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: '#e2e8f0', marginBottom: 4 }}>VS Code / Cursor Sync</div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>Direct snippet bi-directional sync to your local editor snippets file.</div>
            </div>
            <div style={{ padding: 14, background: '#121720', borderRadius: 8, border: '1px solid #1e2633' }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: '#e2e8f0', marginBottom: 4 }}>Custom Syntax Parsers</div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>Community tree-sitter parsers for emerging and domain-specific languages.</div>
            </div>
            <div style={{ padding: 14, background: '#121720', borderRadius: 8, border: '1px solid #1e2633' }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: '#e2e8f0', marginBottom: 4 }}>Team Snippet Repos</div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>Publish private or public snippet packs to company workspaces.</div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer style={{ marginTop: 48, textAlign: 'center', borderTop: '1px solid #1e2633', paddingTop: 24, fontSize: 12, color: '#64748b' }}>
          <div>KuraCode is open source. Never leaks telemetry or code from your browser.</div>
          <div style={{ marginTop: 4 }}>
            <a href="https://github.com/GeniousSonu/KuraCode" target="_blank" rel="noreferrer" style={{ color: '#94a3b8', textDecoration: 'none' }}>
              GitHub Repository
            </a>
            {' · '}
            <a href="https://status.genioussonu.me" target="_blank" rel="noreferrer" style={{ color: '#94a3b8', textDecoration: 'none' }}>
              System Status
            </a>
            {' · '}
            <a href="https://www.genioussonu.me/extensions/kuracode" target="_blank" rel="noreferrer" style={{ color: '#94a3b8', textDecoration: 'none' }}>
              Official Site
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
};

