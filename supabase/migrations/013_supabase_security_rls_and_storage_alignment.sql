-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 013
-- Alinhamento completo de Segurança, RLS InitPlan, Storage Upsert e Índices FK
-- Seguindo as recomendações oficiais do Supabase Database Linter & Advisors.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Hardening de funções auxiliares e revogação de EXECUTE público/anônimo
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_email()
RETURNS text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT lower(coalesce((SELECT auth.jwt()) ->> 'email', ''));
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_tenant_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.tenant_id
  FROM public.profiles p
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND p.id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND p.id = (SELECT auth.uid())
      AND p.role = 'admin'
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_current_user_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    LEFT JOIN public.tenants t ON t.id = p.tenant_id
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND (p.is_owner = true OR t.owner_id = (SELECT auth.uid()))
  );
$$;

CREATE OR REPLACE FUNCTION public.second_step_ok()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
    OR NOT EXISTS (
      SELECT 1
      FROM auth.mfa_factors mf
      WHERE (SELECT auth.uid()) IS NOT NULL
        AND mf.user_id = (SELECT auth.uid())
        AND mf.status = 'verified'
    );
$$;

REVOKE EXECUTE ON FUNCTION public.current_user_tenant_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_tenant_id() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.current_user_email() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_email() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_current_user_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_current_user_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_owner() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.second_step_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.second_step_ok() TO authenticated, service_role;

DO $$
BEGIN
  IF to_regprocedure('public.accept_workspace_invite(text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.accept_workspace_invite(text) FROM PUBLIC, anon, authenticated';
  END IF;
  IF to_regprocedure('public.create_workspace_with_owner(text,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.create_workspace_with_owner(text,text) FROM PUBLIC, anon, authenticated';
  END IF;
  IF to_regprocedure('public.is_workspace_admin(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.is_workspace_admin(uuid) FROM PUBLIC, anon';
  END IF;
  IF to_regprocedure('public.is_workspace_member(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.is_workspace_member(uuid) FROM PUBLIC, anon';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. Remoção de auth.role() depreciado + políticas explícitas service_role
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "password_reset_tokens_service_only" ON public.password_reset_tokens;
CREATE POLICY "password_reset_tokens_service_only" ON public.password_reset_tokens
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "stripe_webhook_events_service_only" ON public.stripe_webhook_events;
CREATE POLICY "stripe_webhook_events_service_only" ON public.stripe_webhook_events
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "trial_eligibility_service_only" ON public.trial_eligibility;
CREATE POLICY "trial_eligibility_service_only" ON public.trial_eligibility
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DO $$
BEGIN
  IF to_regclass('public.erp_users') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "erp_users_service_only" ON public.erp_users';
    EXECUTE 'CREATE POLICY "erp_users_service_only" ON public.erp_users FOR ALL TO service_role USING (true) WITH CHECK (true)';
  END IF;
  IF to_regclass('public.erp_tenant_settings') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "erp_tenant_settings_service_only" ON public.erp_tenant_settings';
    EXECUTE 'CREATE POLICY "erp_tenant_settings_service_only" ON public.erp_tenant_settings FOR ALL TO service_role USING (true) WITH CHECK (true)';
  END IF;
  IF to_regclass('public.erp_team_invitations') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "erp_team_invitations_service_only" ON public.erp_team_invitations';
    EXECUTE 'CREATE POLICY "erp_team_invitations_service_only" ON public.erp_team_invitations FOR ALL TO service_role USING (true) WITH CHECK (true)';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Consolidação de políticas RLS duplicadas e otimização InitPlan (SELECT ...)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "ateliers_ws_isolation" ON public.ateliers;
DROP POLICY IF EXISTS "audit_logs_ws_select" ON public.audit_logs;
DROP POLICY IF EXISTS "billing_invoices_ws_select" ON public.billing_invoices;
DROP POLICY IF EXISTS "clients_ws_isolation" ON public.clients;
DROP POLICY IF EXISTS "financial_ws_isolation" ON public.financial_transactions;
DROP POLICY IF EXISTS "inventory_ws_isolation" ON public.inventory_items;
DROP POLICY IF EXISTS "orders_ws_isolation" ON public.orders;
DROP POLICY IF EXISTS "payment_charges_ws_isolation" ON public.payment_charges;
DROP POLICY IF EXISTS "products_ws_isolation" ON public.products;
DROP POLICY IF EXISTS "quotes_ws_isolation" ON public.quotes;
DROP POLICY IF EXISTS "subscriptions_select_member" ON public.subscriptions;
DROP POLICY IF EXISTS "profiles_select_self_or_coworker" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;

-- profiles (TO authenticated + initPlan)
DROP POLICY IF EXISTS "profiles_insert_self" ON public.profiles;
CREATE POLICY "profiles_insert_self" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "profiles_select_tenant" ON public.profiles;
CREATE POLICY "profiles_select_tenant" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR tenant_id = (SELECT public.current_user_tenant_id())
  );

DROP POLICY IF EXISTS "profiles_update_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_self_or_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (
      tenant_id = (SELECT public.current_user_tenant_id())
      AND (SELECT public.is_current_user_admin())
    )
  )
  WITH CHECK (
    (
      id = (SELECT auth.uid())
      AND tenant_id = (SELECT public.current_user_tenant_id())
    )
    OR (
      tenant_id = (SELECT public.current_user_tenant_id())
      AND (SELECT public.is_current_user_admin())
    )
  );

-- tenants, invitations, subscriptions, billing_invoices (TO authenticated + initPlan)
DROP POLICY IF EXISTS "tenants_select_own" ON public.tenants;
CREATE POLICY "tenants_select_own" ON public.tenants
  FOR SELECT TO authenticated
  USING (id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "tenants_update_admin" ON public.tenants;
CREATE POLICY "tenants_update_admin" ON public.tenants
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT public.current_user_tenant_id())
    AND ((SELECT public.is_current_user_owner()) OR (SELECT public.is_current_user_admin()))
  )
  WITH CHECK (id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "invitations_admin_manage" ON public.invitations;
CREATE POLICY "invitations_admin_manage" ON public.invitations
  FOR ALL TO authenticated
  USING (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  )
  WITH CHECK (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  );

DROP POLICY IF EXISTS "subscriptions_select_tenant" ON public.subscriptions;
CREATE POLICY "subscriptions_select_tenant" ON public.subscriptions
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "billing_invoices_select_tenant" ON public.billing_invoices;
CREATE POLICY "billing_invoices_select_tenant" ON public.billing_invoices
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()));

