# Supabase Custom Domain Setup Guide (Option B - Preparation Only)

*Verified Date: November 2026*  
*Reference: [Supabase Custom Domains Documentation](https://supabase.com/docs/guides/platform/custom-domains)*

> [!IMPORTANT]
> **PREPARATION ONLY**: Do NOT activate a custom domain without the project owner's explicit decision and budget approval. Custom domains require a paid Supabase Pro plan ($25/mo) plus a Custom Domain add-on ($10/mo). The codebase is already config-driven and ready for cutover whenever approved.

---

## 1. Cost & Plan Requirements (Verified November 2026)

- **Supabase Plan Required:** Pro Plan ($25/month).
- **Custom Domain Add-on:** $10/month per custom domain.
- **Total Additional Monthly Cost:** $35/month.
- **Free Alternatives:**
  - **Option A (Recommended):** Submit Google OAuth Brand Verification (free, 2-3 business days).
  - **Option C (Implemented in Web App):** Google Identity Services (GIS) on `app.genioussonu.me` (free, immediate, eliminates the redirect domain from the account chooser).

---

## 2. Architecture & Config-Driven Design

KuraCode supports custom auth domains via environment configuration without code changes:

- **Config Variable:** `VITE_PUBLIC_SUPABASE_CUSTOM_DOMAIN` in web app / `PUBLIC_SUPABASE_CUSTOM_DOMAIN` in `@kuracode/config`.
- **Default (Unset):** Uses standard Supabase project URL (`https://iirewsgozaaznncczqba.supabase.co`).
- **When Set:** e.g., `https://auth.genioussonu.me`.
  - Web client initializes Supabase with `https://auth.genioussonu.me`.
  - OAuth redirects route through `https://auth.genioussonu.me/auth/v1/callback`.
  - Site URL and redirect allow-lists update automatically.

---

## 3. Step-by-Step Activation Procedure (When Approved)

### Step 1: Pre-Register Callback URLs (Zero-Downtime Overlap)
BEFORE activating the custom domain in Supabase, add the new callback URL to identity providers while keeping the existing callback active:

1. **Google Cloud Console:**
   - Go to **APIs & Services > Credentials** > `KuraCode Client`.
   - Under **Authorized redirect URIs**, keep `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` and add:
     ```
     https://auth.genioussonu.me/auth/v1/callback
     ```
   - Click **Save**.

2. **GitHub Developer Settings:**
   - Add `https://auth.genioussonu.me/auth/v1/callback` to your OAuth App authorization callback URLs.

---

### Step 2: Configure Cloudflare DNS
In Cloudflare DNS for `genioussonu.me`:

| Type | Name | Target / Content | Proxy Status | TTL |
| :--- | :--- | :--- | :--- | :--- |
| **CNAME** | `auth` | `iirewsgozaaznncczqba.supabase.co` | **DNS only (Gray Cloud)** | Auto |

---

### Step 3: Activate Custom Domain in Supabase Dashboard
1. Open [Supabase Dashboard](https://supabase.com/dashboard/project/iirewsgozaaznncczqba).
2. Go to **Project Settings > Custom Domains**.
3. Enter `auth.genioussonu.me` and click **Add Domain**.
4. Supabase will provision an SSL certificate via Cloudflare for SaaS and display verification TXT records.
5. Add the provided TXT verification record in Cloudflare DNS (DNS only).
6. Click **Verify Domain**. Status will change to **Active**.

---

### Step 4: Token Issuer Overlap & Validation Safety
- **JWT Issuer Transition:** When active, Supabase issues JWTs with `iss: "https://auth.genioussonu.me/auth/v1"` instead of `https://iirewsgozaaznncczqba.supabase.co/auth/v1`.
- **API Token Validation:** `@kuracode/api` validates tokens symmetrically using `SUPABASE_JWT_SECRET`. Existing sessions remain valid during the transition.
- **Extension Compatibility:** Shipped extensions continue communicating with `api.genioussonu.me` without interruption.
