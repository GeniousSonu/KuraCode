# KuraCode Agent Access Log & Credential Tracking (ACCESS_LOG.md)

*Updated: November 2026*
*Strict Invariant: NEVER record actual secret values, tokens, or keys in this file.*

---

## 1. Credentials Used During Automation & Deployment

| Service | Credential Name | Scope / Permissions | Where Stored | Storage Role |
| :--- | :--- | :--- | :--- | :--- |
| **Vercel** | CLI Device OAuth Token | `kuracodeofficial-3716` team scope | Local Vercel CLI cache (`%APPDATA%/com.vercel.cli/Data/auth.json`) | Project creation, configuration & production deployment |
| **Vercel** | Deployment Protection Bypass Secret | Automation test bypass | Vercel Project Settings (automated verification) | Automated verification via `vercel curl` |
| **Google Cloud** | OAuth 2.0 Web Client ID | `openid`, `email`, `profile` | Vercel Environment Variables (`VITE_PUBLIC_GOOGLE_CLIENT_ID`), `.env.local` | Public client authentication |
| **Google Cloud** | OAuth 2.0 Client Secret | Token exchange | `.env.local`, Supabase Auth Provider settings | Server/backend token exchange (NEVER in client) |
| **Google Cloud** | Cloud API Key | Google APIs | `.env.local` | Developer console API calls |
| **Supabase** | Project URL & Anon/Publishable Key | Public database queries (RLS enforced) | Vercel Environment Variables, `.env.local` | Public client data access via PostgREST |
| **Supabase** | PostgreSQL Database Password | Admin DDL / Migrations | `.env.local` | Applying database schema and RLS policies |
| **GitHub** | Git Credentials / SSH | `GeniousSonu/KuraCode` push | Git Credential Manager / Agent | Committing code & pushing to `main` branch |

---

## 2. Post-Launch Revocation & Rotation Checklist (Owner Only)

After initial store release and launch verification, the owner should run through this checklist to minimize exposure:

- [ ] **Rotate Supabase Database Password:**
  - Where: [Supabase Dashboard > Project Settings > Database](https://supabase.com/dashboard/project/iirewsgozaaznncczqba/settings/database).
  - Action: Click **Reset database password** once all migrations are verified. The web app and extension only use the publishable anon key and do NOT need the database password.
- [ ] **Review Vercel CLI Tokens:**
  - Where: [Vercel Dashboard > Account Settings > Tokens](https://vercel.com/account/tokens).
  - Action: Revoke any temporary CLI tokens created during initial setup if not needed for local CLI commands.
- [ ] **Google Cloud OAuth Consent Screen Verification:**
  - Where: [Google Cloud Console > APIs & Services > OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent).
  - Action: Complete app branding verification and publish app from "Testing" to "Production" when ready for external users.
- [ ] **Audit Cloudflare DNS Records:**
  - Where: [Cloudflare Dashboard > DNS](https://dash.cloudflare.com/).
  - Action: Verify `app.genioussonu.me` CNAME is DNS-only and `_vercel` TXT record is active.
- [ ] **Verify Zero Leaks in Repository:**
  - Run: `node --experimental-strip-types scripts/test-planted-secret.ts && node --experimental-strip-types scripts/verify-client-secrets.ts`.

