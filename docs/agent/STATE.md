# State

The site with the web app and the API run what is on `main`. The extension people download is the newest tag. What is on `main` and not in a release yet stands under "Unreleased" in [../../CHANGELOG.md](../../CHANGELOG.md).

- Repository: `github.com/WEFIK-INTERNATIONAL/KuraCode`. Every commit and push comes from GeniousSonu; `scripts/git-identity.sh` sets that up and the pre-push hook checks it.
- What it does and which test proves it: [FEATURES.md](FEATURES.md). How it works: [../ARCHITECTURE.md](../ARCHITECTURE.md). The contract of the live tier: [../LIVE.md](../LIVE.md).
- The addresses: [../ARCHITECTURE.md](../ARCHITECTURE.md#one-address). The projects on Vercel and their settings: [../setup/vercel.md](../setup/vercel.md).
- Node 22 (24 for `packages/home`), pnpm 12.16.1, TypeScript 7, React 19.

## What waits for the owner

[../OWNER_CHECKLIST.md](../OWNER_CHECKLIST.md)

## Not built

Payments, sign-in without GitHub or Google, presence in teams, earlier versions of a snippet, saved searches.
