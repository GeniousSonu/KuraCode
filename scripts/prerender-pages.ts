#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAppUrls } from "../packages/config/src/index.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");
const distDir = path.join(root, "packages/web/dist");
const indexPath = path.join(distDir, "index.html");

const _urls = getAppUrls();
const rootPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = rootPkg.version;

if (!fs.existsSync(indexPath)) {
  console.error("Error: packages/web/dist/index.html not found. Run vite build first.");
  process.exit(1);
}

const baseHtml = fs.readFileSync(indexPath, "utf8");

function renderShell(title: string, badge: string, subtitle: string, bodyContent: string): string {
  return `
<div style="min-height: 100vh; background-color: var(--bg-app, #0c0d10); color: var(--text-primary, #f1f5f9); font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 32px 16px; line-height: 1.6;">
  <main style="max-width: 840px; margin: 0 auto;">
    <header style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 40px; border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); padding-bottom: 16px;">
      <div style="display: flex; align-items: center; gap: 12px;">
        <img src="/favicon.svg" alt="KuraCode Logo" width="26" height="26" style="display: block;" />
        <span style="font-weight: 600; font-size: 16px; letter-spacing: -0.01em;">KuraCode</span>
        <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; padding: 2px 8px; border-radius: 4px; background-color: rgba(0, 185, 108, 0.12); color: #00b96c; border: 1px solid rgba(0, 185, 108, 0.25);">${badge}</span>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        <a href="/" style="padding: 6px 14px; border-radius: 6px; border: 1px solid var(--border-default, rgba(255,255,255,0.14)); color: var(--text-secondary, #94a3b8); font-size: 13px; font-weight: 500; text-decoration: none;">Open Workspace</a>
        <a href="/download" style="padding: 6px 14px; border-radius: 6px; border: none; background-color: #00b96c; color: #04130a; font-size: 13px; font-weight: 600; text-decoration: none;">Get Extension</a>
      </div>
    </header>

    <section style="margin-bottom: 36px;">
      <h1 style="font-size: 28px; font-weight: 700; margin: 0 0 8px 0; letter-spacing: -0.02em;">${title}</h1>
      <p style="font-size: 15px; color: var(--text-secondary, #94a3b8); margin: 0; max-width: 680px;">${subtitle}</p>
    </section>

    <div style="margin-bottom: 64px;">${bodyContent}</div>

    <footer style="border-top: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); padding-top: 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; font-size: 12px; color: var(--text-secondary, #94a3b8);">
      <div>&copy; ${new Date().getFullYear()} KuraCode v${version}. All rights reserved.</div>
      <div style="display: flex; flex-wrap: wrap; gap: 14px;">
        <a href="/download" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Extension</a>
        <a href="/docs" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Docs</a>
        <a href="/about" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">About</a>
        <a href="/changelog" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Changelog</a>
        <a href="/privacy" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Privacy</a>
        <a href="/terms" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Terms</a>
        <a href="/support" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Support</a>
        <a href="/permissions" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Permissions</a>
        <a href="/security" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Security</a>
        <a href="/data" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Your Data</a>
        <a href="/demo" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Demo</a>
      </div>
    </footer>
  </main>
</div>`;
}

interface PageConfig {
  slug: string;
  title: string;
  badge: string;
  subtitle: string;
  description: string;
  body: string;
}

