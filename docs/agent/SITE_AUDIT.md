# Live Site Audit & Truth Verification (docs/agent/SITE_AUDIT.md)

**Task:** SITE-TRUTH-001  
**Target Domain:** `https://app.genioussonu.me`  
**Date:** November 11, 2026  
**Auditor:** KuraCode Release Engineering  

---

## 1. Audit Methodology & Scope
The audit inspected all routes, client-side navigation paths, static pre-rendered pages, and external hyperlinks on `https://app.genioussonu.me`.
Tools used: Node.js URL crawler, Playwright browser page inspection, and static codebase scan (`packages/web`).

---

## 2. Inventory of Issues Identified

| Location | Issue | Root Cause | Severity | Corrective Action |
| :--- | :--- | :--- | :--- | :--- |
| `packages/web/src/App.tsx:1628` | Link to `https://github.com/kuracode` in footer | Outdated placeholder link; violates zero-exposure privacy rule for public repository links. | **HIGH** | Replace with internal `/docs` route using SPA navigation and unified design system. |
| Deep links (`/privacy`, `/terms`, `/support`, `/changelog`, `/permissions`, `/security`, `/data`, `/demo`, `/welcome`, `/update`, `/review`) | Soft 404 / falling back to root dashboard | `packages/web/src/App.tsx` only handled `/download` and `/device`. Any other path fell through to the main workspace. | **HIGH** | Implement dedicated page views in `packages/web/src/` with unified design tokens, accessible layouts, and route handlers. |
| `scripts/prerender-download.ts:131` | String `Manual install for testers (v0.3.0)` hardcoded | Hardcoded version number left behind from v0.3.0 release. | **MEDIUM** | Updated to dynamic `v${version}` string. |
| Pre-rendered static HTML | Only `/download` had pre-rendered static HTML | `scripts/prerender-download.ts` only generated `download/index.html`. Direct visits to `/privacy` or `/terms` loaded client bundle before rendering text. | **MEDIUM** | Generalize pre-rendering script to output static HTML for all core informational pages. |
| Browser logos on `/download` | Mixed external SVGs | Risk of third-party network failure or CORS issues. | **LOW** | Use self-contained SVG icons or clean semantic text badge rows with vendor attribution. |

---

## 3. Standardized Page Set Specification
All pages below are implemented as first-class routes inside `packages/web`, using the KuraCode Dark Design System (`#0c0d10` base, `#161b22` surface, `#00b96c` mint accent, `#30363d` subtle borders):

1. **`/` (Workspace Dashboard):** Offline-first snippet manager, workspace switcher, Quick Save composer, search, language tags, markdown export, trash recovery.
2. **`/download`:** Official extension download center with Chrome, Edge, and Firefox review statuses and verified tester ZIP packages with SHA-256 sums.
3. **`/docs`:** Usage guide, capture methods, keyboard shortcuts (`Cmd+Shift+S`, `Cmd+K`, `Cmd+Enter`), workspace architecture.
4. **`/changelog`:** Semantic release history from v0.3.0 through v0.3.4.
5. **`/privacy`:** Privacy policy detailing local-first sandbox storage, zero background clipboard monitoring, and zero tracking.
6. **`/terms`:** Terms of service and software licensing (MIT).
7. **`/support`:** Support documentation, troubleshooting guide, and contact channels (`talk2sahinur@gmail.com`).
8. **`/permissions`:** Explicit justifications for every browser extension permission requested.
9. **`/security`:** Security vulnerability disclosure policy and local isolation guarantees.
10. **`/data`:** User data rights, data portability (Markdown/JSON export), and permanent deletion procedures.
11. **`/demo`:** Interactive snippet capture sandbox with pre-formatted code blocks for testing syntax detection and gutter stripping.
12. **`/welcome`:** Onboarding guide for new extension users.
13. **`/update`:** Release highlight page explaining improvements in the current version.
14. **`/review`:** Technical overview and testing guide for Chrome, Firefox, and Edge store reviewers.

---

## 4. Verification Check
- Zero 404 responses on any of the 14 standard routes.
- Zero references to public repository URLs, issue trackers, or author personal information.
- Zero decorative or non-functional buttons.

