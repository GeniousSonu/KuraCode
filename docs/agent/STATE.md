# KuraCode State (updated: 2026-11-10T14:30:00Z — RELEASE-SEC-001)

## Snapshot
- Product: **KuraCode** (version **v0.3.2**) | Security audit complete, 0 prod vulns, clean release packages.
- Active Machine: Ubuntu Office PC (`dayshift`). Clean tree.
- Working Tree Status: Ready for release ship. Branch: `main`.
- Verified Artifacts (v0.3.2):
  - `release/kuracode-chrome-0.3.2.zip`
  - `release/kuracode-edge-0.3.2.zip`
  - `release/kuracode-firefox-0.3.2.zip`
  - `release/kuracode-source-0.3.2.zip`
  - `release/SHA256SUMS.txt`
  - `release/sbom.cyclonedx.json`
- Last Green Gate: Full verification gate PASSED (lint, typecheck 5 pkgs, unit 176/176, Playwright 34/34, web-ext 0 errors, secret scans clean, 0 prod audit vulns).
- Node: **v22.23.2** (LTS) | pnpm: **12.16.1** | Playwright Chromium & Firefox ready.

## Release & Security Audit Summary (RELEASE-SEC-001)
1. **Security Audit (`docs/SECURITY_AUDIT.md`)**: Full 9-point audit across Secrets, Dependencies, Database RLS, API security, Web App XSS/CSP, Extension MV3, Auth PKCE/Tokens, Infrastructure, and Privacy compliance.
2. **Dependency Vulnerability Remediation**: Remediated transitive `@grpc/grpc-js` vulnerability in Firebase client by pinning safe `@grpc/grpc-js` (`^1.13.6`) via workspace override in `pnpm-workspace.yaml`. Zero production vulnerabilities in `pnpm audit --prod`.
3. **Database RLS Audit**: Verified 10/10 PostgreSQL tables have Row-Level Security enabled. Automated test suite `packages/adapters/test/rls-policies.test.ts` passes (4/4).
4. **Secrets & Planted Negative Tests**: Git history clean (0 secrets); client bundles clean (0 leaks); planted fake secret scanner test passes.
5. **Multi-Browser Release Packages**: Built and cryptographically verified packages for Chrome MV3, Edge MV3, Firefox MV3, and clean source code zip with reproduction instructions. Source zip diff against built Firefox package verified.

## Next Steps
- Ship release via `scripts/ship.sh`.
- Submit to Chrome Web Store, Microsoft Edge Add-ons, and Mozilla Add-ons (AMO) using `docs/agent/STORE_SUBMISSIONS_0.3.2.md`.
