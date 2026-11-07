# KuraCode State (updated: 2026-11-07 — Vercel Production Deployment & Multi-Cloud Readiness)

## Snapshot
- Milestone: Vercel Standalone Web Deployment, Security Headers & Production Verification | Status: 100% COMPLETE & LIVE
- Production URL: **[https://kuracode-web.vercel.app](https://kuracode-web.vercel.app)** (Project: `kuracode-web` / `prj_Y2R2JCtWuXW716zyFMI04SXGCHkq`)
- Current canonical version: **v0.2.0** (all workspace packages, manifests, web app, API headers, and docs in 100% sync)
- Last green verification: `pnpm typecheck` (5 packages PASS), `pnpm test` (128/128 unit PASS), `pnpm --filter @kuracode/web build` (PASS with zero secret leaks), live HTTP 200 on Vercel with all security headers → **All gates green ✔**
- Package manager: **pnpm 12.16.1** | Node: **22.14.0** (pinned in `.nvmrc` and `engines`)

## Recent Accomplishments
1. **End-to-End Vercel Production Deployment:**
   - Authenticated Vercel CLI under team `kuracodeofficial-3716` and created linked project `kuracode-web`.
   - Connected GitHub repository `GeniousSonu/KuraCode` (`main` branch) for automatic deployments on push.
   - Configured project settings via API: Root Directory `packages/web`, Framework `vite`, Node `22.x`, `sourceFilesOutsideRootDirectory: true`.
   - Added public environment variables (`VITE_PUBLIC_SUPABASE_URL`, `VITE_PUBLIC_SUPABASE_ANON_KEY`, `VITE_PUBLIC_APP_URL`) across Production, Preview, and Development.
   - Executed live deployment (`dpl_Gm6hA8D6twmgsc6X7dkrJZW8qPaJ`), verified `ReadyState: READY`.
   - Verified live HTTP response: returns `HTTP 200 OK`, all security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`, `Strict-Transport-Security`, `Permissions-Policy`), and SPA rewrite fallback on `/setup`.
   - Attached custom subdomain `app.genioussonu.me` and captured DNS verification TXT record.
2. **Local-Only Offline Mode:**
   - Refactored `packages/web/src/lib/supabase.ts` so `isCloudConfigured` evaluates to `false` and `supabase` defaults to `null` when optional credentials are not supplied.
   - Added clean `⚡ Local-Only Mode` pill in `packages/web/src/App.tsx` topbar.
3. **Automated Client Secret Leak Gate:**
   - Upgraded `scripts/verify-client-secrets.ts` and integrated it directly into `packages/web`'s `pnpm run build`.
   - Sanitized `packages/web/src/SetupWizard.tsx` to eliminate server-only secret string literals (`RESEND_API_KEY`, `UPSTASH_REDIS_REST_TOKEN`, etc.) from client bundles.
   - Any secret token or forbidden variable name detected in `dist/` halts the build immediately with exit code 1.
4. **Cloudflare Pages Zero-Drift Compatibility & Custom Domain:**
   - Added `packages/web/public/_redirects` (`/* /index.html 200`) so deep routing works identically across hosts without code changes.
   - Documented custom domain setup for `app.genioussonu.me` via Cloudflare DNS-only CNAME record pointing to `cname.vercel-dns.com` and TXT verification record.
   - Authored complete deployment guides in `docs/setup/vercel.md` and `docs/setup/cloudflare-pages.md`.
5. **Supabase & Upstash Infrastructure Integrations:**
   - Integrated Supabase SDKs (`@supabase/supabase-js`, `@supabase/ssr`), initial schema, RLS policies, and client helper in `packages/web/src/lib/supabase.ts`.
   - Integrated Upstash SDKs (`@upstash/redis`, `@upstash/ratelimit`, `@upstash/qstash`, `@upstash/workflow`, `@upstash/vector`), typed wrapper in `@kuracode/config/upstash`, and unit tests.
   - Connected remote MCP endpoints for Supabase and Upstash.

## Verification Evidence
- Live production endpoint verification: `docs/agent/evidence/deploy/2026-11-07-vercel-kuracode-web.json`
- Vercel local build simulation: `cd packages/web; pnpm run build` -> Exit 0 (all modules transformed, 0 secret leaks).
- Unit test suite: 128 tests passing across `config`, `adapters`, `api`, and `extension`.
- Type checking: 5 packages typechecked with 0 errors.

## Next Steps
1. Owner adds the two Cloudflare DNS records for `app.genioussonu.me` (CNAME and TXT verification) following `docs/agent/NEEDS_HUMAN.md` Step 2.
2. Connect production store API credentials in GitHub Environments (`chrome-web-store`, `edge-addons`, `firefox-amo`).
