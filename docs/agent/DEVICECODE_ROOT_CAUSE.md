# Root Cause Analysis: FIX-DEVICECODE-001

**Issue:** Firefox sign-in fails at `device_code_init` with `"Can't reach KuraCode servers"` (target `app.genioussonu.me`)  
**User Diagnostics:** `{"error":"AuthConnectivityError","step":"device_code_init","target":"app.genioussonu.me","client":"Mozilla Firefox","timestamp":"2026-11-10T09:53:03Z"}`  
**Date:** 2026-11-10  
**Product:** KuraCode (UI term: "Workspace")  
**Status:** ROOT CAUSE IDENTIFIED & REPRODUCED WITH EMPIRICAL EVIDENCE  

---

## 1. Failing URL & Layer Analysis

### Exact Failing URL
`https://app.genioussonu.me/api/auth/device/code`

### Root Cause Breakdown by Layer

1. **Routing & Host Layer (Primary Defect - Confirmed (a) & (d)):**
   - In `packages/config/src/urls.ts`, when `api.genioussonu.me` was found unresolvable (NXDOMAIN), the fallback for `apiBaseUrl` was set to `appBase` (`https://app.genioussonu.me`).
   - `app.genioussonu.me` points to Vercel deployment `kuracode-web` (`prj_Y2R2JCtWuXW716zyFMI04SXGCHkq`), which is purely a static Vite SPA.
   - `packages/web/vercel.json` has a wildcard rewrite `/(.*) -> /index.html`. It has **no** backend serverless functions or API handlers for `/api/auth/device/*`.
   - The compiled extension bundles (`popup.js`, `sidepanel.js`) targeted `https://app.genioussonu.me` as their API base URL.

2. **CORS Preflight Layer in Firefox (Confirmed (b)):**
   - When the Firefox extension initiates `fetch("https://app.genioussonu.me/api/auth/device/code", { method: "POST", headers: { "Content-Type": "application/json" } })`, Firefox sends an HTTP `OPTIONS` preflight request with `Origin: moz-extension://<uuid>`.
   - Vercel responds with `HTTP 204 No Content` but includes **zero** CORS headers (`Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` are completely absent).
   - In Firefox Gecko, a missing `Access-Control-Allow-Origin` on preflight triggers an immediate browser security abort:
     `Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at https://app.genioussonu.me/api/auth/device/code. (Reason: CORS header 'Access-Control-Allow-Origin' missing). Status code: 204.`
   - In Gecko, any fetch blocked before obtaining an acceptable response rejects with `TypeError: NetworkError when attempting to fetch resource.`.
   - The extension catches this exception in `startDeviceCodeFlow()` and wraps it in `AuthConnectivityError` with step `device_code_init`.

3. **HTTP Method Handling Layer in Chromium (Confirmed (a)):**
   - In Chromium MV3, extension origins with host permissions bypass CORS preflight restrictions in background/extension contexts.
   - Chromium issues the actual `POST` request directly.
   - Vercel responds with `HTTP 405 Method Not Allowed` because static Vercel deployments disallow POST requests on static rewrite paths.
   - The extension throws `AuthConnectivityError` with step `device_code_init` (`HTTP_405`).

---

## 2. Why Firefox Differs from Chromium (Mozilla MV3 Policy)

* **Documentation Verification:** Mozilla Developer Network (MDN) — *Manifest V3 in Firefox: Optional Host Permissions* (verified November 2026, [https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions)).
* Under Firefox Manifest V3 architecture, host permissions declared in `manifest.json` are treated as optional and are **not** granted automatically at install time without explicit user interaction or privileged extension context grants.
* As a direct consequence, all network calls made by Firefox extension pages (`popup.html`, `sidepanel.html`, `options.html`) are treated by the Gecko network stack as cross-origin web requests governed by standard W3C CORS specifications.
* Any target server **must** implement explicit CORS preflight handling (`OPTIONS` 204/200) returning `Access-Control-Allow-Origin: moz-extension://<uuid>` (or `*`), `Access-Control-Allow-Methods: POST, OPTIONS`, `Access-Control-Allow-Headers: Content-Type`, and `Vary: Origin`.

---

## 3. Investigation Checklist (Confirmation & Ruling Out)

| Factor | Status | Empirical Evidence |
| :--- | :--- | :--- |
| **(a) Endpoint missing / wrong host** | **CONFIRMED** | `app.genioussonu.me` is `kuracode-web` on Vercel. It hosts only static UI, not `packages/api`. |
| **(b) No CORS headers / OPTIONS unhandled** | **CONFIRMED** | `curl -X OPTIONS https://app.genioussonu.me/api/auth/device/code` returns HTTP 204 with 0 CORS headers. |
| **(c) Redirect dropping headers** | **RULED OUT** | No 301/302 redirects occurred. Request was directly rejected by Vercel with 204 (OPTIONS) and 405 (POST). |
| **(d) Wrong compiled base URL** | **CONFIRMED** | Shipped bundle compiled `apiBaseUrl` as `https://app.genioussonu.me` because `urls.ts` fell back to `appBase`. |
| **(e) Blocker / CSP** | **RULED OUT** | No ad-blockers or CSP rules were active; pure HTTP/2 protocol and CORS header rejection. |

---

## 4. Empirical Evidence Artifacts

- `docs/agent/evidence/devicecode/curl_audit.txt`: cURL traces verifying 204 (no CORS) and 405 (Method Not Allowed).
- `docs/agent/evidence/devicecode/dns_audit.txt`: DNS audit showing `app.genioussonu.me` on Vercel and `api.genioussonu.me` NXDOMAIN.
- `docs/agent/evidence/devicecode/captured_traces.json`: Playwright traces capturing Firefox CORS block and Chromium 405.
- `docs/agent/evidence/devicecode/chromium-device-auth-failure.png`: Screenshot of UI failure modal.

