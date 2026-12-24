-- ==============================================================================
-- Live tier (2026-12-23): plans, short share links, team workspaces.
-- Contract: docs/LIVE.md. Additive and idempotent; code from v0.9.1 keeps working on it.
-- ==============================================================================

-- Snippets ----------------------------------------------------------------------
-- NULL means "an older client didn't send this", so its edits can't wipe the field.
ALTER TABLE public.snippets
  ADD COLUMN IF NOT EXISTS note TEXT,
  ADD COLUMN IF NOT EXISTS heading TEXT;
-- '' means "same as code": most snippets don't need their text stored twice.
ALTER TABLE public.snippets ALTER COLUMN raw DROP NOT NULL;
CREATE INDEX IF NOT EXISTS idx_snippets_workspace_rev ON public.snippets (workspace_id, rev);

-- Plans -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
  user_id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('trial', 'active', 'ended')),
  -- NULL: no end date.
  current_period_end TIMESTAMPTZ,
  -- Who granted it: 'trial', 'owner', or a payment provider with its own id.
  source TEXT NOT NULL DEFAULT 'trial',
  external_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- Short share links: a frozen copy, so later edits and deletes don't change what was shared.
CREATE TABLE IF NOT EXISTS public.shares (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  code TEXT NOT NULL,
  language TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  views INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.shares ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_shares_user ON public.shares (user_id, created_at DESC);

-- Team workspaces ---------------------------------------------------------------
ALTER TABLE public.invitations
  ADD COLUMN IF NOT EXISTS created_by TEXT,
  ADD COLUMN IF NOT EXISTS inviter_name TEXT,
  ADD COLUMN IF NOT EXISTS max_uses INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS use_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

ALTER TABLE public.workspace_members
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  -- Set when someone leaves or is removed. The row stays so their old snippets stay hidden from them.
  ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_workspace_members_user ON public.workspace_members (user_id);

-- Signed-in devices ---------------------------------------------------------------
-- Refresh tokens rotate: only the newest one works, plus the one before it for a few minutes
-- in case a response got lost. Anything older means the token was copied.
ALTER TABLE public.devices
  ADD COLUMN IF NOT EXISTS refresh_jti TEXT,
  ADD COLUMN IF NOT EXISTS previous_jti TEXT,
  ADD COLUMN IF NOT EXISTS rotated_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_devices_user ON public.devices (user_id);

-- Personal space ------------------------------------------------------------------
-- The trigger returned NEW for deletes too. NEW is empty then, which tells Postgres to skip the
-- row, so no workspace could ever be deleted, and nothing said so.
CREATE OR REPLACE FUNCTION public.prevent_personal_workspace_deletion() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.is_personal AND (TG_OP = 'DELETE' OR NEW.deleted_at IS NOT NULL)
     AND coalesce(current_setting('kuracode.erasing', TRUE), '') <> 'on' THEN
    RAISE EXCEPTION 'Personal workspace cannot be deleted' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_prevent_personal_workspace_deletion ON public.workspaces;
CREATE TRIGGER trg_prevent_personal_workspace_deletion
  BEFORE DELETE OR UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.prevent_personal_workspace_deletion();

-- The API creates each account's personal space itself. This sign-up trigger made a second,
-- never-used one, and any error in it would have blocked the sign-up.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RETURN NEW;
END $$;

-- Erases everything stored about an account, all or nothing.
CREATE OR REPLACE FUNCTION public.erase_account(p_user_id TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
  legacy TEXT;
BEGIN
  PERFORM set_config('kuracode.erasing', 'on', TRUE); -- lets this transaction delete the personal space
  DELETE FROM public.shares WHERE user_id = p_user_id;
  DELETE FROM public.subscriptions WHERE user_id = p_user_id;
  DELETE FROM public.workspaces WHERE owner_id = p_user_id; -- cascades to snippets, members and invites
  -- What someone added to another team's workspace belongs to that team; their name comes off it.
  UPDATE public.snippets s SET user_id = 'deleted' FROM public.workspaces w
    WHERE w.id = s.workspace_id AND s.user_id = p_user_id AND w.is_personal = FALSE;
  DELETE FROM public.snippets WHERE user_id = p_user_id;
  DELETE FROM public.workspace_members WHERE user_id = p_user_id;
  UPDATE public.invitations SET created_by = NULL, inviter_name = NULL, revoked_at = coalesce(revoked_at, NOW())
    WHERE created_by = p_user_id;
  -- Tables from earlier versions, where they exist.
  FOREACH legacy IN ARRAY ARRAY['sync_change_log', 'quarantined_snippets', 'user_preferences', 'clipboard_items', 'audit_log', 'sessions', 'snippet_groups']
  LOOP
    IF to_regclass('public.' || legacy) IS NOT NULL THEN
      EXECUTE format('DELETE FROM public.%I WHERE user_id = $1', legacy) USING p_user_id;
    END IF;
  END LOOP;
  -- Kept without a name until their refresh tokens expire: a missing row would let them sign back in.
  UPDATE public.devices SET revoked = TRUE, device_name = 'erased', last_seen_at = NOW() WHERE user_id = p_user_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.erase_account(TEXT) FROM PUBLIC;

-- Only the API talks to the database --------------------------------------------
-- No client uses PostgREST, yet its public roles could still reach tables through policies
-- written for it: share_codes_select showed every active code to anyone, and members_manage
-- and workspaces_update compared a column with itself, so an admin of any workspace passed
-- the check for all of them. Taking the grants away closes this whole class of mistake.
DROP POLICY IF EXISTS share_codes_select ON public.share_codes;
DROP POLICY IF EXISTS members_manage ON public.workspace_members;
DROP POLICY IF EXISTS workspaces_update ON public.workspaces;
DO $$
DECLARE
  fn regprocedure;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    -- Functions that run with the owner's rights (claim_share_code and friends) were callable by anyone.
    FOR fn IN SELECT p.oid::regprocedure FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef AND p.proowner = (SELECT oid FROM pg_roles WHERE rolname = current_user)
    LOOP
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
    END LOOP;
  END IF;
END $$;
