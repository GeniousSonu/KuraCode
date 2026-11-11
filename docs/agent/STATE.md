# KuraCode State (updated: 2026-11-11T15:10:00Z — RELEASE-v0.3.4)

## Snapshot
- Product: **KuraCode** (version **v0.3.4**) | Dashboard Redesign, Resilient API Client, & Workspace Protection.
- Active Machine: Ubuntu Office PC (`dayshift`). Clean tree.
- Working Tree Status: Ready for release ship. Branch: `main`.
- Verified Artifacts (v0.3.4):
  - `release/kuracode-chrome-0.3.4.zip`
  - `release/kuracode-edge-0.3.4.zip`
  - `release/kuracode-firefox-0.3.4.zip`
  - `release/kuracode-source-0.3.4.zip`
  - `release/SHA256SUMS.txt`
- Last Green Gate: Full verification gate PASSED (lint, typecheck 5 pkgs, unit 191/191, Playwright 34/34, web-ext 0 errors, secret scans clean, 0 prod audit vulns).
- Node: **v22.23.2** (LTS) | pnpm: **12.16.1** | Playwright Chromium & Firefox ready.

## Tasks Completed in v0.3.3 (TASK FIX-API-REACH-001 & AUDIT-DESIGN-001)
1. **Live Production Host Evidence & Root Cause (`docs/agent/APIREACH_ROOT_CAUSE.md`)**:
   - Probe evidence captured in `docs/agent/evidence/apireach/`: `api.genioussonu.me` returned NXDOMAIN (DNS record missing), while `app.genioussonu.me` returned HTML SPA fallback without CORS headers on `/api/*`.
   - Browser reproduction script `scripts/reproduce-apireach-browser.ts` reproduced exact `TypeError: NetworkError` (`statusClass: "blocked"`).
2. **Dual-Host Resilient Client & Vercel Serverless API**:
   - Added centralized CORS middleware `packages/config/src/cors.ts` and deployed serverless API routes in `packages/web/api/` (`/api/auth/device/code`, `/api/auth/device/session`, `/api/auth/device/token`, `/healthz`, `/readyz`).
   - Extension client attempts primary host (`api.genioussonu.me`) with transparent fallback to web app host (`app.genioussonu.me`).
   - Removed blocking pre-flight connectivity check from `startDeviceCodeFlow()`; direct attempt made with diagnostics only on full failure.
   - Zero extension manifest permission changes.
3. **Server-Enforced Workspace Deletion with Personal Space Protection (`WSDELETE-001`)**:
   - Migration `docs/setup/supabase-migration-WSDELETE-001.sql`: added `is_personal` and `deleted_at`, database trigger preventing deletion of Personal Space (error `P0001`), owner-only permissions, 14-day soft-delete grace period with restore, and cascading soft-delete of snippets and revocation of invites/share codes.
   - Danger Zone added to Extension and Web App UI: snippet/member counts, "Export first" (JSON/Markdown), and confirmation by typing exact workspace name.
   - Recently Deleted Workspaces Trash view with days remaining countdown and 1-click restore.
   - RLS and unit test coverage in `packages/adapters/test/rls-policies.test.ts` and `packages/extension/test/workspace-isolation.test.ts`.
4. **Complete UI/UX Design Audit & Major Visual Redesign (`AUDIT-DESIGN-001`)**:
   - Redesigned KuraCode Web App dashboard (`packages/web/src/App.tsx`, `packages/web/src/styles/app.css`, `packages/web/src/styles/tokens.css`, `packages/web/src/components/Icons.tsx`).
   - Replaced competing multi-color palette (gold, cyan, blue, arbitrary greys) with a unified dark developer design system: brand mint/emerald (`#00b96c`), dark surfaces (`#0d1117`, `#161b22`, `#21262d`), and subtle borders (`#30363d`).
   - Streamlined top navigation: removed cluttering technical badges (`Cloud Connected` pill, `🔥 Firebase` badge, standalone `Service Status` button) and consolidated account controls, service status, and extension download links into a clean User Avatar dropdown popover.
   - Integrated search & filter toolbar: search input with embedded SVG search icon and `<kbd>⌘K</kbd>` shortcut badge, connected segmented pill tabs (`All`, `Unsorted`, language filters, `Trash`) with counts.
   - Polished empty-state architecture: clean SVG empty-state illustration with separated, structured Quick Save snippet composer card supporting language selection, monospace syntax formatting, and `⌘+Enter` submission.
   - Replaced all emojis with accessible SVG components and standardized button sizing/padding.
   - Full responsive layout verification across 375px, 768px, 1024px, 1364px, and 1920px+ viewports with screenshots saved in `docs/agent/evidence/design/web-after/`.
5. **Static Fake Health Eradication & Real Dynamic Handlers (`ADDENDUM-HEALTH-001`)**:
   - Discovered and permanently deleted static fake endpoints (`packages/web/public/healthz`, `readyz`) that generated false positive health states with cached `x-vercel-cache: HIT`.
   - Built dynamic `/healthz` clock with strict `no-store` headers and dynamic `/readyz` Supabase database dependency check (returns 503 on database down).
   - Created build guard `scripts/verify-no-static-healthz.ts` and automated unit tests.
6. **Live Site Truth & Informational Pages (`SITE-TRUTH-001`)**:
   - Audited all live routes and documented findings in `docs/agent/SITE_AUDIT.md`.
   - Authored verified claims register in `docs/agent/TRUTH_TABLE.md` and product facts in `shared/products/kuracode/facts.md`.
   - Created 13 pre-rendered static HTML routes and client-side page views (`/docs`, `/changelog`, `/privacy`, `/terms`, `/support`, `/permissions`, `/security`, `/data`, `/demo`, `/welcome`, `/update`, `/review`).
   - Removed external GitHub/repository links from the UI to protect repository and code privacy.

## Next Steps
- Commit and ship release via `scripts/ship.sh`.