const pages: PageConfig[] = [
  {
    slug: "docs",
    title: "KuraCode Documentation",
    badge: "Guide",
    subtitle: "Complete guide to capturing, cleaning, and managing developer code snippets across your workflow.",
    description: "Learn how to use KuraCode to capture clean snippets from the web, organize by workspaces, and export formatted Markdown.",
    body: `
      <div style="display: flex; flex-direction: column; gap: 24px;">
        <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
          <h2 style="font-size: 18px; margin: 0 0 12px 0;">Core Architecture</h2>
          <p style="margin: 0; color: var(--text-secondary, #94a3b8); font-size: 14px;">KuraCode is designed as an offline-first developer workspace. All snippets, tags, and collections are stored locally on your device by default. Cloud synchronization with Supabase is strictly optional and secured with Row-Level Security.</p>
        </section>
        <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
          <h2 style="font-size: 18px; margin: 0 0 16px 0;">Snippet Capture Methods</h2>
          <ul style="margin: 0; padding-left: 20px; font-size: 14px; color: var(--text-secondary, #94a3b8); display: flex; flex-direction: column; gap: 10px;">
            <li><strong>Keyboard Shortcut:</strong> Highlight code on any webpage and press <kbd>Ctrl/Cmd + Shift + S</kbd>.</li>
            <li><strong>Context Menu:</strong> Right-click highlighted code and select "Save to KuraCode".</li>
            <li><strong>Hover Button:</strong> Click the floating "Save" action on code blocks.</li>
            <li><strong>Dashboard Quick Save:</strong> Paste code directly in the dashboard and press <kbd>Cmd + Enter</kbd>.</li>
          </ul>
        </section>
      </div>
    `,
  },
  {
    slug: "changelog",
    title: "KuraCode Changelog",
    badge: "Releases",
    subtitle: "Release history, architectural updates, and changelogs across all versions.",
    description: "Read about the latest features and bug fixes in KuraCode releases.",
    body: `
      <div style="display: flex; flex-direction: column; gap: 24px;">
        <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <h2 style="font-size: 18px; margin: 0;">v0.9.0 — Sync Protocol v2, Security Hardening & Web Editing</h2>
            <span style="font-size: 12px; color: #00b96c; font-weight: 600;">Latest</span>
          </div>
          <p style="font-size: 13px; color: var(--text-secondary, #94a3b8); margin: 0 0 12px 0;">December 14, 2026</p>
          <ul style="margin: 0; padding-left: 20px; font-size: 14px; color: var(--text-secondary, #94a3b8); display: flex; flex-direction: column; gap: 6px;">
            <li>Incremental Sync v2 protocol with last-writer-wins client timestamps, tombstone deletes, and metadata persistence.</li>
            <li>Background sync scheduling with MV3 alarms, automatic token refresh, and strict SQL tenant isolation.</li>
            <li>Automatic local-only protection for snippets containing credentials or API secrets.</li>
            <li>Web dashboard editing, pinning, workspace rename/restore, accessible dialogs, and WCAG AA contrast.</li>
          </ul>
        </section>
        <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <h2 style="font-size: 18px; margin: 0;">v0.8.0 — PostgreSQL Persistence & Sync Diagnostics</h2>
          </div>
          <p style="font-size: 13px; color: var(--text-secondary, #94a3b8); margin: 0 0 12px 0;">November 21, 2026</p>
          <ul style="margin: 0; padding-left: 20px; font-size: 14px; color: var(--text-secondary, #94a3b8); display: flex; flex-direction: column; gap: 6px;">
            <li>Durable Postgres sync storage, stateless signed device tokens, and Sync Health Diagnostics.</li>
          </ul>
        </section>
        <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <h2 style="font-size: 18px; margin: 0;">v0.3.4 — Visual Redesign, Unified Design System & Resilient Deployment</h2>
          </div>
          <p style="font-size: 13px; color: var(--text-secondary, #94a3b8); margin: 0 0 12px 0;">November 11, 2026</p>
          <ul style="margin: 0; padding-left: 20px; font-size: 14px; color: var(--text-secondary, #94a3b8); display: flex; flex-direction: column; gap: 6px;">
            <li>Unified dark theme palette across all dashboard elements.</li>
            <li>Quick Save snippet composer with language tagging and instant Cmd+Enter shortcut.</li>
            <li>Workspace deletion safeguards protecting Personal Space.</li>
            <li>Standalone Vercel API backend deployment with dynamic health and readiness verification.</li>
          </ul>
        </section>
      </div>
    `,
  },
  {
    slug: "privacy",
    title: "Privacy Policy",
    badge: "Privacy",
    subtitle: "KuraCode is built on a local-first foundation. Your snippets remain on your machine unless you choose to sync.",
    description: "Read KuraCode's strict privacy policy: local-first storage, zero background clipboard snooping, and zero third-party telemetry.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <h2 style="font-size: 16px; margin: 0 0 12px 0;">Local-First & Explicit Actions Only</h2>
        <p style="margin: 0 0 12px 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">All snippets, tags, and settings remain on your local device. We never listen to or log your clipboard in the background. Zero analytics or advertising scripts are loaded.</p>
        <p style="margin: 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">Questions? Contact <a href="mailto:talk2sahinur@gmail.com" style="color: #00b96c;">talk2sahinur@gmail.com</a>.</p>
      </section>
    `,
  },
  {
    slug: "terms",
    title: "Terms of Service",
    badge: "Legal",
    subtitle: "Usage conditions and software licensing under the MIT License.",
    description: "Terms of service for KuraCode developer workspace.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <h2 style="font-size: 16px; margin: 0 0 12px 0;">License & Ownership</h2>
        <p style="margin: 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">KuraCode is provided under the MIT License. You own 100% of your snippets and content. Software provided 'as is' without warranty.</p>
      </section>
    `,
  },
  {
    slug: "support",
    title: "KuraCode Support",
    badge: "Support",
    subtitle: "Help center, installation troubleshooting, and engineering contact.",
    description: "Get help with KuraCode extensions and workspace synchronization.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <h2 style="font-size: 16px; margin: 0 0 12px 0;">Contact Support</h2>
        <p style="margin: 0 0 16px 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">Encountered an issue or have a question? Email support directly at <a href="mailto:talk2sahinur@gmail.com" style="color: #00b96c;">talk2sahinur@gmail.com</a>.</p>
      </section>
    `,
  },
  {
    slug: "permissions",
    title: "Browser Permissions Justification",
    badge: "Security",
    subtitle: "Full audit of every permission requested by the KuraCode extension and its exact technical purpose.",
    description: "Detailed breakdown of storage, unlimitedStorage, contextMenus, activeTab, clipboardWrite, alarms, and content script host permissions.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <p style="margin: 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">KuraCode requests only minimal permissions: storage and unlimitedStorage (local snippets), contextMenus (right-click save), activeTab (capture on user gesture), clipboardWrite (copy on click; never reads clipboard in background), alarms (1-minute cloud sync when signed in), and host permissions (to show the inline Save button on code blocks).</p>
      </section>
    `,
  },
  {
    slug: "security",
    title: "Security Disclosures & Practices",
    badge: "Security",
    subtitle: "Our security architecture, automated secret audits, and vulnerability reporting.",
    description: "KuraCode security standards and responsible vulnerability reporting instructions.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <h2 style="font-size: 16px; margin: 0 0 12px 0;">Reporting Vulnerabilities</h2>
        <p style="margin: 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">To report a vulnerability responsibly, email <a href="mailto:talk2sahinur@gmail.com" style="color: #00b96c;">talk2sahinur@gmail.com</a>.</p>
      </section>
    `,
  },
  {
    slug: "data",
    title: "Your Data & Rights",
    badge: "Ownership",
    subtitle: "Full data portability, local control, and erasure mechanisms.",
    description: "Learn how to export snippets to Markdown and permanently erase data.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <h2 style="font-size: 16px; margin: 0 0 12px 0;">Full Portability</h2>
        <p style="margin: 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">Export any workspace to formatted Markdown at any time. Clean your local browser storage to delete all local snippets instantly.</p>
      </section>
    `,
  },
  {
    slug: "about",
    title: "About KuraCode",
    badge: "About",
    subtitle: "KuraCode is an offline-first code snippet manager and browser workspace for developers.",
    description: "Learn about KuraCode: local-first snippet capture, noise-cleaning engine, and provenance tracking for developers.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px; margin-bottom: 24px;">
        <h2 style="font-size: 16px; margin: 0 0 12px 0;">What is KuraCode?</h2>
        <p style="margin: 0 0 12px 0; font-size: 14px; color: var(--text-secondary, #94a3b8); line-height: 1.6;">KuraCode is an offline-first code snippet manager and developer workspace. It captures code from web pages with source URL, title, and heading context intact, stripping distracting line numbers and command prompts.</p>
        <p style="margin: 0; font-size: 14px; color: var(--text-secondary, #94a3b8); line-height: 1.6;">Designed for engineers, technical writers, and students, KuraCode operates in a local browser sandbox with zero background clipboard tracking.</p>
      </section>
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <h2 style="font-size: 16px; margin: 0 0 12px 0;">Core Specifications</h2>
        <ul style="margin: 0; padding-left: 20px; font-size: 14px; color: var(--text-secondary, #94a3b8); display: flex; flex-direction: column; gap: 8px;">
          <li><strong>Browser Support:</strong> Chromium 114+ (Chrome, Edge, Brave, Opera, Arc) and Firefox 115+.</li>
          <li><strong>Storage Architecture:</strong> 100% local by default; optional cloud sync via PostgreSQL/Supabase with Row-Level Security.</li>
          <li><strong>Privacy Guarantee:</strong> Zero analytics trackers, zero advertising scripts, and zero clipboard logging.</li>
          <li><strong>Contact:</strong> Direct engineering inquiries to <a href="mailto:talk2sahinur@gmail.com" style="color: #00b96c;">talk2sahinur@gmail.com</a>.</li>
        </ul>
      </section>
    `,
  },
  {
    slug: "demo",
    title: "Interactive Snippet Capture Playground",
    badge: "Playground",
    subtitle: "Select and test KuraCode's noise-cleaning engine across different languages, line gutters, and prompts.",
    description: "Interactive test page to evaluate KuraCode snippet cleaning and gutter stripping.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <p style="margin: 0 0 16px 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">Highlight any code block below and press <kbd>Ctrl/Cmd+Shift+S</kbd> to test gutter removal.</p>
        <pre style="background: #090b0e; padding: 14px; border-radius: 6px; border: 1px solid #21262d; font-family: monospace; color: #e6edf3; font-size: 13px;"><code>1  def fibonacci(n: int) -> int:
2      a, b = 0, 1
3      for _ in range(n):
4          a, b = b, a + b
5      return a</code></pre>
      </section>
    `,
  },
  {
    slug: "welcome",
    title: "Welcome to KuraCode",
    badge: "Getting Started",
    subtitle: "Your offline-first snippet manager and developer workspace is ready.",
    description: "Getting started guide for KuraCode extension users.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <h2 style="font-size: 16px; margin: 0 0 12px 0;">3 Steps to Get Started</h2>
        <p style="margin: 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">1. Pin the extension to your toolbar. 2. Capture a snippet on the demo page. 3. Manage your snippets in the workspace.</p>
      </section>
    `,
  },
  {
    slug: "update",
    title: `What's New in KuraCode v${version}`,
    badge: "Updated",
    subtitle: "Overview of recent performance optimizations and design updates.",
    description: `Release highlights for KuraCode v${version}.`,
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <p style="margin: 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">Featuring Sync Protocol v2, automatic background token refresh, strict credential-safety protection, and web workspace snippet editing &amp; pinning.</p>
      </section>
    `,
  },
  {
    slug: "review",
    title: "Store Reviewer Documentation",
    badge: "Review",
    subtitle: "Technical overview and testing guide for Chrome, Firefox, and Edge store reviewers.",
    description: "Store reviewer guidance for KuraCode extension submissions.",
    body: `
      <section style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 24px;">
        <p style="margin: 0; font-size: 14px; color: var(--text-secondary, #94a3b8);">KuraCode functions completely offline without an account. Test via unpacked extension on /demo with Ctrl/Cmd+Shift+S.</p>
      </section>
    `,
  },
];

// Pre-render standard /download page first
import "./prerender-download.ts";

// Pre-render all other informational content pages
for (const p of pages) {
  const isExcluded = ["welcome", "update", "review"].includes(p.slug);
  const canonicalUrl = `https://app.genioussonu.me/${p.slug}`;
  
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "KuraCode",
        "applicationCategory": "DeveloperApplication",
        "operatingSystem": "Chromium 114+, Firefox 115+",
        "softwareVersion": version,
        "description": "Offline-first code snippet manager and browser workspace for developers.",
        "url": "https://app.genioussonu.me",
        "offers": {
          "@type": "Offer",
          "price": "0",
          "priceCurrency": "USD",
        },
        "publisher": {
          "@type": "Organization",
          "name": "KuraCode",
          "url": "https://app.genioussonu.me",
          "contactPoint": {
            "@type": "ContactPoint",
            "email": "talk2sahinur@gmail.com",
            "contactType": "technical support",
          },
        },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          {
            "@type": "ListItem",
            "position": 1,
            "name": "Home",
            "item": "https://app.genioussonu.me/",
          },
          {
            "@type": "ListItem",
            "position": 2,
            "name": p.title,
            "item": canonicalUrl,
          },
        ],
      },
    ],
  };

  const seoHeadTags = isExcluded
    ? `    <meta name="robots" content="noindex, nofollow" />\n  </head>`
    : `    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${canonicalUrl}" />
    <script type="application/ld+json">
${JSON.stringify(structuredData, null, 2)}
    </script>
  </head>`;

  let pageHtml = baseHtml
    .replace(/<title>.*?<\/title>/, `<title>${p.title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content=".*?"\s*\/>/,
      `<meta name="description" content="${p.description}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content=".*?"\s*\/>/,
      `<meta property="og:title" content="${p.title}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content=".*?"\s*\/>/,
      `<meta property="og:description" content="${p.description}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content=".*?"\s*\/>/,
      `<meta name="twitter:title" content="${p.title}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content=".*?"\s*\/>/,
      `<meta name="twitter:description" content="${p.description}" />`
    );

  pageHtml = pageHtml.replace("</head>", seoHeadTags);

  const bodyContent = renderShell(p.title, p.badge, p.subtitle, p.body);
  const finalHtml = pageHtml.replace('<div id="root"></div>', `<div id="root">${bodyContent}</div>`);

  const pageDir = path.join(distDir, p.slug);
  fs.mkdirSync(pageDir, { recursive: true });
  fs.writeFileSync(path.join(pageDir, "index.html"), finalHtml, "utf8");
  fs.writeFileSync(path.join(distDir, `${p.slug}.html`), finalHtml, "utf8");
}

console.info(`✔ Successfully pre-rendered ${pages.length + 1} static routes into packages/web/dist/`);
