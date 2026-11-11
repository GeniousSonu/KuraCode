# KuraCode Claims Register & Truth Table (docs/agent/TRUTH_TABLE.md)

**Task:** SITE-TRUTH-001  
**Version:** 0.3.4  
**Date:** November 11, 2026  
**Auditor:** Automated Engine & Code Verification Suite  

Every claim presented on `app.genioussonu.me`, extension store listings, and documentation must map directly to working code. Unverified or aspirational claims are prohibited.

---

## 1. Truth Matrix: Public Claims vs. Verified Implementation

| Claim ID | Public UI / Marketing Claim | Verified Code Location | Verification Test / Evidence | Status |
| :--- | :--- | :--- | :--- | :--- |
| **CLM-001** | "Offline-first snippet manager" | `packages/web/src/App.tsx` (lines 191-205), `packages/extension/src/shared/library.ts` | Functions with no network connection; state persisted to `localStorage` / `chrome.storage.local`. | **VERIFIED** |
| **CLM-002** | "Cleans gutters, line numbers, and $ prompts" | `packages/adapters/src/cleaner.ts`, `packages/extension/src/content/cleaner.ts` | Tested in `packages/adapters/test/adapters.test.ts` and `packages/extension/test/new-modules.test.ts`. | **VERIFIED** |
| **CLM-003** | "Zero background clipboard snooping" | `packages/extension/src/manifest.ts`, `packages/extension/src/background.ts` | Zero `clipboardRead` background listeners; audit in `docs/STORE_POLICY_AUDIT.md`. | **VERIFIED** |
| **CLM-004** | "Personal Space cannot be deleted" | `packages/web/src/App.tsx` (`if (isPersonal) return;`), `packages/extension/src/shared/workspaces.ts` | Tested in `packages/extension/test/workspace-isolation.test.ts`. | **VERIFIED** |
| **CLM-005** | "Export workspace as Markdown" | `packages/web/src/App.tsx` (`handleExportWorkspaceMarkdown`), `packages/extension/src/shared/library.ts` | Generates formatted `.md` file containing all workspace snippets and metadata. | **VERIFIED** |
| **CLM-006** | "RFC 8628 Device Authorization Flow" | `packages/api/src/routes/device.ts`, `packages/web/src/DeviceApprove.tsx` | Tested in `packages/api/test/api.test.ts` (`Complete flow Request -> Web Approve -> Token Exchange`). | **VERIFIED** |
| **CLM-007** | "Dual-host resilient extension client" | `packages/extension/src/shared/auth.ts` (`requestWithDualHostFallback`) | Probes `api.genioussonu.me` first, gracefully falls back to `app.genioussonu.me`. | **VERIFIED** |
| **CLM-008** | "Strict Row-Level Security for Cloud Sync" | `supabase/migrations/20261109000000_core_schema.sql` | Evaluated in `packages/adapters/test/rls-policies.test.ts`. | **VERIFIED** |
| **CLM-009** | "Dynamic server health with no-cache headers" | `packages/api/src/server.ts` (`/healthz`), `packages/web/api/healthz.ts` | Monotonic timestamp progression and zero ETag tested in `packages/api/test/api.test.ts`. | **VERIFIED** |
| **CLM-010** | "Quick Save with ⌘+Enter shortcut" | `packages/web/src/App.tsx` (`handleQuickSaveKeyDown`) | Pressing `⌘+Enter` or `Ctrl+Enter` creates snippet instantly with selected language tag. | **VERIFIED** |
| **CLM-011** | "Global ⌘K search focus" | `packages/web/src/App.tsx` (lines 172-182) | Global keydown listener focuses search input and highlights existing text. | **VERIFIED** |
| **CLM-012** | "Zero third-party tracking scripts" | `packages/web/index.html`, `packages/extension/src/manifest.ts` | Audited in `scripts/verify-client-secrets.ts` and `scripts/verify-shipped-clean.ts`. | **VERIFIED** |

---

## 2. Invariant Rules
1. Never claim a feature is "Available" if it is only a placeholder or mock.
2. Store listings for Google Chrome, Mozilla Firefox, and Microsoft Edge must state "Under Store Review" until the respective store link is live.
3. Manual tester ZIP packages must have verifiable SHA-256 checksums matching the build artifacts in `release/`.

