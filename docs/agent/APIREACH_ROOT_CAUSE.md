# Root Cause Analysis: Production API Reach Failure (docs/agent/APIREACH_ROOT_CAUSE.md)

**Task:** FIX-API-REACH-001  
**Incident:** Third failure report for extension authentication and connectivity  
**Target:** `api.genioussonu.me` / `app.genioussonu.me`  
**Client:** Mozilla Firefox & Chromium Extensions  
**Date:** November 11, 2026  
**Status:** ROOT CAUSE IDENTIFIED & PROVEN WITH LIVE PRODUCTION EVIDENCE  

---

## 1. Executive Summary & Failing Layer

The failure occurs at **Layer 3 (DNS Resolution)** when the extension targets `api.genioussonu.me`, and at **Layer 7 (Missing Vercel Serverless API / Missing CORS Headers)** when falling back to `app.genioussonu.me`.

1. **DNS Missing (Primary Failure):** `api.genioussonu.me` has **NO DNS RECORD** in public DNS or Cloudflare (`NXDOMAIN`). `curl` fails with exit code 6 (`Could not resolve host: api.genioussonu.me`). In Firefox, any `fetch()` to an unresolvable domain immediately throws `TypeError: NetworkError when attempting to fetch resource.` with `httpStatus: null`, which the client diagnostics logs as `statusClass: "blocked"`.
2. **Missing Backend Deployment:** `packages/api` is a Node.js HTTP server (`src/server.ts`) designed for local development and CI mocks. It was never deployed to a persistent cloud container or edge runtime.
3. **Static SPA Routing on Vercel:** `app.genioussonu.me` points to `kuracode-web` on Vercel, which only deploys static frontend Vite assets (`packages/web`). When `fetch()` hits `https://app.genioussonu.me/api/auth/device/code`, Vercel's static router intercepts the preflight `OPTIONS` request and returns `HTTP 204` with **ZERO CORS HEADERS** (`Access-Control-Allow-Origin` missing), causing Firefox to abort the request. `POST` requests return `HTTP 405 Method Not Allowed`.
4. **Flawed Pre-Flight Sign-In Architecture:** `startDeviceCodeFlow()` in `packages/extension/src/shared/auth.ts` executed a mandatory `await checkAuthConnectivity(apiBase)` gate that halted the user's login attempt before even trying the real authorization endpoint.

---

## 2. Confirmation Matrix

| Check | Verdict | Evidence |
| :--- | :--- | :--- |
| **(a) No DNS record or no deployment for api.genioussonu.me** | **CONFIRMED** | `host api.genioussonu.me 8.8.8.8` returns `NXDOMAIN`. `packages/api` is not deployed to any public server. |
| **(b) Health endpoint lacks CORS for extension origins** | **CONFIRMED** | `app.genioussonu.me/healthz` returns `HTTP 200` with `index.html` (text/html SPA fallback), which `checkAuthConnectivity` rejects. |
| **(c) OPTIONS not handled** | **CONFIRMED** | `OPTIONS /api/auth/device/code` on Vercel static returns `HTTP 204` with NO `Access-Control-Allow-Origin` header. |
| **(d) Redirect dropping CORS headers** | **RULED OUT** | Requests are not being redirected (no 301/302). They fail directly at DNS or static 204/405 response. |
| **(e) Cloudflare / Vercel WAF Challenge or 401** | **RULED OUT** | No Cloudflare Turnstile, Bot Fight Mode challenge, or Vercel Deployment Protection wall was encountered. |
| **(f) Extension calls a different host than deployed** | **CONFIRMED** | Shipped extension code has hardcoded default `https://api.genioussonu.me` while the only deployed service is `https://app.genioussonu.me`. |
| **(g) Firefox MV3 host permissions model** | **CONFIRMED** | In Firefox MV3, extensions require CORS headers from cross-origin servers even with host permissions; static Vercel responses lacking CORS headers fail unconditionally. |

---

## 3. Why Previous Tests Did Not Catch This

1. **Local Test Mocking:** Vitest suites (`packages/api/test/api.test.ts`) tested `packages/api/src/server.ts` running locally in Node.js on `localhost:3000`, where custom CORS headers were emitted by Node.js code.
2. **Same-Origin Fallbacks:** Web app E2E tests ran inside localhost test servers where requests were same-origin or mocked.
3. **No External End-to-End Probe:** The test pipeline never executed a real `fetch()` from an isolated browser extension context to the live production domain (`https://api.genioussonu.me`) before publishing.

---

## 4. Live Production Capture Evidence

Captured using Node.js and Playwright in `docs/agent/evidence/apireach/`:

### A. DNS Audit (`dig` & `host`)
```text
$ host api.genioussonu.me 8.8.8.8
Host api.genioussonu.me not found: 3(NXDOMAIN)

$ host app.genioussonu.me 8.8.8.8
app.genioussonu.me is an alias for c61ccc85a410b0a4.vercel-dns-017.com.
c61ccc85a410b0a4.vercel-dns-017.com has address 64.29.17.1
c61ccc85a410b0a4.vercel-dns-017.com has address 216.198.79.1
```

### B. Firefox Live Browser Evaluation (`reproduce-apireach-browser.ts`)
```json
{
  "url": "https://api.genioussonu.me/healthz",
  "errorName": "TypeError",
  "errorMessage": "NetworkError when attempting to fetch resource.",
  "console": [
    "[error] [JavaScript Error: \"Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at https://api.genioussonu.me/healthz. (Reason: CORS request did not succeed). Status code: (null).\"]"
  ]
}
```

### C. Chromium Live Browser Evaluation
```json
{
  "url": "https://api.genioussonu.me/healthz",
  "errorName": "TypeError",
  "errorMessage": "Failed to fetch",
  "console": [
    "[error] Failed to load resource: net::ERR_NAME_NOT_RESOLVED"
  ]
}
```

### D. Live Preflight Header Response on `app.genioussonu.me`
```http
> OPTIONS /api/auth/device/code HTTP/2
> Host: app.genioussonu.me
> Origin: moz-extension://00000000-0000-4000-8000-000000000000
> Access-Control-Request-Method: POST
> Access-Control-Request-Headers: Content-Type

< HTTP/2 204
< server: Vercel
< (Zero Access-Control-Allow-Origin header present!)
```

