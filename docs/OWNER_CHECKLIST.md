# Owner checklist

What only you can do.

> The privacy policy and the terms were written to match what the software does. They are not legal advice. Have a lawyer read them before you charge money.

## Now: bring kuracode.wefik.world online

The site is built and waits for two settings. Until both are done, everything goes on at `app.genioussonu.me` as before.

1. **The address.** In Cloudflare, zone `wefik.world`, *DNS → Records*, add two records. There are `_vercel` records for other sites already. Keep them.

   | Type | Name | Content |
   | :--- | :--- | :--- |
   | CNAME | `kuracode` | `f10ca7c27e8272b7.vercel-dns-017.com`, proxy off ("DNS only") |
   | TXT | `_vercel` | `vc-domain-verify=kuracode.wefik.world,7d976ef0e9f7b839b72c` |

2. **Signing in.** In Supabase, *Authentication → URL Configuration*, set the Site URL to `https://kuracode.wefik.world` and add `https://kuracode.wefik.world/auth/callback` to the redirect URLs. Keep the one that is there.
3. **The switch.** Merge the pull request *Switch to kuracode.wefik.world* and [release](RELEASING.md) 0.11. From then on links and the extension use the new address, and the old one offers people to bring their library along.
4. **Sign in once with GitHub and once with Google** at `https://kuracode.wefik.world/app`. Tests can't do this. If Google says the address doesn't match, add `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback` to the client in Google Cloud.

## Soon

5. **Give up `app.genioussonu.me`.** Leave people two or three months: a library that is still there without an account can't be reached afterwards. First put the new address into [Google's consent screen](setup/02-google-cloud.md) and [GitHub's OAuth app](setup/01-github.md). Then delete the Vercel project `kuracode-web` with its domain, and the DNS record `app` in the zone `genioussonu.me` at Cloudflare, so that nobody else can take over the address. Keep `api.genioussonu.me`, because extensions up to 0.10 call it.
6. **Try deleting an account.** Sign in with a spare GitHub or Google account and choose *Account and sync → Delete account*. If KuraCode says that the name and email address are still in the sign-in service, the database doesn't let the API delete them. Then put `SUPABASE_SERVICE_ROLE_KEY` into the settings of `kuracode-api` on Vercel. Until that is done, delete such people by hand in Supabase under *Authentication → Users* when they write to you.
7. **Stores.** The texts are in `store/`. Chrome costs 5 dollars once; Edge and Firefox are free. A listing needs a privacy page that is online: use `https://kuracode.wefik.world/privacy`.
8. **GitHub settings.** The repository belongs to WEFIK-INTERNATIONAL now, so an admin of the organization has to do this: turn on *Secret scanning* and *Push protection*, and protect `main` against force pushes. Set the website in the *About* box to `https://kuracode.wefik.world`. Keep the repository public. The downloads come from its releases, and nobody could load them from a private one.
9. **Two leftover Vercel projects.** Next to `kuracode-web` and `kuracode-api` the team has `web` and `api`. They cancel every build. If no domain is attached to them, delete them.

## Before Pro costs money

10. Choose a price and a payment provider, and put the price in `docs/PRICING.md`. The [terms](../TERMS.md) promise that a price is announced first and that existing accounts keep Pro for at least 14 more days.
11. Set `PRO_UPGRADE_URL` to the checkout page and `KURACODE_PRO_MODE` to `paid` on the API project. Everybody's 14 days start with their first visit after that. Someone who pays needs a row in `subscriptions` with the status `active`: a webhook of your provider can write it, or `pnpm pro:grant <email> <days>` by hand.

---

How each service is set up, with its addresses and settings: [SETUP.md](SETUP.md).
