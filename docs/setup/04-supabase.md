# Setup Guide 04: Supabase (PostgreSQL 16, Auth & Realtime Sync)

*Verified Date: November 2026*

This guide sets up Supabase for cloud PostgreSQL storage, Row-Level Security (RLS) multi-tenancy, Realtime WebSocket synchronization, and managed OAuth bridge.

---

## 1. Create Supabase Project

1. Log in to [Supabase Dashboard](https://supabase.com/dashboard).
2. Click **New project**:
   - **Name:** `KuraCode`
   - **Database Password:** Generate and store in a secure password manager.
   - **Region:** Choose a region close to your primary users (e.g., `us-east-1` or `eu-central-1` or `ap-south-1`).
   - **Pricing Plan:** Select **Free Tier**.
3. Click **Create new project** (takes ~90 seconds to provision).

---

## 2. Run Database Migrations

You can run the plain SQL migrations either using the Supabase Web SQL Editor or via the Supabase CLI:

### Option A: Web SQL Editor (Recommended for initial setup)
1. In the Supabase sidebar, click **SQL Editor**.
2. Click **+ New query**.
3. Copy and run in exact order:
   - File 1: [`supabase/migrations/20261105000001_initial_schema.sql`](../../supabase/migrations/20261105000001_initial_schema.sql)
   - File 2: [`supabase/migrations/20261105000002_rls_policies.sql`](../../supabase/migrations/20261105000002_rls_policies.sql)
   - File 3: [`supabase/migrations/20261214000001_sync_v2.sql`](../../supabase/migrations/20261214000001_sync_v2.sql)
   - File 4: [`supabase/migrations/20261214000002_keepalive_heartbeat.sql`](../../supabase/migrations/20261214000002_keepalive_heartbeat.sql)
4. Confirm message: `Success. No rows returned.`

### Option B: Supabase CLI
```bash
npx supabase db push
```

---

## 3. Enable Authentication Providers & Redirect Allow-List

1. In Supabase sidebar, go to **Authentication** -> **Providers**:
   - **GitHub:** Toggle **Enabled**, enter GitHub Client ID & Secret from Guide 01. Copy the Callback URL provided by Supabase into your GitHub OAuth App if using Supabase as bridge.
   - **Google:** Toggle **Enabled**, enter Google Client ID & Secret from Guide 02.
2. Go to **Authentication** -> **URL Configuration**:
   - **Site URL:** `https://www.genioussonu.me/extensions/kuracode`
   - **Redirect URLs (Allow-list):**
     - `https://www.genioussonu.me/extensions/kuracode/auth/callback`
     - `https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/`
     - `http://localhost:5173/auth/callback`
     - `http://localhost:3000/auth/callback`

---

## 4. Enable Realtime Sync

1. Go to **Database** -> **Replication**:
2. Under **supabase_realtime**:
   - Enable replication for table `snippets`
   - Enable replication for table `workspaces`
   - Enable replication for table `clipboard_items`

---

## 5. Environment Variables & Key Hygiene

Go to **Project Settings** -> **API**:
- **Project URL:** Copy `https://<your-project-id>.supabase.co`
- **Project API Keys:**
  - `anon` `public`: Safe to expose in extension and web client because Row-Level Security protects every row.
  - `service_role` `secret`: **SERVER ONLY.** Bypasses RLS. NEVER bundle in extension or client builds!

Add to `.env.local`:
```bash
PUBLIC_SUPABASE_URL="https://<your-project-id>.supabase.co"
PUBLIC_SUPABASE_ANON_KEY="<your-anon-key>"
SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>"
```

### Testing the Integration
```bash
pnpm setup:test supabase
```

**Success output:**
```
✔ [PASS] Supabase REST & Realtime endpoints connected. Capabilities 'db.cloud' & 'realtime' are now ENABLED.
```

---

## 6. Free-Tier Limits & Inactivity Safety

- **Storage:** 500 MB database, 5 GB egress/month, 50,000 monthly active users, 200 concurrent Realtime connections.
- **Inactivity Pause Warning:** Free Supabase projects pause after 7 consecutive days without sufficient
  *user database activity*. Supabase's own guidance is that "a few user requests to the database each day
  over the previous week" is enough to stay out of the pause set. Two things follow from the wording:
  an HTTP ping that never queries Postgres does **not** count, and a once-a-week job leaves no margin.

### Keep-alive, in layers

| Layer | Mechanism | Covers | Required |
| :--- | :--- | :--- | :--- |
| 1 | `.github/workflows/supabase-keepalive.yml` — writes `public.keepalive_heartbeat` 3x daily | The pause itself | **Yes** — needs the secrets below |
| 2 | Same job's idle-gap check — fails once the last beat is >120h old | A schedule that silently stopped | Automatic |
| 3 | UptimeRobot heartbeat monitor (`UPTIMEROBOT_HEARTBEAT_URL`) | GitHub disabling the schedule, or an Actions outage | Recommended |
| 4 | Supabase Pro plan | Everything — paid projects are never paused | The only true guarantee |

Run `pnpm supabase:keepalive:check` at any time for a read-only report of how long the project has gone
without activity. It writes nothing, so it is safe to run repeatedly.

Nothing in CI or the deploy applies migrations, so `public.keepalive_heartbeat` may not exist yet. The job
handles that itself: if the table is missing it falls back to a plain query, which is still user database
activity and still resets the 7-day clock, and warns that gap detection is unavailable. **The keep-alive
protects the project from its first run, before any migration.** To enable gap detection, apply the
migrations once with `pnpm db:migrate`; the next run picks it up automatically.

**Required repository secrets** for layer 1 (Settings -> Secrets and variables -> Actions):

- `SUPABASE_DB_PASSWORD` (or a full `DATABASE_URL`) — without this the job cannot reach Postgres and the
  keep-alive does nothing. This is the one secret that matters.
- `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY` — enable the auth probe.
- `SUPABASE_SERVICE_ROLE_KEY` — enables the PostgREST read-back probe (the heartbeat table is RLS-protected,
  so the anon key cannot read it).
- `SUPABASE_PROJECT_REF`, `SUPABASE_POOLER_HOST` — only if they differ from the defaults in
  `packages/api/src/db.ts`.

> The job connects through the **pooler**, not `db.<ref>.supabase.co`. The direct host is IPv6-only on the
> free tier and GitHub-hosted runners have no IPv6 route, so a direct connection times out there.

> Why this is not part of `nightly.yml`: that workflow fails for reasons unrelated to the database, and
> between 2026-11-06 and 2026-12-14 it failed every single night. A keep-alive attached to it would have
> been dead for five weeks. The keep-alive is kept separate and dependency-light on purpose.

