# Root Cause Analysis: FIX-NETFAIL-001
**Issue:** `"NetworkError when attempting to fetch resource."` during Google sign-in / device authorization  
**Date:** 2026-11-09  
**Product:** KuraCode (UI term: "Workspace")  
**Status:** ROOT CAUSE IDENTIFIED & REPRODUCED WITH EVIDENCE

---

## 1. Symptom & Reproduction Evidence

### The Error
When a user clicks "Sign in with Google or GitHub" in the KuraCode extension or attempts cloud sign-in in Firefox, the UI shows:
> `NetworkError when attempting to fetch resource.`

### Captured Cross-Browser Diagnostics
From automated network tests executed via Playwright (`packages/extension/e2e/netfail-reproduce.spec.ts`) and shell diagnostics (`scripts/reproduce-netfail.sh`):

1. **Mozilla Firefox (Gecko / Necko):**
   - Evaluating `fetch("https://api.genioussonu.me/api/auth/device/code")`:
     - Throws: `TypeError: NetworkError when attempting to fetch resource.`
     - Browser Console: `Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at https://api.genioussonu.me/api/auth/device/code. (Reason: CORS request did not succeed). Status code: (null).`
   - Evaluating `fetch("https://auth.genioussonu.me/auth/v1/health")`:
     - Throws: `TypeError: NetworkError when attempting to fetch resource.`
   - Evidence file: `docs/agent/evidence/netfail/web_firefox_eval.json`

2. **Google Chrome / Chromium (Blink):**
   - Evaluating `fetch("https://api.genioussonu.me/api/auth/device/code")`:
     - Throws: `TypeError: Failed to fetch`
     - Browser Console: `Failed to load resource: net::ERR_NAME_NOT_RESOLVED`
   - Extension popup: renders raw `Failed to fetch` in `#device-auth-container`
   - Evidence file: `docs/agent/evidence/netfail/web_chromium_eval.json` and `extension_device_auth_failure.txt`

3. **cURL / OS Socket Layer:**
   - `curl -Iv https://api.genioussonu.me/healthz`:
     - Exits with code 6 (`CURLE_COULDNT_RESOLVE_HOST`)
     - Message: `Could not resolve host: api.genioussonu.me`
   - `curl -Iv https://auth.genioussonu.me/auth/v1/health`:
     - Exits with code 6 (`CURLE_COULDNT_RESOLVE_HOST`)
     - Message: `Could not resolve host: auth.genioussonu.me`
   - Evidence file: `docs/agent/evidence/netfail/curl_audit.txt`

---

## 2. Multi-Layer Root Cause Classification

### Layer A: DNS (Primary Cause)
* **Finding:** Neither `api.genioussonu.me` nor `auth.genioussonu.me` has a DNS record in Cloudflare (`dig status: NXDOMAIN`).
* **Root Mechanism:**
  - `packages/config/src/urls.ts` defines `apiBaseUrl` default as `https://api.genioussonu.me`.
  - `packages/extension/src/shared/auth.ts` calls `getApiBaseUrl()`, which returns `https://api.genioussonu.me`.
  - When the client attempts to open an HTTP connection, the operating system DNS resolver immediately returns `NXDOMAIN`.
  - In Firefox Gecko, a fetch failure before any TCP/TLS handshake is established rejects with `TypeError: NetworkError when attempting to fetch resource.`.
  - In Chromium, it rejects with `TypeError: Failed to fetch` (`net::ERR_NAME_NOT_RESOLVED`).

### Layer B: CORS & Origin Validation (Secondary Cause)
* **Finding:** In `packages/api/src/server.ts`, the CORS origin check was:
  ```ts
  if (origin && (uris.authorizedOrigins.includes(origin) || origin.startsWith("chrome-extension://"))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  ```
* **Failure Modes:**
  1. Firefox extension origin is formatted as `moz-extension://<random-uuid>`. This does *not* match `chrome-extension://` nor `uris.authorizedOrigins` (which only listed fixed Chrome/Edge IDs).
  2. Edge extensions may present `chrome-extension://` or `extension://`.
  3. When an origin is unlisted, the server fell back to `Access-Control-Allow-Origin: *`. Under modern browser security specs (Fetch Standard / W3C CORS), requests carrying `Authorization` or preflight headers reject if the server replies with wildcard `*` rather than an explicit validated caller origin.

### Layer C: Architecture & Deployment
* **Finding:** `packages/api` is a Node server (`server.ts`) meant for local dev and CI mocks. It was never deployed to a public cloud VPS, nor was a Cloudflare Worker configured for `api.genioussonu.me`.
* **Contrast:** The Web App (`packages/web`) IS deployed on Vercel at `https://app.genioussonu.me` (which resolves to `c61ccc85a410b0a4.vercel-dns-017.com`, IP `64.29.17.1`).
* **Solution Strategy:**
  1. The API base URL must support Vercel serverless API routes on `https://app.genioussonu.me` (or relative `/api` on web) so that device authorization functions immediately without requiring a standalone undeployed server.
  2. For users running self-hosted `packages/api`, the API server must validate extension origins properly (`moz-extension://*`, `chrome-extension://*`) and return correct CORS preflight headers (`OPTIONS 204`).
  3. For Supabase OAuth, `VITE_PUBLIC_SUPABASE_URL` must default to the live canonical Supabase project host `https://iirewsgozaaznncczqba.supabase.co`, preventing `auth.genioussonu.me` NXDOMAIN errors.

### Layer D: Error Reporting & User Experience
* **Finding:** When network errors occurred, the code took `err.message` verbatim and rendered it.
* **Solution:**
  1. Add a pre-flight connectivity check to test reachability.
  2. Display human-centric, actionable error messages with troubleshooting instructions:
     - Clear title: "Can't reach KuraCode servers"
     - Subtitle explaining the connection or DNS blocker
     - Non-technical step breakdown
     - "Retry" button
     - "Copy diagnostics" button (captures timestamp, target URL, browser user agent, zero secrets)
     - Link to status and support page (`https://app.genioussonu.me/support`)
  3. Fail closed: zero mock data or pseudo-authenticated state on failure.

