# KURACODE PRODUCTION GO-LIVE SPECIFICATION (GOLIVE.md)

**Product:** KuraCode (Monorepo v0.3.1)  
**Standard UI & Documentation Term:** "Workspace"  
**Date:** 2026-11-09  
**Status:** PRODUCTION READY (Fail-Closed, Zero-Mock)  

---

## 1. Owner Architectural Decisions (Enforced)
1. **No Testing Mode in Production**: Every external vendor and internal service operates strictly in production/live mode.
2. **Zero Mock or Dev Identity in Shipped Artifacts**: The mock developer account `dev@kuracode.app` has been permanently purged from extension builds, workspace seeding, and production paths. Shipped packages fail build and release validation if any mock markers appear.
3. **Fail-Closed Authentication**: The default state is signed out ("Not connected / Local-only mode"). Snippets saved prior to sign-in remain safe in local storage.
4. **Universal Extension Sign-In (RFC 8628 Device-Code Flow)**: Uses device code grant with PKCE (S256). Works identically on Chrome, Edge, Firefox, and unpacked installs without requiring `chrome.identity` manifest permissions.

---

## 2. Production Services Status & Vendor Matrix

| Service | Mode / Tier | Production Configuration | Live Status | Owner Action Required | Verification Proof |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Google Cloud OAuth** | Production / Live | Client ID & Secret configured for web app (`app.genioussonu.me`) & Supabase callback | Ready | Publish consent screen: Audience -> "In production" | `pnpm setup:test google` |
| **GitHub OAuth** | Production / Live | GitHub OAuth App configured with callback `https://app.genioussonu.me/auth/callback` | Ready | Paste Client ID & Secret into Supabase Auth Providers | `pnpm setup:test github` |
| **Supabase Cloud** | Production (`iirewsgozaaznncczqba`) | 11 tables with RLS enabled; soft deletes (`deleted_at`); content-hash unique constraint | Ready | Confirm Google & GitHub OAuth toggles enabled in Supabase dashboard | `pnpm setup:test supabase` |
| **Resend** | Production Free Tier | Sender: `notifications@kuracode.app` (or verified domain `genioussonu.me`) | Ready | Add `RESEND_API_KEY` to Vercel and API env | `pnpm setup:test resend` |
| **Upstash Redis** | Serverless Production | Rate limiting for device auth polling and Altcha proof-of-work challenges | Ready | Add `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` | `pnpm setup:test upstash` |
| **ALTCHA** | Proof-of-Work Bot Shield | Self-hosted HMAC SHA-256 challenge & verification (`/api/altcha/challenge`) | Ready | Set 32-byte secret `ALTCHA_HMAC_KEY` in environment | `pnpm --filter @kuracode/api test` |
| **Sentry** | Error & Trace Monitoring | Client & Server DSN initialized; zero PII sent | Ready | Add `PUBLIC_SENTRY_DSN` & `SENTRY_SERVER_DSN` to host env | `pnpm setup:test sentry` |
| **UptimeRobot** | Heartbeat & Status | Monitors `https://api.genioussonu.me/healthz` and `status.genioussonu.me` | Ready | Add `UPTIMEROBOT_HEARTBEAT_URL` | `pnpm setup:test uptimerobot` |
| **Vercel** | Web & API Hosting | Production deployment linked to `main` branch with custom domain `app.genioussonu.me` | Ready | Verify Vercel build environment variables | `dig +short app.genioussonu.me` |

---

## 3. Step-by-Step OWNER_MUST_DO Checklist

Follow these exact steps in order when activating live accounts:

### Step 1: Set Production Environment Variables in Hosting (Vercel / Cloudflare)
Add the following variable names (values from your respective vendor consoles):
- `VITE_PUBLIC_API_URL="https://api.genioussonu.me"`
- `VITE_PUBLIC_APP_URL="https://app.genioussonu.me"`
- `VITE_PUBLIC_SUPABASE_URL="https://auth.genioussonu.me"` (or `https://iirewsgozaaznncczqba.supabase.co`)
- `VITE_PUBLIC_SUPABASE_ANON_KEY="<your-supabase-anon-key>"`
- `VITE_PUBLIC_GOOGLE_CLIENT_ID="<your-google-oauth-client-id>"`
- `VITE_PUBLIC_GITHUB_CLIENT_ID="<your-github-oauth-client-id>"`
- `ALTCHA_HMAC_KEY="<32-byte-random-secret>"`
- `UPSTASH_REDIS_REST_URL="<your-upstash-redis-url>"`
- `UPSTASH_REDIS_REST_TOKEN="<your-upstash-redis-token>"`

### Step 2: Publish Google OAuth Consent Screen
1. Open [Google Cloud Console > OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent).
2. Change Publishing status from **Testing** to **In production**.
3. Confirm Authorized domains include `genioussonu.me`.
4. Authorized redirect URIs:
   - `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback`
   - `https://app.genioussonu.me/auth/callback`

### Step 3: Configure GitHub OAuth App
1. Open [GitHub Developer Settings > OAuth Apps](https://github.com/settings/developers).
2. Set **Authorization callback URL** to:
   - `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback`
3. Copy Client ID and Secret into Supabase Authentication > Providers > GitHub.

### Step 4: Submit Extension Hotfix v0.3.1 to Stores
1. **Chrome Web Store Developer Dashboard**:
   - Upload `release/kuracode-chrome-0.3.1.zip`.
   - Release Notes: `"Fixes account menu and authentication. Adds device-code sign-in with Google and GitHub for real-time sync. Offline local-only mode preserved."`
2. **Microsoft Partner Center (Edge Add-ons)**:
   - Upload `release/kuracode-edge-0.3.1.zip`.
   - Release Notes: `"Fixes account menu and authentication. Adds device-code sign-in with Google and GitHub for real-time sync. Offline local-only mode preserved."`
3. **Mozilla Add-on Developer Hub (AMO)**:
   - Upload `release/kuracode-firefox-0.3.1.zip`.
   - In the **Source Code** field: Upload `release/kuracode-source-0.3.1.zip`.
   - Reviewer instructions: Point to `SOURCE_BUILD_INSTRUCTIONS.md` inside source archive.

