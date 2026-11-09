# Handoff (2026-11-09T07:52:00Z — GOLIVE-001 / HOTFIX-AUTH-001)

## 1. Hotfix Release Status
- **Product**: **KuraCode** (version **v0.3.1**)
- **Target Release**: Hotfix patch resolving mock identity exposure and unwired extension sign-in.
- **Incident Contained**: `INCIDENT-AUTH-001` closed. Database assessment confirmed 0 backend records created under mock accounts. All mock toast stubs and default mock team members purged.
- **Universal Sign-In (RFC 8628 Device-Code Flow)**: Fully implemented and tested with PKCE S256 across Chrome, Edge, Firefox, and unpacked builds without adding any manifest permissions.
- **Fail-Closed Auth UI**: Defaults to signed-out / local-only mode with honest server entitlement plan badges and usage meters.
- **Artifacts Generated & Verified (v0.3.1)**:
  - `release/kuracode-chrome-0.3.1.zip`
  - `release/kuracode-edge-0.3.1.zip`
  - `release/kuracode-firefox-0.3.1.zip`
  - `release/kuracode-source-0.3.1.zip`
  - `release/kuracode-sbom-0.3.1.json`
  - `release/SHA256SUMS.txt`

## 2. Verification Summary
- **Tests Passing**:
  - `packages/extension/test/auth-fail-closed.test.ts` (3/3 passed)
  - `packages/api/test/api.test.ts` (9/9 passed, including full device-code grant and single-use token exchange)
  - `packages/extension/test/version-consistency.test.ts` (8/8 passed)
  - `scripts/verify-shipped-clean.ts` (100% clean: 0 mock emails, 0 localhost dev URLs, 0 leaked secrets)
  - `scripts/verify-release-contents.ts` (All 4 release archives audited against strict allow-list: 0 leaks)
  - Full test suite: 167 unit tests across 5 packages, Playwright E2E suite, web-ext lint 0 errors.

## 3. Owner Actions
- Check `docs/agent/GOLIVE.md` for exact console steps:
  1. Publish Google OAuth consent screen (Audience -> In production).
  2. Paste OAuth Client ID & Secret into Supabase Auth Providers.
  3. Upload `release/kuracode-*-0.3.1.zip` to Chrome Web Store, Edge Add-ons, and Mozilla AMO (source zip in source field).
