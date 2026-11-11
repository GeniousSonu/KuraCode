-- ==============================================================================
-- KuraCode Database Migration WSDELETE-001
-- Description: Server-Enforced Workspace Deletion with Personal Space Protection,
--              14-Day Soft Delete Grace Period, Cascade Invalidation, and Audit Logging.
-- Target: Supabase / PostgreSQL 16+
-- Safe & Idempotent: Can be executed multiple times without data loss.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Schema Extensions for public.workspaces
-- ------------------------------------------------------------------------------

-- Add is_personal column (default FALSE)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'workspaces' AND column_name = 'is_personal'
    ) THEN
        ALTER TABLE public.workspaces 
        ADD COLUMN is_personal BOOLEAN NOT NULL DEFAULT FALSE;
    END IF;
END $$;

-- Add deleted_at column for 14-day soft-delete grace period
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'workspaces' AND column_name = 'deleted_at'
    ) THEN
        ALTER TABLE public.workspaces 
        ADD COLUMN deleted_at TIMESTAMPTZ NULL;
    END IF;
END $$;

-- Backfill existing workspaces: mark "Personal Space" or the oldest workspace per user as is_personal = TRUE
UPDATE public.workspaces
SET is_personal = TRUE
WHERE name = 'Personal Space'
   OR id IN (
       SELECT DISTINCT ON (owner_id) id 
       FROM public.workspaces 
       ORDER BY owner_id, created_at ASC
   );

-- Constraint: Personal space can NEVER have deleted_at set
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'check_personal_workspace_not_deleted'
    ) THEN
        ALTER TABLE public.workspaces
        ADD CONSTRAINT check_personal_workspace_not_deleted
        CHECK (NOT (is_personal = TRUE AND deleted_at IS NOT NULL));
    END IF;
END $$;

-- Index for soft-deleted workspace lookup & cleanup
CREATE INDEX IF NOT EXISTS idx_workspaces_deleted_at 
ON public.workspaces(deleted_at) 
WHERE deleted_at IS NOT NULL;

-- Index for personal workspace queries
CREATE INDEX IF NOT EXISTS idx_workspaces_owner_personal 
ON public.workspaces(owner_id, is_personal);


-- ------------------------------------------------------------------------------
-- 2. Trigger: Prevent Any Deletion / Soft-Deletion of Personal Space (Fail-Closed)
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
-- 3. Stored Procedures: delete_workspace & restore_workspace
-- ------------------------------------------------------------------------------

-- Soft-deletes a workspace, invalidates invites/share codes, marks snippets, logs audit
CREATE OR REPLACE FUNCTION public.delete_workspace(p_ws_id TEXT)
RETURNS JSONB AS $$
DECLARE
    v_ws public.workspaces%ROWTYPE;
    v_actor_id TEXT;
    v_snippet_count INT := 0;
