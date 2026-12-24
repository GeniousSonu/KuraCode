# Owner checklist

What only you can do. Nothing here blocks the web app or the API: a push to `main` deploys both.

> The privacy policy and the terms were written to match what the software does. They are not legal advice. Have a lawyer read them before you charge money.

## Now

1. **Release the extension.** Until then people who download it get 0.9.1, which keeps working with the new server. `pnpm bump minor` prepares everything and prints the next three commands: commit, tag, push the tag. GitHub then tests and builds it and publishes the files. When they are there, `git push origin main` brings them to the download pages. More in [RELEASING.md](RELEASING.md).
2. **Put the product site online** (`kuracode.wefik.world`). In Vercel: *Add New → Project*, import this repository, set *Root Directory* to `packages/home` and leave *Include files outside the root directory* on. `vercel.json` has the rest; choose Node 24 in the project settings. Then add a DNS record: `CNAME`, `kuracode`, `cname.vercel-dns.com`.
3. **Sign in once with GitHub and once with Google** at `app.genioussonu.me`. Tests can't do this. If Google says the address doesn't match, add `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` to the client in Google Cloud. In Supabase, *Authentication → URL Configuration* has to allow `https://app.genioussonu.me/auth/callback`.

## Soon

4. **Complete account deletion.** With `SUPABASE_SERVICE_ROLE_KEY` in the API's environment on Vercel, *Erase account* also removes the sign-in record. Without it the data goes and the record stays until you delete it in Supabase, and people are told to write to support for that.
5. **Stores.** The texts are in `store/`. Chrome costs 5 dollars once; Edge and Firefox are free. A listing needs a privacy page that is online: use `https://app.genioussonu.me/privacy` until the product site is up.
6. **GitHub settings.** Turn on *Secret scanning* and *Push protection*, and protect `main` against force pushes.

## Before Pro costs money

7. Choose a price and a payment provider, and put the price in `docs/PRICING.md`. The [terms](../TERMS.md) promise that a price is announced first and that existing accounts keep Pro for at least 14 more days.
8. Set `PRO_UPGRADE_URL` to the checkout page and `KURACODE_PRO_MODE` to `paid` on the API project. Everybody's 14 days start with their first visit after that. Someone who pays needs a row in `subscriptions` with the status `active`: a webhook of your provider can write it, or `pnpm pro:grant <email> <days>` by hand.

---

## Historical checklist (earlier releases)

The sections below document actions taken for releases 0.7.0 through 0.9.1 and are kept for reference.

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

## 0.8 Sync v2, Security Hardening & v0.9.0 Production Readiness

Release `v0.9.0` promotes Sync Protocol v2, tenant-isolated SQL sync, verified JWT/Supabase authentication, local-only credential protection, `alarms` background sync, web editing UI, and Supabase keep-alive automation.

### Vercel `kuracode-api` Environment Variables (REQUIRED before API works cleanly):
Probing `https://api.genioussonu.me/readyz` returned HTTP 503 (`database: not_configured`). In **Vercel Dashboard -> `kuracode-api` -> Settings -> Environment Variables (Production)**:
1. Verify `JWT_SECRET` is set (32+ random characters; required for extension sign-in & bearer tokens).
2. Verify `DATABASE_URL` or `SUPABASE_DB_PASSWORD` (with `SUPABASE_PROJECT_REF=iirewsgozaaznncczqba`, `SUPABASE_POOLER_HOST=aws-0-ap-southeast-1.pooler.supabase.com`) is set.
3. Verify `SUPABASE_URL` + `SUPABASE_ANON_KEY` (or `PUBLIC_SUPABASE_URL` + `PUBLIC_SUPABASE_ANON_KEY`) are set.
4. Trigger a Production redeployment (automatic on git push if connected, or click **Deployments -> Redeploy**) so `/readyz` returns HTTP 200.

### GitHub Actions Keep-Alive Secrets (`Settings -> Secrets and variables -> Actions`):
1. Ensure `SUPABASE_DB_PASSWORD` (or `DATABASE_URL`), `PUBLIC_SUPABASE_URL`, and `PUBLIC_SUPABASE_ANON_KEY` are configured so `.github/workflows/supabase-keepalive.yml` keeps Postgres active.
2. Optionally set `SUPABASE_SERVICE_ROLE_KEY` and `UPTIMEROBOT_HEARTBEAT_URL` for full PostgREST read-back and external dead-man alerts.

