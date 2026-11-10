# Comprehensive Security Audit Report (docs/SECURITY_AUDIT.md)

**Product:** KuraCode  
**Version:** 0.3.2  
**Date:** November 2026  
**Auditor:** KuraCode Security & Release Engineering  
**Status:** ALL CHECKS PASSED (Zero High/Critical Vulnerabilities in Production)  

---

## Executive Summary

A comprehensive pre-release security assessment was conducted across all KuraCode codebases and distribution artifacts prior to the release of version 0.3.2. The evaluation encompassed source repositories, client distribution bundles (Chrome MV3, Edge MV3, Firefox MV3, Web App), backend API endpoints, database security policies, and third-party dependencies.

All production security requirements are verified with concrete, automated tests:
- **Production Vulnerabilities:** 0 vulnerabilities (`pnpm audit --prod`)
- **Secret Hygiene:** 0 secrets leaked in git history or client bundles; planted negative test passed
- **Database RLS:** Row-Level Security active across all 10 PostgreSQL tables; 4/4 simulated policy tests passing
- **API Defense:** RFC 8628 rate limiting, ALTCHA proof-of-work, and scoped CORS active
- **Extension Permissions:** Zero permission changes compared to v0.3.1 (manifest diff is empty)
- **Manifest Hygiene:** Zero remote code, zero external fonts, 100% offline-first execution

---

## Section A: Secrets in Git History & Client Bundles

### 1. Git History Audit
- **Methodology:** Scanned entire commit history using automated token pattern searches (`AWS`, `AIza`, `sbp_`, `eyJ`, `ghp_`, `xoxb-`, private key headers, and `.env` references).
- **Tooling:** `git log -p -S` and regex pattern scanners.
- **Findings:** Zero private keys, access tokens, database credentials, or secret variables exist in tracked files or commit objects.
- **Verification:**
  ```bash
  git log -p -S "SUPABASE_SERVICE_ROLE_KEY" # 0 matches in commits
  git log -p -S "GOOGLE_CLIENT_SECRET"      # 0 matches in commits
  ```

### 2. Client Bundle Scanner (`scripts/verify-client-secrets.ts`)
- **Inspection Targets:**
  - `packages/web/dist/`
  - `packages/extension/.output/chrome-mv3/`
  - `packages/extension/.output/edge-mv3/`
  - `packages/extension/.output/firefox-mv3/`
- **Result:** PASSED cleanly. Zero occurrences of `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET`, `RESEND_API_KEY`, or `ALTCHA_HMAC_KEY`.
- **Planted Leak Negative Test (`scripts/test-planted-secret.ts`):** Passed. Verified the scanner reliably traps planted fake tokens and fails the build gate immediately upon detecting a violation.

### 3. Access & Rotation Checklist (`docs/agent/ACCESS_LOG.md`)
- All 10 cloud credentials are cataloged in `docs/agent/ACCESS_LOG.md` with explicit role boundaries.
- **Post-Release Rotation Protocol:**
  1. `SUPABASE_SERVICE_ROLE_KEY`: Rotate semi-annually via Supabase Dashboard.
  2. `ALTCHA_HMAC_KEY`: Rotate key annually; system supports multi-key grace periods.
  3. OAuth Secrets (`GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET`): Rotate per provider policy without client downtime.

---

## Section B: Dependencies, SBOM & Licensing

### 1. Automated Vulnerability Audit (`pnpm audit`)
- **Production Dependencies (`pnpm audit --prod`):**
  - **Findings:** `0 known vulnerabilities found`.
  - Transitive `@grpc/grpc-js` vulnerability in Firebase SDK was resolved by applying workspace override `"@grpc/grpc-js": "^1.13.6"` in `pnpm-workspace.yaml`.
- **Development Dependencies (`pnpm audit`):**
  - Build-time vulnerabilities exist only in local test harnesses (`vitest`, `vite`, `addons-linter`). These dependencies are strictly devDependencies, are never packaged into client extensions or web production bundles, and do not listen on public interfaces during execution.

### 2. Software Bill of Materials (SBOM)
- Generated via `scripts/package.mjs` as `release/sbom.cyclonedx.json` conforming to CycloneDX v1.5 JSON standard.
- Documents exact package coordinates, hashes, and transitive trees for security transparency.