-- tenant_settings: separar escrita de SELECT para eliminar multiple_permissive_policies
DROP POLICY IF EXISTS "tenant_settings_write_admin" ON public.tenant_settings;
DROP POLICY IF EXISTS "tenant_settings_insert_admin" ON public.tenant_settings;
DROP POLICY IF EXISTS "tenant_settings_update_admin" ON public.tenant_settings;
DROP POLICY IF EXISTS "tenant_settings_delete_admin" ON public.tenant_settings;

CREATE POLICY "tenant_settings_insert_admin" ON public.tenant_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  );

CREATE POLICY "tenant_settings_update_admin" ON public.tenant_settings
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  )
  WITH CHECK (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  );

CREATE POLICY "tenant_settings_delete_admin" ON public.tenant_settings
  FOR DELETE TO authenticated
  USING (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  );

-- Studio 2D tables (TO authenticated + initPlan)
DROP POLICY IF EXISTS "studio_configs_tenant_isolation" ON public.studio_configs;
CREATE POLICY "studio_configs_tenant_isolation" ON public.studio_configs
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "studio_clients_tenant_isolation" ON public.studio_clients;
CREATE POLICY "studio_clients_tenant_isolation" ON public.studio_clients
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "studio_creations_tenant_isolation" ON public.studio_creations;
CREATE POLICY "studio_creations_tenant_isolation" ON public.studio_creations
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "studio_requests_tenant_isolation" ON public.studio_requests;
CREATE POLICY "studio_requests_tenant_isolation" ON public.studio_requests
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

