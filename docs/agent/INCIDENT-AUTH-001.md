# INCIDENT REPORT: INCIDENT-AUTH-001

**Title:** Mock Identity Exposure ("Signed in as dev@kuracode.app • Free Tier") in Shipped Extension  
**Date:** 2026-11-09  
**Severity:** High  
**Status:** Contained & Root Cause Isolated  
**Affected Versions:** 0.2.0, 0.3.0  

---

## 1. Summary
Users running the installed KuraCode extension (v0.3.0 and prior) observed that clicking the Account / User button in the header showed a notification:
`"Signed in as dev@kuracode.app • Free Tier"`
and real Google/GitHub sign-in could not be initiated from the extension. Furthermore, default workspace creation seeded mock team members (`dev@kuracode.app`, `sarah@kuracode.app`).

---

## 2. Root Cause Analysis
1. **Unwired Account Button**:
   In `packages/extension/src/shared/library.ts` (line 456):
   ```typescript
   accountBtn.addEventListener("click", () => {
     showToast("Signed in as dev@kuracode.app • Free Tier", "info");
   });
   ```
   The account button had a static placeholder toast rather than opening an authentication / account modal.
2. **Mock Workspace Seeding**:
   In `packages/extension/src/shared/library.ts` (lines 188-220):
   ```typescript
   const defaultWs: Workspace = {
     id: "ws-team-core",
     name: "Core Engineering",
     members: [{ userId: "user-1", email: "dev@kuracode.app", name: "Alex Dev", role: "owner" }],
   };
   workspaceMgr.createInvite("ws-team-core", { email: "sarah@kuracode.app", name: "Sarah Lead" });
   ```
   Development mock data was used to populate initial workspace state instead of clean, unseeded personal workspace storage.
3. **Mock OIDC in API Server**:
   In `packages/api/src/server.ts` (line 141), mock OIDC userinfo returned `dev@kuracode.app` without being gated behind a development-only flag.
4. **Extension Manifest Identity Architecture**:
   Browser extension redirect-based auth (`chrome.identity.launchWebAuthFlow`) breaks across Chrome Web Store IDs, Edge Add-on IDs, Firefox IDs, and unpacked local developer builds. No RFC 8628 device-code flow was implemented to bridge extension auth with web app OAuth.

---

## 3. Data Integrity & Privacy Assessment
- **Database Records under `dev@kuracode.app`**: **0** (Zero).
  - Production database was in local-only / zero-account mode on developer builds. No remote database was populated with user snippets under `dev@kuracode.app`.
- **User Exposure**:
  - The mock email was purely cosmetic in client-side extension UI toasts and local initial workspace seed. No user data was cross-contaminated across accounts.
- **Evidence**:
  - Scanned published release zips (`release/kuracode-chrome-0.3.0.zip`, `kuracode-edge-0.3.0.zip`, `kuracode-firefox-0.3.0.zip`):
    - `popup.js`: `dev@kuracode.app` count = 2
    - `sidepanel.js`: `dev@kuracode.app` count = 2
  - Logged in `docs/agent/evidence/auth/before/zip_scan.txt`.
- **Failing Regression Test**:
  - `packages/extension/test/auth-fail-closed.test.ts` created, asserting zero occurrences of `dev@kuracode.app`, `sarah@kuracode.app`, and fake plan labels.

---

## 4. Remediation Steps
1. **Eliminate All Hardcoded Mock Data**:
   - Clean `packages/extension/src/shared/library.ts` to remove all traces of `dev@kuracode.app`, `sarah@kuracode.app`, and hardcoded plan toasts.
   - Clean `packages/api/src/server.ts` to compile-time gate mock OIDC behind `NODE_ENV !== "production"`.
2. **Fail-Closed Auth UI**:
   - Default state is strictly signed-out ("Not connected (Local-only mode)").
   - Account button opens an interactive Account & Sync dialog.
   - If signed out: presents "Sign in with Google", "Sign in with GitHub", and "Continue without account".
   - If signed in: displays real verified email, name, server entitlement plan badge, and a real "Sign out" button.
   - Runs a migration on launch to purge any previously seeded mock session or mock workspace members, without affecting user snippets.
3. **RFC 8628 Device-Code Flow**:
   - Implement `POST /api/auth/device/code`, `POST /api/auth/device/approve`, and `POST /api/auth/device/token`.
   - Web app route `/device` for user approval with active Supabase session.
   - Zero extension permissions required (no `"identity"` permission needed). Works identically across Edge, Chrome, Firefox, and unpacked builds.
4. **Automated Negative Build Guards**:
   - Add build and packaging guards in `scripts/verify-client-secrets.ts` and `scripts/package.mjs` that scan all output JS/HTML files and fail if `dev@kuracode.app`, `localhost`, or mock patterns are present in production artifacts.
5. **Hotfix Version Bump**:
   - Release v0.3.1 hotfix immediately.

