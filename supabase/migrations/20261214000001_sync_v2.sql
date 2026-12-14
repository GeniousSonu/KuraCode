-- ==============================================================================
-- Sync v2 (2026-12-14)
--  * last-writer-wins clock (client_updated_at, ms) and a global revision cursor (rev)
--  * full snippet metadata (tags, domain, source_url, page_title)
--  * permanent-delete tombstones (purged_at) so deletes propagate instead of resurrecting
--  * device-code login sessions shared across serverless instances
-- Idempotent: safe on databases that already have some of these columns.
-- ==============================================================================

CREATE SEQUENCE IF NOT EXISTS public.kuracode_sync_rev;

-- Workspaces ------------------------------------------------------------------
ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS is_personal BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS client_updated_at BIGINT,
  ADD COLUMN IF NOT EXISTS rev BIGINT;

UPDATE public.workspaces
   SET client_updated_at = (EXTRACT(EPOCH FROM updated_at) * 1000)::BIGINT
 WHERE client_updated_at IS NULL;
UPDATE public.workspaces SET rev = nextval('public.kuracode_sync_rev') WHERE rev IS NULL;

ALTER TABLE public.workspaces
  ALTER COLUMN client_updated_at SET DEFAULT 0,
  ALTER COLUMN client_updated_at SET NOT NULL,
  ALTER COLUMN rev SET DEFAULT nextval('public.kuracode_sync_rev'),
  ALTER COLUMN rev SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_workspaces_owner_rev ON public.workspaces (owner_id, rev);

-- Snippets --------------------------------------------------------------------
ALTER TABLE public.snippets
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS domain TEXT,
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS page_title TEXT,
  ADD COLUMN IF NOT EXISTS purged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS client_updated_at BIGINT,
  ADD COLUMN IF NOT EXISTS rev BIGINT;

UPDATE public.snippets
   SET client_updated_at = (EXTRACT(EPOCH FROM updated_at) * 1000)::BIGINT
 WHERE client_updated_at IS NULL;
UPDATE public.snippets SET rev = nextval('public.kuracode_sync_rev') WHERE rev IS NULL;

ALTER TABLE public.snippets
  ALTER COLUMN client_updated_at SET DEFAULT 0,
  ALTER COLUMN client_updated_at SET NOT NULL,
  ALTER COLUMN rev SET DEFAULT nextval('public.kuracode_sync_rev'),
  ALTER COLUMN rev SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_snippets_user_rev ON public.snippets (user_id, rev);

-- Device-code login sessions (RFC 8628) -----------------------------------------
CREATE TABLE IF NOT EXISTS public.device_auth_sessions (
  id TEXT PRIMARY KEY,
  user_code TEXT NOT NULL UNIQUE,
  data JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_device_auth_sessions_expires ON public.device_auth_sessions (expires_at);

-- Only the API's service connection may touch login sessions. RLS on with no
-- policies denies the public anon/authenticated roles through PostgREST.
ALTER TABLE public.device_auth_sessions ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.device_auth_sessions FROM anon, authenticated;
  END IF;
END $$;
