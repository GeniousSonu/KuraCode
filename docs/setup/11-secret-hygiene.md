# Secrets

| Secret | Where it is |
| :--- | :--- |
| Database password, `JWT_SECRET`, `service_role` key, Upstash token | Vercel, project `kuracode-api`, *Settings → Environment Variables* |
| Client secrets of GitHub and Google | Supabase, *Authentication → Providers* |
| Store keys | GitHub, *Settings → Environments* |

None of them belongs in the repository, in a chat or in a setting that starts with `VITE_`. The commit hook stops additions that look like keys, every push is searched again on GitHub, and the web app's build fails if the name of a server secret gets into its files.

Turn on two-step sign-in for GitHub, Google, Supabase, Vercel, Cloudflare and the stores.

## When one leaks

1. Make a new one where the old one came from, put it in its place and deploy again. That is what stops the misuse; removing it from the repository's history can wait.
   - Database password: Supabase, *Database → Settings*
   - `JWT_SECRET`: `openssl rand -base64 48`. Every extension has to sign in again
   - Client secret: GitHub or Google, then Supabase
2. Look for what you don't recognize: Supabase's logs, new accounts, commits and releases.
3. If the repository or a store key was involved, set `RELEASE_FROZEN` to `true` until it is sorted out ([RELEASING.md](../RELEASING.md)).
