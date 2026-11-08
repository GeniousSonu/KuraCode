# Google Sign-In & Brand Verification Guide (google.md)

*Verified Date: November 2026*  
*Product: KuraCode*  
*Canonical Domain: `genioussonu.me`*

This document provides exact specifications and step-by-step instructions for Google OAuth branding, domain verification, and eliminating `<project-ref>.supabase.co` on the consent screen.

---

## 1. Why Google Displays `<project-ref>.supabase.co`

When a user signs in via Google OAuth on Supabase:
1. Google's consent dialog displays the domain of the initial OAuth redirect callback URL.
2. By default, Supabase projects use `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Because `<project-ref>.supabase.co` is the host of the redirect URI, Google displays that domain to users unless:
   - **Path A (Included/Standard):** The app brand ("KuraCode") is verified in Google Cloud Console, and the domain `genioussonu.me` is verified in Google Search Console. Google then displays the verified App Name ("KuraCode") and logo prominently.
   - **Path B (Custom Domain):** A Supabase custom domain (`auth.genioussonu.me`) is configured. The redirect URL becomes `https://auth.genioussonu.me/auth/v1/callback`, so Google natively displays `genioussonu.me`.

---

## 2. Branding Configuration Reference

| Field | Production Value | Note |
| :--- | :--- | :--- |
| **App Name** | `KuraCode` | Exact match with product name everywhere |
| **App Logo** | `brand/generated/oauth/google-app-logo-120x120.png` | 120x120 PNG square from master SVG |
| **Application Home Page** | `https://www.genioussonu.me/extensions/kuracode` | Product landing page |
| **Privacy Policy Link** | `https://www.genioussonu.me/extensions/kuracode/privacy` | Must be live and public |
| **Terms of Service Link** | `https://www.genioussonu.me/extensions/kuracode/terms` | Must be live and public |
| **Authorized Domains** | `genioussonu.me` | Root domain |
| **Scopes Requested** | `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` | Strictly non-sensitive identity scopes |

---

## 3. Step-by-Step Google Cloud Console Procedure (OWNER_MUST_DO)

### Step 1: Verify Domain in Google Search Console
1. Open [Google Search Console](https://search.google.com/search-console).
2. Ensure `genioussonu.me` is verified under the same Google account that owns the Google Cloud project.
3. If not already verified, add a TXT DNS record in Cloudflare:
   - Type: `TXT`
   - Name: `@`
   - Content: `google-site-verification=...`

### Step 2: Configure OAuth Branding in Google Cloud Console
1. Open [Google Cloud Console > APIs & Services > OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent).
2. Set User Type to **External**.
3. Under **App information**:
   - **App name:** `KuraCode`
   - **User support email:** Select your developer email address.
   - **App logo:** Click **Upload Logo** and select `brand/generated/oauth/google-app-logo-120x120.png`.
4. Under **App domain**:
   - **Application home page:** `https://www.genioussonu.me/extensions/kuracode`
   - **Application privacy policy link:** `https://www.genioussonu.me/extensions/kuracode/privacy`
   - **Application terms of service link:** `https://www.genioussonu.me/extensions/kuracode/terms`
5. Under **Authorized domains**:
   - Add `genioussonu.me`.
6. Under **Developer contact information**:
   - Add your email address.
7. Click **Save and Continue**.

### Step 3: Verify Scopes
1. Click **Add or Remove Scopes**.
2. Select ONLY:
   - `openid`
   - `https://www.googleapis.com/auth/userinfo.email`
   - `https://www.googleapis.com/auth/userinfo.profile`
3. Click **Update** and **Save and Continue**.
*(Do NOT select any sensitive scopes such as Google Drive or Gmail)*.

### Step 4: Publish App to Production & Submit Brand Verification
1. Under **Publishing status**, click **Publish App**.
2. Confirm the dialog to move from "Testing" to "In Production".
3. Under **Brand Verification**, click **Submit for Verification**.
4. What Google typically reviews:
   - Google checks that `genioussonu.me` is verified in Search Console.
   - Google verifies that the privacy policy and terms URLs return HTTP 200 and clearly state the app name `KuraCode`.
   - Because KuraCode uses only non-sensitive scopes, **no third-party CASA security assessment or security questionnaire is required**. Approval typically takes 1–3 business days.

---

## 4. Paid Alternative: Supabase Custom Domain

If you want the OAuth redirect URL itself to be `https://auth.genioussonu.me` instead of `https://<ref>.supabase.co`:

### Requirements & Pricing (Verified November 2026):
- **Supabase Plan:** Supabase Pro plan ($25/month).
- **Custom Domain Feature:** Included on Pro plan for 1 custom domain.
- **Cloudflare DNS:** DNS-only (Gray Cloud) CNAME required for SSL issuance.

### Implementation Steps (Config-Driven):
1. **Cloudflare DNS Record:**
   - Type: `CNAME`
   - Name: `auth`
   - Target: `iirewsgozaaznncczqba.supabase.co`
   - Proxy Status: **DNS only (Gray Cloud)**
2. **Supabase Console:**
   - Go to **Project Settings > Custom Domains**.
   - Enter `auth.genioussonu.me` and click **Add Domain**.
   - Wait for Cloudflare / Let's Encrypt certificate issuance.
3. **Google Cloud Console Update:**
   - Add Authorized redirect URI: `https://auth.genioussonu.me/auth/v1/callback`.
   - Add Authorized JavaScript origin: `https://auth.genioussonu.me`.
4. **KuraCode Config Update:**
   - In `.env.local` and Vercel Environment Variables:
     ```bash
     PUBLIC_SUPABASE_URL="https://auth.genioussonu.me"
     VITE_PUBLIC_SUPABASE_URL="https://auth.genioussonu.me"
     ```
   - The KuraCode web app and extension dynamically read `PUBLIC_SUPABASE_URL` from config with zero code refactoring required.