### Database Migrations Status:
- Applied cleanly to Supabase (`iirewsgozaaznncczqba`): `20261214000001_sync_v2.sql`, `20261214000002_keepalive_heartbeat.sql`, and RLS recursion guards.

### Store Packages for v0.9.0:
- **Chrome Web Store**: Upload `release/kuracode-chrome-0.9.0.zip` (note: declare the `alarms` permission justification in `store/chrome/en/listing.md`).
- **Microsoft Edge Add-ons**: Upload `release/kuracode-edge-0.9.0.zip`.
- **Firefox AMO**: Upload `release/kuracode-firefox-0.9.0.zip` and attach `release/kuracode-source-0.9.0.zip`.
- **Release Notes**:
  > Sync Protocol v2 with incremental revision cursors and client-clock conflict resolution, automatic 1-hour token refresh and 1-minute MV3 background alarms sync, tenant isolation and credential-pattern local-only protection, and web snippet editing & pinning.

---

## 0.7 Production Verification & Real Database Persistence (TASK FIX-SYNC-ROOT-001 / v0.8.0)

TASK `FIX-SYNC-ROOT-001` delivers true persistent cloud database synchronization, stateless JWT device session authentication across multi-container serverless runtimes, database RLS recursion fixes, and end-to-end sync health diagnostics (C1..C12).

### Database Migration Status:
- Migration `docs/setup/supabase-migration-FIX-RLS-RECURSION.sql` applied directly to Supabase (`iirewsgozaaznncczqba`).
- `is_workspace_member`, `can_edit_workspace`, and `is_workspace_admin` declared `SECURITY DEFINER` resolving `42P17` infinite recursion.
- Added default sequence `sync_change_log_seq` to `sync_change_log.seq`.
- Direct PostgreSQL queries verified: inserts and queries execute cleanly on `public.workspaces`, `public.snippets`, and `public.sync_change_log`.

### Owner Live Production Checklist (Zero Passwords Handled by Agent):
1. **Sign in on Web App**: Navigate to `https://app.genioussonu.me` and sign in.
2. **Connect Browser Extension**: Open extension popup, click "Sign In", approve device on web app. Observe immediate connection (no "Not connected (Local-only)" drop).
3. **Verify Persistent Cloud Sync**:
   - Save snippet via extension popup.
   - Open Web App on another browser or device: snippet appears within 2 seconds.
   - Edit snippet in Web App: changes appear in Extension immediately.
4. **Sync Health & Diagnostics**:
   - Open Web App Profile -> click "Sync Health & Diagnostics".
   - Confirm Cloud API Host is `api.genioussonu.me`, PostgreSQL DB is Connected, and metrics display active counts.
   - In Extension Options -> Click "Copy Sync Diagnostics" to copy telemetry.

### Store Packages for v0.8.0:
- **Chrome Web Store**: Upload `release/kuracode-chrome-0.8.0.zip`
- **Microsoft Edge Add-ons**: Upload `release/kuracode-edge-0.8.0.zip`
- **Firefox AMO**: Upload `release/kuracode-firefox-0.8.0.zip` and attach source `release/kuracode-source-0.8.0.zip`
- **Release Notes**:
  > Real-time persistent cloud synchronization between the web app and browser extension. Multi-device sync, stateless device session persistence, and sync health diagnostics.

---

## 0.6 Production Verification & Store Submission (TASK FIX-WORKSPACE-SYNC-001 / v0.7.0)

TASK `FIX-WORKSPACE-SYNC-001` delivers strict workspace isolation, synchronized workspace collections, and automatic bidirectional synchronization between the browser extension and web application.

### Database Hardening Status:
- Migration `docs/setup/supabase-migration-WORKSPACESYNC-001.sql` was executed and verified directly on the production Supabase PostgreSQL instance (`iirewsgozaaznncczqba`).
- Added `is_personal`, `deleted_at`, unique partial index on Personal space, deletion prevention triggers, and `sync_change_log`.
- Zero quarantined rows (quarantine table clean).

