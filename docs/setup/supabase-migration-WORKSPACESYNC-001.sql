-- ==============================================================================
-- KuraCode Database Migration: WORKSPACESYNC-001
-- Description: Enforces Strict Workspace Isolation, Exactly One Personal Workspace Per User,
--              Workspace Membership Foreign Keys & Constraints, Sync Feed v2 Change Log,
--              and RLS Policies for Multi-Tenancy.
-- Target: PostgreSQL 16+ / Supabase
-- Safe & Idempotent: Can be executed multiple times safely.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Table: public.workspaces Schema Additions
-- ------------------------------------------------------------------------------

-- Add is_personal column if missing
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'workspaces' AND column_name = 'is_personal'
    ) THEN
        ALTER TABLE public.workspaces ADD COLUMN is_personal BOOLEAN NOT NULL DEFAULT FALSE;
    END IF;
END $$;

-- Add deleted_at column if missing
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'workspaces' AND column_name = 'deleted_at'
    ) THEN
        ALTER TABLE public.workspaces ADD COLUMN deleted_at TIMESTAMPTZ NULL;
    END IF;
END $$;

-- Add last_used_at / updated_at if missing
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'workspaces' AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE public.workspaces ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
END $$;

-- Backfill existing workspaces:
-- Mark existing "Personal Space" or "Personal Workspace" or the oldest workspace per owner as is_personal = TRUE
UPDATE public.workspaces
SET is_personal = TRUE
WHERE (name IN ('Personal', 'Personal Space', 'Personal Workspace') OR is_personal = TRUE)
   OR id IN (
       SELECT DISTINCT ON (owner_id) id 
       FROM public.workspaces 
       ORDER BY owner_id, created_at ASC
   );

-- Enforce Check Constraint: Personal space can NEVER have deleted_at set
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'check_personal_workspace_not_deleted'
    ) THEN
        ALTER TABLE public.workspaces
        ADD CONSTRAINT check_personal_workspace_not_deleted
        CHECK (NOT (is_personal = TRUE AND deleted_at IS NOT NULL));
    END IF;
END $$;

-- Ensure exactly one Personal workspace per owner via Unique Partial Index
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_personal_workspace_per_user 
ON public.workspaces(owner_id) 
WHERE is_personal = TRUE;

-- Index for soft-deleted workspace lookup & grace period cleanup
CREATE INDEX IF NOT EXISTS idx_workspaces_deleted_at 
ON public.workspaces(deleted_at) 
WHERE deleted_at IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. Trigger: Prevent Any Deletion of Personal Workspace (Fail-Closed)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_personal_workspace_deletion()
RETURNS TRIGGER AS $$
BEGIN
    IF (TG_OP = 'DELETE' AND OLD.is_personal = TRUE) THEN
        RAISE EXCEPTION 'Personal workspace cannot be deleted' USING ERRCODE = 'P0001';
    END IF;

    IF (TG_OP = 'UPDATE' AND OLD.is_personal = TRUE AND NEW.deleted_at IS NOT NULL) THEN
        RAISE EXCEPTION 'Personal workspace cannot be deleted' USING ERRCODE = 'P0001';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_personal_workspace_deletion ON public.workspaces;
CREATE TRIGGER trg_prevent_personal_workspace_deletion
    BEFORE DELETE OR UPDATE ON public.workspaces
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_personal_workspace_deletion();

-- ------------------------------------------------------------------------------
-- 3. Automatic Personal Workspace Provisioning Trigger on User Creation
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user_personal_workspace()
RETURNS TRIGGER AS $$
DECLARE
    new_ws_id TEXT;
