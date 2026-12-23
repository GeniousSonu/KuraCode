# KuraCode — Phase 2 deep audit

Status key: **Works** (proven by a run) · **Broken** · **Partial** · **Untested** ·
**Fake** (claimed, no reachable implementation).

Nothing here is marked Works unless a command in this session produced the
evidence named next to it. Evidence commands are reproducible from the repo root
unless stated.

---

## 0. The audit's own first error

The first pass of this audit was run against `claude/festive-hopper-c7bbtx` at
base `7ebcb0e`, which was **ten commits behind `origin/main`**. `origin/main` is
what is deployed and is tagged **v0.9.1**; the audited branch was 0.8.0.

Proof: `git log --oneline HEAD..origin/main` listed ten commits including
`2fe4a01 chore(release): prepare v0.9.1`; `curl https://app.genioussonu.me/release.json`
returned `"version": "0.9.1"` against the repo's `0.8.0`.

Consequence: four of the most serious findings from the first pass were real on
that branch and are **already fixed and deployed** on main. They are recorded
below as fixed, with the live proof, rather than quietly dropped. `origin/main`
has since been merged into this branch (`774ac0e`).

The lesson is recorded in DECISIONS.md: fetch and compare against the deployed
revision *before* auditing, not after.

---

## 1. Findings fixed on main before this audit reached them

| # | Finding on the stale branch | Live state now | Evidence |
|---|---|---|---|
| A1 | API returned HTTP 500 `FUNCTION_INVOCATION_FAILED` on every route. Root cause: esbuild `--format=esm` bundling CommonJS `pg`, so `__require("events")` threw in an ESM context. | **Works.** `/healthz` 200, `/readyz` 200 with `database.status: healthy`, `/heartbeat` 200, `/api/capabilities` 200, all reporting `0.9.1`. main's build script already carries the exact `createRequire` banner this audit had derived and verified locally. | `curl https://api.genioussonu.me/{healthz,readyz,heartbeat,api/capabilities}`; `packages/api/package.json:13` |
| A2 | **Auth bypass.** `validateAccessToken` accepted an unsigned JWT and the magic prefixes `mock_`, `web_`, `test_`, each yielding any attacker-chosen user id. Reproduced on the real handler: all returned 200. | **Fixed.** `device-auth.ts` was rewritten; `verifyJwt` does a real HMAC-SHA256 check with `timingSafeEqual` and enforces `exp` and `sub`; `jwtSecret()` throws in production rather than fall back to the repo's dev key. All seven forged-token probes return 401 against the live API. | probes below |
| A3 | `POST /api/auth/device/approve` and `/api/auth/revoke` took an attacker-chosen `user` with no `Authorization` check; approve returned 200 `{"success":true}`. | **Fixed.** Both return `401 {"error":"Missing bearer token"}` unauthenticated. | probes below |
| A4 | `/api/sync/pull` selected `WHERE owner_id = $1 OR is_personal = true`, returning other users' personal workspaces. Push upserted `ON CONFLICT (id) DO UPDATE` with no user guard. | **Fixed.** Pull is `WHERE user_id = $1 AND rev > $2`; `is_personal = true` no longer appears in the file; both upserts carry `WHERE s.user_id = EXCLUDED.user_id` / `WHERE w.owner_id = EXCLUDED.owner_id`. | `packages/api/src/sync.ts:228,179,215` |

Live auth probes, run this session against `https://api.genioussonu.me/api/auth/me`:

```
forged unsigned JWT            -> 401 session_invalid
forged JWT, empty signature    -> 401 session_invalid
mock_ magic prefix             -> 401 session_invalid
web_  magic prefix             -> 401 session_invalid
test_ magic prefix             -> 401 session_invalid
refresh token as access        -> 401 "Refresh token used as access token"
garbage (control)              -> 401 session_invalid
POST /api/auth/device/approve  -> 401 "Missing bearer token"
POST /api/auth/revoke          -> 401 "Missing bearer token"
```

CORS was validated the same way and behaves correctly: an extension origin and
`https://app.genioussonu.me` each get a 204 with their own origin echoed;
`https://evil.example.com` gets **403 with no `access-control-allow-origin`**.

---

## 2. Found and fixed in this session

### F1 — The inline Save button did nothing on claude.ai and ChatGPT · P0 #5 · **was Broken, now Works**

Three defects, in dependency order. All proven in a real Chromium loading the
built extension, not in jsdom.

1. **The toolbar-slot button was unclickable.** The shadow host carries
   `pointer-events: none` so it can never intercept a click meant for a host
   control, but `pointer-events` is inherited and only the *edge*-slot
   stylesheet opted the button back in. Measured computed `pointer-events` on
   the button itself: `none`, and a hit test at its centre did not reach it.
   Per-fixture: **chatgpt.html dead; claude.html 1 of 3 blocks dead**;
   github/stackoverflow/mdn/docs-framework used the edge slot and worked.
