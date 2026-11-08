# KuraCode Registered Redirect URIs & Authorized Origins

*Single source of truth for OAuth redirect URIs and origins.*
*Verified Date: November 2026*

## 1. OAuth Redirect URIs (Google Cloud Console Credentials)

When configuring your OAuth 2.0 Web Client in [Google Cloud Console Credentials](https://console.cloud.google.com/apis/credentials):

| Target | Redirect URI | Purpose |
| :--- | :--- | :--- |
| **Web App & Hub (Primary)** | `https://app.genioussonu.me/auth/callback` | Unified web dashboard & downloads OAuth callback |
| **Official Site Redirect** | `https://www.genioussonu.me/extensions/kuracode/auth/callback` | Canonical landing page OAuth redirect callback |
| **Supabase Auth (Required)** | `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` | Required by Supabase to complete Google sign-in |
| **Vercel Production Web App** | `https://kuracode-web.vercel.app/auth/callback` | Standalone Vercel deployment callback |
| **Chrome Extension** | `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/` | Chrome `chrome.identity.launchWebAuthFlow` callback |
| **Microsoft Edge Extension** | `https://fagdlcciolamdbbfndgjibihkgoicink.chromiumapp.org/` | Edge `chrome.identity.launchWebAuthFlow` callback |
| **Firefox Add-on** | `https://kuracodesahinurislam.extensions.allizom.org/` | Firefox WebAuthFlow callback |
| **Local Web Dev** | `http://localhost:5173/auth/callback` | Local Vite dev server |

## 2. Authorized JavaScript Origins (Google Cloud Console)

Add the following under **Authorized JavaScript origins** in Google Cloud Console:
- `https://app.genioussonu.me`
- `https://kuracode-web.vercel.app`
- `https://iirewsgozaaznncczqba.supabase.co`
- `http://localhost:5173`
- `chrome-extension://kmbodbaepkmhfeohkbfbkpmnnjfkknmg`
- `chrome-extension://fagdlcciolamdbbfndgjibihkgoicink`

## 3. Supabase Auth Configuration

In [Supabase Dashboard > Authentication > Providers > Google](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/auth/providers):
1. **Enable Google provider:** Toggle ON.
2. **Client ID:** Paste your Google OAuth Client ID (from Google Cloud Console Credentials).
3. **Client Secret:** Paste your Google OAuth Client Secret.
4. **Authorized Redirect URL in Supabase:** `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` (already matches).

In [Supabase Dashboard > Authentication > URL Configuration](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/auth/url-configuration):
- **Site URL:** `https://app.genioussonu.me`
- **Redirect URLs (Allow-list):**
  - `https://app.genioussonu.me/**`
  - `https://kuracode-web.vercel.app/**`
  - `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/**`
  - `https://fagdlcciolamdbbfndgjibihkgoicink.chromiumapp.org/**`
  - `https://kuracodesahinurislam.extensions.allizom.org/**`
  - `http://localhost:5173/**`
