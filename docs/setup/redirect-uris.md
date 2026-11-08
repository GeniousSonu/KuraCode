# KuraCode Registered Redirect URIs & Authorized Origins

*Single source of truth for OAuth redirect URIs and origins.*
*Verified Date: November 2026*

## 1. OAuth Redirect URIs (Google Cloud Console Credentials)

When configuring your OAuth 2.0 Web Client in [Google Cloud Console Credentials](https://console.cloud.google.com/apis/credentials):

| Target | Redirect URI | Purpose |
| :--- | :--- | :--- |
| **Web App (Host-Split)** | `https://kuracode.genioussonu.me/auth/callback` | Functional web dashboard OAuth callback |
| **Official Site Redirect** | `https://www.genioussonu.me/extensions/kuracode/auth/callback` | Canonical landing page OAuth redirect callback |
| **Supabase Auth (Primary)** | `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` | Required by Supabase to complete Google sign-in |
| **Custom Domain Web App (Legacy)** | `https://app.genioussonu.me/auth/callback` | Product hub / legacy web OAuth callback |
| **Vercel Production Web App** | `https://kuracode-web.vercel.app/auth/callback` | Standalone Vercel deployment callback |
| **Chrome / Edge Extension** | `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/` | `chrome.identity.launchWebAuthFlow` callback |
| **Firefox Add-on** | `https://kuracodesahinurislam.extensions.allizom.org/` | Firefox WebAuthFlow callback |
| **Local Web Dev** | `http://localhost:5173/auth/callback` | Local Vite dev server |

## 2. Authorized JavaScript Origins (Google Cloud Console)

Add the following under **Authorized JavaScript origins** in Google Cloud Console:
- `https://kuracode.genioussonu.me`
- `https://app.genioussonu.me`
- `https://kuracode-web.vercel.app`
- `https://iirewsgozaaznncczqba.supabase.co`
- `http://localhost:5173`
- `chrome-extension://kmbodbaepkmhfeohkbfbkpmnnjfkknmg`

## 3. Supabase Auth Configuration

31: In [Supabase Dashboard > Authentication > Providers > Google](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/auth/providers):
1. **Enable Google provider:** Toggle ON.
2. **Client ID:** Paste your Google OAuth Client ID (from Google Cloud Console Credentials).
3. **Client Secret:** Paste your Google OAuth Client Secret.
4. **Authorized Redirect URL in Supabase:** `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` (already matches).

In [Supabase Dashboard > Authentication > URL Configuration](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/auth/url-configuration):
- **Site URL:** `https://kuracode.genioussonu.me` (or `https://app.genioussonu.me` during transition)
- **Redirect URLs (Allow-list):**
  - `https://kuracode.genioussonu.me/**`
  - `https://app.genioussonu.me/**`
  - `https://kuracode-web.vercel.app/**`
  - `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/**`
  - `https://kuracodesahinurislam.extensions.allizom.org/**`
  - `http://localhost:5173/**`
