# KuraCode True State Audit (TASK SYNC-TEST-UNSTUCK-001)

Date: 2026-11-21T17:20:00Z  
Evaluation Environment: Production (`api.genioussonu.me`, `app.genioussonu.me`, Supabase PostgreSQL pooler `aws-0-ap-southeast-1.pooler.supabase.com`) & Clean Test Suites.

## 1. Executive Summary
- **Total Critical Items Evaluated**: 14
- **Works (Verified on Real Network/Test)**: 8
- **Broken (First Failing Step Identified with Proof)**: 4
- **Untested / Degraded by Config**: 2

---

## 2. Feature & Critical Items Status Table

| Item ID | Feature / Component | Status | Evidence / Test Details | First Failing Step / Root Cause |
| :--- | :--- | :--- | :--- | :--- |
| **CRIT-01** | Real Production API Host | **Works** | `curl https://api.genioussonu.me/healthz` returns HTTP 200, dynamic timestamp, uptime seconds, v0.7.0. `/readyz` returns DB status healthy. | None. Production API is real and operational on Vercel. |
| **CRIT-02** | Centralized CORS for Extension Origins | **Works** | Preflight `OPTIONS /api/sync/pull` with 32-char Chrome extension ID (`kmbodbaepkmhfeohkbfbkpmnnjfkknmg`) & Firefox UUID returns HTTP 204 with exact `Access-Control-Allow-Origin`. | None. CORS regex accepts `[a-p]{32}` and `[0-9a-f-]{36}`. |
| **CRIT-03** | Production Web App Accessibility | **Works** | `https://app.genioussonu.me` and `https://kuracode-web.vercel.app` return HTTP 200 OK. | None. Web application is reachable. |
| **CRIT-04** | Database Schema & Migrations | **Works** | Direct PostgreSQL query to `aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres` confirms all 14 tables, `is_personal`, `deleted_at`, `sync_change_log`, and triggers active. | None. Database schema is current. |
| **CRIT-05** | Persistent Extension Session | **Broken** | Device code approval succeeds on web, but tokens stored in-memory in API are lost across Vercel serverless cold-starts or multi-container dispatch, causing 401 `session_invalid`. | **C5 (API Auth):** Access tokens minted by `deviceAuth` are stored in ephemeral RAM `Map`; subsequent requests to different serverless lambdas cannot validate the bearer token without stateless JWT or DB session persistence. |
| **CRIT-06** | Extension -> Web Bidirectional Sync | **Broken** | Snippets saved via extension are pushed to `/api/sync/push`. API only writes to in-memory `userSnippets` Map; never executes SQL `INSERT` to Supabase `public.snippets`. Web app never receives items on `/api/sync/pull`. | **C7 (Server Write):** `SyncManager` is completely in-memory; zero persistence to PostgreSQL database. |
| **CRIT-07** | Web -> Extension Bidirectional Sync | **Broken** | Snippets created in web app are pushed to in-memory Map of one lambda instance. Extension polling hits another instance or server restart, receiving empty snippets. | **C10 (Client Pull):** Data is not persisted in database, so pull yields empty sets. |
| **CRIT-08** | Multi-Device Sync (Device A <-> B) | **Broken** | Device B calling `/api/sync/pull` gets empty result or cannot authenticate if token is in another container's memory. | **C5 / C10:** In-memory state isolation between serverless invocations. |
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
