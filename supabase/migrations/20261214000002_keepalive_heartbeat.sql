-- ==============================================================================
-- Supabase free-tier keep-alive heartbeat (2026-12-14)
--
-- Supabase pauses a Free plan project that does not receive sufficient *user
-- database activity* over a rolling 7-day window. Per Supabase's own guidance,
-- "a few user requests to the database each day over the previous week" is
-- enough to keep it out of the pause candidate set. Pinging an HTTP endpoint is
-- therefore not reliable on its own -- the activity has to reach Postgres.
--
-- This table is the target of that activity. scripts/supabase-keepalive.ts
-- upserts the single row on a schedule, which is a genuine user write, and
-- reads it back through PostgREST, which is a genuine user read.
--
-- Keeping the heartbeat in its own table (rather than touching snippets or
-- workspaces) means the keep-alive can never mutate real user data, and the
-- row doubles as an audit trail: last_beat_at tells you exactly how long the
-- project has gone without activity, so a silently broken schedule is
-- detectable before it causes a pause rather than after.
--
-- Idempotent: safe to re-run.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.keepalive_heartbeat (
  -- Singleton. The CHECK keeps the table one row wide forever, so the upsert
  -- can target a fixed id and never accumulate history.
  id SMALLINT PRIMARY KEY DEFAULT 1,
  last_beat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Monotonic count of successful beats. Useful as a liveness signal that does
  -- not depend on clock correctness.
  beat_count BIGINT NOT NULL DEFAULT 0,
  -- Who wrote the beat: "github-actions", "manual", a hostname, etc. Never a
  -- secret, and never anything user-identifying.
  source TEXT,
  CONSTRAINT keepalive_heartbeat_singleton CHECK (id = 1)
);

-- Only the API/CI service connection may touch the heartbeat. RLS on with no
-- policies denies the public anon/authenticated roles through PostgREST, the
-- same pattern device_auth_sessions uses.
ALTER TABLE public.keepalive_heartbeat ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.keepalive_heartbeat FROM anon, authenticated;
  END IF;
END $$;

-- Seed the singleton so the first keep-alive run has a row to compare against
-- and cannot mistake "never beaten" for "beaten long ago".
INSERT INTO public.keepalive_heartbeat (id, last_beat_at, beat_count, source)
VALUES (1, now(), 0, 'migration')
ON CONFLICT (id) DO NOTHING;
