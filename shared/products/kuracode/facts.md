# KuraCode Product Facts (shared/products/kuracode/facts.md)

**Product:** KuraCode  
**Current Shipped Version:** 0.3.4  
**Product Category:** Developer Snippet Workspace & Browser Extension  
**License:** MIT (Free for personal and commercial development)  
**Primary Surfaces:**
1. Browser Extension: Google Chrome (MV3), Microsoft Edge (MV3), Mozilla Firefox (MV3)
2. Functional Web Application: `https://app.genioussonu.me`
3. API Gateway: `https://api.genioussonu.me` (with fallback to `app.genioussonu.me`)

---

## 1. Verified Architecture & Storage Facts

1. **Local-First & Offline Storage:**
   - In the browser extension, all snippets, preferences, and workspace state are stored locally in `chrome.storage.local`.
   - In the web application, all snippets and workspaces are stored locally in `window.localStorage` (`kuracode_snippets`, `kuracode_workspaces`).
   - The application is 100% functional without an internet connection and without signing in.

2. **Capture Pipeline & Cleaning Engine:**
   - **Keyboard Shortcut:** `Ctrl+Shift+S` (Windows/Linux) or `Cmd+Shift+S` (macOS).
   - **Context Menu:** Right-click selected code -> "Save to KuraCode".
   - **Inline Floating Action:** Hover over `<pre><code>` blocks on supported developer sites.
   - **Web Quick Save Composer:** Direct entry via dashboard with syntax tag selection and `⌘+Enter` submission.
   - **Heuristic Noise Stripper:** Automatically strips line numbers (e.g. `1 `, `01 `), editor gutters, shell command prompts (`$ `, `# `), and copy button text.
   - **Syntax Identification:** Auto-detects 15+ programming languages including TypeScript, JavaScript, Python, Rust, Go, SQL, Bash, HTML, CSS, JSON, and Markdown.

3. **Workspace Organization Model:**
   - **Terminology:** Strictly "Workspace".
   - **Personal Space:** The immutable default workspace created for every user. Personal Space cannot be deleted (`isPersonal: true` guard) to ensure zero data loss.
   - **Project Workspaces:** Additional workspaces can be created for teams, clients, or specific repositories.
   - **Deletion Safeguards:** Deleting a non-personal workspace requires typing the exact workspace name into a confirmation modal and triggers a soft-delete grace period.
   - **Export:** Any workspace can be exported to a single Markdown file containing all code blocks, metadata, tags, and citations.

4. **Authentication & Optional Cloud Sync:**
   - **Grant Type:** RFC 8628 OAuth 2.0 Device Authorization Grant.
   - **Device Approval:** Initiated from extension -> user confirms 8-character user code at `https://app.genioussonu.me/device`.
   - **Database:** Supabase PostgreSQL with strict Row-Level Security (RLS) guaranteeing tenant isolation.
   - **Dual-Host Resilience:** Extension targets `https://api.genioussonu.me` as primary backend with automatic fallback to `https://app.genioussonu.me`.

5. **Privacy & Security Guarantees:**
   - **Zero Background Clipboard Snooping:** No background listeners or automatic reading of the clipboard. `clipboardRead` is only used when the user explicitly triggers paste.
   - **Zero Tracking:** No Google Analytics, no Facebook Pixel, no Mixpanel, no Hotjar, and no third-party telemetry.
   - **Secret Protection:** Client bundles are strictly audited before release (`scripts/verify-client-secrets.ts`) to ensure zero private keys or server tokens are shipped.

6. **Browser Permissions & Justifications:**
   - `storage`: Required to save snippets, settings, and workspace data in local browser storage.
   - `contextMenus`: Required to add "Save to KuraCode" to the browser right-click menu.
   - `activeTab`: Required to inspect the active code block, capture source page URL, title, and nearest heading context upon user gesture.
   - `clipboardRead`: Required to allow explicit paste into the capture window.
   - `host_permissions` (`https://api.genioussonu.me/*`, `https://app.genioussonu.me/*`): Required for RFC 8628 device-code token exchange and workspace cloud sync.

