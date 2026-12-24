# Plans, sync and sharing

How the free offline tier and the paid live tier work, and the contract between the
API, the web app and the extension. Decision record: `docs/agent/DECISIONS.md`, 2026-12-23.

## 1. The two plans

| | Free | Pro |
| --- | --- | --- |
| Account | not needed | GitHub or Google sign-in |
| Snippets, workspaces, tags, search, trash, import, export | unlimited, on this device | same |
| Works offline (extension and installed web app) | yes | yes |
| Share a snippet in a link that carries the code itself | yes | yes |
| Live sync between browsers and devices, cloud backup | no | yes |
| Short links that expire and can be revoked | no | yes |
| Team workspaces with roles and live updates | no | yes |

Rules that never change:

1. **Nothing local is ever limited, locked or deleted because of a plan.**
2. **When Pro ends, uploads stop. Downloads don't.** Anyone can always pull and export what
   they stored.
3. **Only the server decides.** Clients render `Entitlements`; they never compute a plan.
4. **A snippet that looks like it holds a credential never leaves the device.**

`KURACODE_PRO_MODE` on the API decides whether Pro costs anything:

- `early_access` (default): everyone who signs in has Pro. Nothing to pay, nothing expires.
- `paid`: a new account gets a 14-day trial, then needs a row in `subscriptions` with
  `status = 'active'`. Accounts from early access start their 14 days on the first request
  after the switch, which is their notice period. `PRO_UPGRADE_URL` is where "Upgrade" goes
  (a hosted checkout page; until one exists, a mailto to the public contact address).
  `pnpm pro:grant <email> [days]` grants or extends Pro by hand.

## 2. API

JSON over HTTPS with bearer tokens, no cookies. Errors are `{ error, code? }`. `401
session_invalid` means sign in again. `402 plan_required` means the plan doesn't include it.
`429` carries `Retry-After` in seconds. Extension and first-party origins only.

| Route | Auth | What it does |
| --- | --- | --- |
| `GET /api/plans` | no | `{ mode, trialDays, limits, upgradeUrl }` |
| `GET /api/auth/me` | yes | `{ user, deviceId, entitlements }` |
| `GET /api/account` | yes | `{ user, entitlements, upgradeUrl, usage: { snippets, bytes }, devices: Device[] }` |
| `DELETE /api/account` | yes | body `{ confirm: <account email> }`; ends every sign-in of the account, erases all of its records → `{ success, signInRemoved }`. From then on, requests with a sign-in from before get `401`. False means that Supabase still has the name and email address |
| `DELETE /api/devices/:id` | yes | signs that device out, at once |
| `GET /api/sync/pull?cursor=&scope=` | yes | see section 3 |
| `POST /api/sync/push` | Pro | see section 3 |
| `POST /api/shares` | Pro | `{ snippet: { title, code, language, sourceUrl }, expiresInDays: 1 \| 7 \| 30 \| null }` → `Share` |
| `GET /api/shares` | yes | `{ shares: Share[] }`, the caller's own |
| `GET /api/shares/:id` | no | `{ snippet: SharedSnippet, expiresAt }`, or 404 |
| `DELETE /api/shares/:id` | yes | revokes it |
| `GET /api/workspaces/:id/members` | member | `{ role, members: Member[], invites: Invite[] }`; invites only for owner and admin |
| `POST /api/workspaces/:id/invites` | Pro, owner or admin | `{ role: 'admin' \| 'editor' \| 'viewer' }` → `Invite`, valid 7 days, 25 uses |
| `DELETE /api/invites/:code` | owner or admin | revokes it |
| `GET /api/invites/:code` | no | `{ workspaceName, inviterName, role, expiresAt }`, or 404 |
| `POST /api/invites/:code/accept` | Pro | `{ workspaceId, workspaceName, role }` |
| `PATCH /api/workspaces/:id/members/:userId` | owner or admin | `{ role }`; nobody can change the owner |
| `DELETE /api/workspaces/:id/members/:userId` | owner or admin, or yourself to leave | |
| `GET /api/cron/maintenance` | no | keeps the database awake and clears expired rows; at most one run an hour |

