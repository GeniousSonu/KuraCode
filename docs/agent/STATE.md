# KuraCode State (updated: 2026-11-08 — Upstash Redis Operational, GitHub OAuth, ALTCHA & Multi-Cloud)

## Snapshot
- Milestone: Full Multi-Cloud & Service Integration, Upstash Redis (`assured-tortoise-115421`), GitHub OAuth (`Ov23liAnyWfPpHYX9vOT`), ALTCHA PoW, Sentry, UptimeRobot & Vercel | Status: 100% COMPLETE & VERIFIED
- Production URL: **[https://kuracode-web.vercel.app](https://kuracode-web.vercel.app)** (Project: `kuracode-web` / `prj_Y2R2JCtWuXW716zyFMI04SXGCHkq`)
- Target Custom Domains: `https://app.genioussonu.me` (Web App + Downloads), `https://status.genioussonu.me` (Uptime Status)
- Current canonical version: **v0.2.0** (all workspace packages, manifests, web app, API headers, and docs in 100% sync)
- Last green verification: `pnpm lint` (0 errors), `pnpm typecheck` (5 packages PASS), `pnpm test` (137/137 unit PASS across 4 packages), `playwright test` (smoke, brand, and interactive controls PASS), `pnpm release:check` (PASS), `pnpm test:release-contents` (all archives verified clean), `pnpm test:doc-drift` (PASS), `pnpm test:client-secrets` (zero leaks) → **All gates green ✔**
- Package manager: **pnpm 12.16.1** | Node: **22.14.0** (pinned in `.nvmrc` and `engines`)

## Recent Accomplishments
1. **Upstash Redis & Server JWT Configuration:**
   - Configured `UPSTASH_REDIS_REST_URL` (`https://assured-tortoise-115421.upstash.io`) and `UPSTASH_REDIS_REST_TOKEN` in `.env.local`.
   - Verified live Redis ping: `pnpm setup:test upstash` -> `✔ [ENABLED] UPSTASH: Upstash Redis ping successful (940ms)`.
   - Flipped `ratelimit.redis` capability to `ENABLED` (now 9 out of 16 core capabilities enabled).
   - Configured `JWT_SECRET`, `JWT_ISSUER` (`user:20302497:726`), and `SESSION_SECRET` for server-side token verification.
   - Connected `AltchaCaptchaAdapter` to Upstash Redis for distributed replay attack prevention with 600-second TTL.
2. **GitHub OAuth 2.0 Web & Secret Integration:**
   - Injected `VITE_PUBLIC_GITHUB_CLIENT_ID` (`Ov23liAnyWfPpHYX9vOT`) into Vercel project `kuracode-web` across Production, Preview, and Development.
   - Injected `GITHUB_CLIENT_SECRET` into Vercel project `kuracode-web` as a server Secret environment variable.
   - Configured root `.env.local` and `packages/api/.env.local` with `GITHUB_CLIENT_SECRET`.
   - Wired `signInWithGitHub()` in `packages/web/src/lib/supabase.ts` and dual OAuth login (GitHub + Google) in `packages/web/src/App.tsx`.
   - Updated `SetupWizard.tsx` to detect GitHub client ID and toggle `auth.github: ENABLED`.
   - Verified live adapter reachability (`pnpm setup:test github` -> `✔ [ENABLED] GITHUB: github authorization endpoint is reachable`).
2. **Cloudflare Turnstile Purge & ALTCHA Proof-of-Work Bot Protection:**
   - Completely purged Turnstile across all packages, configs, schemas, docs, and environment templates.
   - Built zero-dependency `AltchaCaptchaAdapter` with Upstash Redis replay caching and memory fallback.
   - Integrated client widget `<altcha-widget>` in `packages/web/src/components/AltchaWidget.tsx`.
   - Protected API routes (`/api/share/claim`, `/api/auth/magiclink`, `/api/invite/accept`, `/api/code/verify`, `/api/contact`).
2. **Sentry Error Tracking & CPU Profiling Live Verification:**
   - Initialized `@sentry/node` and `@sentry/profiling-node` v11.11.0 on `packages/api`.
   - Verified live test event ingestion into org `wefik-gx` (Event ID: `0ab73df7683e4daaaa628e8ac918bfe8`).
   - Scrubbed sensitive headers, auth tokens, snippet payloads, and request bodies before dispatch.
3. **UptimeRobot Monitoring & MCP Streamable Tool Setup:**
   - Verified UptimeRobot API key against live monitor `804591994` and status page.
   - Registered remote streamable HTTP MCP server in config files.
4. **Web App Route Map & Extension Download Page (`/download`):**
   - Built `packages/web/src/DownloadPage.tsx` with KuraCode branding, version badge (`v0.2.0`), official store cards ("Coming Soon - In Review"), manual installation zips, and sideload guides.
   - Wired client-side routing in `packages/web/src/App.tsx` supporting `/`, `/library`, and `/download`.
   - Reconciled `app.genioussonu.me` domain plan in `docs/DECISIONS.md`.
5. **Consolidated Supabase SQL Schema (`docs/setup/supabase-run-this.sql`):**
   - Created single, clean, idempotent migration script with 11 tables, 9 indexes, `claim_share_code` with `FOR UPDATE` concurrency locking, `accept_invitation`, and triggers.
   - Executed directly against live Supabase PostgreSQL database `db.iirewsgozaaznncczqba.supabase.co`.
   - Verified all 11 tables have Row-Level Security (RLS) ENABLED.
   - Provided staging rollback script `docs/setup/supabase-rollback-staging.sql`.
6. **Owner Action Checklist & Access Audit:**
   - Created numbered, ordered `docs/OWNER_CHECKLIST.md` with exact console paths, field names, verification commands, and error resolutions.
   - Audited all service tokens and scopes in `docs/agent/ACCESS_LOG.md` (zero leaks).


## Recent Accomplishments
1. **Google Cloud OAuth 2.0 Integration:**
   - Added `VITE_PUBLIC_GOOGLE_CLIENT_ID` to Vercel environment variables across Production, Preview, and Development.
   - Tested Google OAuth adapter health check (`pnpm setup:test google` -> PASS).
   - Generated and documented exact redirect URIs and origins in `docs/setup/redirect-uris.md`.
   - Wired Google sign-in/sign-out and session listener into `packages/web/src/App.tsx`.
2. **Supabase PostgreSQL Schema Migrations Applied to Live Database:**
   - Connected directly to `postgresql://postgres:***@db.iirewsgozaaznncczqba.supabase.co:5432/postgres`.
   - Executed `20261105000001_initial_schema.sql` and `20261105000002_rls_policies.sql`.
   - Verified all 10 tables created with Row-Level Security (RLS) enabled.
   - Verified live table queries via `@supabase/supabase-js` client (Status 200, 0 errors).
3. **End-to-End Vercel Production Deployment:**
   - Authenticated Vercel CLI under team `kuracodeofficial-3716` and created linked project `kuracode-web`.
   - Connected GitHub repository `GeniousSonu/KuraCode` (`main` branch) for automatic deployments on push.
   - Configured project settings via API: Root Directory `packages/web`, Framework `vite`, Node `22.x`, `sourceFilesOutsideRootDirectory: true`.
   - Verified live HTTP response: returns `HTTP 200 OK`, all security headers, and SPA rewrite fallback on `/setup`.
   - Attached custom subdomain `app.genioussonu.me` and captured DNS verification TXT record.
4. **Interactive Web App Dashboard & Snippet Manager:**
   - Added rich UI with Search, Language filters, Copy Code with visual toast, Delete with confirmation.
   - Added New Snippet Modal with local persistence (`localStorage`) + cloud sync.
   - Dynamic SetupWizard displaying live service capabilities (`auth.google: ENABLED`, `db.cloud: ENABLED`).
5. **Release Packaging & Compliance:**
   - Generated verified release zips in `release/`: `kuracode-chrome-0.2.0.zip`, `kuracode-edge-0.2.0.zip`, `kuracode-firefox-0.2.0.zip`, `kuracode-source-0.2.0.zip`, `kuracode-sbom-0.2.0.json`, `SHA256SUMS.txt`.
   - Documented architectural decisions in `docs/DECISIONS.md`.
   - Documented credential access and rotation in `docs/agent/ACCESS_LOG.md`.
6. **Firebase Web SDK & Google Analytics Integration:**
   - Added all 7 Firebase configuration variables across Production, Preview, and Development on Vercel (`prj_Y2R2JCtWuXW716zyFMI04SXGCHkq`).
   - Integrated Firebase app initialization and analytics in `packages/web/src/lib/firebase.ts`.
   - Wired conditional browser-only event logging for `page_view` and `create_snippet`.
   - Maintained store compliance: zero analytics in extension, strictly limited to web dashboard.

## Verification Evidence
- Live production endpoint verification: `docs/agent/evidence/deploy/2026-11-07-vercel-kuracode-web.json`
- Capability integration status: `docs/agent/evidence/integration/2026-11-07-capability-status.json`
- Release archives verification: `pnpm test:release-contents` -> PASS (all archives match allow-list with zero leaks).
- Secret leak audit: `pnpm test:client-secrets` -> PASS (0 leaks).

## Next Steps
1. Owner adds the two Cloudflare DNS records for `app.genioussonu.me` (CNAME and TXT verification) following `docs/agent/NEEDS_HUMAN.md` Step 2.
2. Owner verifies Google OAuth provider toggle in Supabase Dashboard following `docs/agent/NEEDS_HUMAN.md` Step 3.
