# Architecture

How KuraCode works inside. What people see is in [USER_GUIDE.md](USER_GUIDE.md), the contract between clients and server in [LIVE.md](LIVE.md), why things are the way they are in [agent/DECISIONS.md](agent/DECISIONS.md).

## The parts

```
 Extension (Chrome, Edge, Firefox)              Web app (app.genioussonu.me)
 popup · side panel · tab · settings            library · /s · /join · /device · documents
 background worker · script in pages            service worker (opens offline)
              │                                              │
              └────────────── packages/ui ───────────────────┘
                 one interface  +  one engine (storage, edits, sync, live updates)
              │                                              │
       chrome.storage.local                              IndexedDB
              │                                              │
              └───────────── HTTPS, bearer token ────────────┘
                                   │
                     packages/api  (Vercel, Singapore)
                                   │
                     Postgres on Supabase (Singapore)
                     Supabase Auth: GitHub and Google
                     Supabase Realtime: "something changed" pings
```

| Package | What it is |
| :--- | :--- |
| `packages/config` | Facts and pure functions shared by everything: plans, addresses, the sync protocol, language detection, titles, highlighting, the credential check, share links, Markdown |
| `packages/ui` | The React interface and the engine behind it |
| `packages/web` | The web app: routes, IndexedDB, sign-in, the service worker, the published documents |
| `packages/extension` | The extension: saving from pages, its storage, sign-in by code, the background worker |
| `packages/api` | The server |
| `packages/home` | The product site for kuracode.wefik.world (Astro, Node 24) |
| `packages/desktop` | An early desktop app. Not part of any release |
| `packages/test-fixtures` | Saved pages for the capture tests, and a complete live system for one machine (`live-stack.mjs`) |

## The engine

`packages/ui/src/engine` runs in the web app, in every extension page and in the extension's background worker. A client gives it two things: a place to store records (`KeyValue`) and a way to sign in (`Auth`).

- **Every change is stored on the device first.** Nothing waits for a network or an account.
- **Every record has its own key** (`kura/<account or local>/s/<id>`), so saving one snippet never rewrites another.
- **Tabs, popups and the worker share one store.** Writes happen under a Web Lock on records read fresh inside it. A BroadcastChannel tells the others which keys changed, and they read them again.
- **Each account has its own library on a device.** Signing in moves the signed-out library into the account. A library kept from a different account stays out.
- **A lost session changes nothing.** Only signing out hides or removes anything, and it keeps what the server doesn't have.
- **Libraries of older versions** are converted once, before the first read. The old data goes only after the new records are stored.

## Sync

[LIVE.md](LIVE.md), section 3, has the rules. In short:

1. **Push**: everything not yet uploaded goes up. The server accepts what is newer than its own copy and gives it a revision from one global sequence.
2. **Pull**: everything above the last revision seen comes down.
3. **Conflicts**: the newer edit wins. If the code differs, the other text is kept as a separate snippet, "… (my version)".
4. **Live**: after a push the server sends a ping without content to everybody who can see the change. They pull. Without a socket, clients ask every 30 seconds while visible.

A snippet that looks like it holds a credential is marked when it is stored and never sent.

## Signing in

- **Web app**: Supabase Auth with GitHub or Google, by redirect. The session is in `localStorage`, where the Supabase client keeps it. The API asks Supabase whose token it is.
- **Extension**: a code shown in the extension is approved in the web app (RFC 8628 with PKCE). The API issues its own tokens: one hour for access, 30 days for renewal. Renewing replaces both. The replaced one works for ten more minutes, in case an answer got lost; using it later signs the device out, because then somebody has a copy.

The content security policy of the web app allows only its own scripts, the API and Supabase.

## The server

Plain Node, bundled into `packages/api/api/index.js` (committed, built by `pnpm --filter @kuracode/api build`). `server.ts` is the list of routes; each area has its own file.

- **Who may do what** is decided in `entitlements.ts` (plans) and `workspaces.ts` (roles). Every statement in `sync.ts` is limited to what the caller can reach.
- **The database trusts only the API.** Row-level security is on for every table, with no grants for the public Supabase roles.
- **Migrations** in `supabase/migrations` run during the production build of `packages/api`, each in one transaction with its entry in `schema_migrations`. If one fails, the build fails and the old version stays online. `/readyz` shows the schema version.
- **Tests run the same SQL** on an in-process Postgres (PGlite). `TEST_DATABASE_URL` points them at a real one, and `packages/api/test/production-migration.sh` proves the migrations on a database shaped like production.
- **Rate limits** are shared through Upstash when it is configured, and per instance otherwise.
- **Errors** nobody expected are logged and, if a Sentry address is set, reported: what failed and in which route, never the request (`errors.ts`).
- `GET /api/cron/maintenance`, called by a GitHub workflow three times a day, keeps the free Supabase project awake and clears expired rows.

## Deploying

A push to `main` deploys `packages/web` and `packages/api` on Vercel. The extension is released by a version tag; see [RELEASING.md](RELEASING.md).
