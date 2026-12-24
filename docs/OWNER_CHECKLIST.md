# Owner checklist

What only you can do.

> The privacy policy and the terms were written to match what the software does. They are not legal advice. Have a lawyer read them before you charge money.

## Now

1. **Release 0.11** ([RELEASING.md](RELEASING.md)), so that the extension uses `kuracode.wefik.world` too.
2. **Sign in once with GitHub and once with Google** at `https://kuracode.wefik.world/app`. Tests can't do this. If Google says the address doesn't match, add `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` to the client in Google Cloud.

## Soon

3. **Give up `app.genioussonu.me`.** Leave people two or three months: a library that is still there without an account can't be reached afterwards. First put the new address into [Google's consent screen](setup/02-google-cloud.md) and [GitHub's OAuth app](setup/01-github.md). Then delete the Vercel project `kuracode-web` with its domain, and the DNS record `app` in the zone `genioussonu.me` at Cloudflare, so that nobody else can take over the address. Keep `api.genioussonu.me`, because extensions up to 0.10 call it.
4. **Try deleting an account.** Sign in with a spare GitHub or Google account and choose *Account and sync → Delete account*. If KuraCode says that the name and email address are still in the sign-in service, the database doesn't let the API delete them. Then put `SUPABASE_SERVICE_ROLE_KEY` into the settings of `kuracode-api` on Vercel. Until that is done, delete such people by hand in Supabase under *Authentication → Users* when they write to you.
5. **Stores.** The texts are in `store/`. Chrome costs 5 dollars once; Edge and Firefox are free. A listing needs a privacy page that is online: use `https://kuracode.wefik.world/privacy`.
6. **GitHub settings.** The repository belongs to WEFIK-INTERNATIONAL now, so an admin of the organization has to do this: turn on *Secret scanning* and *Push protection*, and protect `main` against force pushes. Set the website in the *About* box to `https://kuracode.wefik.world`. Keep the repository public. The downloads come from its releases, and nobody could load them from a private one.
7. **Two leftover Vercel projects.** Next to `kuracode-web` and `kuracode-api` the team has `web` and `api`. They cancel every build. If no domain is attached to them, delete them.

## Before Pro costs money

8. Choose a price and a payment provider, and put the price in `docs/PRICING.md`. The [terms](../TERMS.md) promise that a price is announced first and that existing accounts keep Pro for at least 14 more days.
9. Set `PRO_UPGRADE_URL` to the checkout page and `KURACODE_PRO_MODE` to `paid` on the API project. Everybody's 14 days start with their first visit after that. Someone who pays needs a row in `subscriptions` with the status `active`: a webhook of your provider can write it, or `pnpm pro:grant <email> <days>` by hand.

---

How each service is set up, with its addresses and settings: [SETUP.md](SETUP.md).
