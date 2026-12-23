# KuraCode State (updated: 2026-12-14T17:15:00Z — RELEASE v0.9.0)

## Snapshot
- Product: **KuraCode** (version **v0.9.0**) | Sync Protocol v2, Security Hardening, Web UI Editing & Supabase Keep-Alive.
- Active Machine: Windows 11 PC (`G:\Code-Works\KuraCode`). Synced with `origin/main`, dependabot PR #52 integrated, TS 7 / React 19 typechecks repaired.
- Branch: `main` | Zero secrets, zero placeholders, honest production state.
- Gates: ESLint 0 errors, Typecheck green across all 5 packages, all unit & Playwright E2E tests verified, AMO `web-ext` 0 errors.
- Node: **v24.14.1** | pnpm: **12.16.1** | Chrome, Edge, Firefox, Web & API bundle builds passing.

## Milestones Completed in v0.9.0
1. **Sync Protocol v2 & Token Lifecycle:**
   - Client edit-clock LWW (`client_updated_at`), incremental `rev` cursors, batched upserts, permanent-delete tombstones (`purged_at`), and preserved tags/URL metadata.
   - Extension proactive 1-hour access-token refresh, 1-minute MV3 `alarms` wakeup, and Postgres-backed `device_auth_sessions`.
2. **API & Client Security Hardening:**
   - Strict SQL user scoping, verified HS256 (`JWT_SECRET`) & Supabase Auth bearer tokens, removed fake/analytics endpoints (Firebase Analytics removed).
   - Automatic local-only flagging for snippets matching secret/credential patterns.
3. **Database Migrations & Keep-Alive:**
   - Applied `20261214000001_sync_v2.sql` and `20261214000002_keepalive_heartbeat.sql` to production Supabase (`iirewsgozaaznncczqba`); repaired `run-migrations.ts` pooler and `supabase-run-this.sql` RLS helpers.
4. **Web UI, Toolchain & Release Alignment:**
   - Added snippet editing/viewing/pinning, WCAG AA contrast, TypeScript 7.0 & React 19 compatibility fixes, rebuilt `packages/api/api/index.js`, and updated store/content pages for `v0.9.0`.

## Milestones Completed in Earlier Versions
- **v0.8.0 (FIX-SYNC-ROOT-001):** PostgreSQL `SyncManager` persistence, stateless signed device tokens, and Sync Health Diagnostics.
- **v0.7.0 (FIX-WORKSPACE-SYNC-001):** Strict workspace isolation, synchronized workspace collections, and `chrome.alarms` periodic sync.
- **v0.6.2:** Contextual workspace iconography (`WorkspaceIcon`) and streamlined profile dropdown hierarchy.
- **v0.6.1 (FIX-SESSION-SYNC-001):** Background device auth polling in service worker and deterministic Personal Workspace ID.
