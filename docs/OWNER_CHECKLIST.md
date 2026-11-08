# KuraCode Owner Action Checklist (OWNER_CHECKLIST.md)

*Verified Date: November 2026*  
*Product: KuraCode (Monorepo v0.2.0)*

This document provides the exact, numbered, ordered actions the repository owner must execute across developer portals to complete end-to-end configuration. The codebase is fully wired, tested, and running in credential-ready / local-fallback mode.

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
| **CNAME** | `status` | `stats.uptimerobot.com` | **DNS only (Gray Cloud)** | Auto | Custom domain for UptimeRobot status page |

### Verification Command:
```bash
dig +short app.genioussonu.me
dig +short TXT _vercel.genioussonu.me
```
*Expected:* Resolves to `cname.vercel-dns.com` and your verification token.

### Error & Fix:
- *Error:* `Error 1000: DNS points to prohibited IP` or Vercel shows `Invalid Configuration`.
  *Fix:* Cloudflare Proxy (Orange Cloud) must be switched to **DNS only (Gray Cloud)** so Vercel can issue Let's Encrypt certificates directly.

---

## 2. Supabase Cloud Database & Authentication (`iirewsgozaaznncczqba`)

The unified idempotent database schema (`docs/setup/supabase-run-this.sql`) has already been executed and verified against your live database via `scripts/run-migrations.ts`. If you ever need to recreate or audit the schema, follow this step.

### Actions:
1. Open [Supabase Dashboard > SQL Editor](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/sql/new).
2. Paste and run the consolidated script:
   - File location: `docs/setup/supabase-run-this.sql`
   - It idempotently provisions 11 tables, 9 indexes, RLS on 100% of tables, `claim_share_code` with `FOR UPDATE` locking, `accept_invitation`, and triggers.
3. Open [Authentication > URL Configuration](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/auth/url-configuration):
   - **Site URL:** `https://app.genioussonu.me`
   - **Redirect URLs (Allow list):** Add each of the following:
     - `https://app.genioussonu.me/**`
     - `https://kuracode-web.vercel.app/**`
     - `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/**`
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

## 3. Google Cloud Console (OAuth 2.0 Credentials)

Configures the web app and Chrome extension Google sign-in.

### Actions:
1. Open [Google Cloud Console > Credentials](https://console.cloud.google.com/apis/credentials) for project `KuraCode`.
2. Under **OAuth consent screen**:
   - Ensure User Type is **External**, App name is `KuraCode`, scopes are `openid, .../userinfo.email, .../userinfo.profile`.
   - Authorized domains: `genioussonu.me`, `supabase.co`, `vercel.app`.
3. Under **Credentials > OAuth 2.0 Client IDs**:
   - Select or edit your Web Client ID (`606145653297-cuppiufpeh2h977h5csd3vbofdlqlgj7.apps.googleusercontent.com`):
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
4. Save changes.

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
- `release/kuracode-chrome-0.2.0.zip` (for Chrome Web Store)
- `release/kuracode-edge-0.2.0.zip` (for Microsoft Edge Add-ons)
- `release/kuracode-firefox-0.2.0.zip` (for Mozilla AMO)

### Actions:
1. **Chrome Web Store:** Open [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole), click **New Item**, and upload `release/kuracode-chrome-0.2.0.zip`.
2. **Microsoft Edge:** Open [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview), click **Create new extension**, and upload `release/kuracode-edge-0.2.0.zip`.
3. **Firefox AMO:** Open [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/developers/addon/submit/distribution), select **On this site**, and upload `release/kuracode-firefox-0.2.0.zip`.
4. After initial manual approval, automated CI releases can be enabled via `pnpm secrets:gh`.

