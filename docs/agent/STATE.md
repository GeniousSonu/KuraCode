# KuraCode State (updated: 2026-11-09 — MODEL-001 Unified Snippet Architecture & v0.3.0 Release)

## Snapshot
- Milestone: TASK MODEL-001 — Unified Snippet Architecture (Saved on Purpose, Kept Until Deleted), Zero Automatic Clipboard History, Duplicate Handling, Unsorted View, and Trash Retention | Status: 100% COMPLETE & VERIFIED
- Target Hosts:
  - Unified Functional Web App & Download Hub: **[https://app.genioussonu.me](https://app.genioussonu.me)** (Vercel Project `kuracode-web`)
  - API Gateway: `https://api.genioussonu.me`
  - Public Status: `https://status.genioussonu.me`
- Current canonical version: **v0.3.0** (all workspace packages, manifests, web app, API headers, and docs in 100% sync)
- Verified Release Checksums (v0.3.0):
  - `kuracode-chrome-0.3.0.zip`: `500b62a81fad8f8c5699be530a34fd1ee7d4e047808e11d1bc301f47fe8b2125`
  - `kuracode-edge-0.3.0.zip`: `53774a15945a33da0e6b2c98419ead7ea747359bf3c4b6a5526c449eb81424ea`
  - `kuracode-firefox-0.3.0.zip`: `485c277e1f6db6405000328b82515e778eb40ebd6099a21cd6b1fc0482e08bf2`
  - `kuracode-source-0.3.0.zip`: `36419999f1a0d19cc705e0210de611c05a9d6c7ed8c87848fca0ffe4ac57ce0e`
  - `kuracode-sbom-0.3.0.json`: `53450601df97a2bc24e9c0385bc5fc58600657785f60fdc2cf1dedd67724c87b`
- Microsoft Edge Add-ons Configuration:
  - Product ID: `d6ed537b-0c92-4fec-a913-85e2146b2b0f`
  - Store ID: `0RDCKDW32D90`
  - Client ID: `8ba51345-4015-4ae4-ba61-f24ac725d48b`
  - API Key Name: `Key_1`
  - Status: `store.edge` active & verified (`Edge Partner Center publishing API ready`)
  - CRX ID: `fagdlcciolamdbbfndgjibihkgoicink`
  - Redirect URI: `https://fagdlcciolamdbbfndgjibihkgoicink.chromiumapp.org/`
  - Public Key: Embedded in `packages/extension/manifest.edge.json` for deterministic unpacked / CRX ID generation
  - Vercel Environment: Added across Production, Preview, and Development
- Last green verification: `pnpm lint` (0 errors), `pnpm typecheck` (5 packages PASS), `pnpm test` (164/164 unit PASS across 4 packages), `playwright test` (36/36 tests PASS including visual regressions, axe-core, multi-user walkthrough, login branding, download page), `test:shipped-clean` (PASS), `pnpm test:client-secrets` (zero leaks) → **All gates green ✔**
- Package manager: **pnpm 12.16.1** | Node: **22.14.0** (pinned in `.nvmrc` and `engines`)

## Recent Accomplishments
1. **TASK MODEL-001 — Unified Snippet Architecture & Sunset of Automatic Clipboard History:**
   - **One Core Concept:** KuraCode now has exactly ONE content type across extension, web app, backend, and desktop: Snippets, saved on purpose and kept until deleted. Zero automatic clipboard history anywhere.
   - **Data Model & Schema Migration:**
     - Added `origin` (`'selection' | 'code_block' | 'paste' | 'import' | 'desktop_hotkey' | 'shared_import'`), `content_hash` (FNV-1a 64-bit deterministic hash with whitespace normalization), and `deleted_at` (soft deletes / trash retention) to Snippets.
     - Created `docs/setup/supabase-migration-MODEL-001.sql` with unique index `snippets_workspace_content_hash_idx` on non-deleted snippets.
     - Updated consolidated `docs/setup/supabase-run-this.sql` and `supabase/migrations/20261105000001_initial_schema.sql`.
   - **Client Migration & Legacy Sync Compatibility:**
     - Built idempotent `migrateClipboardItemsToSnippets`: safely converts legacy items to snippets, marks excess over plan limits as `localOnly: true` (never losing user data), flags suspected secrets with warning badge, and displays migration banner.
     - Updated `SyncEngine.handleIncomingMutation`: converts any legacy `clipboard_items` mutations into read-only Snippets without error or sync breakdown.
   - **Duplicate Detection & Handling (`findDuplicateInWorkspace`):**
     - Computes deterministic FNV-1a 64-bit content hash after stripping leading/trailing blank lines while preserving indentation.
     - Supported duplicate modes: `ask` (modal prompting `[Open existing]`, `[Save anyway]`, `[Cancel]`), `allow`, `skip`.
   - **Trash & Soft Deletion Lifecycle:**
     - Implemented `moveToTrash`, `restoreFromTrash`, `listTrash`, `permanentDeleteSnippet`, `emptyTrash`, and `purgeExpiredTrash` with configurable retention (7, 30, or 90 days).
     - Added 8-second undo toast in both extension and web app.
   - **Unsorted View & Group Organization:**
     - Added "Unsorted" filter chip/tab showing snippets with no group assigned (`groupId == null || groupId === ""`).
     - Added Move to Group modal in extension library and web app.
   - **Zero-Diff Permissions & Manifests:**
     - Reading clipboard happens exclusively on user action (`saveClipBtn.addEventListener("click", ...)`). Zero changes to `permissions` in `manifest.json`, `manifest.edge.json`, and `manifest.firefox.json`.
   - **Desktop Architecture & Linux Matrix:**
     - Authored `docs/DESKTOP-001.md` and `docs/LINUX_MATRIX.md` specifying focus-first explicit paste behavior across Wayland and X11 without global clipboard background polling.
   - **Version Bump & Release Artifacts:**
     - Bumped to `v0.3.0` across all workspace packages, manifests, and version sources.
     - Built and packaged clean distribution zips (`kuracode-chrome-0.3.0.zip`, `kuracode-edge-0.3.0.zip`, `kuracode-firefox-0.3.0.zip`, `kuracode-source-0.3.0.zip`, `kuracode-sbom-0.3.0.json`) with verified SHA256 sums in `release/` and `packages/web/public/downloads/`.
   - **Full Documentation & Cross-Project Contract Alignment:**
     - Updated PRD, ARCHITECTURE, DESIGN, USER_GUIDE, PARITY, STORE_POLICY_AUDIT, and PRIVACY.
     - Marked CLIP-1..7 REMOVED/MERGED; added SNIP-1, SNIP-2, DUP-1, DUP-2, UNS-1, MIG-1, PLAN-1, TRASH-1; regenerated 96 features in `features.json` and `FEATURES.md`.
     - Filed cross-request `2026-11-09-kuracode-extension-to-app-site-and-portfolio-model-001-unified-snippet-architecture.md`.
1. **Config-Driven Host Split (KURACODE-HOST-SPLIT-001):**
   - Added typed config keys `APP_BASE_URL` (`https://kuracode.genioussonu.me`), `HUB_BASE_URL` (`https://app.genioussonu.me`), `API_BASE_URL` (`https://api.genioussonu.me`), and `STATUS_URL` (`https://status.genioussonu.me`) in `@kuracode/config`.
   - Built typed URL factory (`getAppUrls()`) driving all navigation, deep links, invites, and policy URLs across web app and extension.
   - Built and verified automated test (`packages/config/test/no-hardcoded-hosts.test.ts`) guaranteeing zero raw `genioussonu.me` string literals in package source files.
   - Generated public distribution feed (`packages/web/public/release.json`) with automated build sync and CORS header for `HUB_BASE_URL`.
   - Configured functional web app as private (`noindex, nofollow` headers and meta, `robots.txt` disallow-all).
   - Documented hub contracts in `shared/contracts/` (`kuracode-urls.md`, `legacy-routes.md`, `release-json.md`).
   - Authored 100% verified technical facts sheet in `shared/products/kuracode/facts.md`.
   - Filed cross-project request (`2026-11-08-kuracode-extension-to-app-site-host-split-ready-legacy-routes-and-release-json-contract.md`) to `app-site`.
2. **Google OAuth Branding & Domain Alignment:**
   - Generated exact 120x120 square PNG logo (`brand/generated/oauth/google-app-logo-120x120.png`) from master SVG without alteration.
   - Documented exact `OWNER_MUST_DO` steps in `docs/OWNER_CHECKLIST.md` for Search Console domain verification, OAuth branding, non-sensitive scopes, and Brand Verification review.
   - Documented paid alternative (Supabase Pro custom domain `auth.genioussonu.me`, $25/mo) with 100% config-driven switching instructions.
   - Evaluated and logged architectural decision in `docs/DECISIONS.md`: Retained native PKCE OAuth redirect; rejected Google Identity Services (GIS) script injection to protect strict offline CSP and store policies.
2. **Download Page Redesign & Pre-rendering (`/download`):**
   - Conducted baseline audit and captured before-screenshots (`docs/agent/DOWNLOAD_AUDIT.md`, `docs/agent/evidence/design/download-before/`).
   - Redesigned `packages/web/src/DownloadPage.tsx` with sentence-case hierarchy, authentic SVG browser icons, honest "Coming soon" store badges, compact info strip, 3 factual reassurance checks, and collapsed `<details>` tester section with verified SHA-256 sums and self-hosted zips (`/downloads/kuracode-chrome-0.2.0.zip` and `/downloads/kuracode-firefox-0.2.0.zip`).
   - Built static pre-renderer (`scripts/prerender-download.ts`) outputting `dist/download/index.html` with unique title, meta description, canonical link, SoftwareApplication JSON-LD schema, sitemap, and robots.txt.
   - Captured full after-screenshots (`docs/agent/evidence/design/download-after/`) across desktop (1280), tablet (768), and mobile (375) in light and dark modes.
3. **Public Repository & Source Mentions Clean-up:**
   - Purged all `github.com/GeniousSonu/KuraCode` links, "open source" claims, and issue-tracker references from shipped web and extension code.
   - Configured `homepage_url` in `manifest.json` and `manifest.firefox.json` to `https://www.genioussonu.me/extensions/kuracode`.
   - Disabled public source map emission in `packages/web/vite.config.ts` and `packages/extension/build.mjs`.
   - Built automated CI check (`scripts/verify-shipped-clean.ts` / `pnpm test:shipped-clean`) integrated into pre-push gates.
4. **Automated Verification:**
   - Authored Playwright E2E suite (`packages/extension/e2e/login-and-download.spec.ts`) asserting KuraCode branding, absence of internal project URLs, store honesty, and zero critical/serious Axe accessibility violations.
   - Updated website coordination guide in `docs/agent/WEBSITE_UPDATE_NOTES.md`.
1. **Upstash Redis & Server JWT Configuration:**
   - Configured `UPSTASH_REDIS_REST_URL` (`https://assured-tortoise-115421.upstash.io`) and `UPSTASH_REDIS_REST_TOKEN` in `.env.local`.
   - Verified live Redis ping: `pnpm setup:test upstash` -> `✔ [ENABLED] UPSTASH: Upstash Redis ping successful (940ms)`.
   - Flipped `ratelimit.redis` capability to `ENABLED` (now 9 out of 16 core capabilities enabled).
   - Configured `JWT_SECRET`, `JWT_ISSUER` (`user:20302497:726`), and `SESSION_SECRET` for server-side token verification.
   - Connected `AltchaCaptchaAdapter` to Upstash Redis for distributed replay attack prevention with 600-second TTL.
2. **GitHub OAuth 2.0 Web & Secret Integration:**
   - Injected `VITE_PUBLIC_GITHUB_CLIENT_ID` (`Ov23liAnyWfPpHYX9vOT`) into Vercel project `kuracode-web` across Production, Preview, and Development.
   - Injected `GITHUB_CLIENT_SECRET` into Vercel project `kuracode-web` as a server Secret environment variable.
   - Configured root `.env.local` and `packages/api/.env.local` with `GITHUB_CLIENT_SECRET`.
   - Wired `signInWithGitHub()` in `packages/web/src/lib/supabase.ts` and dual OAuth login (GitHub + Google) in `packages/web/src/App.tsx`.
   - Updated `SetupWizard.tsx` to detect GitHub client ID and toggle `auth.github: ENABLED`.
   - Verified live adapter reachability (`pnpm setup:test github` -> `✔ [ENABLED] GITHUB: github authorization endpoint is reachable`).
2. **Cloudflare Turnstile Purge & ALTCHA Proof-of-Work Bot Protection:**
   - Completely purged Turnstile across all packages, configs, schemas, docs, and environment templates.
   - Built zero-dependency `AltchaCaptchaAdapter` with Upstash Redis replay caching and memory fallback.
   - Integrated client widget `<altcha-widget>` in `packages/web/src/components/AltchaWidget.tsx`.
   - Protected API routes (`/api/share/claim`, `/api/auth/magiclink`, `/api/invite/accept`, `/api/code/verify`, `/api/contact`).
2. **Sentry Error Tracking & CPU Profiling Live Verification:**
   - Initialized `@sentry/node` and `@sentry/profiling-node` v11.11.0 on `packages/api`.
   - Verified live test event ingestion into org `wefik-gx` (Event ID: `0ab73df7683e4daaaa628e8ac918bfe8`).
   - Scrubbed sensitive headers, auth tokens, snippet payloads, and request bodies before dispatch.
3. **UptimeRobot Monitoring & MCP Streamable Tool Setup:**
   - Verified UptimeRobot API key against live monitor `804591994` and status page.
   - Registered remote streamable HTTP MCP server in config files.
4. **Web App Route Map & Extension Download Page (`/download`):**
   - Built `packages/web/src/DownloadPage.tsx` with KuraCode branding, version badge (`v0.2.0`), official store cards ("Coming Soon - In Review"), manual installation zips, and sideload guides.
   - Wired client-side routing in `packages/web/src/App.tsx` supporting `/`, `/library`, and `/download`.
   - Reconciled `app.genioussonu.me` domain plan in `docs/DECISIONS.md`.
5. **Consolidated Supabase SQL Schema (`docs/setup/supabase-run-this.sql`):**
   - Created single, clean, idempotent migration script with 11 tables, 9 indexes, `claim_share_code` with `FOR UPDATE` concurrency locking, `accept_invitation`, and triggers.
   - Executed directly against live Supabase PostgreSQL database `db.iirewsgozaaznncczqba.supabase.co`.
   - Verified all 11 tables have Row-Level Security (RLS) ENABLED.
   - Provided staging rollback script `docs/setup/supabase-rollback-staging.sql`.
6. **Owner Action Checklist & Access Audit:**
   - Created numbered, ordered `docs/OWNER_CHECKLIST.md` with exact console paths, field names, verification commands, and error resolutions.
   - Audited all service tokens and scopes in `docs/agent/ACCESS_LOG.md` (zero leaks).


## Recent Accomplishments
1. **Google Cloud OAuth 2.0 Integration:**
   - Added `VITE_PUBLIC_GOOGLE_CLIENT_ID` to Vercel environment variables across Production, Preview, and Development.
   - Tested Google OAuth adapter health check (`pnpm setup:test google` -> PASS).
   - Generated and documented exact redirect URIs and origins in `docs/setup/redirect-uris.md`.
   - Wired Google sign-in/sign-out and session listener into `packages/web/src/App.tsx`.
2. **Supabase PostgreSQL Schema Migrations Applied to Live Database:**
   - Connected directly to `postgresql://postgres:***@db.iirewsgozaaznncczqba.supabase.co:5432/postgres`.
   - Executed `20261105000001_initial_schema.sql` and `20261105000002_rls_policies.sql`.
   - Verified all 10 tables created with Row-Level Security (RLS) enabled.
   - Verified live table queries via `@supabase/supabase-js` client (Status 200, 0 errors).
3. **End-to-End Vercel Production Deployment:**
   - Authenticated Vercel CLI under team `kuracodeofficial-3716` and created linked project `kuracode-web`.
   - Connected GitHub repository `GeniousSonu/KuraCode` (`main` branch) for automatic deployments on push.
   - Configured project settings via API: Root Directory `packages/web`, Framework `vite`, Node `22.x`, `sourceFilesOutsideRootDirectory: true`.
   - Verified live HTTP response: returns `HTTP 200 OK`, all security headers, and SPA rewrite fallback on `/setup`.
   - Attached custom subdomain `app.genioussonu.me` and captured DNS verification TXT record.
4. **Interactive Web App Dashboard & Snippet Manager:**
   - Added rich UI with Search, Language filters, Copy Code with visual toast, Delete with confirmation.
   - Added New Snippet Modal with local persistence (`localStorage`) + cloud sync.
   - Dynamic SetupWizard displaying live service capabilities (`auth.google: ENABLED`, `db.cloud: ENABLED`).
5. **Release Packaging & Compliance:**
   - Generated verified release zips in `release/`: `kuracode-chrome-0.2.0.zip`, `kuracode-edge-0.2.0.zip`, `kuracode-firefox-0.2.0.zip`, `kuracode-source-0.2.0.zip`, `kuracode-sbom-0.2.0.json`, `SHA256SUMS.txt`.
   - Documented architectural decisions in `docs/DECISIONS.md`.
   - Documented credential access and rotation in `docs/agent/ACCESS_LOG.md`.
6. **Firebase Web SDK & Google Analytics Integration:**
   - Added all 7 Firebase configuration variables across Production, Preview, and Development on Vercel (`prj_Y2R2JCtWuXW716zyFMI04SXGCHkq`).
   - Integrated Firebase app initialization and analytics in `packages/web/src/lib/firebase.ts`.
   - Wired conditional browser-only event logging for `page_view` and `create_snippet`.
   - Maintained store compliance: zero analytics in extension, strictly limited to web dashboard.

## Verification Evidence
- Live production endpoint verification: `docs/agent/evidence/deploy/2026-11-07-vercel-kuracode-web.json`
- Capability integration status: `docs/agent/evidence/integration/2026-11-07-capability-status.json`
- Release archives verification: `pnpm test:release-contents` -> PASS (all archives match allow-list with zero leaks).
- Secret leak audit: `pnpm test:client-secrets` -> PASS (0 leaks).

## Next Steps
1. Owner adds the two Cloudflare DNS records for `app.genioussonu.me` (CNAME and TXT verification) following `docs/agent/NEEDS_HUMAN.md` Step 2.
2. Owner verifies Google OAuth provider toggle in Supabase Dashboard following `docs/agent/NEEDS_HUMAN.md` Step 3.
