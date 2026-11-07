# Vercel Monorepo Deployment Guide for KuraCode Web App

This guide documents how to deploy the KuraCode web application on Vercel as a single project within the monorepo, following Vercel's official monorepo best practices (without experimental multi-services).

---

## 1. Vercel Project Settings

When importing the repository into Vercel, configure the following settings:

| Setting | Value | Notes |
| :--- | :--- | :--- |
| **Framework Preset** | `Vite` | Auto-detected from `packages/web` |
| **Root Directory** | `packages/web` | Select the `packages/web` folder |
| **Include source files outside Root Directory** | **Checked / Enabled** *(Default)* | **Required** for pnpm to resolve monorepo root, `pnpm-lock.yaml`, and workspace packages (such as `@kuracode/config`) |
| **Build Command** | `pnpm run build` | Defined in `packages/web/vercel.json` |
| **Output Directory** | `dist` | Default Vite build directory |
| **Install Command** | `pnpm install --frozen-lockfile` | Ensures deterministic, reproducible dependency tree |
| **Node.js Version** | `22.x` | Matches `.nvmrc` (`22.14.0`) and `package.json` engines |

---

## 2. Minimal `vercel.json`

The web application contains a minimal [`packages/web/vercel.json`](../../packages/web/vercel.json) ensuring SPA rewrite fallback to `/index.html` without any experimental service syntax:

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
  ]
}
```

---

## 3. Environment Variables Reference

Vite strictly segregates client vs server environment variables. Any variable exposed to the browser **must** begin with the `VITE_` prefix. Variables without this prefix will **never** be bundled into client JavaScript.

### Client-Side (Public & Browser-Safe)

These variables are safe to include in Vercel Project Environment Variables and are bundled into the client build:

| Variable Name | Required? | Purpose | Default / Example |
| :--- | :--- | :--- | :--- |
| `VITE_PUBLIC_APP_URL` | Optional | Web app base origin | `https://www.genioussonu.me/extensions/kuracode` |
| `VITE_PUBLIC_API_URL` | Optional | Backend API URL (or leave unset for relative `/api`) | `https://api.kuracode.app` |
| `VITE_PUBLIC_SUPABASE_URL` | Optional | Supabase project endpoint | `https://iirewsgozaaznncczqba.supabase.co` |
| `VITE_PUBLIC_SUPABASE_ANON_KEY` | Optional | Supabase public anonymous API key (RLS-protected) | `sb_publishable_...` |
| `VITE_PUBLIC_GOOGLE_CLIENT_ID` | Optional | Google OAuth 2.0 Client ID for web sign-in | `12345-abc.apps.googleusercontent.com` |
| `VITE_PUBLIC_GITHUB_CLIENT_ID` | Optional | GitHub OAuth Client ID | `Ov23li...` |
| `VITE_PUBLIC_GITLAB_CLIENT_ID` | Optional | GitLab Application ID | `...` |
| `VITE_PUBLIC_MICROSOFT_CLIENT_ID` | Optional | Microsoft Entra ID Application Client ID | `...` |
| `VITE_PUBLIC_TURNSTILE_SITE_KEY` | Optional | Cloudflare Turnstile public site key | `0x4AAAAAA...` |
| `VITE_PUBLIC_SENTRY_DSN` | Optional | Sentry client telemetry DSN (error tracking) | `https://...@sentry.io/...` |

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

