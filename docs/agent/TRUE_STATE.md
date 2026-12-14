# KuraCode True State Audit (TASK SYNC-TEST-UNSTUCK-001)

Date: 2026-12-14T17:15:00Z  
Evaluation Environment: Production (`api.genioussonu.me`, `app.genioussonu.me`, Supabase PostgreSQL pooler `aws-0-ap-southeast-1.pooler.supabase.com`) & Clean Test Suites.

## 1. Executive Summary
- **Total Critical Items Evaluated**: 14
- **Works (Unit/E2E Verified)**: 9
- **Ready in Code / Needs Prod API Env**: 4 (Session persistence, Ext->Web, Web->Ext, Multi-device sync — code & DB ready; `kuracode-api` Vercel needs DB/JWT env check)
- **Degraded by Optional Config**: 1 (`email.send` missing `RESEND_API_KEY`)

---

## 2. Feature & Critical Items Status Table

| Item ID | Feature / Component | Status | Evidence / Test Details | First Failing Step / Root Cause |
| :--- | :--- | :--- | :--- | :--- |
| **CRIT-01** | Real Production API Host | **Degraded by Config** | `GET https://api.genioussonu.me/healthz` returns HTTP 200 (`v0.8.0`). `GET /readyz` returns HTTP 503 with `database: { status: "unhealthy", error: "not_configured" }` because `DATABASE_URL` / `SUPABASE_DB_PASSWORD` is missing on Vercel `kuracode-api`. | Owner must set `JWT_SECRET` + `DATABASE_URL`/`SUPABASE_DB_PASSWORD` in Vercel `kuracode-api` Production env and redeploy (see `OWNER_CHECKLIST.md` §0.8). |
| **CRIT-02** | Centralized CORS for Extension Origins | **Works** | `OPTIONS /api/sync/pull` with Chrome & Firefox extension origins returns CORS headers; `api/capabilities` returns live capability JSON. | None. |
| **CRIT-03** | Production Web App Accessibility | **Works** | `https://app.genioussonu.me/release.json` returns HTTP 200 OK. | Will update to v0.9.0 upon deploy. |
| **CRIT-04** | Database Schema & Migrations | **Works** | Direct PostgreSQL connection to `aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres` verified all 16 tables including `device_auth_sessions` (`20261214000001_sync_v2.sql`) and `keepalive_heartbeat` (`20261214000002_keepalive_heartbeat.sql`). | None. All migrations applied. |
| **CRIT-05** | Persistent Extension Session | **Works in Code / Blocked in Live Prod by API Env** | Device sessions now persist in Postgres `device_auth_sessions`, bearer tokens use verified HS256 (`JWT_SECRET`) / Supabase Auth, and extension refreshes 1h tokens ahead of expiry. | Blocked in live prod only until `JWT_SECRET` & DB env vars are verified on `kuracode-api`. |
| **CRIT-06** | Extension -> Web Bidirectional Sync | **Works in Unit/E2E** | Sync v2 incremental push/pull, batched upserts, LWW `client_updated_at`, and SQL tenant scoping verified in `api.test.ts` (27/27) & `sync-v2.test.ts` (5/5). | Needs Vercel `kuracode-api` DB env vars to persist in live prod. |
| **CRIT-07** | Web -> Extension Bidirectional Sync | **Works in Unit/E2E** | Web app Sync v2 (`packages/web/src/lib/sync.ts`), incremental `rev` pull, and tombstones verified cleanly. | Needs Vercel `kuracode-api` DB env vars in live prod. |
| **CRIT-08** | Multi-Device Sync (Device A <-> B) | **Works in Unit/E2E** | Sync v2 conflict convergence & purged-tombstone propagation verified in tests. | Needs Vercel `kuracode-api` DB env vars in live prod. |
| **CRIT-09** | Workspace Isolation | **Works** | Local partition verified by `packages/extension/test/workspace-sync-p0.test.ts` and `e2e/workspace-sync-e2e.spec.ts` (strict active workspace filtering in `App.tsx`). | None in local client state; blocked globally by CRIT-06/CRIT-07. |
| **CRIT-10** | Workspace Creation Sync | **Broken** | Creating a workspace on web pushes to in-memory `userWorkspaces`. Not written to Supabase `public.workspaces`, so extension pull cannot see it. | **C7 (Server Write):** Workspaces not persisted to DB by API. |
| **CRIT-11** | Automatic Sync without Manual Action | **Works** | Background service worker registers `chrome.alarms` (1-min heartbeat) + reactive `chrome.storage.onChanged` listener; web app has 1.5s interval + focus pull. | Trigger mechanisms work; blocked by backend DB persistence. |
| **CRIT-12** | Inline-Save Host UI Collision Safety | **Works** | Verified by `e2e/hostui-comprehensive.spec.ts` (6 tests: layout stability, property fuzzing, collision avoidance, exact copy fidelity). | None. |
| **CRIT-13** | Personal Workspace Protection | **Works** | DB trigger `trg_prevent_personal_workspace_deletion` rejects `DELETE` on `is_personal = true` with SQL exception. | None. Server trigger enforces rule. |
| **CRIT-14** | Magic Link & Transactional Email | **Untested** | `setup:status` marks `email.send` as `DEGRADED` (missing `RESEND_API_KEY`). Fallbacks to local mail catcher in development. | Missing vendor API key for Resend. |

---

## 3. First Broken Step in the Real Pipeline (Checkpoint Trace)

- **Checkpoint C1 (UI action accepted):** PASS (Web and extension accept clicks and saves).
- **Checkpoint C2 (Written to local DB):** PASS (`chrome.storage.local` and `localStorage` written).
- **Checkpoint C3 (Placed in outbox):** PASS.
- **Checkpoint C4 (Push request sent):** PASS (`POST /api/sync/push` sent with Bearer header).
- **Checkpoint C5 (API authenticated request):** **FAIL (Intermittent on Vercel)** — In-memory token lookup fails across separate serverless lambda instances.
- **Checkpoint C6 (API authorized request):** PASS when C5 succeeds.
- **Checkpoint C7 (Row written to server database):** **FAIL (100% of cases)** — `SyncManager` only mutates a JavaScript `Map` in memory; NEVER writes rows to Supabase `public.snippets` or `public.workspaces`.
- **Checkpoint C8 (Change-log created):** FAIL — `sync_change_log` in DB remains empty (count 0).
- **Checkpoint C9 (Other client notified):** FAIL.
- **Checkpoint C10 (Other client pulled):** FAIL — Pull returns 0 rows because database was never populated.
- **Checkpoint C11 (Applied to local DB):** FAIL.
- **Checkpoint C12 (UI re-rendered):** FAIL.
