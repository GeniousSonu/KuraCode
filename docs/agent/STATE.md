# KuraCode State (updated: 2026-11-14T20:30:00Z — RELEASE 2 v0.6.0)

## Snapshot
- Product: **KuraCode** (version **v0.6.0**) | Release 2: Modernization in Tiers (RELEASE-MODERN-001), Google Auth Brand (AUTH-BRAND-001), Global SEO Foundation (SEO-GLOBAL-001), Real API & Host UI Safety, Workspace Deletion.
- Active Machine: Windows 11 PC (`nightshift`). Clean tree, ready to ship to `origin/main`.
- Working Tree Status: Synchronized & verified. All gates green. Branch: `main`.
- Verified Artifacts (v0.6.0):
  - `release/kuracode-chrome-0.6.0.zip` (SHA: from SHA256SUMS.txt)
  - `release/kuracode-edge-0.6.0.zip` (SHA: from SHA256SUMS.txt)
  - `release/kuracode-firefox-0.6.0.zip` (SHA: from SHA256SUMS.txt)
  - `release/kuracode-source-0.6.0.zip` (AMO source bundle verified, ~10.3 MB)
  - `release/SHA256SUMS.txt` (5 items)
- Last Green Gate: Full verification gate PASSED (222 unit tests across 5 packages, 43/43 Playwright e2e tests green, web-ext lint 0 errors, test:content-truth pass, test:version-integrity pass, test:release-contents pass, release:check pass, secret scans clean).
- Node: **v24.14.1** | pnpm: **12.16.1** | Cross-platform build & verification passing.

## Milestones Completed in RELEASE-2 (v0.6.0)
1. **Platform Modernization in Tiers (`TASK RELEASE-MODERN-001`)**:
   - **Tier 1 (Dependencies):** Safe upgrades of `@upstash/qstash`, `@upstash/ratelimit`, `@upstash/vector`, `@upstash/workflow`, and `typescript-eslint`.
   - **Tier 2 (Web Platform):** Added `content-visibility: auto` and `contain-intrinsic-size` on `.card` and extension list rows (`.kura-row`). Added responsive `@container` queries on the snippet grid container.
   - **Tier 3 (Extension MV3 Best Practices):** Validated top-level listener registrations in service worker and unified extension action badge color to emerald green (`#00B96C`).
   - **Tier 4 (Backend Runtime Hygiene):** Universal `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` and `Pragma: no-cache` headers across all API server responses.
   - **Tier 5 (Dead Code & Polyfills):** Zero-polyfill codebase verified.
   - Captured full pre/post modernization metrics in `docs/agent/evidence/modern/`.

## Milestones Completed in RELEASE-1 (v0.5.0)
1. **Google Auth Brand Elevation (`TASK AUTH-BRAND-001`)**:
   - Implemented Option C: Client-side Google Identity Services (GIS) on web app and Device Approve flow with raw nonce + SHA-256 digest and `supabase.auth.signInWithIdToken`, completely bypassing OAuth callback redirects for web users.
   - Preserved seamless fallback to OAuth redirect.
   - Prepared Brand Verification package (`docs/setup/google-brand-verification.md`) and Custom Domain guide (`docs/setup/supabase-custom-domain.md`).
2. **Global SEO & Discovery Foundation (`TASK SEO-GLOBAL-001`)**:
   - Generated full SEO documentation suite in `docs/seo/` (10 documents).
   - Pre-rendered 14 indexable routes with Schema.org JSON-LD, OpenGraph, Twitter Cards, canonical links, and crawler policy.
   - Authoritative `/about` route and page created.
   - Updated `robots.txt` and `sitemap.xml` with AI crawler directives.
3. **Content Truth & Support Unification (`TASK CONTENT-TRUTH-001`)**:
   - Canonical support email: `talk2sahinur@gmail.com` everywhere.
   - Strict scanner `scripts/scan-content-truth.ts` actively enforced in CI/ship pipeline.
