# KuraCode State (updated: 2026-11-14T15:20:00Z — FIX-API-REACH-001 UPDATE)

## Snapshot
- Product: **KuraCode** (version **v0.3.5**) | Standalone API Deployment & Domain Disentanglement.
- Active Machine: Windows 11 PC (`nightshift`). Clean tree, up to date with `origin/main`.
- Working Tree Status: Synchronized & verified. All gates green. Branch: `main`.
- Verified Artifacts (v0.3.5):
  - `release/kuracode-chrome-0.3.5.zip` (SHA verified)
  - `release/kuracode-edge-0.3.5.zip` (SHA verified)
  - `release/kuracode-firefox-0.3.5.zip` (SHA verified)
  - `release/kuracode-source-0.3.5.zip` (AMO source bundle verified)
  - `release/SHA256SUMS.txt` (5 items)
- Last Green Gate: Full verification gate PASSED (242 unit tests across 5 packages, 43/43 Playwright e2e, web-ext lint, client secret scans clean, target-correct manifests, zero fake health).
- Node: **v24.14.1** | pnpm: **12.16.1** | Cross-platform build & verification passing.

## Milestones Completed in FIX-API-REACH-001 UPDATE
1. **Domain Disentanglement & Edge CDN Cache Purge**:
   - Probed `api.genioussonu.me` from outside: discovered it was aliased to `kuracode-web` (serving cached 0.3.3 static health payload with `Age: 736` and SPA `index.html` fallback).
   - Removed alias and deleted custom domain `api.genioussonu.me` from Vercel project `kuracode-web` (`prj_Y2R2JCtWuXW716zyFMI04SXGCHkq`).
   - Outside curl verified: returned `HTTP/1.1 404 (DEPLOYMENT_NOT_FOUND)`, proving static edge cache is 100% eradicated.
2. **Web App Clean-up**:
   - Removed `/healthz`, `/readyz`, `/heartbeat`, and `/api/(.*)` rewrites and CORS headers from `packages/web/vercel.json`.
   - Deleted temporary `packages/web/api/` folder. `packages/web` is now purely a static Vite SPA.
3. **Standalone API Service (`kuracode-api`)**:
   - Created Vercel project `kuracode-api` (`prj_k2dPYUn6XIvHATUcWYuIMBC3Gcq1`).
   - Configured Root Directory `packages/api`, framework `Other`, Node `22.x`, build command `pnpm run build`.
   - Connected `kuracode-api` to Git repository `GeniousSonu/KuraCode`.
   - Synchronized all 15 production environment variables (Supabase, Upstash Redis, Altcha, Sentry, OAuth).
   - Assigned domain `api.genioussonu.me` to `kuracode-api`.
4. **Cloudflare & DNS Documentation**:
   - Documented required Vercel domain verification TXT record in `docs/OWNER_CHECKLIST.md`:
     - Name: `_vercel.genioussonu.me`
     - Value: `vc-domain-verify=api.genioussonu.me,18d307a9c6b48c054f7a` (replaces old `dda8550e5841464ba4a7`).
   - Namecheap MX records (`eforward1-5.registrar-servers.com`), SPF (`include:spf.efwd.registrar-servers.com`), DKIM (`resend._domainkey`), and DMARC (`_dmarc`) verified intact.
5. **Observability & Health Monitoring**:
   - Provisioned HTTP monitor on UptimeRobot: `api.genioussonu.me/healthz` (Monitor ID `804671016`, 300s interval).
   - Created Public Status Page: `https://stats.uptimerobot.com/6JOvAAAGlR` covering `app.genioussonu.me` and `api.genioussonu.me/healthz`.

## Next Steps
- Owner to update Cloudflare TXT record for `_vercel.genioussonu.me` to complete Vercel SSL issuance for `api.genioussonu.me`.
- Continue `DESKTOP-EXEC-001` packaging pipeline for desktop installer builds.