### Owner Live Production Checklist (Zero Passwords Handled by Agent):
1. **Sign in on Web App**: Navigate to `https://app.genioussonu.me` and sign in.
2. **Connect Browser Extension**: Open extension popup, click "Sign In", and approve the device request on the web app.
3. **Verify Personal Workspace Sync**: Save 5 snippets in Personal space via the extension; refresh/view the web app: all 5 appear under Personal Space immediately.
4. **Create Workspace on Web**: Click "+ New Workspace" on web app, create "Team Alpha", and add 1 snippet. Open extension: "Team Alpha" appears in workspace dropdown with the 1 snippet.
5. **Create Workspace on Extension**: In extension dropdown, click "+ Create workspace...", create "Beta Project", and add 1 snippet. View web app: "Beta Project" appears with the 1 snippet.
6. **Verify Strict Isolation**: Switch workspaces on either surface; confirm each workspace displays ONLY its own snippets (zero cross-tenant or cross-workspace leakage).
7. **Verify Mutation Propagation**: Edit snippet title or tags in extension, or soft-delete on web; observe changes propagate within 2 seconds without clicking manual sync.

### Store Packages & Notes for v0.7.0:
- **Chrome Web Store**: Upload `release/kuracode-chrome-0.7.0.zip`
- **Microsoft Edge Add-ons**: Upload `release/kuracode-edge-0.7.0.zip`
- **Firefox AMO**: Upload `release/kuracode-firefox-0.7.0.zip` and attach `release/kuracode-source-0.7.0.zip`
- **Release Notes for Users & Reviewers**:
  > Workspaces and snippets now stay in sync between the extension and the web app. Each workspace keeps its own snippets, and changes appear automatically.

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
| **TXT** | `_vercel` | `vc-domain-verify=app.genioussonu.me,d85e2cf9dac4c65b0868` | N/A | Auto | Domain ownership verification for `app.genioussonu.me` on Vercel |
| **CNAME** | `api` | `cname.vercel-dns.com` | **DNS only (Gray Cloud)** | Auto | Routes `api.genioussonu.me` to standalone API project `kuracode-api` on Vercel |
| **TXT** | `_vercel` | `vc-domain-verify=api.genioussonu.me,18d307a9c6b48c054f7a` | N/A | Auto | Domain ownership verification for `api.genioussonu.me` on `kuracode-api` (UPDATE: replace old dda8550e5841464ba4a7) |
| **CNAME** | `auth` | `iirewsgozaaznncczqba.supabase.co` | **DNS only (Gray Cloud)** | Auto | Optional: Custom auth domain for Supabase (or use direct .supabase.co) |
| **CNAME** | `status` | `stats.uptimerobot.com` | **DNS only (Gray Cloud)** | Auto | Custom domain for UptimeRobot status page |

### Verification Command:
```bash
dig +short app.genioussonu.me
dig +short api.genioussonu.me
bash scripts/post-deploy-smoke.sh
```
*Expected:* Resolves to `cname.vercel-dns.com` and your verification token.

### Vercel Standalone API Project (`kuracode-api`) Status:
- **Project Name:** `kuracode-api` (Project ID: `prj_k2dPYUn6XIvHATUcWYuIMBC3Gcq1`)
- **Status:** Provisioned, connected to GitHub `GeniousSonu/KuraCode`, all 15 environment secrets synchronized.
- **Root Directory:** `packages/api`
- **Node.js Version:** `22.x`
- **Build Command:** `pnpm run build` (outputs pre-bundled `api/index.js`)
- **Assigned Domain:** `api.genioussonu.me`
- **Action Required by Owner in Cloudflare**:
  In Cloudflare DNS for `genioussonu.me`:
  Edit the TXT record for `_vercel` that currently has value `vc-domain-verify=api.genioussonu.me,dda8550e5841464ba4a7` and update it to:
  `vc-domain-verify=api.genioussonu.me,18d307a9c6b48c054f7a`
  Once saved in Cloudflare, Vercel will immediately verify the domain and issue SSL.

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

### 3.2 Google Auth Platform & Branding Setup (Option A - Primary Fix)
1. Open [Google Cloud Console > APIs & Services > OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent) for project `KuraCode`.
2. Under **App information**:
   - **App name:** `KuraCode` (Exact name)
   - **User support email:** Select `talk2sahinur@gmail.com`
   - **App logo:** Click **Upload Logo** and upload `brand/generated/oauth/google-app-logo-120x120.png` (exact 120x120 square PNG).
3. Under **App domain**:
   - **Application home page:** `https://app.genioussonu.me`
   - **Application privacy policy link:** `https://app.genioussonu.me/privacy`
   - **Application terms of service link:** `https://app.genioussonu.me/terms`
4. Under **Authorized domains**:
   - Add `genioussonu.me`.
5. Under **Developer contact information**:
   - Enter `talk2sahinur@gmail.com`.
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

