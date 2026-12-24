# The services behind KuraCode

You need none of this to work on the code. `pnpm install`, then `pnpm dev:extension` or `pnpm dev:web`. Without settings the app works on the device alone, and `pnpm dev:api` starts the API with a database in memory.

## What the live service needs

| Service | What for | Guide |
| :--- | :--- | :--- |
| Vercel | Hosts the web app, the API and the product site, and holds their settings | [vercel.md](setup/vercel.md) |
| Supabase | Accounts, database, live updates | [04-supabase.md](setup/04-supabase.md) |
| GitHub | The repository, its checks and releases, and "Continue with GitHub" | [01-github.md](setup/01-github.md) |
| Google Cloud | "Continue with Google" | [02-google-cloud.md](setup/02-google-cloud.md) |
| Cloudflare | The addresses (DNS) | [03-cloudflare.md](setup/03-cloudflare.md) |

## What it can use as well

| Service | What for | Without it | Guide |
| :--- | :--- | :--- | :--- |
| Upstash | One count for rate limits | Each server instance counts for itself | [07-upstash-redis.md](setup/07-upstash-redis.md) |
| Sentry | Reports of server errors | They are in Vercel's log only | [06-sentry.md](setup/06-sentry.md) |
| UptimeRobot | An email when something is down | You hear it from people | [08-uptimerobot.md](setup/08-uptimerobot.md) |
| Extension stores | Installing with one click | People install the file by hand | [10-stores.md](setup/10-stores.md) |
| Your own address for Supabase | A nicer name on Google's sign-in page | It shows Supabase's address | [supabase-custom-domain.md](setup/supabase-custom-domain.md) |

Where the secrets are, and what to do when one leaks: [11-secret-hygiene.md](setup/11-secret-hygiene.md).

## When a service is down

- **Vercel:** the web app opens from the browser's own copy and works on the device. The extension keeps working. Sync waits.
- **Supabase:** the same, and nobody can sign in. Changes stay on the device and go up later. `https://api.genioussonu.me/readyz` answers 503.
- **Only its live updates, or more than 200 people connected on the free plan** (as of November 2026): changes arrive within 30 seconds instead of one or two.
- **Upstash:** each server instance counts attempts for itself.
