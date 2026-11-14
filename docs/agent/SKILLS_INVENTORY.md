# Skills Inventory & Modernization Mandates

This document catalogs the active agent skills used to guide the KuraCode codebase modernization (Release 2: v0.6.0).

---

## 1. `modern-web-guidance`
- **Location:** `C:\Users\Genious\.gemini\config\plugins\modern-web-guidance-plugin\skills\modern-web-guidance\SKILL.md`
- **Core Directives for KuraCode:**
  - Modern web platform primitives over heavy JS polyfills.
  - Native `<dialog>` and Popover API for modal overlays, zero-backdrop leaks, and top-layer management.
  - Modern CSS: `light-dark()` color scheme integration, container queries (`@container`), CSS nesting, and logical properties (`margin-inline`, `padding-block`).
  - Rendering performance: `content-visibility: auto` and `contain-intrinsic-size` on long snippet lists to eliminate off-screen render costs.
  - Resource loading: `fetchpriority="high"` for hero/LCP assets, `loading="lazy"` for deferred images.
  - Clean lifecycle hygiene: standard `AbortController` signal passing on all fetch/async operations to prevent dangling async promises and memory leaks.

---

## 2. `chrome-extensions`
- **Location:** `C:\Users\Genious\.gemini\config\plugins\modern-web-guidance-plugin\skills\chrome-extensions\SKILL.md`
- **Core Directives for KuraCode:**
  - Strict Manifest V3 conformance across Chrome, Edge, and Mozilla Firefox.
  - Service worker lifecycle best practices: synchronous top-level listener registrations (`chrome.runtime.onInstalled`, `chrome.contextMenus.onClicked`), zero global state assumptions in service workers.
  - Permissions minimization: keep scope strictly minimal (`activeTab`, `contextMenus`, `clipboardWrite`, `storage`, `unlimitedStorage`).
  - Web Accessible Resources (`web_accessible_resources`): strict isolation, origin boundaries, and explicit matches to prevent resource leakage.
  - Firefox MV3 gecko compatibility: explicit gecko ID, background scripts array without service_worker.

---

## 3. `ponytail`
- **Location:** `C:\Users\Genious\.gemini\config\plugins\ponytail\skills\ponytail\SKILL.md`
- **Core Directives for KuraCode:**
  - Lazy senior developer philosophy: smallest change that fully solves the problem.
  - Prefer platform features and standard library over external dependencies.
  - Zero bloat, zero unnecessary abstractions, YAGNI enforcement.
  - Delete unused dead code, redundant polyfills, and legacy shims.

---
