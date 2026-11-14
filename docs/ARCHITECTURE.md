# KuraCode System Architecture Specification

**Product:** KuraCode (Browser Extension, Web App, PWA, Backend)  
**Version:** 1.0.0 | **Date:** 2026-11-05  
**Canonical Domain:** `https://www.genioussonu.me/extensions/kuracode`

---

## 1. Architectural Philosophy

KuraCode is built on a **Local-First, Zero-Friction, High-Trust** foundation:
1. **Local-first source of truth:** Every user device maintains a fully functional local replica in IndexedDB. The extension functions with zero degradation when offline or without an account.
2. **Opt-in data transmission:** Nothing leaves the client device until the user explicitly connects an account, activates sync, or creates a share.
3. **Multi-device convergence:** Replicas converge deterministically using Hybrid Logical Clocks (HLC) and field-level merge algorithms without silent data loss.
4. **Defense in depth:** Security boundaries isolate web pages, extension background workers, and cloud tenancy.

---

## 2. System Overview & Component Topology

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│                                CLIENT SURFACES                                   │
│                                                                                  │
│  ┌─────────────────────────┐   ┌────────────────────────┐   ┌─────────────────┐  │
│  │   Chromium Extension    │   │   Firefox Extension    │   │  Web App / PWA  │  │
│  │  (Chrome, Edge, Brave)  │   │   (Desktop + Android)  │   │  (React + Vite) │  │
│  │   MV3 Service Worker    │   │    MV3 Background JS   │   │  Service Worker │  │
│  └───────────┬─────────────┘   └───────────┬────────────┘   └────────┬────────┘  │
│              │                             │                         │           │
│              └──────────────────────┬──────┴─────────────────────────┘           │
│                                     │                                            │
│                       ┌─────────────▼──────────────┐                             │
│                       │    Shared UI & Logic Core  │                             │
│                       │   (@kuracode/ui & shared)  │                             │
│                       │  IndexedDB + Durable Outbox│                             │
│                       └─────────────┬──────────────┘                             │
└─────────────────────────────────────┼────────────────────────────────────────────┘
                                      │ TLS 1.3 / WSS
                                      │ Authorization: Bearer <AccessToken>
┌─────────────────────────────────────▼────────────────────────────────────────────┐
│                             BACKEND SERVICES                                     │
│                                                                                  │
│  ┌─────────────────────┐  ┌───────────────────────┐  ┌────────────────────────┐  │
│  │   Auth & OIDC Edge  │  │  Realtime Sync Engine │  │ Quick-Code & Share Hub │  │
│  │ (PKCE, Token Family)│  │ (WebSocket, HLC Merge)│  │(Rate Limit, Const-Time)│  │
│  └──────────┬──────────┘  └───────────┬───────────┘  └───────────┬────────────┘  │
│             │                         │                          │               │
│             └─────────────────────────┼──────────────────────────┘               │
│                                       │                                          │
│                       ┌───────────────▼──────────────┐                           │
│                       │     Durable PostgreSQL Store │                           │
│                       │    Row-Level Security (RLS)  │                           │
│                       │   Append-Only Change Journal │                           │
│                       └──────────────────────────────┘                           │
└──────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Authentication Flow per Surface

### 3.1 Browser Extensions (Chromium & Firefox)
- **Standard Protocol:** OAuth 2.0 + OpenID Connect (OIDC) using **PKCE (Proof Key for Code Exchange)** with SHA-256 code challenge (`code_challenge_method=S256`) and cryptographically random `state` and `nonce`.
- **Identity API Flow:**
  - **Chromium:** Invokes `chrome.identity.launchWebAuthFlow({ url, interactive: true })`. Redirect URI: `https://<extension-id>.chromiumapp.org/auth/callback`.
  - **Firefox:** Invokes `browser.identity.launchWebAuthFlow({ url, interactive: true })`. Redirect URI: `https://<gecko-id>.extensions.allizom.org/auth/callback` or `moz-extension://<uuid>/auth/callback`.
- **Fallback Web Bridge:** If `launchWebAuthFlow` is restricted, the extension opens `https://www.genioussonu.me/extensions/kuracode/auth/extension-bridge`, authenticates the user, generates a single-use short-lived authorization code (60s TTL), and returns it via an extension message channel.

### 3.2 Web App & PWA
- Standard authorization code flow with PKCE. Tokens issued with secure `HttpOnly`, `SameSite=Lax`, `Secure` session cookies protecting against XSS token exfiltration.

### 3.3 Token Lifecycle & Family Rotation
- **Access Token:** Short-lived JWT (15 minutes), containing user ID, device ID, and tenant roles.
- **Refresh Token:** Long-lived opaque token (30 days) stored exclusively in `chrome.storage.local` within the background worker (inaccessible to content scripts and DOM).
- **Family Reuse Detection:** Every refresh operation rotates the refresh token. If a previously invalidated refresh token is presented, the entire session family for that device is immediately revoked to neutralize token theft.

