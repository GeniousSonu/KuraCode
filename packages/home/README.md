# KuraCode homepage (kuracode.wefik.world)

The public product site for KuraCode, a Wefik product. Static [Astro](https://astro.build) site: every page is
rendered to plain HTML at build time: home, download, guide, pricing, comparison, what's new, privacy, terms,
permissions, security, support, about, the brand kit and a page to try the extension on.

## Requirements

- **Node 24** (Astro 7.5 needs Node 22.23.4+; this package pins Node 24.x LTS). With nvm: `nvm use` in this folder.
- pnpm 12 (the monorepo's package manager).

## Commands

Run from this folder, or from the repo root with `pnpm --filter @kuracode/home <script>`.

| Command | What it does |
| --- | --- |
| `pnpm dev` | Local dev server at http://localhost:4321 |
| `pnpm build` | Fetches and checksum-verifies the release zips (`prebuild`), then builds to `dist/` |
| `pnpm preview` | Serves `dist/` at http://localhost:4321 |
| `pnpm test` | Unit tests: site facts, SEO helpers, analytics switch, comparison data |
| `pnpm test:build` | Checks the built site: metadata on every page, one `h1`, links, banned phrases, sitemap, robots, `security.txt`, download checksums, social card |
| `pnpm e2e` | Browser tests (Playwright): phone/tablet/desktop layout, keyboard, reduced motion, axe accessibility, console errors, no third-party requests, real zip download |

Browser tests on a machine without Playwright's bundled browser:
`KURA_E2E_CHROMIUM=/path/to/chromium pnpm e2e`.

## Deploy on Vercel

Create a **new** Vercel project from this repository:

1. **Root Directory:** `packages/home`. Turn on **Include files outside the root directory** (pnpm needs the
   workspace lockfile, and the build reads the documents and the release checksums from the rest of the repository).
2. Framework, install and build commands come from `vercel.json`. Node 24 comes from `engines` in `package.json`.
3. **Domain:** add `kuracode.wefik.world` in the project's Domains settings, then create a DNS record at the
   `wefik.world` DNS host: `CNAME kuracode → cname.vercel-dns.com`. Vercel issues the certificate.

`vercel.json` sets clean URLs, security headers (including a Content-Security-Policy that already allows Google
Tag Manager), long cache on fingerprinted assets, and redirects `/extensions/kuracode` (the extension's
`homepage_url` path) to `/`.

### Environment variables (all optional)

| Variable | Effect |
| --- | --- |
| `PUBLIC_GTM_ID` | Google Tag Manager container (`GTM-XXXXXXX`). Unset = no analytics code at all. |
| `PUBLIC_GA_ID` | GA4 measurement ID (`G-XXXXXXXXXX`), used only when there is no GTM container. |
| `PUBLIC_WEB_APP_URL` | Where the "Web app" links point. Defaults to `https://app.genioussonu.me`. |

Analytics loads with Google Consent Mode v2 defaults set to **denied** for every storage type. Before turning it
on, add a consent banner that calls `gtag('consent', 'update', { ... })` when a visitor accepts, and update the
"This website" section of `/privacy` to match.

## How the downloads stay honest

`scripts/fetch-downloads.mjs` puts `kuracode-{chrome,edge,firefox}-<version>.zip` in `public/downloads/` for the
version in the root `package.json`. Each file must match the SHA-256 in
`packages/web/public/downloads/SHA256SUMS.txt` (committed at release time) or the build fails. It uses a local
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

## After this site is live

The extension's help link can point here: change the default of `hub` in `packages/config/src/urls.ts`, and
`homepage_url` in `packages/extension/manifest*.json`. The web app and the API stay where they are.
