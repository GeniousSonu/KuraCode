-- ==============================================================================
-- KuraCode Database Migration: SEC-RLS-001
-- Description: Enables Row-Level Security on every table in the `public` schema
--              that was created without it, and adds owner-scoped read policies
--              for the three tables introduced by WORKSPACESYNC-001
--              (sync_change_log, user_preferences, quarantined_snippets),
--              which shipped with RLS disabled and therefore allowed anyone
--              holding the project URL and the public anon key to read, insert,
--              update and delete every user's rows.
-- Target: PostgreSQL 16+ / Supabase
-- Additive, backward compatible and idempotent: safe to run repeatedly.
--
-- Notes
--   * ENABLE (not FORCE) ROW LEVEL SECURITY is used on purpose. The KuraCode API
--     connects as the table owner (`postgres`), which is exempt from ENABLE but
--     NOT from FORCE. Using FORCE here would break every API read and write.
--   * No KuraCode client calls PostgREST (there is no `supabase.from(...)` or
--     `.rpc(...)` anywhere in packages/web or packages/extension; the web app
--     uses Supabase only for `auth`), so enabling RLS cannot break a client.
--   * `user_id` columns are TEXT while `auth.uid()` returns UUID, hence the
--     explicit `::text` cast in every policy.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. public.sync_change_log — per-user sync feed (payload contains snippet
--    titles and ids). Readable by its owner only; writes stay server-side.
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'sync_change_log') THEN
        EXECUTE 'ALTER TABLE public.sync_change_log ENABLE ROW LEVEL SECURITY';

        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public' AND tablename = 'sync_change_log'
              AND policyname = 'sync_change_log_select_own'
        ) THEN
            EXECUTE $pol$
                CREATE POLICY sync_change_log_select_own
                ON public.sync_change_log
                FOR SELECT
                TO authenticated
                USING (user_id = auth.uid()::text)
            $pol$;
        END IF;
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. public.user_preferences — one row per user. Self-service for its owner.
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'user_preferences') THEN
        EXECUTE 'ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY';

        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public' AND tablename = 'user_preferences'
              AND policyname = 'user_preferences_rw_own'
        ) THEN
            EXECUTE $pol$
                CREATE POLICY user_preferences_rw_own
                ON public.user_preferences
                FOR ALL
                TO authenticated
                USING (user_id = auth.uid()::text)
                WITH CHECK (user_id = auth.uid()::text)
            $pol$;
        END IF;
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. public.quarantined_snippets — holds title/code/raw of snippets held back by
--    a data repair. Owner-read only; writes are repair-time and server-side.
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'quarantined_snippets') THEN
        EXECUTE 'ALTER TABLE public.quarantined_snippets ENABLE ROW LEVEL SECURITY';

        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public' AND tablename = 'quarantined_snippets'
              AND policyname = 'quarantined_snippets_select_own'
        ) THEN
            EXECUTE $pol$
                CREATE POLICY quarantined_snippets_select_own
                ON public.quarantined_snippets
                FOR SELECT
                TO authenticated
                USING (user_id = auth.uid()::text)
            $pol$;
        END IF;
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 4. Catch-all: fail closed on any other public table still without RLS.
--    Views, foreign tables and partitions are skipped. Each table changed is
--    reported as a NOTICE so the operator can see exactly what moved.
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    r RECORD;
    changed INT := 0;
BEGIN
    FOR r IN
        SELECT c.relname
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND c.relrowsecurity = FALSE
        ORDER BY c.relname
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.relname);
        RAISE NOTICE 'SEC-RLS-001: enabled RLS on public.% (had none)', r.relname;
        changed := changed + 1;
    END LOOP;

    RAISE NOTICE 'SEC-RLS-001: % additional table(s) switched to row-level security.', changed;
END $$;

-- ------------------------------------------------------------------------------
-- 5. Verification: fail the migration if any public table is still unprotected.
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    open_count INT;
    open_list  TEXT;
BEGIN
    SELECT count(*), coalesce(string_agg(c.relname, ', ' ORDER BY c.relname), '')
      INTO open_count, open_list
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relrowsecurity = FALSE;

    IF open_count > 0 THEN
        RAISE EXCEPTION 'SEC-RLS-001 verification failed: % public table(s) still without RLS: %', open_count, open_list;
    END IF;

    RAISE NOTICE 'SEC-RLS-001 verification passed: every table in public has row-level security enabled.';
END $$;

COMMIT;
