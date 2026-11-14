# KuraCode Owner Action Checklist (OWNER_CHECKLIST.md)

*Verified Date: November 2026*  
*Product: KuraCode (Monorepo v0.3.3)*

This document provides the exact, numbered, ordered actions the repository owner must execute across developer portals to complete end-to-end configuration. The codebase is fully wired, tested, and running in credential-ready / local-fallback mode.

---

## 0. Home Windows PC — Synchronization & Safeguards (COMPLETED & SAFEGUARDS)

TASK `SYNC-WIN-001` completed full synchronization across Windows 11 and Ubuntu Office workstations. All local and remote commits are reconciled and verified on `main`.

### Recommended Ongoing Machine Safeguards:
1. **Keep Projects Outside Cloud Folders**: Ensure repositories remain on local physical drives (e.g. `G:\Code-Works\`), never inside OneDrive, Dropbox, Google Drive, or synced Documents/Desktop folders which corrupt `.git` index and `node_modules`.
2. **Enable Windows Long Paths**: Run in PowerShell as administrator:
   ```powershell
   git config --global core.longpaths true
   New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force
   ```
3. **Turn on GitHub Secret Scanning & Push Protection**: In GitHub repository settings -> **Code security and analysis**, enable *Secret scanning* and *Push protection*.
4. **Enable Branch Protection on `main`**: Require pull request reviews, status checks (`verify:fast`), and block force pushes.

---

## 0.5 Live Host Verification & v0.3.5 Store Submission (FIX-HOSTUI-001)

TASK `FIX-HOSTUI-001` completely eliminates inline button collisions with native host controls across Claude (`claude.ai`), ChatGPT, GitHub, MDN, and documentation frameworks.

### Actions:
1. **Execute Manual Host Checklist**:
   - Follow [docs/agent/MANUAL_HOSTUI_CHECKLIST.md](docs/agent/MANUAL_HOSTUI_CHECKLIST.md) on real `claude.ai`, `chatgpt.com`, and `github.com`.
   - Confirm Claude's native Copy button works 100% reliably on every click.
2. **Upload Store Packages**:
   - **Chrome Web Store**: Upload `release/kuracode-chrome-0.3.5.zip`
   - **Microsoft Edge Add-ons**: Upload `release/kuracode-edge-0.3.5.zip`
   - **Firefox AMO**: Upload `release/kuracode-firefox-0.3.5.zip` and attach source zip `release/kuracode-source-0.3.5.zip` for Mozilla reviewers.
   - **Release & Reviewer Notes**:
     > Fixes the Save button overlapping code-block buttons on some sites (including Claude); adds an Inline Save setting (Hover only, Always, Off) and a per-site disable switch.

---

## 1. Cloudflare DNS (`genioussonu.me` Zone)

Add DNS records in your Cloudflare dashboard to route the web application and status page while leaving root marketing untouched.

### Actions:
1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) and select the `genioussonu.me` domain zone.
2. Navigate to **DNS > Records** and add the following 3 records:

| Record Type | Name | Target / Content | Proxy Status | TTL | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **CNAME** | `app` | `cname.vercel-dns.com` | **DNS only (Gray Cloud)** | Auto | Routes `app.genioussonu.me` to Vercel `kuracode-web` |
| **TXT** | `_vercel` | `vc-domain-verify=app.genioussonu.me,d85e2cf9dac4c65b0868` | N/A | Auto | Domain ownership verification for Vercel |
| **CNAME** | `api` | `cname.vercel-dns.com` | **DNS only (Gray Cloud)** | Auto | Routes `api.genioussonu.me` to API service / Vercel (FIX-NETFAIL-001) |
| **CNAME** | `auth` | `iirewsgozaaznncczqba.supabase.co` | **DNS only (Gray Cloud)** | Auto | Optional: Custom auth domain for Supabase (or use direct .supabase.co) |
| **CNAME** | `status` | `stats.uptimerobot.com` | **DNS only (Gray Cloud)** | Auto | Custom domain for UptimeRobot status page |

### Verification Command:
```bash
dig +short app.genioussonu.me
dig +short api.genioussonu.me
bash scripts/post-deploy-smoke.sh
```
*Expected:* Resolves to `cname.vercel-dns.com` and your verification token.

### Vercel Deployment & Custom Domain Action (FIX-API-REACH-001):
To make `api.genioussonu.me` answer live requests, choose either option in your Vercel Dashboard:
- **Option A (Dedicated API Project - Recommended):**
  1. In [Vercel Dashboard](https://vercel.com/dashboard), click **Add New... > Project**.
  2. Select repository `GeniousSonu/KuraCode`.
  3. In Project Settings:
     - **Project Name:** `kuracode-api`
     - **Framework Preset:** `Other` (or None)
     - **Root Directory:** Edit -> select `packages/api`
     - **Build Command:** `pnpm run build`
     - **Install Command:** `pnpm install --frozen-lockfile`
     - **Node.js Version:** `22.x`
  4. Click **Deploy**.
  5. Once deployed, go to **Settings > Domains**, enter `api.genioussonu.me`, and click **Add**.
- **Option B (Direct Routing via `kuracode-web`):**
  1. In Vercel dashboard: Project `kuracode-web` -> **Settings > Domains**.
  2. Enter `api.genioussonu.me` and click **Add**.
  3. Both projects now contain pre-bundled serverless API handlers with identical full CORS and RFC 8628 device authorization routes.

### Cloudflare DNS Configuration for `api.genioussonu.me`:
In Cloudflare Dashboard (**DNS > Records**):
- **Type:** `CNAME`
- **Name:** `api`
- **Target:** `cname.vercel-dns.com`
- **Proxy status:** **DNS only (Gray Cloud)** — *Crucial: do NOT turn on Orange Cloud*.
- **TTL:** `Auto`

### Error & Fix:
- *Error:* `Error 1000: DNS points to prohibited IP` or Vercel shows `Invalid Configuration`.
  *Fix:* Cloudflare Proxy (Orange Cloud) must be switched to **DNS only (Gray Cloud)** so Vercel can issue Let's Encrypt certificates directly.

---

## 2. Supabase Cloud Database & Authentication (`iirewsgozaaznncczqba`)

The unified idempotent database schema (`docs/setup/supabase-run-this.sql`) has already been executed and verified against your live database via `scripts/run-migrations.ts`. If you ever need to recreate or audit the schema, follow this step.

### Actions:
1. Open [Supabase Dashboard > SQL Editor](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/sql/new).
2. For an existing instance running earlier versions, apply the MODEL-001 additive migration:
   - File location: `docs/setup/supabase-migration-MODEL-001.sql`
   - Adds `origin`, `content_hash`, `deleted_at` (soft deletes/trash retention), and unique workspace content hash index.
   - For fresh setup or audit, run the consolidated script `docs/setup/supabase-run-this.sql` (already includes MODEL-001 schema).
3. Open [Authentication > URL Configuration](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/auth/url-configuration):
   - **Site URL:** `https://app.genioussonu.me`
   - **Redirect URLs (Allow list):** Add each of the following:
     - `https://app.genioussonu.me/**`
     - `https://kuracode-web.vercel.app/**`
     - `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/**`
     - `https://fagdlcciolamdbbfndgjibihkgoicink.chromiumapp.org/**`
     - `http://localhost:5173/**`
     - `http://localhost:3000/**`
4. Open [Authentication > Providers > Google](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/auth/providers):
   - Enable **Google** provider toggle.
   - Enter **Client ID** (from Google Cloud Credentials).
   - Enter **Client Secret** (from Google Cloud Credentials).
   - Click **Save**.

### Verification Command:
```bash
node --experimental-strip-types scripts/run-migrations.ts
pnpm setup:test supabase
```
*Expected:* `✔ Connected successfully... Verified tables in 'public' schema (11 tables, RLS ENABLED).`

### Error & Fix:
- *Error:* `redirect_uri_mismatch` during sign-in.
  *Fix:* Confirm `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` is added under Google Cloud Console Authorized redirect URIs.

---

## 3. Google Cloud Console (OAuth 2.0 Credentials & Branding) — [OWNER_MUST_DO]

Configures the web app and Chrome extension Google sign-in and eliminates `<project-ref>.supabase.co` on the consent dialog.

### 3.1 Domain Ownership Verification (Google Search Console)
1. Open [Google Search Console](https://search.google.com/search-console) signed in with the same account that owns your Google Cloud project.
2. Ensure domain `genioussonu.me` is verified.
3. If unverified, add a TXT DNS record in Cloudflare:
   - Type: `TXT` | Name: `@` | Content: `google-site-verification=...`

### 3.2 Google Auth Platform & Branding Setup
1. Open [Google Cloud Console > APIs & Services > OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent) for project `KuraCode`.
2. Under **App information**:
   - **App name:** `KuraCode` (Exact name)
   - **User support email:** Select your developer email address.
   - **App logo:** Click **Upload Logo** and upload `brand/generated/oauth/google-app-logo-120x120.png` (exact 120x120 square PNG).
3. Under **App domain**:
   - **Application home page:** `https://www.genioussonu.me/extensions/kuracode`
   - **Application privacy policy link:** `https://www.genioussonu.me/extensions/kuracode/privacy`
   - **Application terms of service link:** `https://www.genioussonu.me/extensions/kuracode/terms`
4. Under **Authorized domains**:
   - Add `genioussonu.me`.
5. Under **Developer contact information**:
   - Enter your email address.
6. Click **Save and Continue**.

### 3.3 Non-Sensitive Scopes Verification
1. Under **Scopes**, click **Add or Remove Scopes**.
2. Select strictly non-sensitive identity scopes:
   - `openid`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   *(Do NOT select any sensitive or restricted scopes)*.
3. Click **Update** and **Save and Continue**.

### 3.4 Publishing Status & Brand Verification
1. Under **Publishing status**, click **Publish App** to move out of Testing into Production.
2. Under **Verification status**, click **Submit for Verification**.
3. **What Google Asks During Verification:**
   - Verifies domain ownership of `genioussonu.me` via Search Console.
   - Crawls privacy policy and terms links to verify they return HTTP 200 and clearly display "KuraCode".
   - Because only `openid, email, profile` are requested, **NO third-party CASA security assessment or security fee is required**. Approval typically takes 1–3 business days.

### 3.5 OAuth 2.0 Web Client Credentials
Under **Credentials > OAuth 2.0 Client IDs**, select Web Client ID:
- **Authorized JavaScript origins:**
  - `https://app.genioussonu.me`
  - `https://kuracode-web.vercel.app`
  - `https://www.genioussonu.me`
  - `http://localhost:5173`
  - `http://localhost:3000`
- **Authorized redirect URIs:**
  - `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback`
  - `https://app.genioussonu.me/auth/callback`
  - `https://kuracode-web.vercel.app/auth/callback`
  - `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/`
  - `http://localhost:5173/auth/callback`

### 3.6 Paid Alternative: Supabase Custom Domain (Optional)
If you want Google's consent dialog to show `auth.genioussonu.me` instead of `iirewsgozaaznncczqba.supabase.co`:
- **Plan & Price (Verified Nov 2026):** Supabase Pro plan ($25/mo). 1 custom domain included on Pro.
- **DNS Record (Cloudflare):** Add `CNAME auth` -> `iirewsgozaaznncczqba.supabase.co` (**DNS only / Gray Cloud**).
- **Supabase Dashboard:** Go to **Project Settings > Custom Domains**, add `auth.genioussonu.me`, and verify certificate.
- **Google Cloud Console:** Add `https://auth.genioussonu.me/auth/v1/callback` to Authorized redirect URIs.
- **Switching in Code (100% Config-Driven):**
  Update `.env.local` and Vercel Environment Variables:
  ```bash
  PUBLIC_SUPABASE_URL="https://auth.genioussonu.me"
  VITE_PUBLIC_SUPABASE_URL="https://auth.genioussonu.me"
  ```
  The KuraCode web app and extension dynamically read this URL from config with zero code modifications needed.

### Verification Command:
```bash
pnpm setup:test google
```
*Expected:* `✔ [ENABLED] Google Cloud Console OAuth adapter operational.`

---

## 4. GitHub OAuth Application

Enables 1-click "Continue with GitHub" sign-in.

- **Client ID:** `Ov23liAnyWfPpHYX9vOT` (Configured in Vercel & `.env.local`)
- **Client Secret:** Configured in Vercel Server & `.env.local`
- **Status:** **ENABLED & VERIFIED** (`pnpm setup:test github` -> PASS)

### Remaining Actions:
1. In your GitHub OAuth App settings on [GitHub Developer Settings](https://github.com/settings/developers):
   - Confirm Authorization callback URL includes:
     - `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback`
     - `https://app.genioussonu.me/auth/callback`
     - `https://kuracode-web.vercel.app/auth/callback`
     - `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/`
2. In [Supabase Dashboard > Auth > Providers > GitHub](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/auth/providers):
   - Toggle **GitHub** ON.
   - Enter Client ID: `Ov23liAnyWfPpHYX9vOT`.
   - Enter your GitHub Client Secret.
   - Click **Save**.

### Verification Command:
```bash
pnpm setup:test github
```
*Expected:* `✔ [ENABLED] GITHUB: github authorization endpoint is reachable.`

---

## 5. Sentry Error Tracking & Performance Monitoring

Sentry is initialized on `packages/api` with full tracing, trace profiling, and client-side PII scrubbing.

### Actions:
1. Log in to [Sentry.io](https://sentry.io/) for org `wefik-gx`.
2. Ensure project `kuracode-web` or `kuracode-api` is active.
3. Confirm event ingestion under **Issues > Stream**.
4. *(Verified)* Test event ID `0ab73df7683e4daaaa628e8ac918bfe8` was ingested successfully.

### Verification Command:
```bash
pnpm setup:test sentry
```
*Expected:* `✔ [ENABLED] Sentry adapter operational.`

---

## 6. UptimeRobot Monitoring & Status Page

UptimeRobot is wired to monitor your services and host `https://status.genioussonu.me`.

### Actions:
1. Log in to [UptimeRobot Dashboard](https://dashboard.uptimerobot.com/).
2. Under **Monitors**, ensure monitor `804591994` is active.
3. Under **Status Pages**:
   - Create or edit status page named `KuraCode Status`.
   - Set Custom Domain: `status.genioussonu.me`.
   - Add your monitors (`kuracode-web`, health check).
4. Save changes.

### Verification Command:
```bash
pnpm setup:test uptimerobot
```
*Expected:* `✔ [ENABLED] UptimeRobot adapter operational. Monitor active.`

---

## 7. ALTCHA Bot Protection (Self-Hosted PoW)

Replaces Cloudflare Turnstile with 100% self-hosted, cookie-less proof-of-work.

### Actions:
1. Ensure your API server environment has `ALTCHA_HMAC_KEY`:
   ```bash
   ALTCHA_HMAC_KEY="<32-byte-hex-string>"
   ```
   *(A fresh random key has been added to your local `.env.local`)*.
2. No external account or vendor dashboard is required!

### Verification Command:
```bash
pnpm setup:test altcha
```
*Expected:* `✔ [ENABLED] ALTCHA: Altcha proof-of-work captcha verifier ready.`

---

## 8. Upstash Redis & Resend

- **Upstash Redis:** **ENABLED & OPERATIONAL** (`https://assured-tortoise-115421.upstash.io`). Configured in `.env.local` with live ping verified (940ms). Backs atomic rate-limiting counters and ALTCHA proof-of-work replay cache with TTL.
- **Resend (Email invites):** When ready for transactional emails, generate an API key at [Resend.com](https://resend.com/) and set `RESEND_API_KEY` in `.env.local`. Until then, direct invitation link copying is active.

### Verification Commands:
```bash
pnpm setup:test upstash
pnpm setup:test resend
```
*Expected for Upstash:* `✔ [ENABLED] UPSTASH: Upstash Redis ping successful.`

---

## 9. Web Store Uploads (Chrome, Edge, Firefox)

Pre-built, validated, clean release packages are located in `release/`:
- `release/kuracode-chrome-0.3.0.zip` (for Chrome Web Store)
- `release/kuracode-edge-0.3.0.zip` (for Microsoft Edge Add-ons)
- `release/kuracode-firefox-0.3.0.zip` (for Mozilla AMO)
- `release/kuracode-source-0.3.0.zip` (source code package for Mozilla AMO reviewers)
- `release/kuracode-sbom-0.3.0.json` (SBOM for store submissions)

### Actions:
1. **Chrome Web Store:** Open [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole), click **New Item**, and upload `release/kuracode-chrome-0.3.0.zip`.
2. **Microsoft Edge:** Open [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview), select Product `d6ed537b-0c92-4fec-a913-85e2146b2b0f` (Store ID `0RDCKDW32D90`, CRX ID `fagdlcciolamdbbfndgjibihkgoicink`), and upload `release/kuracode-edge-0.3.0.zip`. Listing: `https://microsoftedge.microsoft.com/addons/detail/kuracode/0RDCKDW32D90`.
3. **Firefox AMO:** Open [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/developers/addon/submit/distribution), select **On this site**, and upload `release/kuracode-firefox-0.3.0.zip`. When prompted for source code for review, provide `release/kuracode-source-0.3.0.zip`.
4. After initial manual approval, automated CI releases can be enabled via `pnpm secrets:gh`.

