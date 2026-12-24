# KuraCode homepage (kuracode.wefik.world)

The site at kuracode.wefik.world for KuraCode, a Wefik product. Static [Astro](https://astro.build) site: every page is
rendered to plain HTML at build time: home, download, guide, pricing, comparison, what's new, privacy, terms,
permissions, security, support, about, the brand kit and a page to try the extension on.

The web app (packages/web) is built into `public/app` as part of the site's `prebuild` step and served under `/app`.
The routes `/s`, `/s/:id`, `/join/:code`, `/device`, `/auth/callback` and `/moved` are rewritten to `/app` by
`vercel.json`, so the site and the app share one origin. The API lives at `/api/*` on the same origin, passed on
to the API server by a rewrite.

## Requirements

- **Node 24** (Astro 7.5 needs Node 22.23.4+; this package pins Node 24.x LTS). With nvm: `nvm use` in this folder.
- pnpm 12 (the monorepo's package manager).

## Commands

Run from this folder, or from the repo root with `pnpm --filter @kuracode/home <script>`.

| Command | What it does |
| --- | --- |
| `pnpm dev` | Local dev server at http://localhost:4321 |
| `pnpm build` | Runs `prebuild`: fetches and checksum-verifies the release zips, runs brand-kit.mjs, builds packages/web into `public/app`; then builds the Astro site to `dist/` |
| `pnpm preview` | Serves `dist/` at http://localhost:4321 |
| `pnpm test` | Unit tests: site facts, SEO helpers, comparison data |
| `pnpm test:build` | Checks the built site: metadata on every page, one `h1`, links, banned phrases, sitemap, robots, `security.txt`, download checksums, social card |
| `pnpm e2e` | Browser tests (Playwright): phone/tablet/desktop layout, keyboard, reduced motion, axe accessibility, console errors, no third-party requests, real zip download |

Browser tests on a machine without Playwright's bundled browser:
`KURA_E2E_CHROMIUM=/path/to/chromium pnpm e2e`.

## Deploy on Vercel

The project is `kuracode` in the team `wefik-plugin`. To set up another one from this repository:

1. **Root Directory:** `packages/home`. Turn on **Include files outside the root directory** (pnpm needs the
   workspace lockfile, and the build reads the documents and the release checksums from the rest of the repository).
2. Framework, install and build commands come from `vercel.json`. Node 24 comes from `engines` in `package.json`.
3. **Domain:** add `kuracode.wefik.world` in the project's Domains settings, then add two DNS records at Cloudflare
   (zone `wefik.world`): a `CNAME kuracode` pointing to the value Vercel shows (proxy off), and a `TXT _vercel`
   record with the verification value Vercel shows. Vercel issues the certificate.

`vercel.json` sets clean URLs, a strict Content-Security-Policy (`script-src 'self'`), long cache on fingerprinted
assets, the service worker's scope header, and redirects `/extensions/kuracode` (the extension's `homepage_url`
path) to `/`. It also rewrites `/api/*` to the API server and `/moved` to the app.

### Environment variables

Two variables are needed so that people can sign in:

| Variable | Effect |
| --- | --- |
| `VITE_PUBLIC_SUPABASE_URL` | The Supabase project URL (required for sign-in) |
| `VITE_PUBLIC_SUPABASE_ANON_KEY` | The Supabase anon key (required for sign-in) |

`VITE_PUBLIC_SUPABASE_CUSTOM_DOMAIN` is optional: set it only if the Supabase project has a custom domain.

## How the downloads stay honest

`scripts/fetch-downloads.mjs` puts `kuracode-{chrome,edge,firefox}-<version>.zip` in `public/downloads/` for the
version in the root `package.json`. Each file must match the SHA-256 in
`packages/home/src/data/SHA256SUMS.txt` (committed at release time) or the build fails. It uses a local
`pnpm package` output when present, otherwise the tagged release's assets (fetched at build time; the site never
links to the repository). When a new version is on `main` before its release is there, the build waits for up to
8 minutes. `docs/RELEASING.md` avoids that by pushing the tag first.

## Updating content

- **Comparison** (`src/data/comparison.ts`): every competitor value needs a source; use `unknown` ("Not
  documented") when the vendor's docs don't say. Re-check all sources and bump `COMPARISON_AS_OF` together.
- **FAQ** (`src/data/faq.ts`) also feeds the FAQ structured data.
- **Documents** (guide, pricing, what's new, privacy, terms, permissions, security, support) are the Markdown files
  of this repository, the same ones the web app shows. Change the file, not a copy.
- **Pictures of the product** come from the real extension: `pnpm shots`.
- **Social card:** edit and re-run `node scripts/og.mjs`, then commit `public/og/kuracode.png`.
- Copy rules (enforced by `scripts/scan-content-truth.ts` and `tests/build`): no placeholder or hype words, no
  claim that the source is public, no links to the source repository, never claim the store listings are live
  until they are.

