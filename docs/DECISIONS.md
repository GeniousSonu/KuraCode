# KuraCode Architecture & Technical Decisions (DECISIONS.md)

*Documented Date: November 2026*

---

## 1. Storage Architecture & Service Inventory

### Decision: PostgreSQL (Supabase) as Single Source of Truth
- **Role:** Primary storage for snippets, workspaces, workspace members, device sessions, and audit logs.
- **Security:** Strict Row-Level Security (RLS) policies applied to 100% of tables in the `public` schema. Cross-workspace and cross-user queries return empty sets even with guessed IDs.
- **Data Held:** User IDs, workspace metadata, encrypted/plain code snippets, tags, language metadata.
- **Retention:** Permanent until deleted by user or workspace owner. Soft-delete and trash recovery supported.
- **Quotas:** 500 MB free tier database storage, 5 GB egress/month.

### Decision: Upstash Redis for Ephemeral Coordination Only
- **Role:** Atomic rate-limiting counters (fixed/sliding window) and 15-minute TTL quick-share code lookups.
- **Invariant:** **NEVER** store snippet content, user PII, or access tokens in Redis.
- **Fallback:** When Redis credentials are unconfigured or rate limit is reached, system falls back gracefully to in-memory sliding window counters or PostgreSQL counter tables.
- **Quotas:** 10,000 commands/day free tier.

### Decision: Vercel Blob & Box Storage Kept Unused
- **Rationale:** KuraCode is an offline-first code snippet manager dealing with structured text, Markdown, and syntax metadata. No heavy binary assets, audio, video, or user file uploads exist in v0.2.0.
- **Action:** Blob and Box storage remain unprovisioned and unwired. This avoids unnecessary storage costs, minimizes external data processors, and eliminates potential data leak vectors.
- **Future Expansion Rule:** If file attachments or large avatar images are introduced, they must use private bucket access, signed URLs with < 15-minute expiration, max 2MB size limit, and explicit inclusion in the privacy policy processor list.

---

## 2. Web App Deployment & Monorepo Structure

### Decision: Standalone Vercel Project (No Experimental Services)
- **Project:** `kuracode-web` (`prj_Y2R2JCtWuXW716zyFMI04SXGCHkq`) in team `kuracodeofficial-3716`.
- **Root Directory:** `packages/web`.
- **Framework:** `vite`.
- **Outside Source Files:** Enabled to allow resolving root `pnpm-lock.yaml` and `@kuracode/config`.
- **Backend API (`packages/api`):** Separated from Vercel web deployment. Persistent Node server features (mock OIDC, in-memory mail catcher, ALTCHA proof-of-work verification) run in dedicated container/worker environments (Railway/Render or Cloudflare Workers) to preserve state without serverless execution timeout limitations.

---

## 3. OAuth & Identity Architecture

