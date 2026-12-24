# Handoff

For whoever continues here. The state of things is in [STATE.md](STATE.md); this is what the code doesn't tell you.

- **Releasing** is a decision of the owner. [../RELEASING.md](../RELEASING.md) has the steps; `pnpm bump` does all the edits. While a version is live on the web but not released, `docs/WHATS_NEW.md` says so in one sentence, which `pnpm bump` replaces with the date.
- **After a deployment** look at `https://api.genioussonu.me/readyz`: `schema.status` has to be `current`. The Vercel CLI on the development machine belongs to another team, so this is the way to see it. The site doesn't pass `/readyz` and `/healthz` on.
- **What ships must not link to the repository.** `scripts/verify-shipped-clean.ts` enforces it. Downloads are at `/downloads/…`: the current version is part of the site, and `packages/home/vercel.json` fetches older ones from the release.
- **The documents are pages.** `/docs`, `/privacy`, `/terms`, `/pricing`, `/permissions`, `/security`, `/support` and `/changelog` are rendered by `packages/home` from the Markdown files in this repository. Change the file, not a copy.
- **0.9.1 clients keep talking to this API.** They send no `scope` and leave out newer fields, ignore `stale` and `rejected`, and expect the token answers they know. A field they don't send must keep its stored value. They and 0.10 call `api.genioussonu.me`, not the site.
- **When app.genioussonu.me is gone**, these go too: `packages/web/old-address` and `vercel.json` next to it, `src/pages/Moved.tsx`, `/moved` in `packages/home/vercel.json`, `packages/ui/src/engine/carry.ts`, and `OLD_APP_URL`.
- **Two things are the way they are because a test can't reach them**: signing in with a real provider (tests use a stand-in for Supabase), and the browser's own menus and address bar.
- **Machines**: the browser tests start several Chromium windows. With little memory, use `--workers=1`.
