# Testing

Node 22 and pnpm 12. The site in `packages/home` needs Node 24.

```bash
pnpm verify        # everything below, in order; what CI and releases rely on
pnpm verify:fast   # lint, types, unit tests, both builds. Runs before every push
```

| What | How | Proves |
| :--- | :--- | :--- |
| Lint and types | `pnpm lint`, `pnpm typecheck` | |
| Shared logic | `pnpm --filter @kuracode/config test` | detection on 273 real samples, titles, highlighting, links, the protocol |
| Engine | `pnpm --filter @kuracode/ui test` | storage, conflicts, sign-out, upgrades, merging a library that arrives from the old address; two to four engines against the real API |
| API | `pnpm --filter @kuracode/api test` | every route, roles, plans and tokens on a real Postgres engine |
| Web app and extension | `pnpm --filter @kuracode/web test`, `pnpm --filter @kuracode/extension test` | addresses, policy, old libraries, sessions, cleaning |
| Browser | `pnpm --filter @kuracode/extension e2e` | the built extension and web app in Chromium |
| Firefox | `pnpm --filter @kuracode/extension e2e:firefox` | the Firefox build in Firefox: saving, the library, signing in, live sync. Needs geckodriver |
| Migrations | `packages/api/test/production-migration.sh` (Docker) | a database like production's gets every migration, once |
| Site | `pnpm test:home` | content rules, links, downloads |

## The browser tests

They live in `packages/extension/e2e` and load the real build from `.output/chrome-mv3`. Each test gets a profile of its own and runs without a window.

| File | Covers |
| :--- | :--- |
| `capture` | saving from pages, putting snippets back into pages |
| `library` | the whole library without an account, the keyboard, accessibility in both themes |
| `live` | several people and devices, the web app as Vercel serves it, the extension's sign-in, teams, links, signing out, a library that comes from the old address |
| `upgrade` | the released 0.9.1 with a library in it, replaced by this build |
| `hostui-*`, `inline-clickability` | the Save button never gets in the way of a page's own controls |

`live` builds the extension, the web app and the page at the old address for this machine into `packages/extension/.e2e`. Then it starts `packages/test-fixtures/live-stack.mjs`: the API on an in-process Postgres, a stand-in for the parts of Supabase it uses, and both addresses by the rules of their own `vercel.json` (`serve-site.mjs`).

If Playwright's own Chromium isn't installed, point `KURA_E2E_CHROMIUM` at one. Branded Chrome no longer loads unpacked extensions from the command line.

## What a test can't do

- Sign in with a real GitHub or Google account.
- Open the browser's own right-click menu, or type in its address bar.

After a release, go through these by hand.
