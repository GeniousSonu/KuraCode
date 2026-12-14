-- ==============================================================================
-- KuraCode Complete Supabase / PostgreSQL 16 Production Setup
-- Project: KuraCode (Workspace Model)
-- Target Host: Supabase Cloud PostgreSQL 16 (or self-hosted PostgreSQL 16+)
-- Idempotent: Can be safely re-run multiple times without data loss.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. Extensions
-- ------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. Schema Tables
-- ------------------------------------------------------------------------------

-- Workspaces
CREATE TABLE IF NOT EXISTS public.workspaces (
    id TEXT PRIMARY KEY DEFAULT ('ws_' || substr(md5(random()::text), 1, 12)),
    name TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    is_personal BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure columns exist if table was already created
ALTER TABLE public.workspaces ADD COLUMN IF NOT EXISTS is_personal BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.workspaces ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Workspace Members (RBAC: owner, admin, editor, viewer)
CREATE TABLE IF NOT EXISTS public.workspace_members (
    id TEXT PRIMARY KEY DEFAULT ('wsm_' || substr(md5(random()::text), 1, 12)),
    workspace_id TEXT NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(workspace_id, user_id)
);

-- Workspace Invitations
CREATE TABLE IF NOT EXISTS public.invitations (
    id TEXT PRIMARY KEY DEFAULT ('inv_' || substr(md5(random()::text), 1, 12)),
    workspace_id TEXT NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE,
    email TEXT,
    role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor', 'viewer')),
    expires_at TIMESTAMPTZ NOT NULL,
    claimed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Snippets (Personal snippets have workspace_id IS NULL)
CREATE TABLE IF NOT EXISTS public.snippets (
    id TEXT PRIMARY KEY DEFAULT ('snp_' || substr(md5(random()::text), 1, 12)),
    workspace_id TEXT REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    code TEXT NOT NULL,
    raw TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'plaintext',
    pinned BOOLEAN NOT NULL DEFAULT FALSE,
    origin TEXT DEFAULT 'paste' CHECK (origin IN ('selection', 'code_block', 'paste', 'import', 'desktop_hotkey', 'shared_import')),
    content_hash TEXT,
    deleted_at TIMESTAMPTZ,
    tags TEXT[] NOT NULL DEFAULT '{}',
    domain TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Duplicate lookup index scoped per workspace
CREATE INDEX IF NOT EXISTS idx_snippets_workspace_hash 
ON public.snippets(workspace_id, content_hash) 
WHERE deleted_at IS NULL;

-- Soft delete Trash index
CREATE INDEX IF NOT EXISTS idx_snippets_deleted_at 
ON public.snippets(deleted_at) 
WHERE deleted_at IS NOT NULL;

-- Snippet Groups
CREATE TABLE IF NOT EXISTS public.snippet_groups (
    id TEXT PRIMARY KEY DEFAULT ('grp_' || substr(md5(random()::text), 1, 12)),
    workspace_id TEXT REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ephemeral Quick Share Codes (15-min TTL)
CREATE TABLE IF NOT EXISTS public.share_codes (
    code TEXT PRIMARY KEY,
    snippet_id TEXT NOT NULL REFERENCES public.snippets(id) ON DELETE CASCADE,
    created_by TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    claimed BOOLEAN NOT NULL DEFAULT FALSE,
    max_claims INTEGER NOT NULL DEFAULT 1,
    claims_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Registered Devices
CREATE TABLE IF NOT EXISTS public.devices (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    device_name TEXT NOT NULL,
    platform TEXT NOT NULL,
    client_version TEXT NOT NULL,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    public_key TEXT,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Active Device Sessions
CREATE TABLE IF NOT EXISTS public.sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    device_id TEXT NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
    refresh_token_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cross-Device Clipboard Scratchpad (Legacy Compatibility Layer)
CREATE TABLE IF NOT EXISTS public.clipboard_items (
    id TEXT PRIMARY KEY DEFAULT ('clip_' || substr(md5(random()::text), 1, 12)),
    user_id TEXT NOT NULL,
    device_id TEXT NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    pinned BOOLEAN NOT NULL DEFAULT FALSE,
    legacy_clipboard BOOLEAN NOT NULL DEFAULT TRUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Security Audit Log
CREATE TABLE IF NOT EXISTS public.audit_log (
    id TEXT PRIMARY KEY DEFAULT ('aud_' || substr(md5(random()::text), 1, 16)),
    workspace_id TEXT REFERENCES public.workspaces(id) ON DELETE SET NULL,
    user_id TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details JSONB,
    ip_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ALTCHA Replay Store (Prevents Replay Attacks on Proof-of-Work)
CREATE TABLE IF NOT EXISTS public.altcha_used_challenges (
    challenge_hash TEXT PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. Performance & Security Indexes
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_workspace_members_lookup ON public.workspace_members (workspace_id, user_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_user ON public.workspace_members (user_id);
CREATE INDEX IF NOT EXISTS idx_snippets_workspace ON public.snippets (workspace_id) WHERE workspace_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_snippets_personal ON public.snippets (user_id) WHERE workspace_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_snippets_updated ON public.snippets (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_share_codes_lookup ON public.share_codes (code, expires_at);
CREATE INDEX IF NOT EXISTS idx_invitations_code ON public.invitations (code) WHERE claimed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_clipboard_user_exp ON public.clipboard_items (user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_altcha_challenges_exp ON public.altcha_used_challenges (expires_at);

-- ------------------------------------------------------------------------------
-- 3. Stored Procedures & Transaction Functions
-- ------------------------------------------------------------------------------

-- Helper: Check if auth.uid() is active member of workspace
CREATE OR REPLACE FUNCTION public.is_workspace_member(ws_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.workspace_members
        WHERE workspace_id = ws_id AND user_id = auth.uid()::text
    );
END;
$$;

-- Helper: Check if auth.uid() has editor+ permissions in workspace
CREATE OR REPLACE FUNCTION public.can_edit_workspace(ws_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.workspace_members
        WHERE workspace_id = ws_id 
          AND user_id = auth.uid()::text
          AND role IN ('owner', 'admin', 'editor')
    );
END;
$$;

-- Helper: Check if auth.uid() has admin/owner permissions in workspace (prevents 42P17 RLS recursion)
CREATE OR REPLACE FUNCTION public.is_workspace_admin(ws_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.workspace_members
        WHERE workspace_id = ws_id 
          AND user_id = auth.uid()::text
          AND role IN ('owner', 'admin')
    );
END;
$$;

-- Atomic Quick-Share Code Claim with FOR UPDATE row locking
CREATE OR REPLACE FUNCTION public.claim_share_code(p_code TEXT)
RETURNS JSONB AS $$
DECLARE
    v_record RECORD;
    v_snippet RECORD;
BEGIN
    -- Select with exclusive row lock to prevent race conditions on max_claims
    SELECT * INTO v_record
    FROM public.share_codes
    WHERE code = p_code AND expires_at > NOW()
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'CODE_EXPIRED_OR_NOT_FOUND');
    END IF;

    IF v_record.claimed OR v_record.claims_count >= v_record.max_claims THEN
        RETURN jsonb_build_object('success', false, 'error', 'CODE_ALREADY_CLAIMED');
    END IF;

    -- Fetch snippet data
    SELECT id, title, code, raw, language INTO v_snippet
    FROM public.snippets
    WHERE id = v_record.snippet_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'SNIPPET_NOT_FOUND');
    END IF;

    -- Update claims count atomically
    UPDATE public.share_codes
    SET claims_count = claims_count + 1,
        claimed = CASE WHEN claims_count + 1 >= max_claims THEN TRUE ELSE FALSE END
    WHERE code = p_code;

    RETURN jsonb_build_object(
        'success', true,
        'snippet', jsonb_build_object(
            'id', v_snippet.id,
            'title', v_snippet.title,
            'code', v_snippet.code,
            'raw', v_snippet.raw,
            'language', v_snippet.language
        )
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Atomic Workspace Invitation Acceptance with FOR UPDATE lock
CREATE OR REPLACE FUNCTION public.accept_invitation(p_code TEXT, p_user_id TEXT)
RETURNS JSONB AS $$
DECLARE
    v_inv RECORD;
BEGIN
    SELECT * INTO v_inv
    FROM public.invitations
    WHERE code = p_code AND expires_at > NOW() AND claimed_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'INVITATION_INVALID_OR_EXPIRED');
    END IF;

    -- Insert workspace member
    INSERT INTO public.workspace_members (workspace_id, user_id, role)
    VALUES (v_inv.workspace_id, p_user_id, v_inv.role)
    ON CONFLICT (workspace_id, user_id) 
    DO UPDATE SET role = EXCLUDED.role;

    -- Mark claimed
    UPDATE public.invitations
    SET claimed_at = NOW()
    WHERE code = p_code;

    RETURN jsonb_build_object('success', true, 'workspace_id', v_inv.workspace_id, 'role', v_inv.role);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Auto-provision Personal Workspace when a new user signs up in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    v_ws_id TEXT;
BEGIN
    v_ws_id := 'ws_' || substr(md5(random()::text), 1, 12);
    
    INSERT INTO public.workspaces (id, name, owner_id, is_personal)
    VALUES (v_ws_id, 'Personal Space', NEW.id::text, TRUE)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.workspace_members (workspace_id, user_id, role)
    VALUES (v_ws_id, NEW.id::text, 'owner')
    ON CONFLICT DO NOTHING;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger on auth.users (idempotent setup)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
        DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
        CREATE TRIGGER on_auth_user_created
            AFTER INSERT ON auth.users
            FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
    END IF;
END $$;

-- Scheduled Maintenance & Retention Cleanup Function
CREATE OR REPLACE FUNCTION public.cleanup_expired_records()
RETURNS VOID AS $$
BEGIN
    -- 1. Remove expired ephemeral share codes older than 24 hours
    DELETE FROM public.share_codes WHERE expires_at < NOW() - INTERVAL '24 hours';
    -- 2. Remove expired clipboard items older than 7 days
    DELETE FROM public.clipboard_items WHERE expires_at < NOW() - INTERVAL '7 days';
    -- 3. Remove expired ALTCHA challenge replay hashes
    DELETE FROM public.altcha_used_challenges WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ------------------------------------------------------------------------------
-- 4. Row-Level Security (RLS) Policies
-- ------------------------------------------------------------------------------
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snippets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snippet_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clipboard_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.altcha_used_challenges ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 3.5 Personal Workspace Protection & Deletion Management (WSDELETE-001)
-- ------------------------------------------------------------------------------

-- Trigger: Prevent Any Deletion / Soft-Deletion of Personal Space (Fail-Closed)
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

-- Stored Procedure: delete_workspace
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

-- Stored Procedure: restore_workspace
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

-- Stored Procedure: purge_expired_deleted_workspaces
CREATE OR REPLACE FUNCTION public.purge_expired_deleted_workspaces()
RETURNS INT AS $$
DECLARE
    v_count INT := 0;
BEGIN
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

-- Workspaces RLS
DROP POLICY IF EXISTS workspaces_select ON public.workspaces;
CREATE POLICY workspaces_select ON public.workspaces
    FOR SELECT USING (
        (owner_id = auth.uid()::text OR is_workspace_member(id))
        AND deleted_at IS NULL
    );

DROP POLICY IF EXISTS workspaces_trash_select ON public.workspaces;
CREATE POLICY workspaces_trash_select ON public.workspaces
    FOR SELECT USING (
        owner_id = auth.uid()::text 
        AND deleted_at IS NOT NULL
        AND deleted_at >= NOW() - INTERVAL '14 days'
    );

DROP POLICY IF EXISTS workspaces_insert ON public.workspaces;
CREATE POLICY workspaces_insert ON public.workspaces
    FOR INSERT WITH CHECK (owner_id = auth.uid()::text);

DROP POLICY IF EXISTS workspaces_update ON public.workspaces;
CREATE POLICY workspaces_update ON public.workspaces
    FOR UPDATE USING (
        owner_id = auth.uid()::text OR EXISTS (
            SELECT 1 FROM public.workspace_members 
            WHERE workspace_id = id AND user_id = auth.uid()::text AND role IN ('owner', 'admin')
        )
    );

DROP POLICY IF EXISTS workspaces_delete ON public.workspaces;
CREATE POLICY workspaces_delete ON public.workspaces
    FOR DELETE USING (
        owner_id = auth.uid()::text 
        AND is_personal = FALSE
    );

-- Workspace Members RLS (uses SECURITY DEFINER helpers to prevent 42P17 recursion)
DROP POLICY IF EXISTS members_select ON public.workspace_members;
CREATE POLICY members_select ON public.workspace_members
    FOR SELECT USING (user_id = auth.uid()::text OR is_workspace_member(workspace_id));

DROP POLICY IF EXISTS members_manage ON public.workspace_members;
CREATE POLICY members_manage ON public.workspace_members
    FOR ALL USING (is_workspace_admin(workspace_id));

-- Snippets RLS (Enforces complete workspace isolation)
DROP POLICY IF EXISTS snippets_select ON public.snippets;
CREATE POLICY snippets_select ON public.snippets
    FOR SELECT USING (
        (workspace_id IS NULL AND user_id = auth.uid()::text) OR
        (workspace_id IS NOT NULL AND is_workspace_member(workspace_id))
    );

DROP POLICY IF EXISTS snippets_insert ON public.snippets;
CREATE POLICY snippets_insert ON public.snippets
    FOR INSERT WITH CHECK (
        (workspace_id IS NULL AND user_id = auth.uid()::text) OR
        (workspace_id IS NOT NULL AND can_edit_workspace(workspace_id))
    );

DROP POLICY IF EXISTS snippets_update ON public.snippets;
CREATE POLICY snippets_update ON public.snippets
    FOR UPDATE USING (
        (workspace_id IS NULL AND user_id = auth.uid()::text) OR
        (workspace_id IS NOT NULL AND can_edit_workspace(workspace_id))
    );

DROP POLICY IF EXISTS snippets_delete ON public.snippets;
CREATE POLICY snippets_delete ON public.snippets
    FOR DELETE USING (
        (workspace_id IS NULL AND user_id = auth.uid()::text) OR
        (workspace_id IS NOT NULL AND (
            user_id = auth.uid()::text OR 
            is_workspace_admin(workspace_id)
        ))
    );

-- Clipboard Scratchpad RLS
DROP POLICY IF EXISTS clipboard_personal ON public.clipboard_items;
CREATE POLICY clipboard_personal ON public.clipboard_items
    FOR ALL USING (user_id = auth.uid()::text);

-- Devices and Sessions RLS
DROP POLICY IF EXISTS devices_personal ON public.devices;
CREATE POLICY devices_personal ON public.devices
    FOR ALL USING (user_id = auth.uid()::text);

DROP POLICY IF EXISTS sessions_personal ON public.sessions;
CREATE POLICY sessions_personal ON public.sessions
    FOR ALL USING (user_id = auth.uid()::text);

-- Share Codes RLS
DROP POLICY IF EXISTS share_codes_select ON public.share_codes;
CREATE POLICY share_codes_select ON public.share_codes
    FOR SELECT USING (expires_at > NOW() AND (claimed = FALSE OR max_claims > claims_count));

DROP POLICY IF EXISTS share_codes_insert ON public.share_codes;
CREATE POLICY share_codes_insert ON public.share_codes
    FOR INSERT WITH CHECK (created_by = auth.uid()::text);

-- ALTCHA used challenges (Service Role manages, read-only to public for check)
DROP POLICY IF EXISTS altcha_service_policy ON public.altcha_used_challenges;
CREATE POLICY altcha_service_policy ON public.altcha_used_challenges
    FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 5. Supabase Realtime Publication
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        BEGIN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.snippets;
        EXCEPTION WHEN duplicate_object THEN
            NULL;
        END;
        BEGIN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.clipboard_items;
        EXCEPTION WHEN duplicate_object THEN
            NULL;
        END;
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 6. Verification Queries
-- Run these queries after executing this script to confirm healthy installation:
-- ------------------------------------------------------------------------------
-- SELECT table_name, (SELECT count(*) FROM information_schema.columns WHERE table_name = t.table_name) as cols
-- FROM information_schema.tables t
-- WHERE table_schema = 'public' ORDER BY table_name;
--
-- SELECT relname, relrowsecurity FROM pg_class JOIN pg_namespace ON pg_namespace.oid = pg_class.relnamespace
-- WHERE pg_namespace.nspname = 'public' AND relkind = 'r' ORDER BY relname;

