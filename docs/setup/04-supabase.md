# Supabase

Accounts, the database and live updates. The project is [iirewsgozaaznncczqba](https://supabase.com/dashboard/project/iirewsgozaaznncczqba), in Singapore, next to the API.

## Sign-in

- *Authentication → URL Configuration*
  - Site URL: `https://kuracode.wefik.world`
  - Redirect URLs: `https://kuracode.wefik.world/auth/callback`, `https://app.genioussonu.me/auth/callback` (until the old address is removed), and for development `http://localhost:5173/auth/callback`
- *Authentication → Providers*: GitHub and Google are on, each with its client ID and secret from [GitHub](01-github.md) and [Google](02-google-cloud.md)

The extension has no addresses of its own here. It shows a code, and the person approves it in the web app.

## Database

`supabase/migrations` holds the tables. The production build of the API applies what is missing, on a new project from the first file on. Each file goes in completely or not at all, and a failed one stops the deployment. When everything is there, `https://api.genioussonu.me/readyz` says `"schema":{"status":"current"`.

By hand: put `DATABASE_URL` into `.env.local` and run `pnpm db:migrate`.

Browsers can't read the tables. Their roles (`anon`, `authenticated`) have no rights on them, and row-level security is on behind that. Only the API reads and writes, after checking who asks.

## Keys

| Key | Goes to |
| :--- | :--- |
| Project URL and `anon` key | `kuracode` and `kuracode-api`. They are public by design |
| `service_role` key | `kuracode-api` only. It can do everything |
| Database password | `kuracode-api` only |

Which setting each one goes into: [vercel.md](vercel.md).

## The free plan

Supabase pauses a free project after 7 days without use. `.github/workflows/supabase-keepalive.yml` prevents it: three times a day it asks the API, which writes one row. If that fails it opens an issue.

GitHub stops scheduled jobs after 60 days without a commit. If the repository goes quiet for that long, start *Supabase Keep-Alive* by hand under *Actions*, or move to the paid plan, which never pauses.

The free plan holds 500 MB and 200 people connected at the same time (as of November 2026).
