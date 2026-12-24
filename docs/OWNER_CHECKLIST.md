# Owner checklist

What only you can do. Nothing here blocks the web app or the API: a push to `main` deploys both.

> The privacy policy and the terms were written to match what the software does. They are not legal advice. Have a lawyer read them before you charge money.

## Now

1. **Put the product site online** (`kuracode.wefik.world`). In Vercel: *Add New → Project*, import `WEFIK-INTERNATIONAL/KuraCode`, set *Root Directory* to `packages/home` and leave *Include files outside the root directory* on. `vercel.json` has the rest; choose Node 24 in the project settings. Then add a DNS record: `CNAME`, `kuracode`, `cname.vercel-dns.com`.
2. **Sign in once with GitHub and once with Google** at `app.genioussonu.me`. Tests can't do this. If Google says the address doesn't match, add `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` to the client in Google Cloud. In Supabase, *Authentication → URL Configuration* has to allow `https://app.genioussonu.me/auth/callback`.

## Soon

3. **Complete account deletion.** With `SUPABASE_SERVICE_ROLE_KEY` in the API's environment on Vercel, *Erase account* also removes the sign-in record. Without it the data goes and the record stays until you delete it in Supabase, and people are told to write to support for that.
4. **Stores.** The texts are in `store/`. Chrome costs 5 dollars once; Edge and Firefox are free. A listing needs a privacy page that is online: use `https://app.genioussonu.me/privacy` until the product site is up.
5. **GitHub settings.** The repository belongs to WEFIK-INTERNATIONAL now, so an admin of the organization has to do this: turn on *Secret scanning* and *Push protection*, and protect `main` against force pushes. Keep the repository public. The downloads come from its releases, and nobody could load them from a private one.
6. **Two leftover Vercel projects.** Next to `kuracode-web` and `kuracode-api` the team has `web` and `api`. They cancel every build. If no domain is attached to them, delete them.

## Before Pro costs money

7. Choose a price and a payment provider, and put the price in `docs/PRICING.md`. The [terms](../TERMS.md) promise that a price is announced first and that existing accounts keep Pro for at least 14 more days.
8. Set `PRO_UPGRADE_URL` to the checkout page and `KURACODE_PRO_MODE` to `paid` on the API project. Everybody's 14 days start with their first visit after that. Someone who pays needs a row in `subscriptions` with the status `active`: a webhook of your provider can write it, or `pnpm pro:grant <email> <days>` by hand.

---

How each service is set up, with its addresses and settings: [SETUP.md](SETUP.md).