---

## 4. Real-Time Sync & Convergence Protocol

### 4.1 Local Storage Architecture
- Local storage engine is built on **IndexedDB** wrapped in a lightweight reactive interface (`packages/extension/src/shared/idb-storage.ts`).
- Requests `navigator.storage.persist()` on installation to prevent browser cache eviction.
- Storage stores: `snippets`, `snippet_versions`, `groups`, `clipboard_items`, `outbox`, `sync_cursor`.

### 4.2 Durable Outbox & Reconnection Delta
```
Local Mutation → Write IndexedDB (State) → Insert Outbox Record (Unsynced)
                                                      │
                            ┌─────────────────────────┴────────────────────────┐
                            ▼                                                  ▼
                  Online (WebSocket Active)                         Offline / Reconnecting
                            │                                                  │
                Push Mutation via WebSocket                          Queue in Durable Outbox
                            │                                                  │
                Server Acknowledges (HLC)                            On Reconnect: Fetch Delta
                            │                                        Server Cursor → Local Catchup
                  Remove from Outbox                                 Flush Pending Outbox
```

### 4.3 Conflict Resolution: Hybrid Logical Clocks (HLC)
- Every mutation carries an HLC timestamp consisting of `(physical_time_ms, logical_counter, node_id)`.
- **Field-Level Merge:** Edits on different fields (e.g., Device A changes `title`, Device B updates `tags`) merge automatically without conflict.
- **Concurrent Field Edits:** The higher HLC wins for the field value, while prior versions are preserved in `snippet_versions` so users can inspect diffs and revert.
- **Tombstones:** Deleted items receive a `deleted_at: HLC` tombstone retained for 30 days, preventing race-condition resurrection.

---

## 5. Unified Snippet Model, Duplicate Handling & Smart Views (MODEL-001)

### 5.1 Single Content Type Philosophy
KuraCode has **ONE** content type across all clients, extensions, APIs, and databases: **Snippets**.
- **Saved on purpose:** Snippets are captured only through intentional user actions: Save selection (hotkey, context menu, inline `<pre>` button), "+ Save clipboard" (toolbar button or shortcut that reads the clipboard strictly on user gesture), or the "Paste to save" box.
- **Zero background listeners:** No clipboard watchers, no periodic clipboard polling, and no automatic capture exist.
- **Kept until deleted:** Snippets are permanent records until the user explicitly moves them to Trash. Automatic purge applies solely to items already in Trash.

### 5.2 Snippet Metadata & Duplicate Handling (`DUP-*`)
Every snippet carries:
1. `origin`: Metadata tracking how the snippet was created (`selection`, `code_block`, `paste`, `import`, `desktop_hotkey`, `shared_import`).
2. `content_hash`: Deterministic hash computed over normalized snippet text.
   - **Whitespace normalization:** Line endings (`\r\n` / `\r` / `\n`) and trailing/surrounding whitespace are normalized for comparison only. Stored snippet code retains byte-exact formatting.
   - **Workspace Scoping:** Duplicate matching is strictly scoped to the active workspace.
   - **Resolution Flow:** When an identical hash is detected, KuraCode presents an "Already saved" prompt offering **[Open]**, **[Save anyway]**, and **[Cancel]**. Configurable behavior allows users to Ask (default), Always allow, or Skip duplicates.

### 5.3 Smart Views: Unsorted (`UNS-*`)
- **Unsorted** is a computed smart view of snippets that have no collection/group and no tags.
- It is not a physical folder; quick saves land here automatically in the active workspace.
- The UI provides instant filtering for Unsorted items, accompanied by a toast offering `[Undo]` and `[Move to group]`.

### 5.4 Trash Retention & Soft Delete (`TRASH-*`)
- Deleting a snippet performs a soft delete by timestamping `deleted_at: now()`.
- Users can restore items from Trash or delete them permanently.
- A configurable retention window (7 days, 30 days default, 90 days) safely purges items that the user already deleted.

### 5.5 Backward Compatibility & Migration (`MIG-*`)
- **Server Expand-Contract:** The `clipboard_items` database table and sync mutations remain active for older client versions. Older writes are flagged `legacy_clipboard`.
- **Client Migration:** Client-side migration converts unexpired clipboard items into snippets with `origin: paste` in Unsorted. Flagged secrets are marked local-only. A one-time dismissible banner informs the user.

---

## 6. Quick-Share Code Engine

### 6.1 Format & Security Baseline
- **Format:** 4-digit cryptographically generated random code (`0000` to `9999`) using `crypto.getRandomValues`.
- **Lifespan:** Default 15 minutes (configurable up to 24 hours).
- **Claim Limits:** Single-claim by default.
- **Brute-Force Resistance:**
  - Strict IP rate limiting: maximum 5 failed attempts per IP per 10 minutes.
  - Constant-time string comparison (`timingSafeEqual`) prevents side-channel timing attacks.
  - Automatic expansion to 6 digits (`000000` - `999999`) when active global codes exceed 5,000.

