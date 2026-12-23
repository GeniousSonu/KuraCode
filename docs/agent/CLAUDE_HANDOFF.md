# CLAUDE_HANDOFF — resume file

Read this first in a new session. Do not re-read the whole repo.

**Branch:** `claude/festive-hopper-c7bbtx` (checked out; in sync with origin).
**Phase:** 0 complete. Phase 1 baseline measured. Phase 2 audit started. One out-of-band security fix landed (SEC-RLS-001, see below); no application code changed yet.

## Facts established by running things (not from docs)

1. **Production API is down.** Every path on `https://api.genioussonu.me`
   returns HTTP 500 `FUNCTION_INVOCATION_FAILED` (`/healthz`, `/readyz`,
   `/heartbeat`, `/api/capabilities`, `POST /api/auth/device/code`).
   Web app `app.genioussonu.me` and `www.genioussonu.me` are up (HTTP 200).
2. **Root cause of #1, reproduced locally:** `packages/api` bundles with
   `esbuild --format=esm`; the CommonJS `pg` dependency (added in v0.8.0) is
   converted to esbuild's `__require` shim, which throws
   `Error: Dynamic require of "events" is not supported` at module load.
   Repro: build `packages/api`, then `import()` the output from an ESM file.
   Fix verified locally: add
   `--banner:js='import{createRequire as __kcCreateRequire}from"node:module";const require=__kcCreateRequire(import.meta.url);'`
   to the build script → `/healthz`, `/heartbeat`, `/api/capabilities` all 200.
   NOT yet applied or deployed.
3. **Total auth bypass in the API** (`device-auth.ts:validateAccessToken`),
   reproduced locally against the real handler:
   - a forged **unsigned** JWT (`base64(header).base64({"sub":"<any id>"}).garbage`)
     is accepted → full read/write of that user's data;
   - any token starting `mock_`, `web_` or `test_` is accepted and the user id
     is taken from the token text;
   - `POST /api/auth/device/approve` needs no authentication and takes the
     identity from the request body.
   Evidence script: `/tmp/.../authbypass.mjs` pattern — re-create as a repo test.
4. **No `alarms` permission in any manifest** while
   `service-worker.ts:113` calls `chrome.alarms.create`, guarded by
   `if (chrome.alarms)` → silently never runs. So there is no periodic
   background sync and no way to wake the worker to resume device-code polling.
   `test/workspace-sync-p0.test.ts` mocks `chrome.alarms` as present, so the
   existing "automatic sync works" proof is worthless.
5. **Cross-tenant bugs in `packages/api/src/sync.ts`:** `pull` selects
   workspaces `WHERE owner_id = $1 OR is_personal = true` (returns every user's
   personal workspace); `push` upserts snippets/workspaces `ON CONFLICT (id)`
   with no `user_id`/owner guard (any user can overwrite another's row by id).
6. **Silent data loss:** `queryDb` returns `null` on any DB error, and `push`
   still answers `{success:true,count:N}`; the extension then marks the items
   synced. `pull` hardcodes `tags: []` / `domain: "cloud"` and the client
   accepts remote on `updatedAt >=`, so tags, notes, group and source URL are
   wiped on every round trip.
7. **Dead architecture:** `sync-engine.ts` (HLC, durable outbox, tombstones) is
   imported by nothing but its own tests. No IndexedDB, no WebSocket, no
   `snippet_versions`, no cursor use by the client.
8. **Migration drift:** `supabase/migrations/` has no `sync_change_log`,
   `is_personal` or `deleted_at`; the live schema comes from hand-run
   `docs/setup/supabase-migration-*.sql`. `20261105000003_seed_dev.sql` seeds
   fake users/snippets.
9. Baseline checks on a clean tree: `pnpm lint` PASS, `pnpm typecheck` PASS,
   `pnpm test` FAILS 3/150 (`test/manifest-icons.test.ts`) only because builds
   had not run — order-dependent tests. Builds for chrome/edge/firefox PASS.

## SEC-RLS-001 (done in repo, NOT yet applied to the database)

A Supabase advisory flagged `rls_disabled_in_public` on project
`iirewsgozaaznncczqba`. Cause: `docs/setup/supabase-migration-WORKSPACESYNC-001.sql`
creates `sync_change_log`, `user_preferences` and `quarantined_snippets` with no
RLS, so the public anon role could read and delete every user's rows
(reproduced on local Postgres 16). Fix committed as
`supabase/migrations/20261223000001_sec_rls_001_enable_rls_public.sql`
(+ `docs/setup/supabase-migration-SEC-RLS-001.sql`), with a regression guard at
`packages/adapters/test/sql-rls-coverage.test.ts`. **The owner still has to run
the SQL in the Supabase SQL editor** — this session's Supabase connector is a
different account and `get_advisors` returns permission denied. A one-shot
reminder is scheduled for 2026-12-23 21:30 Asia/Kolkata
(`trig_013xpE2AkWDmEYJdrAEE5EGb`, push notification, fires a fresh session with
the SQL embedded in its prompt because routine runs get no repository). If the
owner confirms they ran it, check Advisors and record the result here.

## Exact next step

Phase 2: finish `docs/agent/AUDIT.md` (feature-by-feature table). Specifically
still unread: `packages/extension/src/shared/library.ts` (2941 lines),
`packages/web/src/App.tsx` (2288), `ContentPages.tsx`, `options/main.ts`,
`content/capture.ts` + placement/collision engines, `docs/PRD.md` feature list,
store listing text under `store/`, and the live public pages.

## Commands

```bash
pnpm install --frozen-lockfile
pnpm lint && pnpm typecheck
pnpm brand:build && pnpm build:chrome && pnpm build:edge && pnpm build:firefox
pnpm test
pnpm --filter @kuracode/web build
```

Live probes (this session's environment allows api/app/www.genioussonu.me,
status.genioussonu.me, kuracode-web.vercel.app, iirewsgozaaznncczqba.supabase.co):

```bash
curl -s -D - https://api.genioussonu.me/healthz
```
