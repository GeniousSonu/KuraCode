# An address of your own for Supabase

Optional, and it costs money: Supabase's Pro plan (25 dollars a month) and the custom domain (10 dollars a month), as of November 2026. People who sign in with Google then read `auth.genioussonu.me` instead of `iirewsgozaaznncczqba.supabase.co`. Try [Google's free check](02-google-cloud.md) first.

1. Google: add `https://auth.genioussonu.me/auth/v1/callback` to the client's redirect URIs and keep the old one. GitHub knows only one address, so change it at step 5.
2. Cloudflare: `CNAME`, `auth`, `iirewsgozaaznncczqba.supabase.co`, proxy off.
3. Supabase, *Project Settings → Custom Domains*: add `auth.genioussonu.me`, set the TXT record it shows, and activate it.
4. In `packages/home/vercel.json` add `https://auth.genioussonu.me` to `connect-src`, and in the test that pins it (`packages/web/test/addresses.test.ts`). Otherwise the browser blocks it.
5. In the Vercel project `kuracode` set `VITE_PUBLIC_SUPABASE_CUSTOM_DOMAIN` to `https://auth.genioussonu.me`, push, and change the address at GitHub.
6. Sign in once with each.