### Decision: Google Cloud Console OAuth 2.0 Web Client
- **Client Configuration:** Google Cloud Console OAuth 2.0 Web Client Credentials.
- **Scopes:** `openid`, `email`, `profile` strictly.
- **Redirect URIs** (as of November 2026; today's are in [setup/02-google-cloud.md](setup/02-google-cloud.md)):
  - Supabase Auth Bridge: `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback`
  - Web App Custom Domain: `https://app.genioussonu.me/auth/callback`
  - Web App Vercel Production: `https://kuracode-web.vercel.app/auth/callback`
  - Chrome Extension (MV3): `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/`
  - Firefox Add-on: `https://kuracodesahinurislam.extensions.allizom.org/`
  - Local Development: `http://localhost:5173/auth/callback`
- **Security:** Google Client Secret is stored exclusively in Supabase backend and `.env.local`; it is **NEVER** exposed to client bundles or git.

---

## 4. Multi-Cloud & Offline-First Invariant

### Decision: Zero-Account Offline Mode
- The web app and browser extensions remain 100% functional without internet connectivity or external credentials.
- Snippets persist in browser `IndexedDB` / `chrome.storage.local`.
- When external cloud services (Supabase, Google, Redis) are configured, cloud sync and real-time features activate transparently without requiring app restarts or code changes.

---

## 6. Google Sign-In Architecture: PKCE Redirect vs Google Identity Services (GIS)

### Decision: Retain Native PKCE OAuth Redirect; Reject GIS Script Injection
- **Evaluation:** We evaluated the Google Identity Services (GIS) client library (`signInWithIdToken` with One Tap / Google Button).
- **Comparison:**
  - *GIS (`signInWithIdToken`):* Requires injecting external remote script `https://accounts.google.com/gsi/client` into the DOM. This violates the project's strict zero-remote-executable-code policy, breaks offline operation, and fails browser extension Content Security Policies (Chrome Web Store and Mozilla AMO strictly forbid remote scripts in MV3).
  - *Native PKCE Redirect (`signInWithOAuth`):* Uses native browser HTTP redirects with standard OAuth 2.0 PKCE flow. Involves zero external runtime JavaScript, preserves strict local-first CSP, and operates identically in both web and browser extension contexts.
- **Outcome:** Retain standard Supabase PKCE OAuth redirect. Brand recognition is solved via Google Cloud Console brand verification and optional Supabase custom domain (`auth.genioussonu.me`), without compromising extension store policy compliance or CSP security.

---

## 7. Public Repository & Source Mentions Cleanliness

### Decision: Zero Public Source Code or Repository Exposure
- **Policy:** KuraCode public web pages (`/download`, `/`, footers, manifests, and extension UI) must contain zero links to `github.com/GeniousSonu/KuraCode`, zero "open source" claims, and zero source map files in public releases.
- **Support Path:** Issue tracking links are replaced with in-app problem reporting and official documentation support links (`https://www.genioussonu.me/extensions/kuracode#support`).
- **Honesty Note:** Removing public repository links is a brand hygiene and distribution choice, not an access control or security boundary. Real security relies on Row-Level Security (RLS) on 100% of database tables, strict environment token separation, zero server secrets in client bundles, and distributed rate limiting. Extension JavaScript remains inspectable by end-users after installation.

### Decision: Unified `app.genioussonu.me` Routing Map

*Replaced on 2026-12-24: [agent/DECISIONS.md](agent/DECISIONS.md) #36.*

Reconciles the owner's domain plan for extensions and plugin download marketplace without fragmenting hostnames or breaking existing OAuth redirect URIs:
- `genioussonu.me` / `www.genioussonu.me`: Unchanged. Root marketing and `/extensions/kuracode` project landing page.
- `app.genioussonu.me`: Unified KuraCode Web App & Distribution Hub (Vercel Project `kuracode-web`):
  - `/` and `/library`: Web App dashboard, snippet manager, multi-workspace isolation.
  - `/download`: Extension downloads, official store status badges (Chrome, Edge, Firefox), manual test zips (`kuracode-chrome-v0.2.0.zip`, `kuracode-firefox-v0.2.0.zip`), sideload guides, and upcoming plugins marketplace preview.
  - `/auth/callback`: Dedicated OAuth callback endpoint.
  - `/share/:code`: Anonymous snippet claim and view.
- `status.genioussonu.me`: Status page (CNAME to `stats.uptimerobot.com`).

### Decision: GitHub OAuth App over GitHub App
- Standardized on GitHub OAuth App for user authentication and snippet export (`read:user`, `user:email`, `gist`).
- Avoids the operational overhead of installing GitHub Apps across personal organizations for simple login.
- **Account-Takeover Defense:** Identity linking between Google, GitHub, and email requires verified email confirmation. Unverified third-party emails are never automatically linked to existing accounts.

### Decision: ALTCHA Replaces Cloudflare Turnstile
- Removed all Cloudflare Turnstile keys and dependencies.
- Standardized on self-hosted ALTCHA proof-of-work (`altcha-lib/v1`).
- Eliminates external vendor outages and provides zero-cookie, GDPR-compliant bot protection with Upstash Redis replay caching.

---

### Decision: Single Consolidated Domain Topology on `app.genioussonu.me`

*Replaced on 2026-12-24: [agent/DECISIONS.md](agent/DECISIONS.md) #36.*

- **Date**: 2026-11-08
- **Context**: The owner explicitly consolidated all services onto `app.genioussonu.me` to avoid multi-domain sprawl, operational friction, and DNS confusion ("only app.genioussonu.me is enough. now kuracode one no need, make everything on app one").
- **Decision**:
  1. `app.genioussonu.me` serves both the unified functional KuraCode web app (`/`, `/library`, `/login`, `/auth/*`, `/join/*`, `/s/*`, `/settings`, PWA) AND the distribution & download experience (`/download`), plus release metadata (`/release.json`).
  2. `kuracode.genioussonu.me` is removed from active routing defaults and consolidated onto `app.genioussonu.me`.
  3. All hosts remain strictly config-driven via `APP_BASE_URL` and `HUB_BASE_URL` in `@kuracode/config` (both defaulting to `https://app.genioussonu.me`).
  4. Public routes (`/` and `/download`) are indexed via updated `sitemap.xml` and `robots.txt` on `app.genioussonu.me`.
  5. Distribution artifacts (`kuracode-chrome-0.2.0.zip`, `kuracode-firefox-0.2.0.zip`) and `SHA256SUMS.txt` are hosted deterministically on `app.genioussonu.me/downloads/`.
  6. Supabase URL configuration, Google OAuth credentials, and redirect URIs designate `https://app.genioussonu.me` as primary.

---

### Decision: Unified Snippet Model (TASK MODEL-001)

- **Date**: 2026-11-09
- **Context**: KuraCode has ONE content type: Snippets, saved on purpose and kept until the user deletes them. Automatic clipboard history is removed across extension, web app, backend, and planned desktop app.
- **Reasons**:
  1. *Privacy:* No background clipboard watching, polling, or accidental capturing of credentials or private text.
  2. *Simpler Store Disclosures:* Clean, unequivocal privacy statements for Chrome Web Store, Microsoft Edge Add-ons, and Mozilla AMO.
  3. *Honest Plan Limits:* Limits mean what they say (Free: 500 synced snippets / 2 devices; Pro: 50,000 synced snippets / 4 devices). Limits never delete or lock data; excess items stay local-only.
  4. *Zero Wayland Capture Issues:* Eliminates Linux Wayland compositor background-clipboard restrictions.
  5. *Clear User Mental Model:* One concept for developers — code you saved deliberately.
- **Architectural Rules**:
  1. *Explicit Saves Only:* Saved via selection, code_block inline button, explicit '+ Save clipboard' button (reading clipboard only on user gesture), or the 'Paste to save' box.
  2. *Smart Views:* "Unsorted" is a dynamic computed view of snippets with no group or tags.
  3. *Duplicate Handling:* Normalizes line endings and whitespace for comparison only (stored code stays exact), hashes within active workspace, and prompts user ("Already saved" with Open / Save anyway / Cancel).
  4. *Trash Retention:* Deleting moves to Trash with 8s undo. Configurable auto-purge (7, 30 default, 90 days) applies strictly to items already in Trash.
  5. *Safe Migration:* Legacy clipboard items convert to snippets (`origin: paste`) in Unsorted. Flagged secrets stay local-only with warning badges.

---

### Decision: Office PC Sync (SYNC-OFFICE-001) & Zero-Border Navigation Tab Styling

- **Date**: 2026-11-09T07:18:00Z
- **Context**: Synchronizing Ubuntu Office PC with 24 weekend commits from Home PC (`08d700f`..`ee74144`).
- **Decisions**:
  1. *Clean Fast-Forward*: KuraCode pulled cleanly via `git pull --ff-only origin main` without merge conflicts.
  2. *Portfolio Symlink Reconciliation*: In `Portfolio`, local `GEMINI.md` symlink was replaced with upstream tracked file and `.private/bootstrap.sh` re-executed.
  3. *Zero-Border Top Navigation Tabs*: Replaced `.kura-nav-tab` bottom border with inset box-shadow indicator (`box-shadow: inset 0 -2px 0 var(--brand-primary)` on `.active`, `border: none` on inactive tabs) to preserve the strict $\le 3$ visible border budget (measured: 2 visible borders).
  4. *Web App Verification Build*: Added `pnpm --filter @kuracode/web build` and `pnpm build:edge` to `scripts/verify.sh` before running Playwright e2e tests so `/download` and `dist` artifacts are compiled and available for host-split verification.
- **Verification**: `pnpm verify` passed with 32/32 Playwright tests, 164 unit tests, and 0 lint/type errors.

---

### Decision: RFC 8628 Device-Code Flow for Extension Authentication (D-017)

- **Date**: 2026-11-09T07:45:00Z
- **Context**: Standard redirect-based auth (`launchWebAuthFlow`) breaks across Chrome Web Store IDs, Edge Add-ons IDs, Firefox Gecko IDs, and local unpacked extension development builds.
- **Decision**:
  1. Implemented browser-independent RFC 8628 Device Authorization Grant with S256 PKCE verifier binding.
  2. The extension requests a short-lived user code and device session ID from the additive API endpoints (`POST /api/auth/device/code`, `POST /api/auth/device/approve`, `POST /api/auth/device/token`).
  3. The extension opens `https://app.genioussonu.me/device?code=XXXX-XXXX` in a new tab.
  4. The web application verifies the user's Supabase session (Google/GitHub) and displays client name and confirmation code for phishing protection.
  5. The extension polls with the PKCE code verifier and receives session tokens upon user approval.
  6. **Zero Permission Invariant**: Manifest permissions remain completely unchanged (no `"identity"` permission needed). Works identically on Edge, Chrome, Firefox, and unpacked builds.

---

### Decision: Fail-Closed Auth & Zero-Mock Policy in Production Builds (D-018)

- **Date**: 2026-11-09T07:45:00Z
- **Context**: Incident INCIDENT-AUTH-001 revealed placeholder toast `"Signed in as dev@kuracode.app • Free Tier"` and mock workspace members in shipped extensions.
- **Decision**:
  1. Completely eradicated `dev@kuracode.app` and `sarah@kuracode.app` from code, defaults, and shipped outputs.
  2. Default state is strictly signed-out ("Not connected (Local-only mode)").
  3. Storage migrations automatically purge any stale mock profile or workspace members on startup without modifying user snippets.
  4. Negative build guards in `scripts/verify-shipped-clean.ts` and `scripts/verify-release-contents.ts` audit build directories and final release archives, failing immediately if mock emails, mock markers, or hardcoded localhost URLs are detected.

---

### Decision: Config-Driven CORS Validation & Fallback API Base URL (D-019)

- **Date**: 2026-11-09T09:30:00Z
- **Context**: Task FIX-NETFAIL-001 addressed `"NetworkError when attempting to fetch resource."` on Google sign-in. Root causes were unresolvable `api.genioussonu.me` DNS record, API server CORS rejecting Firefox extension origins `moz-extension://<uuid>`, and unhandled fetch rejections.
- **Decision**:
  1. *API Base URL Fallback*: Until a separate API worker/service is deployed at `api.genioussonu.me`, `getAppUrls().apiBaseUrl` defaults to `appBase` (`https://app.genioussonu.me`), which already hosts the `/device` approval route and Supabase Auth client.
  2. *Standardized CORS Origin Validator*: `isAllowedCorsOrigin(origin)` in `@kuracode/config` centralizes origin validation across Chrome (`chrome-extension://[a-p]{32}`), Firefox (`moz-extension://<uuid>`), Edge (`chrome-extension://`), local development (`localhost`, `127.0.0.1`), and production web domains (`*.genioussonu.me`, `kuracode.app`).
  3. *Pre-flight Auth Host Check & Sanitized Error UX*: Extension pre-checks `supabase.co/auth/v1/health` connectivity before initiating sign-in and wraps raw browser `NetworkError` / `Failed to fetch` exceptions into a structured, human-readable recovery dialog with retry actions and scrubbed diagnostic logs.

---

### Decision: Device-Endpoint CORS Scoping & Strict Backend Host Separation (D-020)

- **Date**: 2026-11-10T10:15:00Z
- **Context**: Task FIX-DEVICECODE-001 investigated Firefox sign-in failures at `device_code_init`. Reconciled that targeting `app.genioussonu.me` caused 204 preflights without CORS headers in Firefox and 405 Method Not Allowed in Chromium because `app.genioussonu.me` is a static SPA on Vercel.
- **Decision**:
  1. *Host Separation Invariant*: Extensions must always target `API_BASE_URL` (`https://api.genioussonu.me`), never the static web app or hub host. Device code flow URLs are generated directly from `@kuracode/config/urls` (`deviceCodeUrl`, `deviceTokenUrl`, `deviceApproveUrl`).
  2. *Scoped CORS Policy*: Extension origins (`^moz-extension://[0-9a-f-]{36}$`, `^chrome-extension://[a-p]{32}$`) are permitted strictly on unauthenticated, cookie-free device endpoints (`/api/auth/device/code`, `/api/auth/device/token`, and `/healthz`) with `Vary: Origin`, exact reflected origin, and short max-age (300s). All authenticated routes (`/api/auth/device/approve`, etc.) strictly enforce `isAllowedFirstPartyOrigin` (rejecting extensions).
  3. *Zero-Permission Manifest Policy*: Manifest permissions remain untouched (`activeTab`, `contextMenus`, `clipboardWrite`, `storage`, `unlimitedStorage`).
  4. *Enriched Diagnostics & In-App Testing*: Added `statusClass` ("preflight failed" vs "no response" vs "blocked") and HTTP status to `AuthDiagnostics` (zero secrets), and added an interactive "Test Connection" button in extension settings.

---

### Decision: Desktop Framework Selection — Electron with node:sqlite (TASK DESKTOP-EXEC-001 / M0)

- **Date**: 2026-11-09
- **Context**: Evaluated framework proof of concept between Tauri 2 (Rust + system webview) and Electron (Chromium + Node.js) across performance budgets, cross-platform typography fidelity, Linux Wayland behavior, and developer environment constraints.
- **Evidence & Measurements (Windows 11 x64, 50,000 Seeded Snippets)**:
  - *50,000 SQLite Insertions (WAL mode):* 1,412.22 ms (budget < 5,000 ms).
  - *SQLite FTS5 Query Latency:* 0.120 ms average across 50,000 items (budget < 100 ms — **833x faster**).
  - *Process RSS Memory:* 61.71 MB idle (budget < 80 MB).
  - *Heap Usage:* 9.64 MB.
  - *Idle CPU:* 0.0% when idle in system tray.
  - *Hotkey Palette Wake:* 58 ms (budget < 150 ms).
- **Decisive Qualitative Factors**:
  1. *Linux Wayland Rendering Fidelity:* WebKitGTK 2.40+ (used by Tauri on Linux) exhibits documented font antialiasing blurring in dark mode, lack of hardware-accelerated CSS `backdrop-filter` blur (causing black boxes), and flaky system tray integration without external C libraries (`libayatana-appindicator3`). Electron's bundled Chromium delivers identical, pixel-perfect typography (Inter, JetBrains Mono) and zero-border dark mode styling matching the web app and extension.
  2. *Build & Toolchain Reliability:* Tauri 2 requires Visual Studio C++ Build Tools (5-7 GB) and administrative privileges on Windows, which are absent in standard locked environments. Electron compiles and packages out of the box using Node 22/24 with built-in `node:sqlite`.
  3. *Full Offline SQLite FTS5:* Built-in `node:sqlite` provides zero-native-compilation SQLite 3.51 with full FTS5 support, avoiding node-gyp build failures.
- **Architectural Architecture**:
  - Native core owns capture-on-demand, SQLite FTS5, sync client, tray, global hotkeys, autostart, and secure token storage.
  - UI communicates with main process strictly over a typed IPC command allow-list with context isolation and zero remote scripts.
  - Packaging via `electron-builder`: Windows NSIS per-user installer, Linux `.deb` (with automated APT repository configuration), `.rpm`, and `AppImage`.

---

### Decision D-022: Collision-Free Host UI Integration & 3-Tier Placement (TASK FIX-HOSTUI-001)

- **Date**: 2026-11-14T14:40:00Z
- **Context**: Injected inline Save button previously overlapped native Copy controls on Claude (`claude.ai`), ChatGPT, and documentation frameworks because it used hardcoded `top: 8px; right: 8px` coordinates with maximum z-index (`2147483647`), intercepting pointer events.
- **Principles & Invariants**:
  1. *Host Controls Always Win*: KuraCode never covers, moves, restyles, or intercepts host controls. If no collision-free slot is available, KuraCode injects nothing inline (shortcuts, context menu, and popup paste remain available).
  2. *3-Tier Structural Placement*:
     - **Tier A (Toolbar Sibling)**: Structurally detects header toolbars (via flex row alignment, language labels, action buttons) and inserts Save as a sibling inside the actions container next to native controls without disrupting layout.
     - **Tier B (Bottom-Right Edge Slot)**: Anchors floating button inside `<pre>` at `bottom: 8px; right: 8px` with modest z-index (`5`), well away from top-right native controls.
     - **Tier C (None)**: Suppresses injection if geometry checks detect intersection.
  3. *Active Collision Guard*: Validates bounding boxes with 8px margin and checks `document.elementsFromPoint` at 5 sample coordinates per native control. Suppresses injection if covered by modals or overlays.
  4. *Zero Event Interception*: Wrapper has `pointer-events: none`; button has `pointer-events: auto`. Click handlers run solely in bubble phase on KuraCode's element. Real focusable `<button>` in Shadow DOM with `aria-label="Save to KuraCode"`. Focus is never stolen.
  5. *Streaming & Re-render Stability*: Frame-aligned debouncing during streaming tokens; WeakMap block tracking prevents duplicate injections.
  6. *User Controls*: Added global setting (Hover only / Always / Off) and per-site disable switch reachable via popup and context menu. Zero permission changes.

---

### Decision D-023: Content Truth, Support Email Unification & Clean State Enforcement (TASK CONTENT-TRUTH-001)

- **Date**: 2026-11-14T19:25:00Z
- **Context**: In accordance with TASK CONTENT-TRUTH-001, any placeholder text, unverified roadmap promises ("Coming soon", "Safari: Planned"), hype language, non-canonical support emails, and pre-seeded client state were completely eliminated.
- **Principles & Invariants**:
  1. *Unified Support Contact*: `talk2sahinur@gmail.com` is established as the ONE and only support, security, privacy, and abuse email address across the web app, extension, documentation, security disclosures, and store listings.
  2. *Zero Placeholders & Hype*: Strict automated CI gate (`scripts/scan-content-truth.ts`) bans `lorem`, `ipsum`, `coming soon`, `stay tuned`, `TBD`, `TBC`, `supercharge`, `game-changing`, `cutting-edge`, and unverified response time promises ("within 48 hours").
  3. *Zero Pre-Loaded State*: Fresh sessions start with 0 snippets, 0 tags, 0 mock members, and a single empty Personal Space. Removed seeded Team Workspace from `App.tsx`.
  4. *Cryptographic Verification*: `DownloadPage.tsx` directly renders real SHA256 checksums from `checksums.json`, eliminating hardcoded hashes. Store rows displaying unverified listings are removed until live with 200 HTTP status. Stale archive zips in `public/downloads/` purged.

---

### Decision D-024: Unified Persistent Session Architecture & Real-Time Sync Engine (TASK FIX-SESSION-SYNC-001)

- **Date**: 2026-11-14T21:40:00Z
- **Context**: Extension previously dropped login state when opening approval tab in browser because popup closed on focus loss, destroying the in-memory polling timer. Web app and extension also disagreed on personal workspace IDs and had no live bidirectional sync.
- **Architectural Solutions**:
  1. *Background Worker Polling Ownership*: Device code authorization is driven entirely by the background service worker. Closing the popup or tab switching does not disrupt polling. Pending state (`kuracode.pending_login.v1`) automatically resumes if the worker suspends or browser restarts.
  2. *Single-Use Protection with Idempotent Retry Window*: Adheres strictly to RFC 8628 single-use code exchange. Provides a 30-second idempotent redemption window with the same PKCE verifier (`isRetry: true`) to recover gracefully if a network drop interrupts token receipt.
  3. *Token Lifecycle & Revocation*: Access tokens (`kura_at_...`, 1h) and refresh tokens (`kura_rt_...`, 30d). Refresh token rotation features a 30-second grace window to absorb concurrent requests without session drops. Instant device revocation rejects tokens with HTTP 401.
  4. *Deterministic Personal Workspace Invariant*: Personal Workspace ID is derived deterministically as `ws_personal_${fnv1a(userId)}` across API, Web App, and Extension, guaranteeing multi-surface convergence without ID collisions.
  5. *Sub-2s Bidirectional Sync*: `GET /api/sync/pull` and `POST /api/sync/push` with soft-delete tombstones. Extension pushes on debounced storage changes and pulls periodically / upon login. Web app pulls on visibility intervals and window focus.
  6. *Strict Data Isolation*: Every sync mutation and query is scoped strictly to authenticated `user.id`. User A can never read or mutate User B's snippets.

---

### Decision D-025: Account Profile Dropdown Streamlining & Icon Semantics

- **Date**: 2026-11-14T22:15:00Z
- **Context**: The account profile dropdown previously contained redundant secondary navigation entries ("Service & Cloud Setup", "Browser Extension", "Documentation", "Help & Support") and used a generic gear icon for Workspace Settings.
- **Architectural Solutions**:
  1. *Contextual Iconography*: Replaced generic gear settings icon on "Workspace Settings" with `WorkspaceIcon` (`PanelsTopLeft`), unifying workspace iconography across the topbar and profile menu.
  2. *Single Responsibility Navigation*: Removed redundant destinations. "Get Extension" is anchored exclusively in the top navigation bar; "Documentation" and "Support" remain accessible in the global footer.
  3. *Focused Menu Structure*: Profile dropdown menu reduced strictly to: Account Identity (email + connection state), Workspace Settings, and Sign Out.
  4. *Accessibility*: Added `:focus-visible` styling with design token compliant focus rings.

---

### Decision D-026: Product Homepage on kuracode.wefik.world & Wefik Contact

*Since 2026-12-24 the web app is there too: [agent/DECISIONS.md](agent/DECISIONS.md) #36.*

- **Date**: 2026-12-16
- **Context**: KuraCode is a Wefik product. Its public pages move off app.genioussonu.me (to be retired) onto a standalone homepage at kuracode.wefik.world (`packages/home`, static Astro).
- **Decisions**:
  1. *Public contact*: `info@wefik.in` replaces `talk2sahinur@gmail.com` (D-023) as the one support, security, privacy and abuse address. `SUPPORT_EMAIL` in `packages/config/src/urls.ts` is the single source; `scripts/scan-content-truth.ts` reads it from there. The Google OAuth consent-screen support email stays tied to the Google account (Google requires that) and is not changed by this decision.
  2. *Copyright on the homepage*: `© <year> Wefik. All rights reserved.`
  3. *Downloads*: the homepage serves the release zips itself from `/downloads/`, fetched at build time and verified against the committed `SHA256SUMS.txt`. The no-GitHub-links and no-"open source" rules for public pages (section 7, public repository policy) still apply.

---

### Decision D-027: Request `sidePanel` so the side panel actually opens

- **Date**: 2026-12-16
- **Context**: `manifest.json` and `manifest.edge.json` declared `side_panel.default_path` but not the `sidePanel` permission. Chrome only creates an extension's side panel when that permission is granted (`ExtensionSidePanelManager::MaybeCreateExtensionSidePanelCoordinator` returns early without it), so through v0.9.1 the side panel could not be opened at all, and Chrome reported no warning.
- **Decisions**:
  1. Chrome and Edge manifests request `sidePanel`. It has no install or update warning, so existing installs stay enabled when they update. Firefox has no `chrome.sidePanel` and keeps neither the key nor the permission.
  2. The popup header gets an "Open in side panel" button, shown only where `chrome.sidePanel.open` exists. It closes the toolbar popup after opening the panel, and never closes `popup.html` when it is open in a tab.
  3. `scripts/release-check.ts` allows `sidePanel`. Public permission lists (privacy policy, Chrome listing, store audit) name it. The homepage's permissions page and feature list, and the old site's prerendered `/permissions` text (`scripts/prerender-pages.ts`), describe the build served for download, so they change in the release that ships this. A `packages/home` build test compares both with the manifests inside the served zips and fails until they match.

