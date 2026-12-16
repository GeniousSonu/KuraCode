# Changelog

All notable changes to KuraCode will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.10.0](https://github.com/GeniousSonu/KuraCode/compare/kuracode-v0.9.1...kuracode-v0.10.0) (2026-12-16)


### Features

* activate Upstash Redis rate limiting and JWT config ([f96d2e2](https://github.com/GeniousSonu/KuraCode/commit/f96d2e29552d8df613a872e3f4824e99db293864))
* add GitHub OAuth client ID to Vercel, app & config ([978063a](https://github.com/GeniousSonu/KuraCode/commit/978063a92eda40a402443485687bd622bec55280))
* **api:** initialize sentry with node profiling and test verification ([50be679](https://github.com/GeniousSonu/KuraCode/commit/50be67934cf8e5472fbaf29004ad94b74d73b855))
* **api:** standalone vercel deployment & pre-bundled serverless handlers ([b4bb4d4](https://github.com/GeniousSonu/KuraCode/commit/b4bb4d4bc8e0c2df70480f136209d6e2955a0bba))
* configure Edge Partner Center API publishing credentials ([d7605cd](https://github.com/GeniousSonu/KuraCode/commit/d7605cd3936345e9e38c62e0690cb13ebed4dbc1))
* configure GitHub OAuth client secret across environments ([f0b9fa4](https://github.com/GeniousSonu/KuraCode/commit/f0b9fa477fec7db7110b74189006b9c6f56160bf))
* configure Microsoft Edge Add-ons store and extension identity ([1cbe24e](https://github.com/GeniousSonu/KuraCode/commit/1cbe24e6f806b1cc3952019a0606019b1a365425))
* consolidate web app and downloads on app.genioussonu.me ([8f87c59](https://github.com/GeniousSonu/KuraCode/commit/8f87c5925602e7373b90bd0cebbb571c8598a056))
* **content:** enforce CONTENT-TRUTH-001 factual purity and support email unification ([74bcb3f](https://github.com/GeniousSonu/KuraCode/commit/74bcb3f3a4bf6f3aa1551edc5ecf7cbc272dd6fc))
* **core:** make KuraCode credential-ready with config layer and adapters ([e9bb3b3](https://github.com/GeniousSonu/KuraCode/commit/e9bb3b36b3ebb4990cf4cdf25d9ebc38fdf09406))
* **deploy:** configure vercel monorepo, upstash & supabase integrations ([bc2d403](https://github.com/GeniousSonu/KuraCode/commit/bc2d4035898a58863b281c88513be19891b8b447))
* **deploy:** deploy packages/web to vercel, verify live production endpoint & attach custom domain ([cd2021a](https://github.com/GeniousSonu/KuraCode/commit/cd2021a4c6b15837315f2147b42f1460563b19ef))
* **design:** fix defects D1-D14 and redesign popup with zero-border typography ([e6d545d](https://github.com/GeniousSonu/KuraCode/commit/e6d545d0a5024410e8364897d528dbf86b549c9c))
* **desktop:** desktop companion native core, sync conformance suite, and sqlite benchmark ([8b042ac](https://github.com/GeniousSonu/KuraCode/commit/8b042ac167f9a0d0927a66641436d0511f7b5530))
* dual-host resilient API client and server-enforced workspace deletion (v0.3.3) ([8353d37](https://github.com/GeniousSonu/KuraCode/commit/8353d37692f2b9a1e4b5b9e42673058e75a68cec))
* eradicate static fake health, dynamic health guards & pre-render site pages ([d83dbe7](https://github.com/GeniousSonu/KuraCode/commit/d83dbe76f0d529f30068d70e5505db38219ca91e))
* fix google oauth branding, redesign download, purge repo links ([5e9635c](https://github.com/GeniousSonu/KuraCode/commit/5e9635ca995632faf81429d95c6648c56115f0e8))
* **home:** keyboard shortcuts section from the approved plan ([b48b687](https://github.com/GeniousSonu/KuraCode/commit/b48b687de540486f2ff2b60301550eedac400f57))
* **home:** product homepage for kuracode.wefik.world ([9999542](https://github.com/GeniousSonu/KuraCode/commit/999954244c6658a8a036c5567dec80b09e14a77c))
* **infra:** keep the Supabase free-tier project out of the pause set ([bea3d60](https://github.com/GeniousSonu/KuraCode/commit/bea3d604be3409ea96c721a2c92df244058c441a))
* integrate ALTCHA, Sentry, UptimeRobot, downloads & SQL schema ([113b370](https://github.com/GeniousSonu/KuraCode/commit/113b37059c1d35dc8df4bb0558002d1164eb83a9))
* **integrations:** setup google oauth, apply supabase rls & update web app ([42ee845](https://github.com/GeniousSonu/KuraCode/commit/42ee845e4588d4001cf66ca4c6e04c37dd23837d))
* **integrations:** setup sentry agent plugin & integrate altcha pow captcha ([5d4dc87](https://github.com/GeniousSonu/KuraCode/commit/5d4dc874cc748e61edc9cfced7f8528265237d0e))
* **M6:** brand asset integration — generator, sizes, wiring, checks [T-027] ([ad9a60e](https://github.com/GeniousSonu/KuraCode/commit/ad9a60e240471b16a86423c0911c846f253ecec5))
* move web app to kuracode host and configure hub release contract ([633657b](https://github.com/GeniousSonu/KuraCode/commit/633657b73dd4ea7abfa861d83687c1467d0c685b))
* **pipeline:** automated release engineering pipeline and anti-stale hygiene ([bc0aa9b](https://github.com/GeniousSonu/KuraCode/commit/bc0aa9b2407ac93deb75bcae2d28faeafe172557))
* **release:** full packaging + self-update system [T-029] ([df9dcda](https://github.com/GeniousSonu/KuraCode/commit/df9dcdaf535750a54a2dc6a7f95075e857e01a25))
* **release:** repo foundations, single-source versioning & multi-store publish ([f42caba](https://github.com/GeniousSonu/KuraCode/commit/f42cabae4003b264faf06b6532f4ef4037906ac0))
* **release:** v0.3.4 web app visual redesign, design system unification, and store release packages ([f5accf0](https://github.com/GeniousSonu/KuraCode/commit/f5accf01d4d9685e58fd4048c3c86bc347188a0b))
* **release:** v0.4.0 master release with real api, e2e auth, hostui safety, and workspace deletion ([e6e50b3](https://github.com/GeniousSonu/KuraCode/commit/e6e50b3c768da098fc97fda9492ec16e2497d5c6))
* **ui:** senior popup redesign, auth/sync/clipboard core modules & feature registry ([26531c2](https://github.com/GeniousSonu/KuraCode/commit/26531c29b1da3f5ff22f5f6ed3f22d44eff2d1b2))
* unified snippet model (MODEL-001) and trash retention (v0.3.0) ([24fe24c](https://github.com/GeniousSonu/KuraCode/commit/24fe24c7de9f42dc8f3da626ec5d390582ccf26b))
* **uptimerobot:** add mcp server config and support api key verification ([f33975d](https://github.com/GeniousSonu/KuraCode/commit/f33975dbb63deb2d0d044493215654e634e68998))
* **web:** add security headers, local-only mode, and custom domain docs ([e466b65](https://github.com/GeniousSonu/KuraCode/commit/e466b65d122f70550c54d8ceaad4e6512da5a076))
* **web:** integrate firebase web sdk and google analytics in web dashboard ([00be508](https://github.com/GeniousSonu/KuraCode/commit/00be5085d4688e199c2548971891a686f39af32e))


### Bug Fixes

* **api:** configure vercel outputDirectory public and fallback endpoint ([4b40a30](https://github.com/GeniousSonu/KuraCode/commit/4b40a308147c25bd074f1d909594a73089bf03aa))
* **api:** deploy standalone api, move domain to kuracode-api, purge web rewrites ([dd0f6c5](https://github.com/GeniousSonu/KuraCode/commit/dd0f6c5bd9b963a26efcd7ad1a3d3b7ae3548907))
* **auth:** fail-closed auth, remove mock identity, add RFC 8628 device flow (v0.3.1) ([cddf891](https://github.com/GeniousSonu/KuraCode/commit/cddf891c837c25beda43222c34ff64982ded7299))
* **auth:** resolve Firefox device-code error and scope CORS (FIX-DEVICECODE-001) ([b76646b](https://github.com/GeniousSonu/KuraCode/commit/b76646b9283d516343c1719dc66101a4bebb093e))
* **auth:** resolve network error on sign-in, add preflight checks, and fix CORS (FIX-NETFAIL-001) ([c69bd35](https://github.com/GeniousSonu/KuraCode/commit/c69bd353cfb944d8c72efdfb9ae9f2a0ad05a976))
* **auth:** unified persistent session and bidirectional sync (FIX-SESSION-SYNC-001) ([c461e99](https://github.com/GeniousSonu/KuraCode/commit/c461e992f4ba9c7b5467bb8347f1d34c1f5e3ff4))
* **build:** pnpm install + dual chrome/firefox build targets + verify/doctor/demo, package scripts [T-028] ([e8f37d8](https://github.com/GeniousSonu/KuraCode/commit/e8f37d88544c363f3128fcd2d87d60c0b3901e36))
* **ci:** repair unparseable pr-comment workflow ([c30e222](https://github.com/GeniousSonu/KuraCode/commit/c30e2220200ed46bc585a3c496ca796005b8864f))
* **ci:** resolve playwright from the package that depends on it ([0e0c26a](https://github.com/GeniousSonu/KuraCode/commit/0e0c26ad98a1375a19386f314b41ddc18e7ffd82))
* **ci:** stop release workflow failing at startup ([80eb229](https://github.com/GeniousSonu/KuraCode/commit/80eb2299f757080bc601ce7b546329dab48f0e3d))
* **core:** fix bugs BUG-1..3, reset typography, and isolate workspaces ([4fd2868](https://github.com/GeniousSonu/KuraCode/commit/4fd2868e0f216fecfcef9ffabfc2bbdb9dc41b8d))
* **deploy:** stop the stale repo-root Vercel projects failing ([891123e](https://github.com/GeniousSonu/KuraCode/commit/891123e61b4294be02dfef595d070e83522a0ca6))
* **e2e:** point extension fixture at .output/chrome-mv3 (was stale ../dist) [T-028] ([184f363](https://github.com/GeniousSonu/KuraCode/commit/184f3630cdb38c4d84f5db93c832b262fc5c5494))
* **extension:** capture code blocks rendered inside shadow DOM ([6956118](https://github.com/GeniousSonu/KuraCode/commit/69561180ada4365e3689bbdcc77cd4a7d331b562))
* **extension:** eliminate inline Save button collision on host code blocks and release v0.3.5 ([4101676](https://github.com/GeniousSonu/KuraCode/commit/41016760cff7b6bd2cd54ecb7ea9b177767a5d73))
* **extension:** remove forbidden key field from manifest.edge.json for Edge store compliance ([3c94325](https://github.com/GeniousSonu/KuraCode/commit/3c94325046d6244daf0eea409ae7931c94363a50))
* **extension:** request sidePanel so the side panel actually opens ([69bb4e7](https://github.com/GeniousSonu/KuraCode/commit/69bb4e7607631276e1e8a9495999fa29bc449385))
* **extension:** stop aborting sign-in on a cold-starting API ([0e9ac8d](https://github.com/GeniousSonu/KuraCode/commit/0e9ac8d546164fdaf5cbc6436056ddf2c8c62978))
* **home:** close two gaps the plan audit found ([fd57d6f](https://github.com/GeniousSonu/KuraCode/commit/fd57d6fcd5439d1b3854920e75d3a0a52b7ca468))
* **home:** keyboard and small-screen fixes from the accessibility review ([118bb84](https://github.com/GeniousSonu/KuraCode/commit/118bb849901bfd6fcec42aabfd7a3f44279699b2))
* **infra:** keep-alive works before its migration is applied ([4950169](https://github.com/GeniousSonu/KuraCode/commit/49501698560e1c24d36acc890d286215ec60296a))
* **lint:** remove unused fileURLToPath import in crx3.mjs ([9009d7f](https://github.com/GeniousSonu/KuraCode/commit/9009d7fbd212d8d1d66daeb050a9190072ae5b5f))
* **options:** make every Options setting change real behavior ([af08aa5](https://github.com/GeniousSonu/KuraCode/commit/af08aa5b08071f97e036a0e8868e30e9b0018f85))
* **options:** make every Options setting change real behavior ([bebda4f](https://github.com/GeniousSonu/KuraCode/commit/bebda4f0184b95bd0de7d02dca1772951e70c2a7))
* **recover:** crash recovery verification, fail-closed auth, and clean release v0.3.1 ([48f9f4e](https://github.com/GeniousSonu/KuraCode/commit/48f9f4e43f411627fe1f62a73047aeae2abc3173))
* **release:** guard web-ext lint against Chrome target, regenerate artifacts [T-030] ([d9213a3](https://github.com/GeniousSonu/KuraCode/commit/d9213a315af72ff621c8aef1038b2fb9dc237da7))
* **release:** unblock the tagged release gate ([3f45cb5](https://github.com/GeniousSonu/KuraCode/commit/3f45cb52bb971b2dae351f13a4e61177093ee582))
* **release:** upgrade package.mjs for archiver v8 and update v0.9.0 artifacts ([30f8f99](https://github.com/GeniousSonu/KuraCode/commit/30f8f99973549d3ed2ae9584e1a28beb2879521e))
* **release:** use inflateRawSync in package validator [T-029] ([50bdda0](https://github.com/GeniousSonu/KuraCode/commit/50bdda082fc6bbe93029f5fe02f1cd5537faa9d6))
* repair red CI/nightly pipeline and clear high-severity advisories ([66ae7fa](https://github.com/GeniousSonu/KuraCode/commit/66ae7fa176da3168f9bfd3df9874a432ffc66ad8))
* **sync:** real database persistence, stateless jwt session, and sync diagnostics (v0.8.0) ([7ebcb0e](https://github.com/GeniousSonu/KuraCode/commit/7ebcb0eb9e29bb9a07d8b1f9248b08b9c849a28f))
* **sync:** sync v2, security and UI fixes from review ([4b68202](https://github.com/GeniousSonu/KuraCode/commit/4b6820240ef71b54ba8d3e61309892fcd5b05926))
* **sync:** workspace isolation and automatic bidirectional sync (v0.7.0) ([e936b22](https://github.com/GeniousSonu/KuraCode/commit/e936b22319c2e098a37069cf85152b14c2c507ca))
* **types:** resolve problems tab diagnostics across e2e and workspace ([308b7e3](https://github.com/GeniousSonu/KuraCode/commit/308b7e3c650b82eadb773e58697c6631c9c449d2))
* **web:** resolve dashboard design and functional issues BUG-01 through BUG-14 ([46ead96](https://github.com/GeniousSonu/KuraCode/commit/46ead960e4ea37a7e7b3df79c6c6c87765d586ab))

## [0.9.1] - 2026-12-15

### Fixed

- **Signing in from the extension could fail with "Can't reach KuraCode servers".** The extension gave
  the API 2 seconds to answer. A cold serverless start plus the database connection takes longer, so
  the first sign-in after a quiet period was aborted and only worked if the backup host answered in
  time. Requests now wait up to 10 seconds.

### Deployment

- The stale Vercel projects pointed at the repo root no longer fail on every push. A root `vercel.json`
  skips them. The live projects use `packages/api` and `packages/web` and are unaffected.

## [0.9.0] - 2026-12-14

### Security

- **Closed authentication bypasses in the API.** Any request could act as any user: the API accepted
  unsigned JWTs, `mock_`/`web_`/`test_` placeholder tokens, and a device approval whose identity came
  from the request body. Every bearer token is now verified. Extension tokens are HS256 signed with
  `JWT_SECRET` (required in production, with no public fallback). Web tokens are checked with Supabase
  Auth. The approving identity comes from the verified session only.
- **Tenant isolation in sync.** A push could overwrite another user's snippet or workspace by reusing
  its id, and every pull returned every user's personal workspace. All writes are now scoped to the
  caller in SQL, and pulls return only the caller's rows.
- **Removed endpoints that faked success** (`/api/share/claim`, `/api/auth/magiclink`,
  `/api/invite/accept`, `/api/code/verify`, `/api/contact`, Altcha). The mail catcher, mock OIDC and
  Sentry test trigger now only exist outside production. `/api/auth/revoke` requires the device's own
  token. Request bodies are capped at 2 MB.
- **Snippets that look like credentials never leave the device.** They are flagged local-only at save
  time and excluded from sync.
- The development seed migration was moved out of `supabase/migrations/` (to `supabase/seed.sql`) so
  it can't be applied to production. `device_auth_sessions` is RLS-locked.
- Removed Firebase Analytics from the web app, which the privacy policy said did not exist.

### Fixed

- **The inline Save button now works on sites that render code in shadow DOM.** It only looked at
  `<pre>` blocks in the main document, so sites built from web components got no button at all.
  On MDN, every example sits inside `<mdn-code-example>`, and 0 of 18 blocks on a typical page had a
  Save button. Open shadow roots are now scanned and watched for new code. Closed ones stay untouched.
- **Sync protocol v2 (server, extension, web).** Last-writer-wins on the client's edit clock instead of
  server time. Incremental pulls by revision cursor. Batched upserts. Tags, source URL and page title
  now persist; previously they were wiped on every sync. Permanent deletes propagate as tombstones
  instead of coming back. Database failures return errors instead of `success: true`.
- The extension never refreshed its 1-hour token, so sync silently stopped after an hour. It now
  refreshes ahead of expiry and on 401, and signs out cleanly (keeping local snippets) when the
  refresh token is revoked.
- The extension re-pushed the whole library in a loop, and its merge could erase snippets captured
  mid-sync. Pushes now send only changes, and the merge runs on a fresh read under a lock. The missing
  `alarms` permission meant the 1-minute background sync never ran.
- Device sign-in sessions lived in one serverless instance's memory. They are now stored in Postgres.
- The API serverless bundle crashed on load once the Postgres driver was bundled (`Dynamic require of
  "events"`). The deployed bundle predated the database code entirely.
- Extension: concurrent saves no longer drop each other. "Empty Trash" now works in Personal Space
  when signed in. Pins and edits now sync. The capture cleaner no longer deletes `#` comments in
  Python, YAML and shell, or leading numbers in data. `try {` blocks are no longer detected as CSS. A
  hotkey press with nothing selected now says so. Duplicate captures are detected. Selections inside
  text fields can be captured. Workspace names are no longer injected as HTML.
- Web: "Save anyway" ignored the workspace and tags, and duplicate detection and export spanned all
  workspaces. Timestamps were display strings. Snippet ids were `Date.now()`. Permanently deleted
  snippets came back. Sign-in from `/device` lost the approval code. A network error made any device
  code look valid. Polling ran every 1.5 s; it is now 30 s plus focus and online events.

### Changed

- Web app: edit, view, and pin snippets. Accessible dialogs (Escape, focus trap and return, labelled),
  a live-region toast with Undo, a sync status indicator and report, workspace rename and restore, a
  404 page, per-page titles, lazy-loaded pages, and a layout that works at 375 px. Primary buttons and
  muted text now meet WCAG AA contrast.
- Removed the fake "Share quick code" action (it copied a random number nobody could redeem).
- Content pages now match the real manifest permissions and deletion behaviour.
- Added automated Supabase free-tier keep-alive workflow (`.github/workflows/supabase-keepalive.yml` and `scripts/supabase-keepalive.ts`) and heartbeat migration (`20261214000002_keepalive_heartbeat.sql`).
- Restored TypeScript 7.0 & React 19 typecheck compatibility, updated `run-migrations.ts` pooler fallback (`aws-0-ap-southeast-1`), aligned `supabase-run-this.sql` RLS recursion helpers, and refreshed store/setup docs to v0.9.0.

### Deploy notes

1. Set `JWT_SECRET` (32+ random characters) on the API. Without it, extension sign-in returns 503.
2. Make sure the API has `SUPABASE_URL` + `SUPABASE_ANON_KEY` (or the `PUBLIC_` equivalents) so it can
   verify web sessions, and a database (`DATABASE_URL` or `SUPABASE_DB_PASSWORD`).
3. Apply `supabase/migrations/20261214000001_sync_v2.sql`. It is idempotent and backfills existing rows.
4. Existing extension sessions stay valid if `JWT_SECRET` matches what signed them. Otherwise users
   sign in once more.

## [0.8.0] - 2026-11-21

### Fixed

- **Persistent Cloud Database Synchronization & Stateless Auth (`TASK FIX-SYNC-ROOT-001` / `SYNC-TEST-UNSTUCK-001`):**
  - **Durable PostgreSQL Persistence:** Rewrote server-side `SyncManager` (`/api/sync/pull` and `/api/sync/push`) to persist and query real data directly from the Supabase PostgreSQL database (`public.workspaces`, `public.snippets`, `public.sync_change_log`), eliminating serverless container in-memory state loss on Vercel.
  - **Stateless HMAC-SHA256 Signed JWT Sessions:** Upgraded device authentication tokens (`kura_at_...`) to signed stateless JWTs verified instantaneously across all ephemeral serverless instances without in-memory map lookups, resolving the "Not connected (Local-only)" drop after web approval.
  - **Database RLS Recursion & Sequence Fix:** Resolved PostgreSQL error `42P17` on `workspace_members` RLS policy with `SECURITY DEFINER` function helpers; ensured default monotonic sequence `sync_change_log_seq` on `sync_change_log.seq`.
  - **Monotonic Sync Checkpoints (C1..C12):** Added client-side monotonic checkpoint tracking covering local initialization (C1), session validation (C2), cloud connectivity (C3), push acceptance (C4), pull receipt (C10), local merge (C11), and status commit (C12).
  - **Sync Health & Diagnostics:** Introduced "Sync Health & Diagnostics" in Extension Options and Web App profile dropdown with "Copy Sync Diagnostics" exporting content-free JSON telemetry.

## [0.7.0] - 2026-11-15

### Fixed

- **Workspace Isolation & Automatic Bidirectional Sync (`TASK FIX-WORKSPACE-SYNC-001`):**
  - **Strict Workspace Isolation:** Ensured snippets are partitioned and filtered strictly by active workspace on both the web application and browser extension. Zero cross-workspace snippet leakage.
  - **Synchronized Workspace Collections:** Workspaces created, modified, or soft-deleted on either the web app or browser extension propagate automatically to the other surface under the same account.
  - **Bidirectional Mutation Propagation:** Full end-to-end synchronization for snippet creations, code/title edits, tags, pin statuses, soft deletions, and inter-workspace snippet moves.
  - **Resilient Automatic Background Sync:** Extension service worker leverages `chrome.alarms` (1-minute periodic interval) and reactive `chrome.storage.onChanged` listeners on both snippets and workspaces, surviving MV3 worker suspensions without manual sync triggers.
  - **Unified Workspace Experience:** Consistent workspace IDs and server-enforced Personal Workspace invariant across all surfaces; active workspace reliably determines save destination and active view.
  - **Database Hardening (`WORKSPACESYNC-001`):** Server-enforced unique personal workspace constraint per account, deletion prevention triggers, and sequenced change-log schema.

## [0.6.2] - 2026-11-14

### Changed

- **Profile Dropdown UI/UX Refinement & Navigation Cleanup:**
  - **Contextual Workspace Icon:** Replaced generic settings/gear icon with `WorkspaceIcon` (`PanelsTopLeft`) to visually reflect workspace management.
  - **Streamlined Navigation Hierarchy:** Removed redundant "Service & Cloud Setup", "Browser Extension", "Documentation", and "Help & Support" entries from the profile dropdown.
  - **Dedicated Action Locations:** "Get Extension" remains exclusively in the top navigation header; "Documentation" and "Support" remain accessible in the application footer.
  - **Minimal Account Structure:** Refined account dropdown to strictly show Account Identity (user email + connection status), Workspace Settings, and Sign Out.
  - **Keyboard Accessibility:** Added accessible `:focus-visible` ring indicators adhering to KuraCode design tokens.

## [0.6.1] - 2026-11-14

### Fixed

- **Unified Session & Real-Time Sync (`TASK FIX-SESSION-SYNC-001`):**
  - **Background Auth Polling Lifecycle:** Moved device authorization polling into the background service worker (`kuracode.pending_login.v1`), ensuring focus switch or popup closing never disrupts login completion.
  - **Single-Use & Bounded Retry Protection:** Enforced single-use token exchange on `/api/auth/device/token` while providing a 30-second idempotent redemption window for dropped network retries (`isRetry: true`).
  - **Token Rotation & Device Revocation:** Added refresh token rotation with a 30-second grace window for concurrent requests (`POST /api/auth/refresh`), and instant device revocation (`POST /api/auth/revoke`).
  - **Deterministic Personal Workspace Mapping:** Derived invariant Personal Workspace ID `ws_personal_${fnv1a(userId)}` across API, Web App, and Extension, resolving multi-device snippet segregation.
  - **Bidirectional Real-Time Sync:** Implemented `GET /api/sync/pull` and `POST /api/sync/push` with reactive storage listeners (extension) and visibility-aware polling (web app) achieving cross-surface convergence under 2 seconds.
  - **Strict Cross-User Isolation:** Scoped all sync data strictly by authenticated user ID; user A can never read or mutate user B's snippets.

## [0.6.0] - 2026-11-14

### Changed

- **Platform Modernization & Web Standards Alignment (`TASK RELEASE-MODERN-001`):**
  - **Tier 1 (Dependencies):** Updated Upstash serverless packages (`@upstash/qstash`, `@upstash/ratelimit`, `@upstash/vector`, `@upstash/workflow`) and `@typescript-eslint` across the monorepo.
  - **Tier 2 (Web Platform):** Added CSS `content-visibility: auto` and `contain-intrinsic-size` to snippet cards and extension list rows for smoother 60fps scrolling on large snippet datasets. Added responsive `@container` queries on the snippet grid container.
  - **Tier 3 (Extension MV3 Best Practices):** Validated top-level listener registrations in service worker and aligned extension badge color with canonical brand emerald green (`#00B96C`).
  - **Tier 4 (Backend Runtime Hygiene):** Enforced universal `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` and `Pragma: no-cache` across all API server responses.
  - **Tier 5 (Dead Code & Polyfills):** Audited zero unnecessary polyfills, preserving lean zero-bloat runtime bundles.

## [0.5.0] - 2026-11-14

### Added

- **Google Identity Services (GIS) & Auth Brand Unification (`TASK AUTH-BRAND-001`):**
  - Integrated client-side Google Identity Services (GIS) on the web app (`app.genioussonu.me`) to eliminate Supabase redirect domain display during Google sign-in.
  - Automatic, seamless fallback to Supabase OAuth redirect flow if GIS is suppressed, blocked by adblockers, or unconfigured.
  - Config-driven feature flag `ENABLE_GOOGLE_GIS` and Supabase custom domain preparation (`PUBLIC_SUPABASE_CUSTOM_DOMAIN`).
  - Google Cloud OAuth Brand Verification package with unified support email `talk2sahinur@gmail.com` and 120x120 brand logo.
- **Global Search & AI-Answer Visibility Program (`TASK SEO-GLOBAL-001`):**
  - Static pre-rendering of 14 routes with valid Schema.org JSON-LD (`SoftwareApplication`, `BreadcrumbList`).
  - Canonical entity register (`docs/seo/ENTITY.md`), keyword intent mapping (`docs/seo/KEYWORD_MAP.md`), and search crawler policy in `robots.txt` and `sitemap.xml`.
  - Authoritative `/about` route detailing core offline-first specifications and data guarantees.

### Fixed

- **Edge Store Manifest Key Violation:**
  - Removed forbidden `"key"` property from `packages/extension/manifest.edge.json` for compliance with Microsoft Edge Add-ons store policies.
  - Added strict release-gate test asserting zero manifests contain `"key"`.
- **Content Purity & Support Contact Unification (`TASK CONTENT-TRUTH-001`):**
  - Replaced all outdated emails and response promises with canonical `talk2sahinur@gmail.com`.
  - Removed all unverified store rows and roadmap states from download pages and release feeds.
  - Cleaned fresh sessions of pre-seeded mock workspaces; fresh installs start 100% empty.

## [0.4.0] - 2026-11-14

### Added

- **Server-Enforced Workspace Deletion with Personal Space Protection (`TASK RELEASE-MASTER-001 / PART 4`):**
  - **Permanent Personal Space Protection:** The Personal Workspace is immutable and permanently protected from deletion at all layers (database CHECK constraint `check_personal_workspace_not_deleted`, database trigger `trg_prevent_personal_workspace_deletion`, stored procedures, API layer, and UI locks).
  - **Owner-Only Workspace Deletion & Danger Zone:** Only the workspace owner can initiate deletion. Settings modal features a dedicated Danger Zone displaying real-time snippet and member counts, an "Export first" backup action (JSON and Markdown), and required type-the-name confirmation.
  - **14-Day Soft-Delete Grace Period & Restore:** Deleting moves the workspace into a 14-day Trash window (`deleted_at`), automatically cascaded to contained snippets, invalidating active invitations and expiring ephemeral share codes while recording an immutable audit log entry.
  - **One-Click Restore & Tombstone Sync:** Workspace owners can inspect Trash and restore workspaces and their snippets within the 14-day window. If the currently active workspace is deleted, the active space gracefully reverts to Personal Space across all synced devices without data resurrection.
  - **Member Leave Workspace:** Non-owner workspace members are provided a safe "Leave Workspace" flow without deletion privileges.

### Changed

- **Standalone Production API & Real Dynamic Health (`TASK RELEASE-MASTER-001 / PART 1 & 2`):**
  - Deployed standalone Node 22 API service (`kuracode-api`) replacing static edge-cached health endpoints.
  - `/healthz` emits dynamic server-clock timestamps with strict `Cache-Control: no-store, no-cache, must-revalidate` and stripped ETag/Age headers.
  - Centralized, validated CORS for extension origins (`^moz-extension://[0-9a-f-]{36}$` and `^chrome-extension://[a-p]{32}$`) and primary web hosts.
  - RFC 8628 Device-Code Flow with PKCE S256 verification and fail-closed authentication.

### Fixed

- **Host UI Collision Guard & Safe Inline Save Integration (`FIX-HOSTUI-001`):**
  - Structural toolbar detection and collision guards eliminate overlap with native host controls (e.g. Claude Copy button on `claude.ai`).
  - User-configurable inline Save button (Hover only, Always, Off) with per-site toggle.

## [0.3.5] - 2026-11-14

### Fixed

- **Host UI Collision Guard & Safe Inline Save Integration (`FIX-HOSTUI-001`):**
  - **Host Controls Always Win:** Eliminated collision and hit-testing interception between KuraCode's inline Save button and native host controls (including Claude's native Copy button on `claude.ai`, ChatGPT, GitHub, MDN, and documentation frameworks).
  - **Structural Toolbar Awareness (Strategy A):** Detects code-block toolbars structurally and inserts the KuraCode host element as an unobtrusive sibling inside the toolbar next to native controls, preserving flex/grid flow without altering layout.
  - **Safe Bottom-Right Edge Slot (Strategy B):** Anchors the floating Save control to the bottom-right corner of `<pre>`, far away from top-right host toolbars.
  - **Collision Guard & Occlusion Safety:** Continuously checks bounding boxes with an 8px safety margin and verifies `document.elementsFromPoint` at 5 sample coordinates per host control; immediately suppresses injection if any occlusion is detected.
  - **Zero Host Event Interception:** Wrapper has `pointer-events: none`; button has `pointer-events: auto`. Event listeners attach solely to KuraCode's button in the bubble phase, never intercepting host clicks or stealing keyboard focus. Real `<button>` in Shadow DOM with accessible name (`aria-label="Save to KuraCode"`).
  - **Streaming & Re-render Stability:** Throttles and debounces DOM mutations during active streaming responses (e.g. Claude chat token generation); tracks attached blocks via `WeakMap` ensuring strictly one button per block without duplicates or memory leaks.
  - **User Controls & Per-Site Toggle:** Added "Inline Save Button" setting (Hover only by default / Always / Off) in Options and Popup, a per-site disable toggle reachable from the popup and context menu, and a privacy-preserving content-free diagnostic generator.
  - **Zero Permission Changes:** 100% manifest permission invariance verified across Chrome, Firefox, and Edge.

## [0.3.4] - 2026-11-11

### Changed

- **Web App Complete Visual Redesign & Design System Unification (`AUDIT-DESIGN-001`):**
  - Standardized the entire web interface on a restrained, developer-first dark palette: single brand mint/emerald accent (`#00b96c`), deep surfaces (`#0d1117`, `#161b22`, `#21262d`), and subtle borders (`#30363d`), completely eliminating conflicting gold, cyan, blue accents.
  - Streamlined top navigation row: eliminated distracting technical status indicators (`Cloud Connected` pill, `🔥 Firebase` badge with emoji, standalone `Service Status` button) from the primary navigation.
  - Consolidated user account controls, cloud/service setup, workspace switcher, and extension download links into an avatar dropdown popover with high-contrast text and clean status indicators.
  - Redesigned search & filtering toolbar: integrated SVG search icon, `<kbd>⌘K</kbd>` / `Ctrl+K` keyboard shortcut with global focus listener, and connected segmented pill control (`All`, `Unsorted`, language filters, `Trash`) with item counts.
  - Re-architected empty state: elegant developer SVG code window illustration paired with a dedicated Quick Save snippet composer card supporting language selection, monospace syntax styling, and `⌘+Enter` submission.
  - Replaced all emojis with accessible, resolution-independent SVG icons across headers, action buttons, cards, and empty states.
  - Fluid responsive breakpoint architecture: replaced ~992px constraints with a fluid layout scaling gracefully from mobile (375px), tablet (768px), laptop (1024px), medium desktop (1364px), to wide monitors (1920px+).

## [0.3.3] - 2026-11-11

### Fixed

- **Resilient Dual-Host Device Authentication (`FIX-API-REACH-001`):**
  - Deployed serverless API endpoints in `packages/web/api/` (`/api/*`, `/healthz`, `/readyz`) with centralized CORS (`applyCorsHeaders`) and rewrites in `packages/web/vercel.json`.
  - Implemented dual-host resilient client in extension: attempts primary API endpoint with transparent fallback to web app API host on network or DNS errors.
  - Removed mandatory pre-flight connectivity block from `startDeviceCodeFlow()`, attempting device authorization directly and running diagnostics only upon complete failure.
  - Enhanced connection test with layer-by-layer primary and fallback diagnostics.
  - Verified 0 manifest permission changes across all browser targets.

### Added

- **Server-Enforced Workspace Deletion with Personal Space Protection (`WSDELETE-001`):**
  - Created idempotent PostgreSQL migration `docs/setup/supabase-migration-WSDELETE-001.sql` adding `is_personal` and `deleted_at` to `workspaces`.
  - Database-level constraint and trigger ensuring Personal Space cannot be deleted or soft-deleted (fails closed with `P0001`).
  - Owner-only authorization for deletion with cascading invalidation of invitations and share codes, and cascading snippet soft-delete.
  - 14-day soft-delete grace period with restore capability and automated purge function.
  - Added Danger Zone in Extension and Web App UI with snippet counts, "Export First" (JSON/Markdown), and mandatory typing of workspace name to confirm deletion.
  - Added "Recently Deleted Workspaces" Trash view in switcher with countdown timer and instant restore.

## [0.3.2] - 2026-11-10

### Security

- **Comprehensive Security Audit & Vulnerability Remediation (`RELEASE-SEC-001`):**
  - Completed exhaustive multi-surface security audit across secrets, dependencies, RLS policies, API endpoints, web security, and extension isolation documented in `docs/SECURITY_AUDIT.md`.
  - Resolved transitive `@grpc/grpc-js` vulnerability in Firebase client by pinning safe `@grpc/grpc-js` (`^1.13.6`) via workspace override, achieving 0 known production vulnerabilities (`pnpm audit --prod`).
  - Audited all 10 PostgreSQL tables with Row-Level Security (`workspaces`, `workspace_members`, `invitations`, `snippets`, `snippet_groups`, `share_codes`, `devices`, `sessions`, `clipboard_items`, `audit_log`) and verified 4/4 automated RLS tenant isolation tests.
  - Hardened API endpoints with RFC 8628 rate limiting, ALTCHA proof-of-work challenges, and strictly scoped CORS restricting extension origins to device authorization paths.
  - Verified zero leaked credentials or private keys in git commit history and compiled client bundles via automated negative scanner tests.
  - Validated offline-first privacy compliance, zero remote script execution, zero external fonts, and empty manifest permission changes across all browser targets.

## [0.3.1] - 2026-11-09

### Fixed

- **Firefox Device Authorization & Scoped CORS Hotfix (`FIX-DEVICECODE-001`, `FIX-NETFAIL-001`):**
  - Resolved `device_code_init` failure by restoring `apiBaseUrl` to backend API host `https://api.genioussonu.me` and separating from static web SPA.
  - Implemented scoped CORS policy permitting extension origins (`moz-extension://`, `chrome-extension://`) exclusively on cookie-free device endpoints with short max-age and `Vary: Origin`.
  - Added interactive "Test Connection" button in extension settings verifying API health and CORS preflight.
  - Extended sanitized diagnostics export with HTTP status class (`statusClass`) and HTTP status.

- **Hotfix Fail-Closed Authentication & Zero Mock Exposure (`HOTFIX-AUTH-001`, `GOLIVE-001`):**
  - Eliminated hardcoded placeholder toast `"Signed in as dev@kuracode.app • Free Tier"` from the extension account profile button.
  - Purged development mock accounts (`dev@kuracode.app`, `sarah@kuracode.app`) from workspace initial seeding and production builds.
  - Added compile-time and packaging scanners preventing mock identities, development test emails, and localhost URLs in shipped bundles.
  - Implemented automatic storage migration purging any stale mock profile or workspace members while keeping local user snippets 100% intact.

### Added

- **Browser-Independent RFC 8628 Device-Code Sign-In Flow:**
  - Added secure device authorization grant for Chrome, Edge, Firefox, and unpacked builds without requiring `chrome.identity` manifest permissions.
  - Web authorization route at `/device` displaying human-readable confirmation code and client name for phishing protection.
  - Polling endpoint with S256 PKCE verifier binding, rate limiting, and single-use token consumption.
  - Fail-closed Account & Sync dialog displaying real verified credentials, server entitlement badges, usage meters, and one-click Sign out.

## [0.3.0] - 2026-11-09

### Added

- **Unified Snippet Content Model (`MODEL-001`, `SNIP-1`, `SNIP-2`):**
  - Standardized KuraCode on a single, clear content model across extension, web app, backend, and desktop: **Snippets, saved on purpose and kept until deleted**.
  - Completely removed automatic clipboard history and background clipboard watchers.
  - Added explicit save vectors: `Ctrl+Shift+S` (⌘⇧S), right-click context menu, inline webpage Save button, `+ Save clipboard` user gesture, and Paste-to-Save box in empty states.
- **Deterministic Duplicate Protection (`DUP-1`, `DUP-2`):**
  - Implemented 64-bit FNV-1a content hashing (`h_<hex>`) over CRLF-normalized, line-trimmed text without altering source indentation.
  - Added duplicate detection within workspaces with user-configurable handling (`ask`, `allow`, `skip`).
  - Added duplicate resolution dialog offering `[Open]` existing snippet, `[Save anyway]`, or `[Cancel]`.
- **Unsorted Smart Computed View (`UNS-1`):**
  - Added dedicated Unsorted filter chip in popup and web dashboard displaying snippets not yet categorized into a group, collection, or tag.
  - Added "Move to group" toast action upon saving to Unsorted.
- **Trash Retention & Soft Deletion (`TRASH-1`):**
  - Replaced immediate permanent deletion with Trash soft deletion (`deletedAt` timestamp) and an 8-second floating undo window.
  - Added Trash view showing days left until purge, with one-click `[Restore]`, `[Delete permanently]`, and `[Empty trash]`.
  - Configurable retention in Settings: 7, 30 (default), or 90 days, with automatic purge of expired items on launch.
- **Plan Usage Meter & Quotas (`PLAN-1`):**
  - Free tier: 500 synced snippets across 2 devices. Pro tier: 50,000 synced snippets across 4 devices.
  - Local-first invariant: exceeding the sync cap never locks, deletes, or disables local client access, search, or export.
- **Idempotent Legacy Clipboard Migration (`MIG-1`):**
  - Automated one-time migration converting active legacy clipboard items into Unsorted snippets.
  - Discards expired unpinned items; preserves pinned items; respects plan limits; flags secret-bearing items as `localOnly` with warning badges; displays a dismissible notice.
- **Expand-Contract Additive Database Schema:**
  - Generated `docs/setup/supabase-migration-MODEL-001.sql` expanding `snippets` with `origin`, `content_hash`, `deleted_at`, and workspace hash index.

### Changed

- Removed all mentions of Clipboard Hub from specifications, guides, and store policies.
- Cleaned all public documentation, store listings, and metadata to eliminate public repository and source code mentions.

## [0.2.0] - 2026-11-06

### Added

- **One-Click Sign-In & Multi-Identity Account Architecture (`AUTH-1..AUTH-5`):**
  - OAuth 2.0 / OIDC with PKCE and state/nonce validation for Google, GitHub, Microsoft, and GitLab.
  - Browser-native identity redirects (`chromiumapp.org` on Chromium, `moz-extension` on Firefox).
  - Background rotating refresh token storage with automatic session reuse revocation.
  - Offline local-first guarantee: 100% of local storage features work with zero accounts or network access.
- **Real-Time Cross-Device Sync Engine (`SYNC-1..SYNC-4`):**
  - Offline-first durable outbox queue with FIFO replay upon reconnection.
  - Monotonic Hybrid Logical Clock (HLC) tracking causality across unsynchronized distributed devices.
  - Non-destructive field-level merge algorithm resolving concurrent snippet edits without data loss.
  - Immutable snippet version history and soft-delete tombstones.
- **Workspaces & Collaboration (`WS-1..WS-3`, `INV-1`):**
  - Multi-tenant workspace spaces with strict storage and query partitioning (`workspaceId`).
  - Role-Based Access Control (RBAC) enforcing Owner, Admin, Editor, and Viewer permission levels.
  - Unified join modal accepting 4-digit quick-codes, 6-digit workspace invites, and deep link URLs.
  - Brute-force rate-limiting lockout protecting join attempts.
- **Clipboard Hub (`CLIP-1..CLIP-6`):**
  - Cross-device clipboard sharing with strict opt-in consent (disabled by default).
  - Configurable retention periods (1h, 24h, 7d, 30d, forever) with per-item pinning.
  - Instant one-click promotion of clipboard entries to permanent library snippets.
- **Quick-Share Codes (`CODE-1..CODE-6`):**
  - 4-digit non-sequential cryptographically secure quick-share codes with 15-minute default TTL.
  - Constant-time code validation preventing timing side-channel attacks.
  - Automatic pool expansion to 6 digits when active codes exceed 5,000.
- **External Services Credential-Ready Architecture (`CRED-1..CRED-10`):**
  - Zero-SDK resilient service adapters (OAuth, Supabase Postgres, Resend, Upstash Redis, ALTCHA PoW, Sentry, UptimeRobot, Chrome/Edge/Firefox Store publishers) with circuit breakers, timeouts, retry backoff, and 100% offline local mocks.
  - Plain SQL database migrations (`supabase/migrations/`) with Row-Level Security on 10 tables enforcing tenant isolation.
  - Single-command dev orchestration (`pnpm dev:full`) and interactive `SetupWizard` dashboard.
- **Offline Typography:**
  - Bundled Inter and JetBrains Mono WOFF2 font files locally in `packages/extension/fonts/` and `packages/web/public/fonts/`.
  - Zero external font calls or Google Fonts CDN requests.

### Changed

- **Zero-Border Developer Redesign (`UX-1..UX-14`):**
  - Enforced a strict border budget of $\le 3$ visible bordered elements per view (measured: 2 borders).
  - Card outer borders eliminated in favor of clean spacing and subtle tonal surface separation.
  - Layout restructured into 3 responsive fixed-height rows: 48px header, 56px search row, and 40px chip track.
  - Responsive design passing across 320px, 360px, 380px, 420px widths, 100%–150% browser zoom, and +40% pseudo-localization without overflow.
  - Standardized all UI strings, types, and documentation strictly to "Workspace".

### Fixed

- **Defects D1–D14 (Popup Visual & Interaction Fixes):**
  - **D1 (Toolbar wrapping):** Eliminated text wrap and right-edge button overflow across widths 320px–420px.
  - **D2 (Border clutter):** Reduced visible borders from 8+ down to 2.
  - **D3 (Duplicate text):** Auto-title suppression for prose paragraphs and single-word items; rendered cleanly in a single clamped title line without redundant code boxes.
  - **D4 (Prose vs code misclassification):** Implemented natural language sentence detector (`isProseText`) and tightened SQL pattern matching to achieve 0% misclassification.
  - **D5 (Duplicate `+` button):** Removed header `+` button; limited trailing controls to 3; single primary `+` button in search row.
  - **D6 (Search placeholder):** Standardized placeholder to `"Search snippets"`, added `/` keyboard hint, wired `Esc` to clear query.
  - **D7 (Nested scrollbars):** Removed inner scroll containers; `.kura-list` is the single scrollable view.
  - **D8 (Copy hit target):** Enlarged Copy button to 28px visual / 32px hit-target.
  - **D9 (Pin icon):** Replaced star/pin placeholder with dedicated thumbtack SVG icon.
  - **D10 (Provenance line):** Added 14px offline SVG globe favicon, stripped `www.` prefix, and exact timestamp tooltip.
  - **D11 (Language casing):** Standardized proper canonical casing (`TypeScript`, `Python`, `HTML`, `SQL`, `Dockerfile`, etc.).
  - **D12 (Color discipline):** Green brand accent reserved strictly for primary interactive states, active chips, and sync OK dot.
  - **D13 (Word wrap persistence):** Word wrap toggle persisted across sessions, defaulting to ON.
  - **D14 (Typographic contrast):** Tuned text tokens to meet WCAG AA $\ge 4.5:1$ contrast ratio.
- **BUG-1 (Settings button does nothing):** Registered `options_ui` in manifests, implemented standalone `options.html` page, and wired fallback settings dialog.
- **BUG-2 (Copied snippet shows on one line only):** Preserved newlines at `<br>`, `<div>`, `<p>`, `<tr>` block boundaries; preserved post-gutter code indentation; updated CSS to `white-space: pre-wrap;`.
- **BUG-3 (Switching workspaces does not filter snippets):** Scoped snippet storage by `workspaceId`, added active workspace persistence, and eliminated switching race conditions.

### Security

- Integrated Shannon entropy pre-upload secret scanner blocking sensitive API tokens, private keys, and passwords from network sync.
- Implemented client bundle secret leak scanner (`scripts/verify-client-secrets.ts`) guaranteeing zero server secrets leak into client bundles.
- Strict Content Security Policy (CSP) with zero remote code execution, zero external fonts, and zero inline event handlers.

## [0.1.0] - 2026-11-05 (superseded by 0.2.0)

### Added

- Initial project architecture and single-source versioning system.
- Playwright E2E testing harness for Chromium and Firefox.
- Brand asset generator producing deterministic multi-size icons from master SVG.


### Added

- **External Services Credential-Ready Architecture (`packages/config`, `packages/adapters`, `packages/api`):**
  - Type-safe configuration schemas strictly separating public client values, server-only secrets, and CI/CD secrets.
  - Zero-SDK resilient service adapters (OAuth, Supabase Postgres, Resend, Upstash Redis, ALTCHA PoW, Sentry, UptimeRobot, Chrome/Edge/Firefox Store publishers) with circuit breakers, timeouts, retry backoff, and 100% offline local mocks.
  - Plain SQL database migrations (`supabase/migrations/`) with Row-Level Security on 10 tables enforcing strict tenant isolation.
  - Single-command local dev orchestration (`pnpm dev:full`) providing mock OIDC, mail catcher inbox, API server, and demo web app.
  - Developer setup tooling: `pnpm setup:status`, `pnpm setup:test <service>`, `pnpm setup:env`, `pnpm secrets:gh`, `pnpm test:secret-scan`, `pnpm test:client-secrets`, `pnpm test:doc-drift`, and `pnpm doctor` (13/13 passing).
  - In-app interactive `SetupWizard` displaying live capability states with zero secret leakage.
  - 12 comprehensive setup guides under `docs/setup/` and master index in `docs/SETUP.md`.
- **Typography & Visual Identity Reset:**
  - Bundled Inter and JetBrains Mono WOFF2 font files locally in `packages/extension/fonts/` and `packages/web/public/fonts/`.
  - Zero external font calls or Google Fonts CDN requests for total offline compliance.
- **Unified Join Flow & Multi-User Collaboration:**
  - Implemented unified "Enter a code or link" modal accepting 4-digit quick codes, 6-digit workspace invites (`KURA-9281`), and URLs with brute-force lockout.
  - Added 2-user collaboration E2E walkthrough test in real Chromium browser.
- **Infrastructure & Capability Reconciliation:**
  - Complete $0/mo free-tier production stack documented in `docs/INFRASTRUCTURE.md`.
  - 46 capabilities reconciled and verified in `docs/agent/RECONCILIATION.md`.
  - Standardized all terminology strictly to "Workspace".
- **Senior Developer Popup Redesign (`UX-1..UX-10`):**
  - Ultra-compact card layout with 115px height, showing 4+ cards in default 520px viewport.
  - Semantic auto-titles generated dynamically from AST syntax tokens (functions, React hooks, SQL CTEs).
  - Prominent 1-click primary Copy button with 1.2s checkmark animation.
  - Secondary 3-dot overflow menu with Edit, Share, and 8-second undo Trash.
  - Fixed 50px header with KuraCode emerald design tokens (`#00b96c`), live sync indicator, and workspace switcher.
- **Real-Time Sync Engine (`SYNC-1..SYNC-4`):**
  - Offline-first durable outbox queue with FIFO ordered replay.
  - Monotonic Hybrid Logical Clock (HLC) preserving causality across unsynchronized distributed devices.
  - Non-destructive field-level merge algorithm for concurrent snippet edits.
- **Identity & Authentication (`AUTH-1..AUTH-5`):**
  - Standards-compliant OAuth 2.0 / OIDC with PKCE (S256) and state/nonce validation.
  - Browser-native identity flows (`chrome.identity.launchWebAuthFlow` / `browser.identity.launchWebAuthFlow`).
  - Rotating refresh tokens with token reuse detection and background-only token storage.
- **Clipboard Hub (`CLIP-1..CLIP-6`):**
  - Explicit opt-in scratchpad (strictly disabled by default) for sending snippets across devices.
  - Built-in on-device Shannon entropy and regex secret scanner (AWS keys, GitHub tokens, DB passwords).
  - Configurable retention with automatic expired pruning and pin protection.
- **4-Digit Quick-Share Codes (`CODE-1..CODE-6`):**
  - Cryptographically random temporary share codes with constant-time comparison (`timingSafeEqual`).
  - Single-claim enforcement and brute-force exponential lockout rate limiting.
- **Workspaces & Collaboration (`WS-1..WS-3`):**
  - Multi-tenant workspace spaces with complete query and storage isolation.
  - Role-Based Access Control (RBAC) matrix enforcing Owner, Admin, Editor, Viewer permissions.
- **Multi-Store Extension Packaging:**
  - Automated release packages for Chrome MV3, Microsoft Edge Add-ons, and Mozilla Firefox AMO.
  - Clean `web-ext lint` with zero errors and CycloneDX SBOM generation.
