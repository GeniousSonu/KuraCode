# KuraCode State (updated: 2026-11-15T01:40:00Z — RELEASE v0.7.0)

## Snapshot
- Product: **KuraCode** (version **v0.7.0**) | Workspace Isolation & Automatic Bidirectional Sync (TASK FIX-WORKSPACE-SYNC-001).
- Active Machine: Windows 11 PC (`nightshift`). Clean tree, ready to ship to `origin/main`.
- Working Tree Status: Synchronized & verified. All gates green. Branch: `main`.
- Last Green Gate: Full verification gate PASSED (234 unit tests across all packages, Playwright e2e tests green, web-ext lint 0 errors, test:content-truth pass, test:version-integrity pass, test:release-contents pass, release:check pass, secret scans clean).
- Node: **v24.14.1** | pnpm: **12.16.1** | Cross-platform build & verification passing.

## Milestones Completed in v0.7.0 (TASK FIX-WORKSPACE-SYNC-001)
1. **Strict Workspace Isolation:**
   - Partitioned and filtered snippets strictly by active workspace on web app and extension.
   - Zero snippet leakage across workspaces in list view, search, trash, and tags.
2. **Synchronized Workspace Collections:**
   - Synchronized workspace creations, modifications, and deletions bidirectionally between surfaces via Sync Feed v2.
   - Unified workspace IDs across surfaces, with invariant Personal Workspace always present.
3. **Comprehensive Mutation Propagation:**
   - Propagated snippet creations, edits, tags, pin statuses, soft deletions, and inter-workspace moves.
4. **Autonomous Background Synchronization:**
   - Scheduled periodic 1-minute sync using MV3 `chrome.alarms` in background service worker, surviving worker suspensions.
   - Reactive storage listeners on both `kuracode.snippets.v1` and `kuracode.workspaces.v1`.
5. **Database Hardening & Migration:**
   - Applied `WORKSPACESYNC-001` migration to Supabase production: unique partial index on Personal space, deletion prevention triggers, and sequenced change-log schema.

## Milestones Completed in v0.6.2
1. **Contextual Workspace Iconography:**
   - Replaced generic settings icon on "Workspace Settings" with `WorkspaceIcon` (`PanelsTopLeft`).
   - Aligned workspace icon across topbar trigger and profile dropdown.
2. **Navigation Cleanup & Redundancy Removal:**
   - Removed redundant "Service & Cloud Setup", "Browser Extension", "Documentation", and "Help & Support" entries from profile dropdown.
   - Retained header "Get Extension" button and footer "Documentation" and "Support" links.
3. **Minimal Account Menu Structure:**
   - Streamlined dropdown structure to: Account Identity, Workspace Settings, and Sign Out.
   - Preserved all underlying authentication, sync, and settings functionalities.
   - Added keyboard accessible `:focus-visible` ring indicators.

## Milestones Completed in v0.6.1 (TASK FIX-SESSION-SYNC-001)
1. **Background Device Auth Polling Lifecycle:**
   - Moved RFC 8628 polling out of the popup and into the background service worker.
   - Closing the extension popup or switching tabs during browser approval never drops authentication.
   - Added automatic polling resumption on service worker wakeup or browser restart via `kuracode.pending_login.v1`.
2. **Single-Use Token Exchange & Idempotent Retry:**
   - Strict single-use protection on `/api/auth/device/token` returning HTTP 400 on consumed codes.
   - 30-second bounded idempotent redemption window for retry on dropped network packets (`isRetry: true`).
3. **Token Rotation & Instant Revocation:**
   - Refresh token rotation (`POST /api/auth/refresh`) with a 30-second grace window for concurrent requests.
   - Device revocation (`POST /api/auth/revoke`) with immediate token invalidation (HTTP 401).
   - Safe token storage in `chrome.storage.local` (extension) and memory/session (web).
4. **Deterministic Personal Workspace Invariant:**
   - Resolved personal workspace ID mismatch by deriving `ws_personal_${fnv1a(userId)}` across API, Web, and Extension.
5. **Bidirectional Real-Time Sync Engine (< 2s budget):**
   - Endpoints `GET /api/sync/pull` and `POST /api/sync/push` with soft deletes (`deletedAt`) and field-level merge.
   - Extension auto-syncs on storage changes, login, and periodic background timer.
   - Web app executes active sync pull on 1500ms visibility interval and window focus.
6. **Strict Cross-User Isolation:**
   - Guaranteed tenant isolation where User B cannot access User A's snippets or workspace.

## Milestones Completed in RELEASE-2 (v0.6.0)
1. **Platform Modernization in Tiers (`TASK RELEASE-MODERN-001`)**:
   - **Tier 1 (Dependencies):** Safe upgrades of `@upstash/qstash`, `@upstash/ratelimit`, `@upstash/vector`, `@upstash/workflow`, and `typescript-eslint`.
   - **Tier 2 (Web Platform):** Added `content-visibility: auto` and `contain-intrinsic-size` on `.card` and extension list rows (`.kura-row`). Added responsive `@container` queries on the snippet grid container.
   - **Tier 3 (Extension MV3 Best Practices):** Validated top-level listener registrations in service worker and unified extension action badge color to emerald green (`#00B96C`).
   - **Tier 4 (Backend Runtime Hygiene):** Universal `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` and `Pragma: no-cache` headers across all API server responses.
   - **Tier 5 (Dead Code & Polyfills):** Zero-polyfill codebase verified.
   - Captured full pre/post modernization metrics in `docs/agent/evidence/modern/`.

## Milestones Completed in RELEASE-1 (v0.5.0)
1. **Google Auth Brand Elevation (`TASK AUTH-BRAND-001`)**:
   - Implemented Option C: Client-side Google Identity Services (GIS) on web app and Device Approve flow with raw nonce + SHA-256 digest and `supabase.auth.signInWithIdToken`, completely bypassing OAuth callback redirects for web users.
   - Preserved seamless fallback to OAuth redirect.
   - Prepared Brand Verification package (`docs/setup/google-brand-verification.md`) and Custom Domain guide (`docs/setup/supabase-custom-domain.md`).
2. **Global SEO & Discovery Foundation (`TASK SEO-GLOBAL-001`)**:
   - Generated full SEO documentation suite in `docs/seo/` (10 documents).
   - Pre-rendered 14 indexable routes with Schema.org JSON-LD, OpenGraph, Twitter Cards, canonical links, and crawler policy.
   - Authoritative `/about` route and page created.
   - Updated `robots.txt` and `sitemap.xml` with AI crawler directives.
3. **Content Truth & Support Unification (`TASK CONTENT-TRUTH-001`)**:
   - Canonical support email: `talk2sahinur@gmail.com` everywhere.
   - Strict scanner `scripts/scan-content-truth.ts` actively enforced in CI/ship pipeline.
