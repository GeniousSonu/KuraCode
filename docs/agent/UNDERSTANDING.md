# KuraCode — UNDERSTANDING (Phase 0)

Author: Claude (audit session). Date: 2026-12-10.
Method: read every Markdown doc, every package manifest, all three extension
manifests, CI workflows, migrations, `.env.example`, and the full source of
`packages/{api,config,extension,web}`; probed the live hosts read-only; ran the
API bundle locally. Nothing below is taken from a doc's "DONE"/"VERIFIED" mark.

## 1. What the product is

KuraCode saves code snippets off any webpage and keeps them in sync for one
person across devices. Three surfaces:

- **Browser extension** (MV3; Chrome, Edge, Firefox) — the capture surface.
  Inline "Save" button on `<pre>`/code blocks, selection hotkey
  (Ctrl/Cmd+Shift+S), context menu, "paste to save". Popup + side panel are the
  library UI. Local-first: everything works signed out.
- **Web app** `app.genioussonu.me` (Vite + React) — library dashboard, device
  approval page, public content pages (privacy, permissions, download,
  changelog), Supabase Google/GitHub sign-in.
- **API** `api.genioussonu.me` (`packages/api`, one Node function on Vercel) —
  device-code auth, `/api/sync/{pull,push,diagnostics}`, health, ALTCHA,
  and a set of stub endpoints.
- `www.genioussonu.me` is the owner's portfolio/product site (separate).
- Data store: Supabase Postgres (`workspaces`, `snippets`, `sync_change_log`, …).

Domain language: **Workspace** is the UI term; every user gets one personal
workspace. (Code and DB still call it `Personal Space`; the product term is
`Personal` — a real inconsistency, item D1 below.)

## 2. Where each piece lives

| Concern | File |
| --- | --- |
| Typed URLs, support email, CORS allow-lists, plans, capability registry | `packages/config/src/{urls,cors,plans,capabilities}.ts` |
| Personal-workspace id derivation (`ws_personal_${fnv1a(userId)}`) | `packages/config/src/hash.ts` |
| API routing, CORS, health, stubs | `packages/api/src/server.ts` |
| Device-code flow, token mint/validate/refresh/revoke | `packages/api/src/device-auth.ts` |
| Server sync (pull/push/diagnostics) | `packages/api/src/sync.ts` |
| Postgres pool + `queryDb` | `packages/api/src/db.ts` |
| Extension capture + inline button placement | `packages/extension/src/content/{capture,placement-engine,collision-guard,toolbar-detector}.ts` |
| Extension local store (`chrome.storage.local`) | `packages/extension/src/shared/storage.ts` |
| Extension auth (PKCE, device flow, session storage) | `packages/extension/src/shared/auth.ts` |
| Extension sync (the real one) | `packages/extension/src/shared/sync-client.ts` |
| Extension sync engine (HLC/outbox — **dead code**) | `packages/extension/src/shared/sync-engine.ts` |
| Background worker (polling, sync triggers, menus) | `packages/extension/src/background/service-worker.ts` |
| Library UI logic (2941 lines) | `packages/extension/src/shared/library.ts` |
| Web app shell, workspace switching, dashboard | `packages/web/src/App.tsx` |
| Device approval page | `packages/web/src/DeviceApprove.tsx` |
| Supabase client + OAuth | `packages/web/src/lib/supabase.ts` |
| Schema | `supabase/migrations/*` (stale) + `docs/setup/*.sql` (authoritative) |

## 3. How sign-in is supposed to work (device-code / RFC 8628)

1. Extension generates PKCE (S256) and `POST /api/auth/device/code`
   `{codeChallenge, clientName}`; server returns `deviceSessionId`, an 8-char
   `XXXX-XXXX` user code, and `verificationUrl =
   app.genioussonu.me/device?code=…`.
2. Extension persists `kuracode.pending_login.v1` in `chrome.storage.local`,
   opens the verification tab, and the **background** worker polls.
3. Web app: user signs in with Google/GitHub via Supabase, opens `/device`,
   reads session state from `GET /api/auth/device/session?code=`, clicks
   Approve → `POST /api/auth/device/approve {userCode, approve, user}`.
4. Server mints an HS256 JWT access token (`kura_at_…`, 1 h) and an opaque
   refresh token (`kura_rt_…`, 30 d).
