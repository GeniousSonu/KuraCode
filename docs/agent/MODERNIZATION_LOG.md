# KuraCode Modernization Log (TASK RELEASE-MODERN-001)

Date: 2026-11-14
Release: v0.6.0
Author: KuraCode Engineering

## Tier 1 — Dependencies & Engines
- Upgraded `@upstash/qstash` (^2.12.1 -> ^2.12.2)
- Upgraded `@upstash/ratelimit` (^2.2.0 -> ^2.2.1)
- Upgraded `@upstash/vector` (^1.2.3 -> ^1.2.4)
- Upgraded `@upstash/workflow` (^1.5.0 -> ^1.5.1)
- Upgraded `typescript-eslint` (^8.72.1 -> ^8.72.2)
- Maintained Node.js engine specification `>=20.0.0` across workspace packages.

## Tier 2 — Web Platform (`modern-web-guidance`)
- Implemented `content-visibility: auto` and `contain-intrinsic-size: 0 160px` on `.card` in `packages/web/src/styles/app.css` to skip offscreen layout/paint operations.
- Declared container context `container-type: inline-size` on `.grid` and added responsive `@container (max-width: 420px)` adjustments for compact screens/split-views.
- Implemented `content-visibility: auto` and `contain-intrinsic-size: 0 54px` on `.kura-row` in `packages/extension/src/sidepanel/index.html` and `packages/extension/src/popup/index.html` for smooth 60fps scrolling on large local snippet stores.
- Validated CSS logical token architecture and theme palette in `tokens.css`.

## Tier 3 — Extension MV3 Best Practices (`chrome-extensions`)
- Audited `packages/extension/src/background/service-worker.ts`:
  - Verified synchronous top-level listener registration for `chrome.runtime.onInstalled`, `chrome.contextMenus.onClicked`, and `chrome.commands.onCommand`.
  - Updated extension update badge background color from obsolete `#E6B55C` to canonical brand green `#00B96C`.
  - Zero DOM API calls in service worker context.
  - Storage writes in `storage.ts` are debounced and use namespaced keys.

## Tier 4 — Backend Runtime & Schema Hygiene
- Added universal `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` and `Pragma: no-cache` headers on all API responses in `packages/api/src/server.ts`.
- Verified strict origin filtering (`isAllowedDeviceAuthOrigin` and `isAllowedFirstPartyOrigin`).
- Confirmed AbortController timeout patterns on upstream Supabase health probes.

## Tier 5 — Dead Code & Polyfill Cleanup
- Audited repository for obsolete legacy polyfills: 0 found.
- Cleaned and minified builds maintained under ponytail principle (minimal viable code, zero fluff).
