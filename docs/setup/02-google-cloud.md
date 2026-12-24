# Google

"Continue with Google" runs through Supabase, so Google only has to know Supabase's address. Everything is in the project *KuraCode* in the [Google Cloud console](https://console.cloud.google.com/).

## The client

*APIs & Services → Credentials → KuraCode Client*, type *Web application*:

- Authorized redirect URI: `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback`
- Client ID: `606145653297-cuppiufpeh2h977h5csd3vbofdlqlgj7.apps.googleusercontent.com`

The client ID and its secret go into Supabase under *Authentication → Providers → Google*. Other addresses in that list, such as those ending in `chromiumapp.org`, are left over from earlier versions and can go.

## The page people see

Until Google has checked the brand, it says "to continue to iirewsgozaaznncczqba.supabase.co". The check is free:

1. In [Search Console](https://search.google.com/search-console), with the same Google account, `genioussonu.me` has to be verified. If it isn't, add the TXT record it shows at Cloudflare.
2. *OAuth consent screen*: name `KuraCode`, logo `brand/generated/oauth/google-app-logo-120x120.png`, home page `https://app.genioussonu.me`, privacy policy `https://app.genioussonu.me/privacy`, terms `https://app.genioussonu.me/terms`, authorized domain `genioussonu.me`.
3. Scopes: only `openid`, `userinfo.email` and `userinfo.profile`. With these Google asks for no security assessment.
4. *Publish app*, then *Submit for verification*.

If Google insists on proof for Supabase's address too, the way left is [an address of your own](supabase-custom-domain.md), which costs money.
