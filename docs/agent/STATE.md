# KuraCode State (updated: 2026-11-09T09:35:00Z — FIX-NETFAIL-001)

## Snapshot
- Product: **KuraCode** (version **v0.3.1**) | Network error & CORS hotfix applied.
- Active Machine: Ubuntu Office PC (`dayshift`). Synced with Home PC.
- Working Tree Status: Ready for release ship. Branch: `main`.
- Verified Artifacts (v0.3.1):
  - `release/kuracode-chrome-0.3.1.zip`
  - `release/kuracode-edge-0.3.1.zip`
  - `release/kuracode-firefox-0.3.1.zip`
  - `release/kuracode-source-0.3.1.zip`
  - `release/kuracode-sbom-0.3.1.json`
- Last Green Gate: `pnpm verify` PASSED cleanly (lint, typecheck 5 pkgs, unit 175/175, Playwright 32/32, web-ext 0 errors, Chrome/Edge/Firefox/Web builds, bundle production URL scan, zero mock strings in shipped archives).
- Node: **v22.23.2** (LTS) | pnpm: **12.16.1** | Playwright Chromium & Firefox ready.

## Hotfix Summary (FIX-NETFAIL-001)
1. **Network Error Resolution**: Diagnosed `"NetworkError when attempting to fetch resource."` on Google sign-in. Root cause was unconfigured DNS CNAME for `api.genioussonu.me` and strict origin rejection for Firefox `moz-extension://` in API server.
2. **Safe Fallback Routing**: Defaulted `apiBaseUrl` fallback to `https://app.genioussonu.me` where auth endpoints and device approval routes run.
3. **Multi-Browser CORS**: Standardized `isAllowedCorsOrigin` across Web, localhost, Chrome, Firefox UUIDs, and Edge extensions.
4. **Pre-flight Connectivity & Fail-Closed Error State**: Added `checkAuthConnectivity()` and redesigned Account & Sync error modal with non-technical guidance, retry action, and scrubbed diagnostics.
5. **DNS & Monitoring Guides**: Updated `docs/OWNER_CHECKLIST.md` with Cloudflare CNAME record setup and `docs/setup/08-uptimerobot.md` with Supabase Auth health check.

## Next Steps
- Rebuild release packages and run full `scripts/verify.sh`.
- Run `pnpm ship` to stage, verify, commit, and push `main`.
- Owner actions: Add Cloudflare CNAME `api` and `auth` to DNS-only per `docs/OWNER_CHECKLIST.md`.
