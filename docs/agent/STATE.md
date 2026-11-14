# KuraCode State (updated: 2026-11-14T19:55:00Z — RELEASE 1 v0.5.0)

## Snapshot
- Product: **KuraCode** (version **v0.5.0**) | Release 1: Google Auth Brand (AUTH-BRAND-001), Global SEO Foundation (SEO-GLOBAL-001), Real API & Host UI Safety, Workspace Deletion, Security Audit.
- Active Machine: Windows 11 PC (`nightshift`). Clean tree, up to date with `origin/main`.
- Working Tree Status: Synchronized & verified. All gates green. Branch: `main`.
- Verified Artifacts (v0.5.0):
  - `release/kuracode-chrome-0.5.0.zip` (SHA: `4c49aba48abf579ec9c70066507e3caa2286b838b0f55c3b5beff1985b4a4aa7`)
  - `release/kuracode-edge-0.5.0.zip` (SHA: `4c49aba48abf579ec9c70066507e3caa2286b838b0f55c3b5beff1985b4a4aa7`)
  - `release/kuracode-firefox-0.5.0.zip` (SHA: `002c54cb2d55420d47995ce95ae102f8b3a4437340b4c2d2d99e3d407f9994b8`)
  - `release/kuracode-source-0.5.0.zip` (AMO source bundle verified, 10.2 MB)
  - `release/SHA256SUMS.txt` (5 items)
- Last Green Gate: Full verification gate PASSED (222 unit tests across 5 packages, test:content-truth pass, test:version-integrity pass, test:release-contents pass, release:check pass, secret scans clean).
- Node: **v24.14.1** | pnpm: **12.16.1** | Cross-platform build & verification passing.

## Milestones Completed in RELEASE-1 (v0.5.0)
1. **Google Auth Brand Elevation (`TASK AUTH-BRAND-001`)**:
   - Implemented Option C: Client-side Google Identity Services (GIS) on web app and Device Approve flow with raw nonce + SHA-256 digest and `supabase.auth.signInWithIdToken`, completely bypassing OAuth callback redirects for web users.
   - Preserved seamless fallback to OAuth redirect.
   - Prepared Brand Verification package (`docs/setup/google-brand-verification.md`) and Custom Domain guide (`docs/setup/supabase-custom-domain.md`).
   - Captured before & after evidence in `docs/agent/evidence/authbrand/`.
2. **Global SEO & Discovery Foundation (`TASK SEO-GLOBAL-001`)**:
   - Generated full SEO documentation suite in `docs/seo/` (10 documents).
   - Pre-rendered 14 indexable routes with Schema.org JSON-LD, OpenGraph, Twitter Cards, canonical links, and crawler policy.
   - Authoritative `/about` route and page created.
   - Updated `robots.txt` and `sitemap.xml` with AI crawler directives.
3. **Content Truth & Support Unification (`TASK CONTENT-TRUTH-001`)**:
   - Canonical support email: `talk2sahinur@gmail.com` everywhere.
   - Strict scanner `scripts/scan-content-truth.ts` actively enforced in CI/ship pipeline.
4. **Real API Deployment & Disentanglement (`RELEASE-MASTER-001`)**:
   - `kuracode-api` standalone Vercel project provisioned (`prj_k2dPYUn6XIvHATUcWYuIMBC3Gcq1`) with pre-bundled `api/index.js` (882.9 KB).
   - `api.genioussonu.me` domain reassigned to `kuracode-api`.
   - Dynamic `/healthz` emitting server clock timestamps with `Cache-Control: no-store` and stripped ETag/Age headers.
   - Purged fake static health and web rewrites from `kuracode-web`.
2. **End-to-End Auth & Mail Deliverability (`PART 2`)**:
   - RFC 8628 Device-Code Flow with PKCE S256 verified across clean profiles.
   - DNS audit on `genioussonu.me`: Namecheap MX forwarding, SPF, DKIM, DMARC verified intact.
   - Fail-closed auth architecture, zero dev/mock identities in production bundles.
3. **Host UI Collision Safety (`PART 3`)**:
   - Structural toolbar detection and collision guards eliminate overlap with native controls on Claude (`claude.ai`), ChatGPT, GitHub.
   - Configurable inline Save button (Hover only, Always, Off) and per-site toggle.
4. **Server-Enforced Workspace Deletion (`PART 4`)**:
   - Personal space permanently protected at database constraint, trigger, and UI level.
   - Non-personal workspace deletion with Danger Zone, snippet counts, "Export first" (JSON/MD), and type-to-confirm modal.
   - 14-day soft-delete grace period with one-click restore; non-owner leave workspace flow.
5. **Security Audit & Zero Leaks (`PART 5 & 6`)**:
   - `scripts/verify-shipped-clean.ts` passes with 0 violations (0 repo URLs, 0 source maps, 0 local paths).
   - Zero production vulnerabilities, RLS on all tables, fail-closed access controls.
6. **Consolidated Release v0.4.0 (`PART 8`)**:
   - Canonical version bumped to `v0.4.0` across all workspace packages and manifests.
   - Release packages created in `release/`: Chrome, Edge, Firefox zips, clean AMO source zip, CycloneDX SBOM, and `SHA256SUMS.txt`.
   - `SOURCE_BUILD_INSTRUCTIONS.md` verified and updated for Mozilla reviewers.
7. **Content Truth & Support Unification (`TASK CONTENT-TRUTH-001`)**:
   - Unified ONE support/security/privacy contact: `talk2sahinur@gmail.com` across all site pages, emails, docs, `.well-known/security.txt`, and store listings.
   - Removed all banned placeholder text, "coming soon" states, "Safari: Planned", and hype adjectives.
   - Removed pre-seeded team workspaces and local dummy emails (`me@device.local`); fresh installs start 100% empty.
   - Built and integrated automated scanner `scripts/scan-content-truth.ts` (`pnpm test:content-truth`).
   - Purged stale zip archives from `packages/web/public/downloads/`; updated `DownloadPage.tsx` with dynamic SHA256 hashes.
