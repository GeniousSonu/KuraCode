# KuraCode State (updated: 2026-11-11T14:40:00Z — FIX-API-REACH-001)

## Snapshot
- Product: **KuraCode** (version **v0.3.3**) | Resilient API reachability & Server-Enforced Workspace Deletion.
- Active Machine: Ubuntu Office PC (`dayshift`). Clean tree.
- Working Tree Status: Ready for release ship. Branch: `main`.
- Verified Artifacts (v0.3.3):
  - `release/kuracode-chrome-0.3.3.zip`
  - `release/kuracode-edge-0.3.3.zip`
  - `release/kuracode-firefox-0.3.3.zip`
  - `release/kuracode-source-0.3.3.zip`
  - `release/SHA256SUMS.txt`
- Last Green Gate: Full verification gate PASSED (lint, typecheck 5 pkgs, unit 191/191, Playwright 34/34, web-ext 0 errors, secret scans clean, 0 prod audit vulns).
- Node: **v22.23.2** (LTS) | pnpm: **12.16.1** | Playwright Chromium & Firefox ready.

## Tasks Completed in v0.3.3 (TASK FIX-API-REACH-001)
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

## Next Steps
- Commit and ship release via `scripts/ship.sh`.
