# GitHub

## "Continue with GitHub"

Supabase does the signing in, so GitHub only has to know Supabase's address.

1. *Settings → Developer settings → OAuth Apps → KuraCode*
2. Homepage URL: `https://app.genioussonu.me`. Authorization callback URL: `https://iirewsgozaaznncczqba.supabase.co/auth/v1/callback`
3. The client ID (`Ov23liAnyWfPpHYX9vOT`) and a client secret go into Supabase under *Authentication → Providers → GitHub*

KuraCode gets the name, the picture and the email address. It has no access to repositories.

## The repository

It belongs to the organization WEFIK-INTERNATIONAL since December 24, 2026. Links to its old address under GeniousSonu lead there. These settings need an admin of the organization:

- *Settings → Rules*: protect `main` against force pushes and deletion. Don't require pull requests as long as you push to `main` yourself.
- *Settings → Code security*: turn on *Secret scanning* and *Push protection*.
- *Settings → Environments*: `chrome-web-store` and `firefox-amo` hold the [store keys](10-stores.md). Add yourself under *Required reviewers* to approve each upload.

Every commit and push comes from GeniousSonu. `scripts/git-identity.sh` sets that up in a new copy of the repository, and the hook before a push checks it.

## What runs by itself

| When | Workflow | What it does |
| :--- | :--- | :--- |
| Every push to `main`, every pull request | `ci.yml` | Types, lint, all tests in Chromium and Firefox, the release files, the product site, a build on Windows and macOS |
| The same, and Mondays | `codeql.yml` | Looks for security mistakes |
| Every push | `secret-scanning.yml` | Looks for keys and passwords in what the push adds |
| Every night, 02:00 UTC | `nightly.yml` | The browser tests again, and known problems in packages. Opens an issue when it fails, closes it when it works again |
| Three times a day | `supabase-keepalive.yml` | [Keeps the database awake](04-supabase.md) |
| Sundays, 03:00 UTC | `cleanup.yml` | Deletes runs and draft releases older than 30 days |
| A tag like `v0.10.0` | `release.yml` | [Releases the extension](../RELEASING.md) |
| Weekly | Dependabot | Suggests package updates |
