# Access & Credentials Hygiene Log (ACCESS_LOG.md)

*Verified Date: November 2026*  
*Product: KuraCode*

This document audits all third-party integrations, credentials, service scopes, and where tokens are stored. In strict compliance with security rules, no secret values, connection strings, or private keys are ever stored in git or printed in logs.

---

| Secret / Key Name | Service | Scope / Role | Where Stored | Storage Classification | Git / Client Leak Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth | `openid`, `email`, `profile` | `.env.local`, Supabase Auth Dashboard | Server-Only Secret | ✔ Zero leak detected |
| `VITE_PUBLIC_GOOGLE_CLIENT_ID` | Google Cloud OAuth | Public Client ID | `.env.local`, Vercel Web Project | Public Build Var | ✔ Permitted |
| `VITE_PUBLIC_GITHUB_CLIENT_ID` | GitHub OAuth | Public Client ID (`Ov23li...`) | `.env.local`, Vercel Web Project | Public Build Var | ✔ Permitted |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth | Client Secret | `.env.local`, Vercel Server, Supabase Dashboard | Server-Only Secret | ✔ Zero leak detected |
| `VITE_PUBLIC_FIREBASE_*` | Firebase / GA4 | Analytics (`G-N1481NLLEF`) | `.env.local`, Vercel Web Project | Public Build Var | ✔ Permitted |
| `SUPABASE_DB_PASSWORD` | Supabase Postgres | Database admin / migration runner | `.env.local` | Server-Only Secret | ✔ Zero leak detected |
| `VITE_PUBLIC_SUPABASE_URL` | Supabase Cloud | API URL (`iirewsgozaaznncczqba`) | `.env.local`, Vercel Web Project | Public Build Var | ✔ Permitted |
| `VITE_PUBLIC_SUPABASE_ANON_KEY` | Supabase Cloud | Anon client key (RLS enforced) | `.env.local`, Vercel Web Project | Public Build Var | ✔ Permitted |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Cloud | Service role (RLS bypass) | `.env.local` / CI | Server-Only Secret | ✔ Zero leak detected |
| `UPTIMEROBOT_API_KEY` | UptimeRobot | Monitor query & heartbeat (`804591994`)| `.env.local`, MCP Config | Server-Only Secret | ✔ Zero leak detected |
| `SENTRY_DSN` | Sentry.io | Ingestion DSN (Org: `wefik-gx`) | `.env.local`, Server API | Server-Only Secret | ✔ Zero leak detected |
| `ALTCHA_HMAC_KEY` | ALTCHA PoW | 32-byte SHA-256 HMAC Secret | `.env.local`, Server API | Server-Only Secret | ✔ Zero leak detected |
| `RESEND_API_KEY` | Resend | Transactional Email | `.env.local` (Optional) | Server-Only Secret | ✔ Zero leak detected |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis | Redis REST Token (`assured-tortoise...`) | `.env.local` | Server-Only Secret | ✔ Zero leak detected |
| `JWT_SECRET` / `JWT_ISSUER` | JWT Signatures | Server Token Signatures (`user:20302497:726`) | `.env.local` | Server-Only Secret | ✔ Zero leak detected |

---

## Secret Hygiene Verification Evidence

1. **Client Bundle Scan (`pnpm test:client-secrets`):**
   - Scanned directories: `packages/web/dist`, `packages/extension/.output`
   - Result: 100% clean. Zero server secrets or forbidden environment keys present in compiled bundles.
2. **Git Working Tree Audit (`git status`, `git grep`):**
   - Zero committed secrets. All `.env.local` files explicitly gitignored.
3. **Planted Leak Detection Test (`pnpm test:secret-scan`):**
   - Passed cleanly. Scanner correctly traps planted tokens and halts release.
