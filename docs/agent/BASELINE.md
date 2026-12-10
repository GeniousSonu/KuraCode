# BASELINE (Phase 1)

Date 2026-12-10. Commit `7ebcb0e` (`fix(sync): real database persistence,
stateless jwt session, and sync diagnostics (v0.8.0)`). Node 22.23.5,
pnpm 12.16.1.

## Git / tree integrity
- `git fsck` clean, no dangling objects of concern.
- Only `origin` remote. Branches: `main` and `claude/festive-hopper-c7bbtx`, both at `7ebcb0e`. No `wip/` or
  `recover/` branches exist on the remote, so there was nothing to integrate.
- Working tree clean at start; the only changes since are the `docs/agent/*`
  files written by this audit.

## Checks, as run

| Check | Command | Result |
| --- | --- | --- |
| Install | `pnpm install --frozen-lockfile` | PASS (exit 0) |
| Lint | `pnpm lint` | PASS (exit 0) |
| Typecheck (5 packages) | `pnpm typecheck` | PASS (exit 0) |
| Unit tests, clean tree | `pnpm test` | **FAIL** 3/150 — `test/manifest-icons.test.ts` reads `.output/chrome-mv3/manifest.json`, which only exists after a build. Order-dependent tests; `pnpm test` is not runnable on a fresh clone. |
| Builds | `pnpm brand:build && pnpm build:{chrome,edge,firefox}` | PASS |
| Unit tests, after builds | `pnpm --filter @kuracode/extension test` | PASS 150/150 |
| Web build | `pnpm --filter @kuracode/web build` | PASS, incl. client-secret scan ("zero leaked secrets" in `.output` and `dist`) |
| API build | `pnpm --filter @kuracode/api build` | PASS (esbuild), but the **artifact it produces cannot be loaded** — see below |
| Extension e2e / web e2e | not yet run | pending (Phase 2/5) |

## Live production, probed read-only from outside

| URL | Result |
| --- | --- |
| `GET https://api.genioussonu.me/healthz` | **HTTP 500** `FUNCTION_INVOCATION_FAILED` |
| `GET https://api.genioussonu.me/readyz` | **HTTP 500** |
| `GET https://api.genioussonu.me/heartbeat` | **HTTP 500** |
| `GET https://api.genioussonu.me/api/capabilities` | **HTTP 500** |
| `POST https://api.genioussonu.me/api/auth/device/code` | **HTTP 500** |
| `GET https://app.genioussonu.me/` | 200 (SPA shell, 1767 B) |
| `GET https://app.genioussonu.me/device` | 200 (same SPA shell) |
| `GET https://app.genioussonu.me/release.json` | 200 JSON |
| `GET https://app.genioussonu.me/permissions` | 200 (7397 B, prerendered) |
| `GET https://www.genioussonu.me/` | 200 |
| `GET https://www.genioussonu.me/extensions/kuracode` | 200 |

**Consequence:** no sign-in and no sync can work in production today, whatever
the client code does. This is the gate on every other end-to-end claim.

## Reproduced API load failure

```
$ pnpm --filter @kuracode/api build          # succeeds
$ node -e "import('file:///…/packages/api/api/index.js')"   # from an ESM context
Error: Dynamic require of "events" is not supported
    at pg/lib/client.js → __require2 → api/index.js:28982
```
Cause: `--format=esm` + CommonJS `pg`. Verified fix (not yet applied): add a
`createRequire` banner to the esbuild command; the same build then serves
`/healthz` 200, `/heartbeat` 200, `/api/capabilities` 200 locally.

The committed `packages/api/api/index.js` predates the `pg` dependency and does
not contain the shim, which is why the fault only appears after a real build —
i.e. only in deployment.

## Build pollutes the tracked tree

`pnpm --filter @kuracode/web build` rewrites the tracked file
`packages/web/public/release.json`, changing `releasedAt`
(`2026-11-14T20:23:01.000Z` → `2026-11-21T12:38:18.000Z`) from whatever
`scripts/generate-release-json.ts` derives at build time. Every build therefore
leaves the working tree dirty with a public-facing release date that nobody
chose. Generated output should not be tracked, or the generator must be
deterministic. Restored, not committed — it is build output, not an edit.
