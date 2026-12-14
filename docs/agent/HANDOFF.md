# Handoff (2026-12-14T17:15:00Z — RELEASE v0.9.0)

## 1. Machine Synchronization & Database Status
- **Product**: **KuraCode** (Canonical version **v0.9.0**)
- **State**: Windows 11 repository (`G:\Code-Works\KuraCode`) reconciled with `origin/main` (`4b68202` Sync v2 & security fixes, `66ae7fa` CI repairs, `bea3d60`/`4950169` Supabase keep-alive, PR #52 dependency updates).
- **Database Status**:
  - Direct connection to Supabase PostgreSQL pooler verified (`aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`).
  - Applied `20261214000001_sync_v2.sql` (`kuracode_sync_rev`, `client_updated_at`, `rev`, `purged_at`, `device_auth_sessions` with RLS) and `20261214000002_keepalive_heartbeat.sql` (`keepalive_heartbeat` with RLS).
  - Updated `docs/setup/supabase-run-this.sql` and `scripts/run-migrations.ts` so `is_workspace_member`/`can_edit_workspace`/`is_workspace_admin` stay `SECURITY DEFINER` and regional pooler hosts connect over IPv4.
  - `pnpm supabase:keepalive` & `pnpm supabase:keepalive:check` verified cleanly (`beat #1` written).

## 2. Core Fixes & Release Updates Completed
1. **Toolchain & Typecheck Alignment (TS 7.0.2 & React 19)**:
   - Added `"types": ["node"]` to `packages/config`, `packages/adapters`, and `packages/api` tsconfigs.
   - Updated `useRef<ReturnType<typeof setTimeout> | undefined>(undefined)` in `packages/web/src/App.tsx`.
   - Typed `chrome.storage.local.get(...)` cast in `packages/extension/e2e/two-user-walkthrough.spec.ts`.
   - Added server DB env keys to `ServerConfigSchema` (`packages/config/src/schema.ts`), clearing all `check-doc-drift.ts` warnings.
2. **Pre-Bundled API & Release Alignment (v0.9.0)**:
   - Rebuilt `packages/api/api/index.js` cleanly with esbuild.
   - Bumped monorepo version to `0.9.0`, promoted `CHANGELOG.md` `[Unreleased]` to `[0.9.0]`, refreshed `ContentPages.tsx`, `prerender-pages.ts`, `store/*`, `STORE_POLICY_AUDIT.md`, `SOURCE_BUILD_INSTRUCTIONS.md`, `security.txt`, and `sitemap.xml`.

## 3. Open Owner Action Items (Live Production Env)
- `https://api.genioussonu.me/readyz` currently returns HTTP 503 (`"database":{"status":"unhealthy","error":"not_configured"}`).
- Follow `docs/OWNER_CHECKLIST.md` §0.8 to ensure `JWT_SECRET`, `DATABASE_URL`/`SUPABASE_DB_PASSWORD`, and `SUPABASE_URL`/`SUPABASE_ANON_KEY` are configured in Vercel `kuracode-api` Production settings and redeploy, then upload the `v0.9.0` store packages.
