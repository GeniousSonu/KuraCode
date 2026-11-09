# KuraCode State (updated: 2026-11-09T07:50:00Z — GOLIVE-001 / HOTFIX-AUTH-001)

## Snapshot
- Product: **KuraCode** (version **v0.3.1**) | Monorepo hotfix release synchronized.
- Active Machine: Ubuntu Office PC (`dayshift`). Synced with Home PC; clean tree.
- Working Tree Status: Ready for release ship. Branch: `main`.
- Verified Artifacts (v0.3.1):
  - `release/kuracode-chrome-0.3.1.zip`
  - `release/kuracode-edge-0.3.1.zip`
  - `release/kuracode-firefox-0.3.1.zip`
  - `release/kuracode-source-0.3.1.zip`
  - `release/kuracode-sbom-0.3.1.json`
- Last Green Gate: `pnpm verify` PASSED cleanly (lint, typecheck 5 pkgs, unit 167/167, Playwright 32/32, web-ext 0 errors, Chrome/Edge/Firefox/Web builds, zero client bundle secret leaks, zero mock strings in shipped archives).
- Node: **v22.23.2** (LTS) | pnpm: **12.16.1** | Playwright Chromium & Firefox ready.

## Hotfix Summary (HOTFIX-AUTH-001 & GOLIVE-001)
1. **Root Cause Contained**: Purged static placeholder toast `"Signed in as dev@kuracode.app • Free Tier"` and default mock workspace seeding.
2. **Fail-Closed Auth UI**: Signed-out default with "Not connected (Local-only mode)"; honest server entitlement plan badges and usage meters; one-click Sign out.
3. **Storage Migrations**: Automatic migration purging stale mock sessions or workspace members without altering local snippets.
4. **RFC 8628 Universal Sign-In**: Device-code grant with PKCE (S256) works across Chrome, Edge, Firefox, and unpacked builds without adding manifest permissions.
5. **Web Approval Route**: `/device` route with confirmation code verification and client identification.
6. **Negative Build Guards**: Added automated scanners in `scripts/verify-shipped-clean.ts` and `scripts/verify-release-contents.ts` failing if mock emails, markers, or localhost URLs are present.
7. **Clean 0.3.1 Artifacts**: Built reproducible release archives and verified AMO source zip rebuild diff is 0 bytes.

## Next Steps
- Run `pnpm ship` to stage, verify, commit, and push `main`.
- Owner actions: Publish Google OAuth consent screen to production; submit v0.3.1 zips to Chrome Web Store, Edge Add-ons, and Mozilla AMO.
