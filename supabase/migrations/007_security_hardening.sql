-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 007: Security Hardening (Supabase Advisors)
-- Aditiva, idempotente e segura para RLS existente.
-- =============================================================================

-- 1. Fixar search_path em public.set_updated_at()
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_updated_at'
  ) THEN
    ALTER FUNCTION public.set_updated_at() SET search_path = public;
  END IF;
END $$;

-- 2. Trigger functions: bloquear execução via RPC por anon e authenticated
DO $$
BEGIN
  IF to_regprocedure('public.handle_new_auth_user()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.prevent_last_admin_removal()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.prevent_last_admin_removal() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.set_updated_at()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- 3. Funções de negócio / helpers de RLS: revogar de anon e PUBLIC (manter authenticated/service_role)
DO $$
BEGIN
  IF to_regprocedure('public.accept_workspace_invite(text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.accept_workspace_invite(text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.accept_workspace_invite(text) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.create_workspace_with_owner(text,text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.create_workspace_with_owner(text, text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.create_workspace_with_owner(text, text) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.current_user_email()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.current_user_email() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.current_user_email() TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.current_user_tenant_id()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.current_user_tenant_id() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.current_user_tenant_id() TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.is_current_user_admin()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.is_current_user_admin() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.is_workspace_admin(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.is_workspace_admin(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.is_workspace_admin(uuid) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.is_workspace_member(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.is_workspace_member(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.second_step_ok()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.second_step_ok() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.second_step_ok() TO authenticated, service_role;
  END IF;
END $$;

-- 4. Garantir índices perdidos na correção da 005
CREATE INDEX IF NOT EXISTS idx_studio_creations_tenant_status ON public.studio_creations(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_studio_creations_slug ON public.studio_creations(share_slug);