-- Tabelas legadas workspaces / workspace_members (otimização InitPlan caso existam no banco)
DO $$
BEGIN
  IF to_regclass('public.workspaces') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "workspaces_select_member" ON public.workspaces';
    EXECUTE 'CREATE POLICY "workspaces_select_member" ON public.workspaces FOR SELECT TO authenticated USING (public.is_workspace_member(id) OR owner_id = (SELECT auth.uid()))';
    EXECUTE 'DROP POLICY IF EXISTS "workspaces_insert_owner" ON public.workspaces';
    EXECUTE 'CREATE POLICY "workspaces_insert_owner" ON public.workspaces FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()))';
    EXECUTE 'DROP POLICY IF EXISTS "workspaces_delete_owner" ON public.workspaces';
    EXECUTE 'CREATE POLICY "workspaces_delete_owner" ON public.workspaces FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()))';
  END IF;
  IF to_regclass('public.workspace_members') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "workspace_members_delete_admin_or_self" ON public.workspace_members';
    EXECUTE 'CREATE POLICY "workspace_members_delete_admin_or_self" ON public.workspace_members FOR DELETE TO authenticated USING (public.is_workspace_admin(workspace_id) OR user_id = (SELECT auth.uid()))';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. Storage RLS completa com suporte a UPSERT (SELECT + INSERT + UPDATE + DELETE)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "mirado_storage_read_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_read_tenant" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.second_step_ok())
  );

DROP POLICY IF EXISTS "mirado_storage_write_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_write_tenant" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.second_step_ok())
  );

DROP POLICY IF EXISTS "mirado_storage_update_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_update_tenant" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.second_step_ok())
  )
  WITH CHECK (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.second_step_ok())
  );

DROP POLICY IF EXISTS "mirado_storage_delete_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_delete_tenant" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
    AND (SELECT public.second_step_ok())
  );

-- -----------------------------------------------------------------------------
-- 5. Remoção de índices duplicados e cobertura de Foreign Keys
-- -----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_inventory_tenant_id;
DROP INDEX IF EXISTS public.idx_password_reset_email;
DROP INDEX IF EXISTS public.idx_profiles_email;

CREATE INDEX IF NOT EXISTS idx_billing_invoices_subscription_id ON public.billing_invoices(subscription_id);
CREATE INDEX IF NOT EXISTS idx_invitations_invited_by ON public.invitations(invited_by);
CREATE INDEX IF NOT EXISTS idx_orders_client_id ON public.orders(client_id);
CREATE INDEX IF NOT EXISTS idx_orders_origin_quote_id ON public.orders(origin_quote_id);
CREATE INDEX IF NOT EXISTS idx_payment_charges_order_id ON public.payment_charges(order_id);
CREATE INDEX IF NOT EXISTS idx_quotes_client_id ON public.quotes(client_id);
CREATE INDEX IF NOT EXISTS idx_quotes_studio_creation_id ON public.quotes(studio_creation_id);
CREATE INDEX IF NOT EXISTS idx_quotes_studio_request_id ON public.quotes(studio_request_id);
CREATE INDEX IF NOT EXISTS idx_studio_clients_erp_client_id ON public.studio_clients(erp_client_id);
CREATE INDEX IF NOT EXISTS idx_studio_creations_erp_client_id ON public.studio_creations(erp_client_id);
CREATE INDEX IF NOT EXISTS idx_studio_creations_order_id ON public.studio_creations(order_id);
CREATE INDEX IF NOT EXISTS idx_studio_creations_quote_id ON public.studio_creations(quote_id);
CREATE INDEX IF NOT EXISTS idx_studio_creations_studio_client_id ON public.studio_creations(studio_client_id);
CREATE INDEX IF NOT EXISTS idx_studio_requests_quote_id ON public.studio_requests(quote_id);
CREATE INDEX IF NOT EXISTS idx_trial_eligibility_tenant_id ON public.trial_eligibility(tenant_id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'workspace_id'
  ) THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_tenants_workspace_id ON public.tenants(workspace_id)';
  END IF;
  IF to_regclass('public.deals') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_deals_created_by ON public.deals(created_by)';
  END IF;
  IF to_regclass('public.leads') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_leads_created_by ON public.leads(created_by)';
  END IF;
  IF to_regclass('public.workspace_invites') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_workspace_invites_invited_by ON public.workspace_invites(invited_by)';
  END IF;
END $$;
