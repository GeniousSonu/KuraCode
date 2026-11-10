# KuraCode State (updated: 2026-11-10T10:20:00Z — FIX-DEVICECODE-001)

## Snapshot
- Product: **KuraCode** (version **v0.3.1**) | Firefox device_code_init & scoped CORS fix applied.
- Active Machine: Ubuntu Office PC (`dayshift`). Clean tree.
- Working Tree Status: Ready for release ship. Branch: `main`.
- Verified Artifacts (v0.3.1):
  - `release/kuracode-chrome-0.3.1.zip`
  - `release/kuracode-edge-0.3.1.zip`
  - `release/kuracode-firefox-0.3.1.zip`
  - `release/kuracode-source-0.3.1.zip`
  - `release/kuracode-sbom-0.3.1.json`
- Last Green Gate: `pnpm verify` PASSED cleanly (lint, typecheck 5 pkgs, unit 176/176, Playwright 34/34, web-ext 0 errors, Chrome/Edge/Firefox/Web builds, bundle production URL scan, zero mock strings in shipped archives).
- Node: **v22.23.2** (LTS) | pnpm: **12.16.1** | Playwright Chromium & Firefox ready.

## Hotfix Summary (FIX-DEVICECODE-001)
1. **Device Code Routing**: Root cause of Firefox `device_code_init` failure identified. `apiBaseUrl` was mistakenly targeting static Vite SPA at `app.genioussonu.me` where Vercel returned 204 without CORS headers (causing Firefox Gecko preflight abort) and 405 Method Not Allowed in Chromium.
2. **Backend Host Restoration**: Corrected `apiBaseUrl` default in `packages/config/src/urls.ts` to `https://api.genioussonu.me` with strongly typed `deviceCodeUrl`, `deviceTokenUrl`, `deviceApproveUrl`, and `deviceSessionUrl`.
3. **Scoped CORS Protection**: Applied `isAllowedDeviceAuthOrigin` to unauthenticated device endpoints (`/api/auth/device/code`, `/api/auth/device/token`, `/healthz`) permitting `moz-extension://` and `chrome-extension://` origins with short max-age (300s), `Vary: Origin`, and zero credential sharing. Restricted all other endpoints strictly to first-party origins via `isAllowedFirstPartyOrigin`.
4. **Enriched Error UX & In-App Testing**: Extended `AuthDiagnostics` with `statusClass` ("preflight failed" vs "no response" vs "blocked") and HTTP status. Added a functional "Test Connection" button on the extension settings page (`options.html` / `main.ts`).
5. **DNS & Custom Domain Documentation**: Updated `docs/OWNER_CHECKLIST.md` with instructions for attaching `api.genioussonu.me` to Vercel/Railway and setting Cloudflare CNAME `api` to DNS-only.

## Next Steps
- Rebuild release packages and run full `scripts/verify.sh`.
- Run `pnpm ship` to stage, verify, commit, and push `main`.
- Owner actions: Add Cloudflare CNAME `api` to DNS-only and add `api.genioussonu.me` domain in Vercel per `docs/OWNER_CHECKLIST.md`.