```ts
Device = { id, name, platform, lastSeenAt, createdAt, current: boolean }
Share  = { id, url, title, language, createdAt, expiresAt: number | null, views }
Member = { userId, name, email, role: 'owner' | 'admin' | 'editor' | 'viewer', joinedAt, you: boolean }
Invite = { code, url, role, expiresAt, uses, maxUses }
```

Share ids and invite codes are 12 characters from an alphabet without lookalikes (about 57
bits), rate limited per IP address, and written `XXXX-XXXX-XXXX`. Pages: `/s/<id>`,
`/s#<payload>` (free links, never sent to a server) and `/join/<code>`.

## 3. Sync

Last writer wins per snippet, ordered by the client's edit clock (`updatedAt`, ms). The
server stamps every accepted write with a revision from one global sequence, and clients
pull `rev > cursor`. Permanent deletes travel as tombstones.

**Push** `{ clientId, snippets, workspaces }`, at most 500 records →
`{ accepted, rejected: { id, reason }[], stale: string[], serverTime }`. Reasons: `code_too_large`,
`read_only` (a viewer's edit), `limit_reached`, `id_taken` (the id belongs to someone else's
snippet; the client files its copy under a new one). A rejected record stays on the device and is
shown as not synced; it is never dropped or retried in a loop. `stale` lists snippets the server
already had in this or a newer version. When the pull that follows brings different code for one
of them, the client keeps its own text as a separate snippet, "… (my version)". It does the same with
an edit that was still waiting when the snippet was deleted for good elsewhere. In an account that is
full, snippets can be changed, shrunk and deleted, but nothing new goes in and nothing grows.

**Pull** → `{ snippets, workspaces, personalWorkspaceId, cursor, hasMore, serverTime, scope,
reset, workspaceIds, realtime, entitlements }`.

- `scope` is a hash of the workspaces and roles the account can see. Clients send back the
  last one. When it no longer matches (joined, left, role changed) the server answers from
  the beginning with `reset: true`, and the client drops local copies of shared workspaces
  that aren't in `workspaceIds`.
- A workspace carries `role`, `shared` and `memberCount`. Personal space can't be shared.
- A snippet in a shared workspace keeps its author. Moving one across a shared boundary is
  a copy into the destination plus a delete from the source, so nobody keeps a stale copy.

**Realtime.** `realtime` is `{ url, topic }`, or `null` when live updates aren't available.
After every accepted write the API broadcasts `{ from: clientId }` to the private topic of
everyone who can see it. The ping has no content; clients respond by pulling. The topic is
an HMAC of the user id. With the socket up clients poll every 5 minutes, without it every 30
seconds while visible. The extension holds a socket only while one of its views is open, and
syncs every 5 minutes in the background.

**First sync after signing in** uploads what is on the device into the account. A library kept
from a *different* account is not uploaded: it stays separate on the device and shows again
after signing out. When several people keep theirs in one browser, the signed-out library shows all
of it, and each snippet and workspace remembers whose it is: everybody takes only their own along.

**Signing out** asks whether to keep the library on the device. Either way, anything the server
doesn't have stays. A session that ends by itself (expired, or signed out from another device)
changes nothing on the device: the library stays and sync resumes after signing in again.

**Changing people while a sync runs.** A sync belongs to the library it started in. As soon as another
one is open (signed in, signed out, another account), it sends and stores nothing more, and the
library that is open now starts a sync of its own. What a sync uploads was collected before it had a
token, so it checks whose session that token came from before every request.

Both clients run one engine for all of this, `packages/ui/src/engine`.

## 4. Database

Every table has row-level security on and no grants for `anon` or `authenticated`: only the
API talks to the database. Migrations live in `supabase/migrations`, are recorded in
`schema_migrations`, and run during the production build of `packages/api`. A migration that
fails fails the build, so production never runs code whose schema isn't there. `/readyz`
reports the schema version.
