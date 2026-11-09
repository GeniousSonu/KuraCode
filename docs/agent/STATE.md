# KuraCode State (updated: 2026-11-09T07:18:00Z — SYNC-OFFICE-001)

## Snapshot
- Product: **KuraCode** (version **v0.3.0**) | All packages, manifests, web app & docs synchronized.
- Active Machine: Ubuntu Office PC (`dayshift`). Synced 24 weekend commits from Home PC (`08d700f`..`ee74144`).
- Working Tree Status: Clean. Branch: `main` (tracked to `origin/main`).
- Verified Artifacts (v0.3.0):
  - `release/kuracode-chrome-0.3.0.zip`
  - `release/kuracode-edge-0.3.0.zip`
  - `release/kuracode-firefox-0.3.0.zip`
  - `release/kuracode-source-0.3.0.zip`
  - `release/kuracode-sbom-0.3.0.json`
- Last Green Gate: `pnpm verify` PASSED cleanly (lint, typecheck 5 pkgs, unit 164/164, Playwright 32/32, web-ext 0 errors, Chrome/Edge/Firefox/Web builds, zero client bundle secret leaks).
- Node: **v22.23.2** (LTS) | pnpm: **12.16.1** | Playwright Chromium & Firefox ready.

## Weekend Commits Summary (10 Lines)
1. `ee74144..2154367`: Formatted store policy audit and infrastructure architecture documents.
2. `b885cd4`: Refreshed website and hub notes for v0.3.0 release packages.
3. `24fe24c`: Implemented unified snippet model (MODEL-001), content hash deduplication, Unsorted view, and soft-delete trash retention.
4. `d7605cd..1cbe24e`: Configured Microsoft Edge Add-ons identity, Partner Center publishing API, and manifest.edge.json.
5. `8f87c59..633657b`: Consolidated web app and download hub onto app.genioussonu.me with host split.
6. `5e9635c`: Fixed Google OAuth branding, redesigned download surface, and purged internal links.
7. `f0b9fa4..978063a`: Integrated GitHub OAuth client credentials and redirect handling.
8. `f96d2e2`: Activated Upstash Redis rate limiting, token bucket controls, and JWT config.
9. `113b370..5d4dc87`: Integrated ALTCHA proof-of-work captcha, Sentry profiling, and UptimeRobot heartbeat.
10. `8f2a3a4..bc2d403`: Deployed packages/web to Vercel production with security headers and Supabase RLS.

## What is in Progress & Next
- In Progress: **HOTFIX-AUTH-001** (Compile-time removal of mock/dev auth from production builds, fail-closed auth UI, real Google & GitHub sign-in on Edge/Chrome/Firefox, build-time guards and artifact scans).
- Next: Build-time verification against exact shipped zips, hotfix release packaging, and store publication checklist.
