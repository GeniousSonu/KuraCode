# Cloudflare Pages Monorepo Deployment Guide for KuraCode Web App

This guide documents how to deploy the KuraCode web application on Cloudflare Pages using the exact same codebase and build artifacts as Vercel, allowing zero-friction host switching.

---

## 1. Cloudflare Pages Project Settings

In the [Cloudflare Dashboard](https://dash.cloudflare.com/) > **Workers & Pages** > **Create application** > **Pages** > **Connect to Git**:

Select `GeniousSonu/KuraCode` and configure the build settings:

| Setting | Value | Notes |
| :--- | :--- | :--- |
| **Project Name** | `kuracode` | Or your preferred subdomain |
| **Production Branch** | `main` | Automatic deployment on merge |
| **Framework Preset** | `Vite` | Standard Vite Single-Page Application |
| **Build Command** | `pnpm --filter @kuracode/web build` | Or `pnpm run build` if Root directory is set |
| **Build Output Directory** | `packages/web/dist` | Location of Vite build artifacts |
| **Root Directory (Advanced)** | `/` *(Repository Root)* | Leaving as root allows pnpm monorepo commands |

> [!TIP]
> If you prefer setting the **Root Directory** to `packages/web`:
> - **Build Command:** `pnpm run build`
> - **Build Output Directory:** `dist`

---

## 2. Environment Variables in Cloudflare Pages

Go to **Settings > Environment variables** in your Cloudflare Pages project.

### Node Version Pinning
Add the following variable to ensure Cloudflare Pages uses Node 22:
- **Variable:** `NODE_VERSION`
- **Value:** `22.14.0`

### Application Environment Variables (Browser-Safe)

Add the public client configuration variables matching your environment:

```env
VITE_PUBLIC_APP_URL=https://www.genioussonu.me/extensions/kuracode
VITE_PUBLIC_API_URL=https://api.kuracode.app
VITE_PUBLIC_SUPABASE_URL=https://iirewsgozaaznncczqba.supabase.co
VITE_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_kc1feuwAwZGTYG2rZOgFyg_xLbvJok2
VITE_PUBLIC_TURNSTILE_SITE_KEY=0x4AAAAAA...
VITE_PUBLIC_GOOGLE_CLIENT_ID=...
VITE_PUBLIC_GITHUB_CLIENT_ID=...
```

---

## 3. SPA Routing Compatibility

Cloudflare Pages automatically reads the static redirect file at [`packages/web/public/_redirects`](../../packages/web/public/_redirects):

```
/*    /index.html   200
```

When Vite builds, this file is copied into `dist/_redirects`, providing immediate client-side route fallback (200 status) for all deep URLs (e.g. `/setup`, `/workspaces`) without custom edge functions.

---

## 4. Switching Hosts Without Code Changes

Because both Vercel and Cloudflare Pages:
1. Use standard Vite conventions (`VITE_PUBLIC_*` prefix).
2. Run standard `pnpm install --frozen-lockfile` and `pnpm --filter @kuracode/web build`.
3. Support Node 22 (`.nvmrc` and `engines`).
4. Support SPA fallback (`vercel.json` rewrites for Vercel, `_redirects` for Cloudflare Pages).

You can point your DNS or switch between Vercel and Cloudflare Pages at any time with zero code or configuration changes.