2. **The detector treated a bare host control as a toolbar.** A floating `Copy`
   button wrapping a `<span>` matched, because the language-indicator selector
   accepted any `span` or `code`. Our button was injected **inside the host's own
   Copy button**. The collision guard cannot catch this: the element it
   validates against is the very control being covered.
3. **The edge slot validated collisions against the `<pre>` alone**, so a host
   control overlaying the block from a positioned wrapper was never considered —
   `getHostInteractiveElements` searched only inside the `<pre>`, so the control
   list was empty and the `elementsFromPoint` loop never ran.

Defect 1 masked 2 and 3: with the button invisible to hit testing the existing
collision suite passed **vacuously**. Fixing 1 alone reproduced the reported
bug — the Save button sitting on top of the site's Copy button — which is how 2
and 3 were found.

Fixes: `pointer-events: auto` on the toolbar button; reject a candidate that is
itself interactive and drop bare `span`/`code` from the language-indicator
selector; widen the edge-slot context root to the block's wrapper and try three
anchors before giving up.

Evidence: `packages/extension/e2e/inline-clickability.spec.ts` (new) — computed
`pointer-events` and a hit test per slot, a real save through the toolbar-slot
button, the host Copy button still getting its own clicks, and the invariant
that we are never injected inside a host control. It fails on each defect before
the fix. `hostui-collision` and `hostui-comprehensive` now pass on their own
merits. 13/13 Chromium e2e, 272 unit tests, lint, typecheck, three builds.

```bash
pnpm brand:build && pnpm build:chrome
cd packages/extension && KURA_E2E_CHROMIUM=/opt/pw-browsers/chromium \
  xvfb-run -a npx playwright test e2e/inline-clickability.spec.ts \
  e2e/hostui-collision.spec.ts e2e/hostui-comprehensive.spec.ts
```

### F2 — RLS was disabled on public tables · **was Critical, fix written, not yet applied**

Reproduced on a local Postgres 16 fixture: as `anon`, all rows of
`sync_change_log` and `quarantined_snippets` were readable and another user's
rows were deletable (`DELETE 1`).

`supabase/migrations/20261223000001_sec_rls_001_enable_rls_public.sql` (mirrored
at `docs/setup/supabase-migration-SEC-RLS-001.sql`) enables RLS on every public
table, adds owner-scoped policies, and raises an exception if any table is still
uncovered. Verified on the fixture: anon then sees 0 rows and `DELETE 0`; user A
sees only A's rows; the owner role is unaffected. Idempotent on a second run.
`packages/adapters/test/sql-rls-coverage.test.ts` fails if a future migration
adds a table without RLS.

**Still the owner's step.** The Supabase connector in this session authenticates
as a different account (`get_advisors` on `iirewsgozaaznncczqba` returned
`permission denied`; `list_projects` shows only an unrelated project), so the
SQL must be run in the project's own SQL editor. A reminder is set for 21:30 IST
today.

---

## 3. Open findings