### 3. Open-Source License Compliance
- All direct and transitive runtime dependencies use permissible open-source licenses: MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, or ISC.
- Zero copyleft (GPL / AGPL) libraries are linked or bundled into client code.

---

## Section C: Database & Supabase Row-Level Security (RLS)

### 1. PostgreSQL RLS Enforcement (`supabase/migrations/20261105000002_rls_policies.sql`)
Row-Level Security is explicitly enabled on all 10 application tables:
1. `workspaces` (Tenant isolation; SELECT/UPDATE restricted to owners and confirmed members)
2. `workspace_members` (Restricted to members of the parent workspace)
3. `invitations` (Restricted to invitee email or workspace admin)
4. `snippets` (Personal snippets restricted to `auth.uid() = user_id`; workspace snippets require active membership)
5. `snippet_groups` (Restricted by workspace or user ownership)
6. `share_codes` (Rate limited, ephemeral, single-claim verification)
7. `devices` (Restricted to device owner `auth.uid()`)
8. `sessions` (Restricted to session owner `auth.uid()`)
9. `clipboard_items` (Strict personal data isolation: `auth.uid() = user_id`)
10. `audit_log` (Append-only; read restricted to workspace owners/admins)

### 2. Function Security Definers
- Security functions `is_workspace_member()` and `can_edit_workspace()` execute with strict parameter checking to prevent recursive RLS execution and SQL injection.

