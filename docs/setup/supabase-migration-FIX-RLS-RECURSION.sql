-- FIX-RLS-RECURSION: Prevent infinite recursion in workspace_members RLS policy
-- Setting SECURITY DEFINER ensures the internal membership check executes without re-triggering RLS.

CREATE OR REPLACE FUNCTION public.is_workspace_member(ws_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.workspace_members
        WHERE workspace_id = ws_id AND user_id = auth.uid()::text
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.can_edit_workspace(ws_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

CREATE OR REPLACE FUNCTION public.is_workspace_admin(ws_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

DROP POLICY IF EXISTS members_manage ON public.workspace_members;
CREATE POLICY members_manage ON public.workspace_members
FOR ALL
USING (
    is_workspace_admin(workspace_id)
);

DROP POLICY IF EXISTS members_select ON public.workspace_members;
CREATE POLICY members_select ON public.workspace_members
FOR SELECT
USING (
    user_id = auth.uid()::text OR is_workspace_member(workspace_id)
);
