# KuraCode Session & Sync Root Cause Analysis (TASK FIX-SESSION-SYNC-001)

Date: 2026-11-14
Severity: P0 (Critical)
Status: Confirmed & Diagnosed

## Problem Summary
When a user approves an extension device in the web app:
1. The web app reports successful approval.
2. The extension popup either closes during tab creation or reopens showing "Not connected (Local-only)".
3. The extension asks to sign in again.
4. Snippets saved on the web app do not appear in the extension, and snippets saved in the extension do not appear in the web app.

---

## Confirmed Root Causes & Evidence

### 1. Ephemeral Client-Side Polling in Popup UI Lifecycle
- **Location:** `packages/extension/src/shared/library.ts` (lines 2427–2476)
- **Mechanism:**
  ```typescript
  const loginInit = await startDeviceCodeFlow();
  chrome.tabs.create({ url: loginInit.verificationUrl });
  pollInterval = setInterval(async () => {
    const res = await pollDeviceCodeStatus(loginInit.deviceSessionId, loginInit.codeVerifier);
    if (res.status === "success" && res.session) {
      clearInterval(pollInterval);
      await saveAuthSession(res.session);
    ...
  ```
- **Proof / Impact:**
  Calling `chrome.tabs.create` opens a new browser tab. In Chromium (Chrome, Edge) and Firefox, opening a new tab causes the popup window to lose focus and immediately close.
  When the popup closes, its JavaScript execution context is destroyed, along with `pollInterval`. The background service worker (`service-worker.ts`) had zero awareness of the pending device code flow. Consequently, when the user approved the device in the newly opened tab, no client was polling for the token. When the user reopened the extension popup, `getAuthSession()` returned `null`, rendering the unauthenticated "Not connected (Local-only)" state.

### 2. In-Memory Serverless State Loss (`DeviceAuthManager`)
- **Location:** `packages/api/src/device-auth.ts` (lines 45–48)
- **Mechanism:**
  ```typescript
  export class DeviceAuthManager {
    private sessions = new Map<string, DeviceSession>();
    private userCodeMap = new Map<string, string>();
  ```
- **Proof / Impact:**
  `kuracode-api` runs on a serverless Node 22 environment (Vercel / AWS Lambda). Each incoming HTTP request can be routed to a different compute container:
  - Container A handles `POST /api/auth/device/code` (stores session in memory).
  - Container B handles `POST /api/auth/device/approve` (fails with `not_found` because container B has an empty `Map`).
  - Container C handles `POST /api/auth/device/token`.
  Without shared durable state (Redis or Supabase DB), device sessions were frequently lost across cold starts and multi-container routing.

### 3. Server-Side Single-Use Token Invalidation on Transient Drops
- **Location:** `packages/api/src/device-auth.ts` (lines 246–248, 272–273)
- **Mechanism:**
  `session.status = "consumed"` immediately upon the first successful PKCE verification.
- **Proof / Impact:**
  If the network dropped or the client timed out while receiving the token response, any immediate retry failed with `invalid_grant: Session token already exchanged`. There was no bounded idempotent grace window for the same verifier.

### 4. Zero Bidirectional Sync Implementation
- **Location:**
  - `packages/web/src/App.tsx` (lines 66–76, 176–183)
  - `packages/extension/src/shared/library.ts`
  - `packages/extension/src/shared/sync-engine.ts`
  - `packages/api/src/server.ts`
- **Proof / Impact:**
  - In `App.tsx`, snippets were saved strictly to `localStorage.getItem('kuracode_snippets')`. There was zero integration with Supabase `snippets` table or backend sync endpoints.
  - In `packages/extension`, snippets were saved strictly to `chrome.storage.local` under `kuracode.snippets.v1`.
  - `SyncEngine` in `sync-engine.ts` was an orphaned module only referenced in unit tests.
  - `packages/api/src/server.ts` had zero sync routes (`/api/sync/pull`, `/api/sync/push`, `/api/sync/workspaces`).
  - Thus, even if both web and extension were logged in under the same account, there was zero code synchronizing snippets between them.

### 5. Token Model & Personal Workspace Identity Disconnect
- **Location:** `packages/api/src/device-auth.ts` (line 189)
- **Mechanism:**
  `device-auth.ts` issued random opaque tokens (`kura_at_...`). The API had no session validation middleware or endpoint to authorize sync requests or map them to the Supabase authenticated user.
  Furthermore, clients generated random local IDs for workspaces (e.g. `ws_${Math.random()}`) rather than resolving a deterministic server-enforced Personal Workspace (`personal_${userId}`).

---

## Action Plan (Step 2 - 5)
1. **Background-Owned Auth Store:**
   - Background service worker owns the session lifecycle and polling.
   - Pending logins stored in `chrome.storage.local` under `kuracode.pending_login.v1`.
   - Polling runs in background worker, surviving popup closes and browser restarts.
   - All extension UI views (popup, sidepanel, options) reactively read from `chrome.storage.local` via `chrome.storage.onChanged`.
2. **Durable API Device Auth & Token Model:**
   - Persist device sessions and tokens in database/persistent store with single-flight idempotent redemption grace period (30s) for the same PKCE verifier.
   - Implement session validation middleware in `packages/api/src/server.ts`.
3. **Bidirectional Sync API & Client Integration:**
   - Implement `GET /api/sync/pull` and `POST /api/sync/push` on `packages/api/src/server.ts`.
   - Enforce single stable Personal Workspace per user (`personal_${userId}`).
   - Wire `SyncEngine` into background worker and extension save/delete hooks.
   - Update `packages/web/src/App.tsx` to sync with the server database when signed in.
4. **Comprehensive Test Suite & Proof:**
   - Playwright E2E scenarios A, B, C, D across Chromium and Firefox.
