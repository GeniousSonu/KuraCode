# Resume file

Read this first. Treat every "done/fixed/verified" mark elsewhere in
`docs/agent/*` as unproven until you have run it yourself.

Branch: `claude/festive-hopper-c7bbtx`, merged with `origin/main` (v0.9.1).

## Rule learned the hard way

**Fetch all remotes and compare against the deployed revision before auditing
anything.** The first pass here audited a branch ten commits behind
`origin/main` and reported four critical findings that were already fixed and
live. Check `curl https://app.genioussonu.me/release.json` and
`https://api.genioussonu.me/healthz` against the repo's version first.

## Established facts (each proven by a command in session)

1. `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck` — all pass.
2. `pnpm test` — 272 pass (26 + 48 + 27 + 171). It is **order-dependent**:
   `manifest-icons.test.ts` needs `.output/`, so build before testing.
3. Builds pass: `pnpm brand:build && pnpm build:chrome && pnpm build:edge && pnpm build:firefox`.
4. Extension e2e in Chromium: 13/13 on the host-UI suites.
   Needs a browser path and a display in a sandbox:
   `KURA_E2E_CHROMIUM=/opt/pw-browsers/chromium xvfb-run -a npx playwright test`
   from `packages/extension`.
5. **The live API is healthy.** `/healthz`, `/readyz` (`database: healthy`),
   `/heartbeat`, `/api/capabilities` all 200, all reporting `0.9.1`.
6. **The auth bypasses are closed on the live API.** Seven forged-token probes
   and both unauthenticated endpoints return 401. CORS refuses a hostile origin
   with 403 and no allow-origin header.
7. **The inline Save button is fixed** (commit `267b7ba`): it was unclickable in
   the toolbar slot on claude.ai and ChatGPT, and was being injected inside the
   host's own Copy button. See AUDIT.md F1.
8. **Zero telemetry holds.** A real browser on the live app contacts no host but
   `app.genioussonu.me`.
9. A full e2e run **dirties the tracked tree** (45 evidence PNGs plus a netfail
   txt). `git restore docs/agent/evidence packages/extension/test-results`
   before committing or merging.

## SEC-RLS-001 — still the owner's step

`docs/setup/supabase-migration-SEC-RLS-001.sql` enables RLS on every public
table and fails loudly if one is missed. Proven on a local Postgres 16 fixture:
before it, `anon` could read and delete other users' rows; after it, 0 rows and
`DELETE 0`; idempotent on a second run.

This session's Supabase connector is a **different account**, so it cannot be
applied from here. Owner runs it: supabase.com → project `kuracode`
(`iirewsgozaaznncczqba`) → SQL Editor → New query → paste → Run → read Notices
for "SEC-RLS-001 verification passed" → Advisors → Security → Refresh.
Reminder set for 21:30 IST 2026-12-23.

## Settled since

- Public contact: **`info@wefik.in`**, owner's decision, superseding the brief.
  Applied everywhere this repo controls. The product page on
  `www.genioussonu.me` still shows a third address and is **not in this repo**.
- Default workspace: **"Personal Space"** stays. Chasing the wording found a
  real defect — the display name was deciding personal status, including in the
  deletion guard. Fixed; see AUDIT.md O11.

## Exact next step

1. **O3** — `joinUrl`, `shareUrl` and `quickCodeUrl` are generated and handed
   out, and `/join`, `/s/` and `/quick` have no routes. Every such link ever
   shared is dead. Decide per link: implement the route, or remove the builder.
   Note there is no 404 — the app answers 200 with its SPA shell for any unknown
   path, which is what hid this and the homepage fault.
2. **O4–O10** — relabel the seven feature-registry entries that are marked
   VERIFIED with no reachable implementation. Decide per feature: build, or
   remove the claim. Do not leave them as VERIFIED.
3. **P0 #3** — per-workspace isolation of list/search/counts/groups/tags/trash/
   unsorted. Unproven in either direction. Needs `library.ts` (2941 lines) and
   `App.tsx` (2288) read, then a test.
4. **P0 #4 / Phase 5** — end-to-end sync, one account across the web app and two
   extension profiles. Blocked on a real Google or GitHub sign-in, which is the
   owner's step.
5. Still unread: `ContentPages.tsx`, `options/main.ts`, `docs/PRD.md`, store
   listing text under `store/`, secrets in git history, rate limits, XSS.

## Commands

```bash
pnpm install --frozen-lockfile
pnpm brand:build && pnpm build:chrome && pnpm build:edge && pnpm build:firefox
pnpm lint && pnpm typecheck && pnpm test
cd packages/extension && KURA_E2E_CHROMIUM=/opt/pw-browsers/chromium \
  xvfb-run -a npx playwright test --trace off
git restore docs/agent/evidence packages/extension/test-results   # after e2e
```
