# KuraCode Stuck Protocol Log (TASK FIX-SYNC-ROOT-001)

Date: 2026-11-21T17:22:00Z  
Task: `FIX-SYNC-ROOT-001` (Superseding `FIX-SESSION-SYNC-001` and `FIX-WORKSPACE-SYNC-001`)

## 1. Minimal Reproduction & Rung 1 (Failing Step Isolation)
- **Symptom**: User reports: "Save something with the extension: it must appear in the web app in real time. Save from another device on the same account: it must appear in the web app and in the extension, and vice versa. Main working things are not working properly. Earlier fixes were reported done but the problem persists."
- **Rung 1 Execution**: Re-read the full pipeline from client to server. Analyzed how `packages/api` is executed in production on Vercel (`api.genioussonu.me`).
- **Rung 2 Execution (Measurement instead of guessing)**:
  - Instrumented production endpoints: `/healthz` (200), `/readyz` (200), `/unknown` (404), CORS (204).
  - Probed live Supabase database via direct PostgreSQL pooler (`aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`).
  - Result: `public.snippets` count was **0**! `public.sync_change_log` count was **0**!
  - Checkpoint audit: C1..C4 succeed locally, but C5 (Auth) and C7 (Server Write to DB) fail on real serverless production.

## 2. Hypothesis Ranking (Rung 3)
1. **Hypothesis 1 (Confirmed): Ephemeral In-Memory Storage on Serverless Runtime.**
   - `packages/api/src/sync.ts` stored snippets and workspaces in JavaScript `Map` objects (`userSnippets`, `userWorkspaces`). On Vercel, requests are dispatched to ephemeral, stateless serverless lambda instances. Writes to instance A are not visible to instance B.
2. **Hypothesis 2 (Confirmed): Zero Database Persistence in API Sync Handler.**
   - `SyncManager.push` and `SyncManager.pull` never interacted with Supabase PostgreSQL or PostgREST. No `INSERT` or `SELECT` SQL queries were ever executed on the real database.
3. **Hypothesis 3 (Confirmed): Ephemeral Token Storage Across Serverless Instances.**
   - `DeviceAuthManager` stored access tokens (`kura_at_...`) in a local `activeSessions` Map in RAM. When the extension sent a sync request to a different Vercel container, the token could not be verified in memory, causing HTTP 401 `session_invalid` and the "Not connected (Local-only)" symptom.

## 3. Alternative Mechanism & Architecture Fix (Rung 6 & Rung 7)
- **Mechanism A (Stateless Signed JWT Token for Device Auth)**:
  - Mint HMAC-SHA256 signed JWT tokens containing `{ userId, email, name, provider, deviceId, exp, iat }` signed with `ALTCHA_HMAC_KEY` / `JWT_SECRET`.
  - Every serverless instance verifies the token statelessly in 0.1ms without external network calls or in-memory dependency.
- **Mechanism B (Database Persistence via Supabase PostgREST / PostgreSQL)**:
  - Upgrade `SyncManager` to persist all pushed snippets and workspaces directly to Supabase (`public.snippets`, `public.workspaces`, `public.sync_change_log`).
  - Fall back gracefully to in-memory maps in disconnected test environments.
  - Queries in `SyncManager.pull` read from the central database, guaranteeing that items pushed from Extension A are immediately returned to Web App and Device B.
- **Mechanism C (Monotonic Checkpoint Tracking C1..C12 & Sync Doctor)**:
  - Implement Sync Health & Diagnostics modal with "Copy sync diagnostics" exporting content-free JSON.