| # | Area | Status | Detail | Severity |
|---|---|---|---|---|
| O1 | Public contact address | **Partial** | Owner decided on 2026-12-23: `info@wefik.in` is the one public contact, superseding `talk2sahinur@gmail.com` in the original brief. Everything this repo controls now agrees — the shipped API bundle was stale and carried the old address twice (rebuilt), and the Chrome and Firefox store listings had no support contact at all while Edge did (added). **Still open:** the live product page at `www.genioussonu.me/extensions/kuracode` shows `sahinurislamm2002@gmail.com` and is not served from this repository, so it cannot be fixed from here. | Medium (one page) |
| O2 | `homepage_url` and `homeUrl` | **Works** (fixed) | Both pointed at `https://app.genioussonu.me/extensions/kuracode`, which has no route and served the 1767-byte SPA shell, so the link from the browser's extension list and every store listing landed on an empty app. The product page is on `www.genioussonu.me` (verified: 85 KB, real hero and title). Added a `SITE_BASE_URL` for the marketing host, repointed `homeUrl` and all three manifests, and added `manifest-homepage.test.ts`, which fails if any manifest points back at the app host or if the three diverge. | — |
| O3 | Unrouted public URLs | **Fake** | `urls.ts` generates `joinUrl`, `shareUrl` and `quickCodeUrl`; `App.tsx` has no route for `/join`, `/s/` or `/quick`. All three serve the SPA shell. Any invite or share link that has ever been handed out is dead. | High |
| O4 | Quick-share codes, CODE-1..CODE-6 | **Fake** | `quick-code.ts` implements code generation, timing-safe compare, pool widening and lockout, and has **no callers anywhere outside its own tests**. There is no UI to produce a code and no route to redeem one. Six features are marked VERIFIED in `features.json`, five of them P0. | High (false claim) |
| O5 | `SyncEngine` (HLC + outbox + tombstones), SYNC-1/SYNC-3 | **Fake** | `sync-engine.ts` is imported by nothing but its own tests; `acknowledgeMutation` is commented "Simulates outbox flush". The real path is `sync-client.ts`, which is a different design. Marked VERIFIED. | Medium (false claim) |
| O6 | SYNC-2 realtime push | **Fake** | No `WebSocket` or `EventSource` anywhere in the repo; only capability label strings in `capabilities.ts` and `SetupWizard.tsx`. `/readyz` nonetheless reports `realtime: ENABLED`. Marked VERIFIED. | Medium (false claim) |
| O7 | SYNC-4 `snippet_versions` | **Fake** | Zero occurrences in any `.ts`, `.tsx` or `.sql`. Marked VERIFIED. | Medium (false claim) |
| O8 | AUTH-3 passkeys / WebAuthn | **Fake** | Zero occurrences. Marked VERIFIED. | Medium (false claim) |
| O9 | AUTH-2 Microsoft / GitLab sign-in | **Fake** | Only Google and GitHub exist in `supabase.ts`. `/readyz` honestly reports both as `DISABLED_MISSING_CONFIG`, so the capability surface is right and only the feature registry lies. | Low (false claim) |
| O10 | UX-7 `packages/ui` | **Fake** | No such package: `adapters api config desktop extension test-fixtures web`. Marked VERIFIED. | Low (false claim) |
| O11 | Workspace name used as an identity | **Works** (fixed) | Chasing the "Personal" vs "Personal Space" wording turned up a real defect underneath it. Six runtime sites decided personal status with `isPersonal \|\| name === "Personal Space"`, including the **deletion guard**, so a workspace a user *named* "Personal Space" became permanently undeletable, and a renamed personal workspace could lose its protection. The database never had this fault — its CHECK constraint and trigger key on `is_personal = TRUE` alone — so the client was the broken layer, inventing protection the server would not honour. Identity now comes from the flag only, in `workspaces.ts`, `library.ts`, both database adapters and the RLS test fixture. Proven by `workspace-name-not-identity.test.ts`, which fails on two counts before the fix. Wording kept as "Personal Space" (see DECISIONS.md) and declared in `@kuracode/config`; the API, the only writer of the name, now binds it as a SQL parameter. | — |
| O18 | Display-name fallbacks still duplicated | **Partial** | About a dozen client sites still hardcode `"Personal Space"` as a *display* fallback (`App.tsx:247`, `web/lib/sync.ts:127`, extension `library.ts`, desktop). Harmless now that none of them decide identity, but a future rename would still need touching each. Tidy-up, not a defect. | Low |
| O12 | No 404 | **Partial** | Every unknown path returns 200 with the SPA shell, so a broken public link never surfaces — which is how O2 and O3 stayed invisible. | Low |
| O13 | Tests write into the tracked tree | **Broken** | A full e2e run modified 45 tracked evidence PNGs plus `docs/agent/evidence/netfail/extension_device_auth_failure.txt`, and `packages/extension/test-results/.last-run.json` is tracked. Running the suite dirties the repo, which blocked a merge this session. | Low |
| O14 | Privacy claim vs behaviour | **Works** | PRIV-2's zero-telemetry claim holds. `packages/web/src/lib/firebase.ts`, which wired up Firebase Analytics on the stale branch, was deleted on main. Measured with a real Chromium against the live app: the only host contacted is `app.genioussonu.me` — no analytics, no third party. (The `firebase/analytics` strings that remain under `packages/web/dist/` are a stale, gitignored local build.) | — |
| O15 | Seed data in migrations | **Partial** | `20261105000003_seed_dev.sql` inserts `usr_dev_alice`, `usr_dev_bob`, `snip_dev_1` etc. Whether it has ever been applied to the production project is unverified and is part of P0 #10. | Medium |
| O17 | Content-truth guard was a denylist | **Works** (fixed) | `scripts/scan-content-truth.ts` claimed to enforce one support address but checked a denylist of four specific wrong addresses, so the superseded `talk2sahinur@gmail.com` passed. It also never scanned `packages/extension/src` or the committed API bundle Vercel serves. Now an allowlist with documented exemptions (Resend sender, the Firefox gecko ID, RFC 2606/6761 test names, vendor addresses in bundled code), and both directories are in scope. Proven: injecting the old address into the bundle, and a stray address into popup copy, each now fails the scan. | — |
| O16 | `dev@kuracode.app` | **Works** | P0 #8 is genuinely met: the string survives only inside `test/auth-fail-closed.test.ts`, which asserts its absence from `library.ts`. The built Chrome extension contains no address but `info@wefik.in`. | — |

---

## 4. Not yet audited

`library.ts` (2941 lines), `App.tsx` (2288), `ContentPages.tsx` (1442),
`options/main.ts`, `docs/PRD.md`, the store listing text under `store/`, secrets
in git history, rate limits, and XSS. Per-workspace isolation of
list/search/counts/groups/tags/trash/unsorted (P0 #3) is **unproven in either
direction** — the server-side scoping above is necessary but not sufficient.

End-to-end sync across one account and two devices (P0 #4, and the whole
definition of "works perfectly") cannot be proven from here: it needs a real
Google or GitHub sign-in, which is the owner's step.