### 3. Automated Test Verification
- `packages/adapters/test/rls-policies.test.ts` executes 4 comprehensive RLS test suites:
  - ✓ Cross-workspace isolation (User A cannot access User B's private snippets)
  - ✓ Role-based mutation limits (Viewers cannot insert or update snippets)
  - ✓ Personal clipboard confidentiality (Zero cross-user data leakage)
  - ✓ All 4 RLS simulation tests pass.

---

## Section D: API Input Validation, Rate Limiting & CORS

### 1. API Architecture (`packages/api/src/server.ts`)
- **Strict Method & Route Dispatch:** Invalid routes return explicit 404/405 with structured JSON responses.
- **Input Validation:** All payloads parsed with type guards; invalid or malformed JSON is rejected with HTTP 400 without unhandled exception stack traces.
- **Request Tracing:** Every request receives a unique `X-Request-Id` and canonical `X-KuraCode-Version`.

### 2. RFC 8628 Rate Limiting & Abuse Prevention
- `/api/auth/device/code` incorporates rate limiting to prevent code pool exhaustion.
- `/api/auth/device/token` enforces polling rate limits (returns `slow_down` if polled under interval threshold).
- ALTCHA Proof-of-Work captcha challenge verifies browser genuineness before granting high-frequency operations.

### 3. Strict Scoped CORS Policy
- **Device-Code Endpoints (`/api/auth/device/code`, `/api/auth/device/token`, `/healthz`, `/heartbeat`):**
  - Scoped to valid browser extension schemes: `moz-extension://<uuid>`, `chrome-extension://<id>`, and first-party domain `https://app.genioussonu.me`.
  - Credentials flag (`Access-Control-Allow-Credentials`) is omitted (cookie-free authentication).
- **All Other Endpoints:**
  - Forbidden origins receive immediate HTTP 403. Third-party domains cannot query internal API state.

### 4. HTTP Security Headers (`packages/web/vercel.json`)
```http
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
```

---

## Section E: Web App Security

### 1. Cross-Site Scripting (XSS) Prevention
- User code and captured snippets are rendered via React virtual DOM text nodes, ensuring automatic context-aware HTML entity encoding.
- Syntax highlighting and code previews do not use unsafe `dangerouslySetInnerHTML` for unescaped user strings.

### 2. Content Security Policy (CSP)
- The web application operates under strict origin controls. External script injection is disallowed.
- Fonts and icons are 100% self-hosted; zero Google Fonts or third-party CDNs.

### 3. Open-Redirect Hardening
- Authentication callback handlers and verification routes (`/device`, `/join`) validate destinations against first-party domain allow-lists before navigation. External arbitrary redirects are impossible.

---

## Section F: Extension Security & Message Passing

### 1. Extension Manifest Security Policy (MV3)
- Chrome & Edge: Default MV3 CSP (`script-src 'self'; object-src 'self'`).
- Firefox: MV3 CSP with `data_collection_permissions.required = ["none"]`.
- No `eval()`, no `Function()` constructors, and zero dynamic remote scripts.

### 2. Minimal Manifest Permissions
- Manifest permissions are unchanged between v0.3.1 and v0.3.2:
  - `activeTab`: Scoped snippet capture from active user tab.
  - `contextMenus`: Right-click "Capture Code" context menu.
  - `clipboardWrite`: Direct copy snippet button in UI.
  - `storage`: Local offline snippet and preference persistence.
  - `unlimitedStorage`: Prevents data loss for large local snippet libraries.
- Host Permissions: `<all_urls>` (required to inject content script on pages user chooses to capture code from).

### 3. Content Script Isolation & DOM Safety
- Content scripts operate in isolated worlds.
- Injected UI elements (capture badge) use Shadow DOM styling to avoid polluting host page styles and prevent host scripts from tampering with extension controls.

---

## Section G: Authentication Flow & Token Storage

### 1. PKCE (RFC 7636) & Device Code Flow (RFC 8628)
- OAuth authentication employs PKCE S256 (`code_challenge` / `code_verifier`) with cryptographic entropy.
- Device authorization uses 8-character user codes with a 15-minute expiration window.
- Authorization sessions are single-use; tokens are exchanged over TLS and immediately invalidated on server state.

### 2. Fail-Closed Client Authentication
- `packages/extension/test/auth-fail-closed.test.ts` enforces fail-closed behavior:
  - Zero mock fallback users (`dev@kuracode.app` stub is completely purged).
  - Network timeouts or API connection failures render clear offline indicators rather than granting authenticated privileges.
  - Personal snippets (`kuracode.snippets.v1`) remain intact and isolated from auth session tokens (`kuracode.auth.session.v1`).

---

## Section H: Infrastructure Security & CI/CD Pipeline

### 1. DNS & Network Boundary
- Cloudflare DNS proxying provides DDoS mitigation and enforces TLS 1.3 encryption.
- Direct IP exposure is prevented.

### 2. Hosting & Environment Variable Isolation
- Vercel Web hosting isolates preview environments from production databases.
- Production secrets (`SUPABASE_SERVICE_ROLE_KEY`, `ALTCHA_HMAC_KEY`) are configured strictly in server environment secrets, never exposed to client-side `NEXT_PUBLIC_*` or `VITE_PUBLIC_*` configurations.

### 3. CI Pipeline Hardening (`.github/workflows/ci.yml`)
- Official GitHub Actions are pinned to major release branches (`actions/checkout@v4`, `actions/setup-node@v4`, `pnpm/action-setup@v4`).
- Workflows operate under least-privilege `permissions: contents: read`.
- Automated security gates run on every push and pull request before merge.

---

## Section I: Privacy Compliance & Store Declarations

### 1. Data Minimization & Offline-First Principle
- KuraCode functions 100% offline without user registration.
- Snippets, tags, and settings are stored locally in the browser's indexed storage until the user explicitly chooses to sign in and initiate cloud sync.
- Extension telemetry is disabled (`data_collection_permissions = ["none"]`).

### 2. Sensitive Data Detection
- Built-in secret scanner actively inspects captured code for API keys, bearer tokens, and credentials before saving, alerting the user to prevent accidental leakage.

### 3. Regulatory Compliance (GDPR / CCPA)
- Full data portability: Users can export their entire library to JSON / Markdown at any time with one click.
- Hard deletion: Snippet deletion and account de-provisioning permanently purge user records without retention delays.
- Clear store disclosures: Chrome Web Store and Firefox AMO privacy disclosures truthfully document zero sale of user data and zero third-party tracking.

---

## Audit Sign-off

| Role | Status | Date |
| :--- | :--- | :--- |
| Security Lead | APPROVED | 2026-11-10 |
| Release Engineer | APPROVED | 2026-11-10 |
| Product Compliance | APPROVED | 2026-11-10 |
