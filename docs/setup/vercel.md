# Vercel Monorepo Deployment Guide for KuraCode Web App

This guide documents how to deploy the KuraCode web application (`packages/web`) on Vercel as a single standalone project within the monorepo, following Vercel's official monorepo best practices (without experimental multi-services).

---

## 0. Active Live Deployment Status

- **Project Name:** `kuracode-web`
- **Project ID:** `prj_Y2R2JCtWuXW716zyFMI04SXGCHkq`
- **Team:** `kuracodeofficial-3716` (`team_Zk3UelvnClGxZZOv9pSxKQ2k`)
- **Git Connected:** `GeniousSonu/KuraCode` (`main` branch)
- **Framework:** `vite` | **Root Directory:** `packages/web`
- **Live Production URL:** [https://kuracode-web.vercel.app](https://kuracode-web.vercel.app)
- **Deployment URL:** [https://kuracode-4lthfsp0a-kuracodeofficial-3716.vercel.app](https://kuracode-4lthfsp0a-kuracodeofficial-3716.vercel.app)
- **Inspector URL:** [https://vercel.com/kuracodeofficial-3716/kuracode-web/Gm6hA8D6twmgsc6X7dkrJZW8qPaJ](https://vercel.com/kuracodeofficial-3716/kuracode-web/Gm6hA8D6twmgsc6X7dkrJZW8qPaJ)
- **Verification Evidence:** `docs/agent/evidence/deploy/2026-11-07-vercel-kuracode-web.json` (HTTP 200, all security headers verified, SPA routing `/setup` verified).

---

## 1. Vercel Project Settings

When importing the repository into Vercel, configure the following project settings:

| Setting | Value | Notes |
| :--- | :--- | :--- |
| **Framework Preset** | `Vite` | Auto-detected from `packages/web` |
| **Root Directory** | `packages/web` | Select the `packages/web` folder |
| **Include source files outside Root Directory** | **Checked / Enabled** *(Default)* | **Required** for pnpm to resolve monorepo root, `pnpm-lock.yaml`, and workspace packages (such as `@kuracode/config`) |
| **Build Command** | `pnpm run build` | Defined in `packages/web/vercel.json` (runs Vite build & client secret audit) |
| **Output Directory** | `dist` | Default Vite build directory |
| **Install Command** | `pnpm install --frozen-lockfile` | Ensures deterministic, reproducible dependency tree |
| **Node.js Version** | `22.x` | Matches `.nvmrc` (`22.14.0`) and `package.json` engines |

---

## 2. Minimal `vercel.json` with Security Headers

The web application contains a minimal [`packages/web/vercel.json`](../../packages/web/vercel.json) ensuring SPA rewrite fallback to `/index.html` and standard HTTP security headers:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "vite",
  "buildCommand": "pnpm run build",
  "outputDirectory": "dist",
  "installCommand": "pnpm install --frozen-lockfile",
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "X-Content-Type-Options",
          "value": "nosniff"
        },
        {
          "key": "X-Frame-Options",
          "value": "DENY"
        },
        {
          "key": "Referrer-Policy",
          "value": "strict-origin-when-cross-origin"
        },
        {
          "key": "Permissions-Policy",
          "value": "camera=(), microphone=(), geolocation=()"
        },
        {
          "key": "Strict-Transport-Security",
          "value": "max-age=63072000; includeSubDomains; preload"
        }
      ]
    }
  ]
}
```

---

## 3. Environment Variables Reference

Vite strictly segregates client vs server environment variables. Any variable exposed to the browser **must** begin with the `VITE_` prefix. Variables without this prefix will **never** be bundled into client JavaScript.

### Client-Side (Public & Browser-Safe)

These variables are optional. When set in Vercel Project Environment Variables, they activate the corresponding cloud feature:

| Variable Name | Required? | Purpose | Default / Example |
| :--- | :--- | :--- | :--- |
| `VITE_PUBLIC_APP_URL` | Optional | Web app base origin | `https://app.genioussonu.me` |
| `VITE_PUBLIC_API_URL` | Optional | Backend API URL (or leave unset for relative `/api`) | `https://api.kuracode.app` |
| `VITE_PUBLIC_SUPABASE_URL` | Optional | Supabase project endpoint | `https://iirewsgozaaznncczqba.supabase.co` |
| `VITE_PUBLIC_SUPABASE_ANON_KEY` | Optional | Supabase public anonymous API key (RLS-protected) | `sb_publishable_...` |
| `VITE_PUBLIC_GOOGLE_CLIENT_ID` | Optional | Google OAuth 2.0 Client ID for web sign-in | `12345-abc.apps.googleusercontent.com` |
| `VITE_PUBLIC_GITHUB_CLIENT_ID` | Optional | GitHub OAuth Client ID | `Ov23li...` |
| `VITE_PUBLIC_GITLAB_CLIENT_ID` | Optional | GitLab Application ID | `...` |
| `VITE_PUBLIC_MICROSOFT_CLIENT_ID` | Optional | Microsoft Entra ID Application Client ID | `...` |
| `VITE_PUBLIC_TURNSTILE_SITE_KEY` | Optional | Cloudflare Turnstile public site key | `0x4AAAAAA...` |
| `VITE_PUBLIC_SENTRY_DSN` | Optional | Sentry client telemetry DSN (error tracking) | `https://...@sentry.io/...` |
| `VITE_PUBLIC_FIREBASE_API_KEY` | Optional | Firebase Web API key | Configured in Vercel project env |
| `VITE_PUBLIC_FIREBASE_AUTH_DOMAIN` | Optional | Firebase Auth domain | `kuracode-1.firebaseapp.com` |
| `VITE_PUBLIC_FIREBASE_PROJECT_ID` | Optional | Firebase project ID | `kuracode-1` |
| `VITE_PUBLIC_FIREBASE_STORAGE_BUCKET` | Optional | Firebase storage bucket | `kuracode-1.firebasestorage.app` |
| `VITE_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Optional | Firebase messaging sender ID | `197004288754` |
| `VITE_PUBLIC_FIREBASE_APP_ID` | Optional | Firebase Web App ID | `1:197004288754:web:...` |
| `VITE_PUBLIC_FIREBASE_MEASUREMENT_ID` | Optional | Google Analytics 4 measurement ID | `G-N1481NLLEF` |

### Server-Only (FORBIDDEN in Web Client Bundle)

> [!CAUTION]
> **NEVER** set the following variables with a `VITE_` prefix or expose them to the web application. These belong strictly to backend services, serverless Edge functions, or CI/CD pipelines.

| Secret Name | Intended Location | Why It Must Not Reach Client |
| :--- | :--- | :--- |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend server / CI | Bypasses all PostgreSQL Row-Level Security (RLS) policies |
| `RESEND_API_KEY` | Backend server | Allows arbitrary outbound email sending |
| `UPSTASH_REDIS_REST_TOKEN` | Backend server | Grants full write access to Redis cache and queues |
| `TURNSTILE_SECRET_KEY` | Backend server | Validates captcha tokens against Cloudflare API |
| `SESSION_SECRET` / `JWT_SECRET` | Backend server | Signs and verifies user authentication tokens |
| `CHROME_CLIENT_SECRET` | GitHub Actions Secrets | Publishes new extension versions to Chrome Web Store |
| `CHROME_REFRESH_TOKEN` | GitHub Actions Secrets | CWS API OAuth refresh token |
| `EDGE_API_KEY` | GitHub Actions Secrets | Publishes extension versions to Microsoft Edge Add-ons |
| `FIREFOX_API_SECRET` | GitHub Actions Secrets | Signs and submits add-ons to Mozilla AMO |

---

## 4. Automated Build-Time Secret Audit

KuraCode enforces a zero-leak policy. The web app build script automatically runs the client secrets audit upon completion:

```bash
tsc -b && vite build && node --experimental-strip-types ../../scripts/verify-client-secrets.ts
```

If any server-only secret token, private key header, or forbidden variable name is detected in `packages/web/dist`, the build **immediately halts with exit code 1**, preventing deployment of compromised bundles.

---

## 5. Local-Only Mode (Offline First)

When optional environment variables (`VITE_PUBLIC_SUPABASE_URL`, `VITE_PUBLIC_SUPABASE_ANON_KEY`, etc.) are missing, the web application starts in **Local-Only Mode** automatically:
1. `isCloudConfigured` in [`packages/web/src/lib/supabase.ts`](../../packages/web/src/lib/supabase.ts) evaluates to `false`.
2. The Supabase client remains `null`, preventing failed network attempts or unhandled exceptions.
3. The UI displays `⚡ Local-Only Mode` in the top header.
4. Snippets and preferences persist entirely in local browser storage (IndexedDB/LocalStorage) with full offline functionality.

---

## 6. Backend API Status (`packages/api`) & Deployment Recommendations

> [!NOTE]
> **`packages/api` is NOT deployed to Vercel in this project.**
> The Vercel deployment hosts strictly the `packages/web` static SPA.

### Why `packages/api` is separate:
`packages/api` is a persistent Node HTTP server (`src/server.ts`) providing:
- Local/CI mock OIDC endpoints (`/api/auth/mock/:provider/*`)
- In-memory mock mail catcher inbox (`/api/mail/inbox`)
- Turnstile verification stub (`/api/turnstile/verify`)
- Health and capability probes (`/healthz`, `/readyz`, `/heartbeat`)

### Deployment Options & Tradeoffs for `packages/api`:

| Platform | Type | Tradeoffs |
| :--- | :--- | :--- |
| **Railway / Render** *(Recommended)* | Persistent Node Container | **Pros:** 1:1 drop-in for `server.ts` without code changes; keeps in-memory state; supports WebSockets.<br>**Cons:** Dedicated hosting service required; free tiers may sleep. |
| **Cloudflare Workers** | Edge Serverless | **Pros:** Zero cold start; global distribution; free tier.<br>**Cons:** Requires refactoring from `node:http` to Fetch API / Web standard request handlers; state must move to Cloudflare KV / Durable Objects. |
| **Fly.io** | MicroVM Container | **Pros:** Runs Docker/Node natively near users; low latency.<br>**Cons:** Requires `flyctl` configuration and payment method for billing. |
| **Vercel Serverless Functions** | Separate Vercel Project | **Pros:** Unified Vercel dashboard.<br>**Cons:** Stateless (in-memory mail catcher resets between requests); max execution time limits. |

---

## 7. Custom Domain Configuration (`app.genioussonu.me`)

The domain `app.genioussonu.me` has been attached to the `kuracode-web` project. Because `genioussonu.me` is registered/managed externally in Cloudflare, Vercel requires ownership verification via a DNS TXT record alongside the standard CNAME routing record:

### Required Cloudflare DNS Records (Zone: `genioussonu.me`)

1. **Subdomain Routing Record (CNAME):**
   - **Type:** `CNAME`
   - **Name:** `app`
   - **Target:** `cname.vercel-dns.com`
   - **Proxy status:** **DNS only (Grey Cloud)** *(Crucial: do not proxy through Orange Cloud to prevent SSL certificate generation conflicts)*
   - **TTL:** `Auto`

2. **Domain Ownership Verification Record (TXT):**
   - **Type:** `TXT`
   - **Name:** `_vercel` (or `_vercel.genioussonu.me`)
   - **Content:** `vc-domain-verify=app.genioussonu.me,d85e2cf9dac4c65b0868`
   - **TTL:** `Auto`

Once both records are saved in Cloudflare, Vercel automatically validates domain ownership, issues the TLS certificate, and routes `https://app.genioussonu.me` to `kuracode-web`.