---

## 7. Workspaces & Role-Based Access Control (RBAC)

### 7.1 Tenant Model
- Every user has an isolated **Personal Space** and optional **Workspaces**.
- Workspace data is partitioned at the database layer with strict foreign keys and Postgres Row-Level Security (RLS).
- Zero cross-tenant leakage: queries filter by `workspace_id = auth.current_workspace()`.

### 7.2 Permission Matrix

| Role | View Snippets | Add / Edit Snippets | Delete Snippets | Invite Members | Admin / Billing | Transfer Ownership |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Owner** | Yes | Yes | Yes | Yes | Yes | Yes |
| **Admin** | Yes | Yes | Yes | Yes | Yes | No |
| **Editor** | Yes | Yes | Own snippets only | No | No | No |
| **Commenter** | Yes | Notes / suggestions only | No | No | No | No |
| **Viewer** | Yes | No | No | No | No | No |

---

## 8. Technology Choices & Free-Tier Hosting (Nov 2026 Audit)

| Component | Selected Approach | Evaluated Alternative | Decision & Free-Tier Verification (Nov 2026) |
| :--- | :--- | :--- | :--- |
| **Auth & Database** | **Supabase Postgres + Auth + RLS** | Self-hosted Better-Auth + Neon | Free tier provides 50,000 MAU, 500 MB database, automated daily backups, social OAuth (Google, GitHub), and native RLS. Verified Nov 2026. |
| **Realtime Channel** | **Supabase Realtime (WebSockets)** | Cloudflare Durable Objects | 200 concurrent connections free tier, broadcast channels, presence tracking. Seamless fallback to polling/REST. |
| **Local Storage** | **IndexedDB (via idb-storage)** | LocalStorage / chrome.storage.local | IndexedDB handles 50,000+ snippets without memory bloat; supports blob attachments and transactions. |
| **UI Components** | **Reusable Design System (`packages/ui`)** | Monolithic inline CSS | Token-driven CSS variables, WCAG AA contrast, shared across popup, side panel, web app, and PWA. |

---

## 9. Unified Session Architecture & Real-Time Sync Protocol (FIX-SESSION-SYNC-001)

### 9.1 Device Code Flow & Token Lifecycle
1. **Initiation (`POST /api/auth/device/code`):**
   - Client generates PKCE S256 code challenge and code verifier.
   - Server mints an unambiguous 8-character user code (`XXXX-XXXX`) and device session ID (expires in 10 minutes).
   - Extension background worker persists `kuracode.pending_login.v1` in `chrome.storage.local` and drives polling.
2. **Approval (`POST /api/auth/device/approve`):**
   - Web app user verifies and approves the device code.
   - Server attaches authenticated identity and generates an access token (`kura_at_...`, 1-hour lifetime) and refresh token (`kura_rt_...`, 30-day lifetime).
3. **Redemption & Single-Use Safety (`POST /api/auth/device/token`):**
   - RFC 8628 single-use enforcement: subsequent standard polls after redemption return HTTP 400.
   - Network drop resilience: a 30-second bounded idempotent redemption window allows retrying with the same PKCE verifier (`isRetry: true`) if the initial response was lost in transit.
4. **Token Rotation & Revocation:**
   - Token refresh (`POST /api/auth/refresh`) rotates the refresh token with a 30-second grace window to handle concurrent requests without dropping sessions.
   - Device revocation (`POST /api/auth/revoke`) immediately blacklists the device ID; subsequent access token checks reject with HTTP 401.
5. **Storage Security:**
   - Tokens are stored exclusively in `chrome.storage.local` in the extension and securely in memory / session cookies on the web app. Never stored in insecure `localStorage`.
   - Zero tokens or secrets are logged in production or tests.

### 9.2 Real-Time Bidirectional Sync Protocol
1. **Deterministic Personal Workspace Mapping Invariant:**
   - Every authenticated user's personal space is deterministically mapped across the API, web app, and extension:
     `ws_personal_${fnv1a(userId)}`
   - Eliminates workspace ID mismatch between local-only mode (`null`/`ws_personal`) and cloud workspaces.
2. **Sync Endpoints:**
   - `GET /api/sync/pull`: Returns scoped user snippets, workspaces, and server timestamp.
   - `POST /api/sync/push`: Ingests snippet upserts and soft-delete tombstones (`deletedAt`).
3. **Convergence & Latency (< 2s budget):**
   - Field-level merge with Last-Write-Wins based on `updatedAt` timestamps.
   - Tombstone precedence prevents deleted snippets from reviving.
   - Extension triggers background sync via debounced `chrome.storage.onChanged` listener (1200ms) on snippet changes and upon login.
   - Web app executes active sync pull on 1500ms visibility interval and window focus.
4. **Tenant & Data Isolation:**
   - Every sync query and mutation is strictly scoped to the authenticated `user.id`. User B cannot read, push to, or tamper with User A's snippets or workspace.