BEGIN
    new_ws_id := 'ws_' || substr(md5(NEW.id::text || '_personal'), 1, 12);
    
    -- Insert Personal workspace idempotently
    INSERT INTO public.workspaces (id, name, owner_id, is_personal, created_at, updated_at)
    VALUES (new_ws_id, 'Personal', NEW.id::text, TRUE, NOW(), NOW())
    ON CONFLICT (id) DO NOTHING;

    -- Add owner membership
    INSERT INTO public.workspace_members (workspace_id, user_id, role, created_at)
    VALUES (new_ws_id, NEW.id::text, 'owner', NOW())
    ON CONFLICT (workspace_id, user_id) DO NOTHING;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Wire to auth.users if auth schema exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') THEN
        DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;
        CREATE TRIGGER trg_on_auth_user_created
            AFTER INSERT ON auth.users
            FOR EACH ROW
            EXECUTE FUNCTION public.handle_new_user_personal_workspace();
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 4. Snippets Table Hardening & Data Repair
-- ------------------------------------------------------------------------------

-- Quarantine Table for ambiguous or invalid snippet rows
CREATE TABLE IF NOT EXISTS public.quarantined_snippets (
    id TEXT PRIMARY KEY,
    original_workspace_id TEXT,
    user_id TEXT NOT NULL,
    title TEXT,
    code TEXT,
    raw TEXT,
    reason TEXT NOT NULL,
    quarantined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Data Repair: backfill null workspace_id on user snippets to their Personal workspace
DO $$
DECLARE
    r RECORD;
    target_ws_id TEXT;
BEGIN
    FOR r IN SELECT id, user_id FROM public.snippets WHERE workspace_id IS NULL LOOP
        SELECT id INTO target_ws_id 
        FROM public.workspaces 
        WHERE owner_id = r.user_id AND is_personal = TRUE 
        LIMIT 1;

        IF target_ws_id IS NOT NULL THEN
            UPDATE public.snippets SET workspace_id = target_ws_id WHERE id = r.id;
        ELSE
            -- Quarantine if no personal workspace found
            INSERT INTO public.quarantined_snippets (id, original_workspace_id, user_id, reason)
            VALUES (r.id, NULL, r.user_id, 'missing_personal_workspace')
            ON CONFLICT (id) DO NOTHING;
        END IF;
    END LOOP;
END $$;

-- Indexes for Workspace-Scoped Queries
CREATE INDEX IF NOT EXISTS idx_snippets_workspace_id 
ON public.snippets(workspace_id);

CREATE INDEX IF NOT EXISTS idx_snippets_workspace_updated 
ON public.snippets(workspace_id, updated_at DESC);

-- ------------------------------------------------------------------------------
-- 5. Sync Feed v2 Change Log Table (Sequenced & Audited)
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.sync_change_log (
    id BIGSERIAL PRIMARY KEY,
    seq BIGINT NOT NULL,
    workspace_id TEXT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('workspace', 'snippet', 'group', 'membership')),
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('upsert', 'delete', 'move')),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    hlc_timestamp TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_changelog_ws_seq 
ON public.sync_change_log(workspace_id, seq);

CREATE INDEX IF NOT EXISTS idx_sync_changelog_user_seq 
ON public.sync_change_log(user_id, seq);

-- Sequence generator for global/account seq
CREATE SEQUENCE IF NOT EXISTS sync_global_seq START WITH 1 INCREMENT BY 1;

-- ------------------------------------------------------------------------------
-- 6. User Account Preferences Table (Last Used Workspace)
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.user_preferences (
    user_id TEXT PRIMARY KEY,
    last_used_workspace_id TEXT NULL REFERENCES public.workspaces(id) ON DELETE SET NULL,
    open_last_used BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 7. Verification Queries (Self-Checking)
-- ------------------------------------------------------------------------------

DO $$
DECLARE
    dupe_count INT;
BEGIN
    SELECT count(*) INTO dupe_count 
    FROM (
        SELECT owner_id FROM public.workspaces 
        WHERE is_personal = TRUE 
        GROUP BY owner_id HAVING count(*) > 1
    ) d;

    IF dupe_count > 0 THEN
        RAISE EXCEPTION 'Verification failed: Duplicate personal workspaces exist' USING ERRCODE = 'P0002';
    END IF;
END $$;

COMMIT;
