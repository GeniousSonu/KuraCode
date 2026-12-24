# State

**Version 0.9.1 is released. Version 0.10 is on `main`**: the web app and the API run it, the extension gets it with the next tag.

- Repository: `github.com/GeniousSonu/KuraCode`. Every commit and push comes from GeniousSonu; `scripts/git-identity.sh` sets that up and the pre-push hook checks it.
- What it does and which test proves it: [FEATURES.md](FEATURES.md). How it works: [../ARCHITECTURE.md](../ARCHITECTURE.md). The contract of the live tier: [../LIVE.md](../LIVE.md).
- Node 22 (24 for `packages/home`), pnpm 12.16.1, TypeScript 7, React 19.

## What waits for the owner

[../OWNER_CHECKLIST.md](../OWNER_CHECKLIST.md) has the steps. In short: tag 0.10.0 to release the extension, create the Vercel project for the product site, and choose a price and payment provider before Pro costs anything.

## Not built

Payments, sign-in without GitHub or Google, presence in teams, earlier versions of a snippet, saved searches.
