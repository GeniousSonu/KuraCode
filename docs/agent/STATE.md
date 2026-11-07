# KuraCode State (updated: 2026-11-07 — Vercel & Multi-Cloud Readiness)

## Snapshot
- Milestone: Vercel & Multi-Cloud Deployment System + Upstash & Supabase Cloud Integration | Status: 100% COMPLETE & VERIFIED
- Current canonical version: **v0.2.0** (all workspace packages, manifests, web app, API headers, and docs in 100% sync)
- Last green verification: `pnpm typecheck` (5 packages PASS), `pnpm test` (128/128 unit PASS), `pnpm --filter @kuracode/web build` (PASS with zero secret leaks) → **All gates green ✔**
- Package manager: **pnpm 12.16.1** | Node: **22.14.0** (pinned in `.nvmrc` and `engines`)

## Recent Accomplishments
1. **Vercel Monorepo Single-Project Deployment:**
   - Removed experimental multi-service root configuration that triggered unexpected prompts.
   - Configured Root Directory to `packages/web` per official Vercel monorepo documentation.
   - Added minimal `packages/web/vercel.json` with framework `vite`, build command `pnpm run build`, output directory `dist`, and SPA rewrite fallback.
   - Linked `@kuracode/config` directly to `packages/web` via workspace protocol, verified clean build-time resolution with "Include source files outside Root Directory in the Build Step" enabled.
2. **Automated Client Secret Leak Gate:**
   - Upgraded `scripts/verify-client-secrets.ts` and integrated it directly into `packages/web`'s `pnpm run build`.
   - Sanitized `packages/web/src/SetupWizard.tsx` to eliminate server-only secret string literals (`RESEND_API_KEY`, `UPSTASH_REDIS_REST_TOKEN`, etc.) from client bundles.
   - Any secret token or forbidden variable name detected in `dist/` halts the build immediately with exit code 1.
3. **Cloudflare Pages Zero-Drift Compatibility:**
   - Added `packages/web/public/_redirects` (`/* /index.html 200`) so deep routing works identically across hosts without code changes.
   - Authored complete deployment guides in `docs/setup/vercel.md` and `docs/setup/cloudflare-pages.md`.
4. **Supabase & Upstash Infrastructure Integrations:**
   - Integrated Supabase SDKs (`@supabase/supabase-js`, `@supabase/ssr`), initial schema, RLS policies, and client helper in `packages/web/src/lib/supabase.ts`.
   - Integrated Upstash SDKs (`@upstash/redis`, `@upstash/ratelimit`, `@upstash/qstash`, `@upstash/workflow`, `@upstash/vector`), typed wrapper in `@kuracode/config/upstash`, and unit tests.
   - Connected remote MCP endpoints for Supabase and Upstash.

## Verification Evidence
- Vercel local build simulation: `cd packages/web; pnpm run build` -> Exit 0 (all 34 modules transformed, 0 secret leaks).
- Unit test suite: 128 tests passing across `config`, `adapters`, `api`, and `extension`.
- Type checking: 5 packages typechecked with 0 errors.

## Next Steps
1. Owner performs one-click deployment in Vercel or Cloudflare Pages following `docs/agent/NEEDS_HUMAN.md` Step 2.
2. Connect production store API credentials in GitHub Environments (`chrome-web-store`, `edge-addons`, `firefox-amo`).
