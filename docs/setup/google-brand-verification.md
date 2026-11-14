# Google Cloud OAuth Brand Verification Guide (TASK AUTH-BRAND-001)

*Verified Date: November 2026*  
*Vendor Policy Reference: [Google Cloud OAuth Brand Verification Guidance](https://support.google.com/cloud/answer/13463073)*

---

## 1. Problem Overview

During Google Sign-In, users currently see `iirewsgozaaznncczqba.supabase.co` on the account chooser and consent screens instead of **KuraCode**.

**Root Cause:**  
Google displays the root domain of the OAuth redirect URI (`https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback`) unless:
1. **Option A (Primary Fix - Free):** The OAuth consent screen brand is submitted and verified by Google Cloud.
2. **Option C (Client-Side GIS):** The web app authenticates via Google Identity Services (GIS) on `app.genioussonu.me` and exchanges ID tokens directly with Supabase, bypassing the redirect URI domain display.
3. **Option B (Paid Supabase Add-on):** A custom domain (`auth.genioussonu.me`) is configured on Supabase.

This guide provides the exact steps the project owner must take in the Google Cloud Console to complete **Option A (Brand Verification)**.

---

## 2. Prerequisites Verified in Codebase

All assets and URLs required by Google are verified, live, and compliant with `CONTENT-TRUTH-001`:

| Field | Canonical Value | Status / Location |
| :--- | :--- | :--- |
| **App Name** | `KuraCode` | Exact brand name across site & manifests |
| **Support Email** | `talk2sahinur@gmail.com` | Unified single support email from config |
| **Developer Contact** | `talk2sahinur@gmail.com` | Owner developer contact email |
| **App Logo** | 120x120 PNG | `brand/generated/oauth/google-app-logo-120x120.png` |
| **Application Home Page** | `https://app.genioussonu.me` | Live (HTTP 200), describes app features |
| **Privacy Policy Link** | `https://app.genioussonu.me/privacy` | Live (HTTP 200), on verified domain, zero trackers |
| **Terms of Service Link** | `https://app.genioussonu.me/terms` | Live (HTTP 200), on verified domain |
| **Authorized Domain** | `genioussonu.me` | Root domain containing all subdomains |
| **Search Console Verification**| `genioussonu.me` | Verified via DNS TXT record in Cloudflare |
| **OAuth Scopes** | `openid`, `email`, `profile` | Strictly non-sensitive identity scopes only |

---

## 3. Owner Console Steps (Click Paths & Values)

Execute these steps in the Google Cloud Console:

### Step 1: Open OAuth Consent Screen Branding
1. Sign in to [Google Cloud Console](https://console.cloud.google.com/) using the account that owns `genioussonu.me` in Search Console.
2. In the top project selector, select the project containing client ID `606145653297-cuppiufpeh2h977h5csd3vbofdlqlgj7.apps.googleusercontent.com` (Project: `KuraCode`).
3. In the left navigation, click **APIs & Services** > **OAuth consent screen**.
4. In the **App information** section:
   - **App name:** `KuraCode`
   - **User support email:** Select `talk2sahinur@gmail.com`
   - **App logo:** Click **Browse** and upload `brand/generated/oauth/google-app-logo-120x120.png` (120x120 PNG from repo).
5. In the **App domain** section:
   - **Application home page:** `https://app.genioussonu.me`
   - **Application privacy policy link:** `https://app.genioussonu.me/privacy`
   - **Application terms of service link:** `https://app.genioussonu.me/terms`
6. In the **Authorized domains** section:
   - Click **+ Add Domain** and enter: `genioussonu.me`
7. In the **Developer contact information** section:
   - **Email addresses:** `talk2sahinur@gmail.com`
8. Click **Save and Continue**.

---

### Step 2: Validate Scopes
1. On the **Scopes** page, verify that only non-sensitive scopes are present:
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `openid`
2. **Do NOT add any sensitive or restricted scopes** (e.g. Google Drive, Gmail, Calendar). Because KuraCode uses only basic identity scopes, security assessment audits (CASA / Tier 2) are **NOT** required.
3. Click **Save and Continue**.

---

### Step 3: Set Publishing Status to Production
1. In the **OAuth consent screen** overview, check **Publishing status**.
2. If status is **Testing**, click **Publish App** and confirm.
3. Status changes to **In production**.

---

### Step 4: Submit for Brand Verification
1. Under the **OAuth consent screen** dashboard, click **Submit for Verification**.
2. When prompted for details:
   - **App Name / Justification:**  
     > KuraCode is an offline-first code snippet manager and developer workspace. We request only basic identity scopes (`openid`, `email`, `profile`) to authenticate developers and sync their snippets. The home page, privacy policy, and terms are hosted on our verified domain `genioussonu.me`.
3. Submit the request.
4. Google will display **Verification in progress**.

---

### Step 5: Email Response & Approval Timeline
1. Within 24-48 hours, Google Trust & Safety sends an automated acknowledgement to `talk2sahinur@gmail.com`.
2. If Google requests verification of domain ownership, confirm that `genioussonu.me` is verified in Google Search Console under your Google account.
3. **Expected Timeline:** 2 to 3 business days for non-sensitive identity scope brand verification.
4. **Before Approval:** Users see the callback root domain `iirewsgozaaznncczqba.supabase.co` on the Google account chooser screen.
5. **After Approval:** Google displays **KuraCode** with the uploaded 120x120 logo on all sign-in and consent dialogs.
