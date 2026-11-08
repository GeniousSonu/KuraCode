-- ==============================================================================
-- KuraCode Staging Database Rollback Script
-- CAUTION: RUN ONLY IN STAGING / TEST ENVIRONMENTS.
-- This script completely tears down all public schema tables, functions, and policies.
-- ==============================================================================

DO $$
BEGIN
    -- 1. Detach Realtime
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        BEGIN
            ALTER PUBLICATION supabase_realtime DROP TABLE IF EXISTS public.snippets;
            ALTER PUBLICATION supabase_realtime DROP TABLE IF EXISTS public.clipboard_items;
        EXCEPTION WHEN others THEN NULL;
        END;
    END IF;

    -- 2. Drop Triggers
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
        DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
    END IF;

    -- 3. Drop Functions
    DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
    DROP FUNCTION IF EXISTS public.claim_share_code(TEXT) CASCADE;
    DROP FUNCTION IF EXISTS public.accept_invitation(TEXT, TEXT) CASCADE;
    DROP FUNCTION IF EXISTS public.cleanup_expired_records() CASCADE;
    DROP FUNCTION IF EXISTS public.is_workspace_member(TEXT) CASCADE;
    DROP FUNCTION IF EXISTS public.can_edit_workspace(TEXT) CASCADE;

    -- 4. Drop Tables (in reverse dependency order)
    DROP TABLE IF EXISTS public.altcha_used_challenges CASCADE;
    DROP TABLE IF EXISTS public.audit_log CASCADE;
    DROP TABLE IF EXISTS public.clipboard_items CASCADE;
    DROP TABLE IF EXISTS public.sessions CASCADE;
    DROP TABLE IF EXISTS public.devices CASCADE;
    DROP TABLE IF EXISTS public.share_codes CASCADE;
    DROP TABLE IF EXISTS public.snippet_groups CASCADE;
    DROP TABLE IF EXISTS public.snippets CASCADE;
    DROP TABLE IF EXISTS public.invitations CASCADE;
    DROP TABLE IF EXISTS public.workspace_members CASCADE;
    DROP TABLE IF EXISTS public.workspaces CASCADE;
END $$;