5. Extension's poll `POST /api/auth/device/token {deviceSessionId,
   codeVerifier}` verifies PKCE and returns the session once; a 30 s idempotent
   retry window covers a dropped response. Session is stored in
   `chrome.storage.local` under `kuracode.auth_session.v1`.
6. `POST /api/auth/refresh` is meant to rotate tokens; `POST /api/auth/revoke`
   to kill a device.

## 4. How a snippet is supposed to travel

Save in extension → `chrome.storage.local` (`kuracode.snippets.v1`) →
`chrome.storage.onChanged` (1200 ms debounce) wakes the background worker →
`executeBidirectionalSync()` → `POST /api/sync/push` (whole local set, Bearer
token) → server upserts `public.snippets` + appends `public.sync_change_log` →
other client calls `GET /api/sync/pull` (on worker start, on a 1-minute alarm,
on web focus/interval) → merge by `updatedAt` → write local store → UI renders.
Workspaces ride the same push/pull payload. Deletes are soft
(`deletedAt` tombstone).

## 5. How workspaces are supposed to work

One deterministic personal workspace per user, id `ws_personal_<fnv1a(userId)>`,
created/kept by the server on every pull and push; the same id is derived
independently by extension, web app and API from the user id, so all three agree
without a handshake. Other workspaces are user-created, owner-scoped, soft
deletable (Personal is protected by a DB trigger). Snippets carry `workspaceId`;
every list, search, count, group, tag, trash and Unsorted view is supposed to
filter on the active workspace. Roles (Owner/Admin/Editor/Commenter/Viewer) are
specified in `docs/ARCHITECTURE.md` §7.

## 6. Where the docs and the code disagree

- **D1 — "Personal Space" vs "Personal".** Code/DB/API use `Personal Space`
  (`sync.ts:79`, `sync-client.ts:238`); the product term is `Personal`.
- **D2 — IndexedDB.** `ARCHITECTURE.md` §4.1 names
  `packages/extension/src/shared/idb-storage.ts` and stores `snippets`,
  `snippet_versions`, `groups`, `clipboard_items`, `outbox`, `sync_cursor`.
  No such file exists. Storage is `chrome.storage.local` only; there is no
  outbox, no `snippet_versions`, no `sync_cursor`.
- **D3 — WebSocket realtime sync.** §2 and §4.2 describe a WebSocket sync
  engine with server HLC acknowledgement. There is no WebSocket anywhere; sync
  is full-set HTTP push/pull.
- **D4 — HLC + durable outbox + field-level merge.** `sync-engine.ts`
  implements them and is **never imported by any runtime code** (only by its own
  tests). The live merge is "newer `updatedAt` wins, whole record".
- **D5 — `packages/ui` design system.** §8 lists it; it does not exist.
- **D6 — OAuth via `launchWebAuthFlow`.** §3.1 describes
  `chrome.identity.launchWebAuthFlow` with `chromiumapp.org` redirect URIs and a
  web bridge at `www.genioussonu.me/extensions/kuracode/auth/extension-bridge`.
  The extension implements only the device-code flow; there is no `identity`
  permission and no bridge page.
- **D7 — Token lifetimes.** §3.3 says access token 15 min; code mints 1 h.
- **D8 — Entitlements.** `/api/auth/me` returns `maxSyncedSnippets: 500`;
  the device-token response returns `50`. Neither is enforced anywhere.
- **D9 — Quick-share codes, invitations, magic links, contact form.** §6 and
  the endpoint list describe them; `/api/share/claim`, `/api/invite/accept`,
  `/api/auth/magiclink`, `/api/contact`, `/api/code/verify` return
  `{success:true}` without doing anything. No 4-digit code engine, no claim
  limits, no 6-digit expansion, no `timingSafeEqual` comparison of codes.
- **D10 — RBAC matrix.** No role is checked in the API; `push` rewrites
  `ownerId` to the caller for any workspace id it is given.
- **D11 — Migrations.** `supabase/migrations/` lacks `sync_change_log`,
  `is_personal`, `deleted_at`, and the workspace-delete trigger; those live in
  loose `docs/setup/supabase-migration-*.sql` applied by hand. It also contains
  `20261105000003_seed_dev.sql`, which inserts fake users, workspaces and
  snippets. A staging project built from `supabase/migrations` would not have
  the schema the API writes to.
- **D12 — `docs/agent/TRUE_STATE.md`** marks "Real Production API Host",
  "Automatic Sync without Manual Action" and "Database Schema & Migrations" as
  **Works**. Measured today: the API returns HTTP 500 on every path, the
  periodic-sync alarm cannot run (no `alarms` permission), and the repo
  migrations do not match the schema the code uses.
- **D13 — `README.md`** still describes the repo as "Phase 0 → 1 base" with a
  "demo library" web app and "backend, accounts, sync … deliberately later-phase",
  and links a code host from the install instructions (against the public-safety
  rule for published text; README is repo-internal but the links are in the
  project's front door).
- **D14 — Firebase Analytics** (`packages/web/src/lib/firebase.ts`) is wired
  into the web app; no doc mentions it. Must be checked against `PRIVACY.md`.
