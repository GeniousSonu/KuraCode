# Vercel

Three projects build from this repository. A push to `main` deploys them.

| Project | Team | Root directory | Address | Node |
| :--- | :--- | :--- | :--- | :--- |
| `kuracode` | `wefik-plugin` | `packages/home` | `https://kuracode.wefik.world` | 24 |
| `kuracode-api` | `kuracodeofficial-3716` | `packages/api` | `https://api.genioussonu.me`, `https://kuracode-api.vercel.app` | 22 |
| `kuracode-web` | `kuracodeofficial-3716` | `packages/web` | `https://app.genioussonu.me` | 22 |

Build commands, redirects and headers are in the `vercel.json` of each package. *Include files outside the root directory* has to be on for all three, because the packages share code.

## Settings of `kuracode`

They end up in public files. Never put a secret here.

| Name | Value |
| :--- | :--- |
| `VITE_PUBLIC_SUPABASE_URL` | the address of the Supabase project |
| `VITE_PUBLIC_SUPABASE_ANON_KEY` | its public key |
| `VITE_PUBLIC_SUPABASE_CUSTOM_DOMAIN` | only with [an address of your own](supabase-custom-domain.md) |

Without the first two the app works, but nobody can sign in. The build fails if the name of a server secret appears in its files.

## Settings of `kuracode-api`

| Name | Value |
| :--- | :--- |
| `DATABASE_URL`, or `SUPABASE_DB_PASSWORD` | the database: its whole address, or only the password. `SUPABASE_PROJECT_REF` and `SUPABASE_POOLER_HOST` replace the built-in project and host |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | to check who is signed in and to send live updates |
| `JWT_SECRET` | 32 or more random characters. Signs the extension's sessions; changing it signs every extension out |

These are needed. The rest is optional:

| Name | Value |
| :--- | :--- |
| `SUPABASE_SERVICE_ROLE_KEY` | only if *Delete account* can't remove the sign-in record without it |
| `KURACODE_PRO_MODE` | `early_access` (Pro is free, the default) or `paid` |
| `PRO_UPGRADE_URL` | where "Upgrade" leads. Without it: an email to support |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | [Upstash](07-upstash-redis.md) |
| `SENTRY_SERVER_DSN` | [Sentry](06-sentry.md) |
| `DATABASE_CA_CERT` | the text of the database certificate (Supabase, *Database → Settings → SSL Configuration*). With it the API checks that it is really talking to Supabase |
| `DISABLE_REALTIME` | any value switches live updates off |

A new setting takes effect with the next deployment.

The build applies missing database migrations before the new code goes live. If one fails, the deployment fails and the version before stays online.

## Settings of `kuracode-web`

None are needed. The project only holds the page that hands libraries over to the new address (`packages/web/old-address`).