BEGIN
    v_actor_id := auth.uid()::text;
    IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_ws FROM public.workspaces WHERE id = p_ws_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Workspace not found' USING ERRCODE = 'P0002';
    END IF;

    -- Rule: Personal space cannot be deleted
    IF v_ws.is_personal = TRUE THEN
        RAISE EXCEPTION 'Personal workspace cannot be deleted' USING ERRCODE = 'P0001';
    END IF;

    -- Rule: Only the owner can delete
    IF v_ws.owner_id <> v_actor_id THEN
        RAISE EXCEPTION 'Insufficient permissions: only the workspace owner can delete this workspace' USING ERRCODE = '42501';
    END IF;

    -- Count active snippets
    SELECT COUNT(*) INTO v_snippet_count FROM public.snippets WHERE workspace_id = p_ws_id AND deleted_at IS NULL;

    -- Mark workspace deleted
    UPDATE public.workspaces
    SET deleted_at = NOW(), updated_at = NOW()
    WHERE id = p_ws_id;

    -- Cascade soft-delete to snippets
    UPDATE public.snippets
    SET deleted_at = NOW()
    WHERE workspace_id = p_ws_id AND deleted_at IS NULL;

    -- Revoke pending invitations
    UPDATE public.invitations
    SET claimed_at = NOW()
    WHERE workspace_id = p_ws_id AND claimed_at IS NULL;

    -- Invalidate active share codes
    UPDATE public.share_codes
    SET expires_at = NOW()
    WHERE workspace_id = p_ws_id AND expires_at > NOW();

    -- Audit log
    INSERT INTO public.audit_log (workspace_id, user_id, action, resource_type, resource_id, details)
    VALUES (
        p_ws_id,
        v_actor_id,
        'workspace_deleted',
        'workspace',
        p_ws_id,
        jsonb_build_object(
            'workspace_name', v_ws.name,
            'snippets_affected', v_snippet_count,
            'grace_period_days', 14,
            'purge_at', NOW() + INTERVAL '14 days'
        )
    );

    RETURN jsonb_build_object(
        'status', 'deleted',
        'workspace_id', p_ws_id,
        'snippets_affected', v_snippet_count,
        'purge_at', NOW() + INTERVAL '14 days'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Restores a soft-deleted workspace within the 14-day grace period
CREATE OR REPLACE FUNCTION public.restore_workspace(p_ws_id TEXT)
RETURNS JSONB AS $$
DECLARE
    v_ws public.workspaces%ROWTYPE;
    v_actor_id TEXT;
    v_deleted_at TIMESTAMPTZ;
BEGIN
    v_actor_id := auth.uid()::text;
    IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_ws FROM public.workspaces WHERE id = p_ws_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Workspace not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_ws.deleted_at IS NULL THEN
        RETURN jsonb_build_object('status', 'active', 'workspace_id', p_ws_id);
    END IF;

    -- Rule: Only the owner can restore
    IF v_ws.owner_id <> v_actor_id THEN
        RAISE EXCEPTION 'Insufficient permissions: only the workspace owner can restore this workspace' USING ERRCODE = '42501';
    END IF;

    -- Rule: Must be within 14-day grace period
    IF v_ws.deleted_at < NOW() - INTERVAL '14 days' THEN
        RAISE EXCEPTION 'Workspace deletion grace period has expired (exceeded 14 days)' USING ERRCODE = 'P0003';
    END IF;

    v_deleted_at := v_ws.deleted_at;

    -- Restore workspace
    UPDATE public.workspaces
    SET deleted_at = NULL, updated_at = NOW()
    WHERE id = p_ws_id;

    -- Restore snippets soft-deleted around the same time
    UPDATE public.snippets
    SET deleted_at = NULL
    WHERE workspace_id = p_ws_id AND deleted_at >= v_deleted_at - INTERVAL '1 minute';

    -- Audit log
    INSERT INTO public.audit_log (workspace_id, user_id, action, resource_type, resource_id, details)
    VALUES (
        p_ws_id,
        v_actor_id,
        'workspace_restored',
        'workspace',
        p_ws_id,
        jsonb_build_object('workspace_name', v_ws.name, 'restored_at', NOW())
    );

    RETURN jsonb_build_object('status', 'restored', 'workspace_id', p_ws_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Permanently purges workspaces soft-deleted more than 14 days ago
CREATE OR REPLACE FUNCTION public.purge_expired_deleted_workspaces()
RETURNS INT AS $$
DECLARE
    v_count INT := 0;
BEGIN
    -- Delete workspaces older than 14 days (foreign keys with ON DELETE CASCADE remove members, snippets, invitations)
    WITH purged AS (
        DELETE FROM public.workspaces
        WHERE deleted_at IS NOT NULL 
          AND deleted_at < NOW() - INTERVAL '14 days'
          AND is_personal = FALSE
        RETURNING id
    )
    SELECT COUNT(*) INTO v_count FROM purged;

    RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ------------------------------------------------------------------------------
-- 4. Update Row-Level Security (RLS) Policies
-- ------------------------------------------------------------------------------

-- Hide soft-deleted workspaces from normal queries
DROP POLICY IF EXISTS workspaces_select ON public.workspaces;
CREATE POLICY workspaces_select ON public.workspaces
    FOR SELECT USING (
        (owner_id = auth.uid()::text OR is_workspace_member(id))
        AND deleted_at IS NULL
    );

-- Allow owners to inspect trash
DROP POLICY IF EXISTS workspaces_trash_select ON public.workspaces;
CREATE POLICY workspaces_trash_select ON public.workspaces
    FOR SELECT USING (
        owner_id = auth.uid()::text 
        AND deleted_at IS NOT NULL
        AND deleted_at >= NOW() - INTERVAL '14 days'
    );

-- Delete policy: fail closed on personal workspaces
DROP POLICY IF EXISTS workspaces_delete ON public.workspaces;
CREATE POLICY workspaces_delete ON public.workspaces
    FOR DELETE USING (
        owner_id = auth.uid()::text 
        AND is_personal = FALSE
    );

COMMIT;

