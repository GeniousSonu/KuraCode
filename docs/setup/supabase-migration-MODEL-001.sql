-- ==============================================================================
-- KuraCode Database Migration MODEL-001
-- Description: Expand snippets table with origin, content_hash, and deleted_at (Trash);
--              Create duplicate lookup index;
--              Flag clipboard_items with legacy_clipboard compatibility;
--              Migrate unexpired clipboard items to snippets idempotently.
-- Target: Supabase / PostgreSQL 16+
-- Safe & Idempotent: Can be executed multiple times without data loss.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Expand public.snippets
-- ------------------------------------------------------------------------------

-- Add origin column (with check constraint) if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'snippets' AND column_name = 'origin'
    ) THEN
        ALTER TABLE public.snippets 
        ADD COLUMN origin TEXT DEFAULT 'paste' 
        CHECK (origin IN ('selection', 'code_block', 'paste', 'import', 'desktop_hotkey', 'shared_import'));
    END IF;
END $$;

-- Add content_hash column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'snippets' AND column_name = 'content_hash'
    ) THEN
        ALTER TABLE public.snippets ADD COLUMN content_hash TEXT;
    END IF;
END $$;

-- Add deleted_at column for soft-delete Trash if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'snippets' AND column_name = 'deleted_at'
    ) THEN
        ALTER TABLE public.snippets ADD COLUMN deleted_at TIMESTAMPTZ;
    END IF;
END $$;

-- Backfill content_hash for existing snippets using whitespace-stripped MD5
UPDATE public.snippets
SET content_hash = md5(regexp_replace(code, '\s+', '', 'g'))
WHERE content_hash IS NULL;

-- Create index for instant duplicate lookups scoped per workspace
CREATE INDEX IF NOT EXISTS idx_snippets_workspace_hash 
ON public.snippets(workspace_id, content_hash) 
WHERE deleted_at IS NULL;

-- Create index on deleted_at for fast Trash queries and auto-purge
CREATE INDEX IF NOT EXISTS idx_snippets_deleted_at 
ON public.snippets(deleted_at) 
WHERE deleted_at IS NOT NULL;


-- ------------------------------------------------------------------------------
-- 2. Legacy Compatibility Layer for public.clipboard_items
-- ------------------------------------------------------------------------------

-- Keep clipboard_items table active for older client sync.
-- Add legacy_clipboard flag to mark entries written by older client versions.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'clipboard_items' AND column_name = 'legacy_clipboard'
    ) THEN
        ALTER TABLE public.clipboard_items ADD COLUMN legacy_clipboard BOOLEAN NOT NULL DEFAULT TRUE;
    END IF;
END $$;


-- ------------------------------------------------------------------------------
-- 3. Idempotent Data Migration: Convert unexpired clipboard items to snippets
-- ------------------------------------------------------------------------------

-- Convert non-expired clipboard items into Personal Space snippets (workspace_id = NULL)
-- with origin = 'paste'.
-- Uses deterministic IDs ('snp_mig_' || substr(id, 6)) to ensure idempotency.
INSERT INTO public.snippets (
    id,
    workspace_id,
    user_id,
    title,
    code,
    raw,
    language,
    pinned,
    origin,
    content_hash,
    created_at,
    updated_at
)
SELECT
    ('snp_mig_' || substr(ci.id, 6)) AS id,
    NULL AS workspace_id,
    ci.user_id,
    COALESCE(NULLIF(trim(substring(ci.content from 1 for 40)), ''), 'Migrated snippet') AS title,
    ci.content AS code,
    ci.content AS raw,
    'plaintext' AS language,
    ci.pinned,
    'paste' AS origin,
    COALESCE(ci.content_hash, md5(regexp_replace(ci.content, '\s+', '', 'g'))) AS content_hash,
    ci.created_at,
    NOW() AS updated_at
FROM public.clipboard_items ci
WHERE ci.expires_at > NOW()
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ------------------------------------------------------------------------------
-- 4. Verification Queries (Owner can run to confirm migration success)
-- ------------------------------------------------------------------------------
-- 1. Check snippet columns:
--    SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'snippets' AND column_name IN ('origin', 'content_hash', 'deleted_at');
-- 2. Check duplicate index:
--    SELECT indexname FROM pg_indexes WHERE tablename = 'snippets' AND indexname = 'idx_snippets_workspace_hash';
-- 3. Count migrated snippets:
--    SELECT COUNT(*) FROM public.snippets WHERE id LIKE 'snp_mig_%';
-- 4. Check legacy clipboard items flag:
--    SELECT COUNT(*) FROM public.clipboard_items WHERE legacy_clipboard = TRUE;

