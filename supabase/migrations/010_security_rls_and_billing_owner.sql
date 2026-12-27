-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 010
-- Blindagem de RLS em profiles, proteção do titular (owner), RBAC seguro,
-- correção do trigger de cadastro/convite e índices de correlação Conta/Stripe.
-- Totalmente idempotente — seguro para reexecutar em projetos existentes.
-- =============================================================================

-- 1. Garantir colunas defensivas em public.profiles e public.subscriptions
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS photo_url TEXT,
  ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS rbac_preset TEXT NOT NULL DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS rbac_matrix JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS owner_user_id UUID,
  ADD COLUMN IF NOT EXISTS trial_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_used BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reactivated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS canonical_status TEXT NOT NULL DEFAULT 'TRIAL';

-- Backfill de correlação tenant.owner_id <-> profile(is_owner=true) <-> subscriptions.owner_user_id
UPDATE public.tenants t
SET owner_id = p.id
FROM public.profiles p
WHERE t.owner_id IS NULL
  AND p.tenant_id = t.id
  AND p.is_owner = true;

UPDATE public.subscriptions s
SET owner_user_id = t.owner_id
FROM public.tenants t
WHERE s.owner_user_id IS NULL
  AND s.tenant_id = t.id
  AND t.owner_id IS NOT NULL;

-- Garantir rbac_preset = 'admin' para titulares antigos sem preset definido
UPDATE public.profiles
SET rbac_preset = 'admin', role = 'admin'
WHERE is_owner = true AND (rbac_preset IS NULL OR rbac_preset = 'custom');

-- 2. Helper estrito de titular (único autorizado a pagar e gerenciar assinatura)
CREATE OR REPLACE FUNCTION public.is_current_user_owner()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    LEFT JOIN public.tenants t ON t.id = p.tenant_id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (p.is_owner = true OR t.owner_id = auth.uid())
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_current_user_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_owner() TO authenticated, service_role;

-- 3. Trigger anti-escalação de privilégio em public.profiles
-- Bloqueia que usuários autenticados alterem role, is_owner, tenant_id, rbac_matrix,
-- is_active ou email diretamente via PostgREST/Supabase Client.
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), auth.role(), '');
  v_actor_uid UUID := auth.uid();
  v_is_admin BOOLEAN;
BEGIN
  -- Operações internas (service_role, triggers, migrations, SQL Editor) são permitidas
  IF v_jwt_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin') OR v_actor_uid IS NULL THEN
    RETURN NEW;
  END IF;

  -- Ninguém (exceto service_role) pode trocar id, tenant_id, email ou is_owner
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Operação não permitida: alteração de ID de perfil bloqueada.';
  END IF;
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    RAISE EXCEPTION 'Operação não permitida: alteração de tenant_id bloqueada.';
  END IF;
  IF lower(COALESCE(NEW.email, '')) IS DISTINCT FROM lower(COALESCE(OLD.email, '')) THEN
    RAISE EXCEPTION 'Operação não permitida: alteração direta de e-mail bloqueada.';
  END IF;
  IF NEW.is_owner IS DISTINCT FROM OLD.is_owner THEN
    RAISE EXCEPTION 'Operação não permitida: apenas o sistema pode alterar a titularidade da conta.';
  END IF;

  -- Proteção do titular principal: nunca pode ser desativado/rebaixado via cliente
  IF OLD.is_owner = true AND (
    NEW.is_active = false
    OR lower(COALESCE(NEW.role, '')) <> 'admin'
    OR NEW.suspended_at IS NOT NULL
    OR NEW.removed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Operação protegida: o administrador titular não pode ser rebaixado, suspenso ou removido.';
  END IF;

  SELECT public.is_current_user_admin() INTO v_is_admin;

  -- Colaborador comum (não-admin) editando o próprio perfil: só nome/foto/telefone/preferências/idioma
  IF NOT COALESCE(v_is_admin, false) THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.role_label IS DISTINCT FROM OLD.role_label
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.rbac_preset IS DISTINCT FROM OLD.rbac_preset
       OR NEW.rbac_matrix IS DISTINCT FROM OLD.rbac_matrix
       OR NEW.atelier_id IS DISTINCT FROM OLD.atelier_id
       OR NEW.suspended_at IS DISTINCT FROM OLD.suspended_at
       OR NEW.removed_at IS DISTINCT FROM OLD.removed_at THEN
      RAISE EXCEPTION 'Permissão insuficiente: você não pode alterar papel, permissões ou status de acesso.';
    END IF;
  END IF;

  -- Admin não-titular não pode editar perfil do titular
  IF OLD.is_owner = true AND v_actor_uid IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Operação protegida: apenas o próprio titular pode alterar seus dados.';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prevent_profile_privilege_escalation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_profile_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_privilege_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- 4. Endurecer políticas RLS de profiles, subscriptions e billing_invoices
DROP POLICY IF EXISTS "profiles_select_tenant" ON public.profiles;
CREATE POLICY "profiles_select_tenant" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "profiles_update_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_self_or_admin" ON public.profiles
  FOR UPDATE
  USING (
    id = auth.uid()
    OR (tenant_id = public.current_user_tenant_id() AND public.is_current_user_admin())
  )
  WITH CHECK (
    (id = auth.uid() AND tenant_id = public.current_user_tenant_id())
    OR (tenant_id = public.current_user_tenant_id() AND public.is_current_user_admin())
  );

-- Assinaturas e faturas: somente leitura pelo tenant (escrita exclusiva service_role/Stripe webhook)
DROP POLICY IF EXISTS "subscriptions_select_tenant" ON public.subscriptions;
CREATE POLICY "subscriptions_select_tenant" ON public.subscriptions
  FOR SELECT USING (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "billing_invoices_select_tenant" ON public.billing_invoices;
CREATE POLICY "billing_invoices_select_tenant" ON public.billing_invoices
  FOR SELECT USING (tenant_id = public.current_user_tenant_id());

-- Tenants: somente o titular (owner) pode atualizar dados da organização; leitura para membros do tenant
DROP POLICY IF EXISTS "tenants_select_own" ON public.tenants;
CREATE POLICY "tenants_select_own" ON public.tenants
  FOR SELECT USING (id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "tenants_update_admin" ON public.tenants;
CREATE POLICY "tenants_update_admin" ON public.tenants
  FOR UPDATE
  USING (id = public.current_user_tenant_id() AND (public.is_current_user_owner() OR public.is_current_user_admin()))
  WITH CHECK (id = public.current_user_tenant_id());

-- 5. Trigger handle_new_auth_user() blindado:
-- - Detecta convite por metadata OU por convite pendente válido na tabela invitations
-- - Colaborador convidado NUNCA recebe is_owner = true nem cria tenant/trial órfão
-- - Titular sempre recebe tenant + profile(is_owner=true, rbac_preset='admin') + subscription(owner_user_id=NEW.id)
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id TEXT;
  v_atelier_id TEXT;
  v_company TEXT;
  v_name TEXT;
  v_email TEXT;
  v_slug TEXT;
  v_role TEXT;
  v_role_label TEXT;
  v_preset TEXT;
  v_is_invited BOOLEAN;
  v_pending_invite RECORD;
  v_trial_already_used BOOLEAN;
  v_now TIMESTAMPTZ := now();
  v_trial_end TIMESTAMPTZ := now() + interval '20 days';
BEGIN
  v_email := lower(COALESCE(NEW.email, ''));
  v_name := COALESCE(NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'full_name', split_part(v_email, '@', 1), 'Administrador');
  v_company := COALESCE(NEW.raw_user_meta_data->>'company_name', v_name || ' Ateliê');
  v_is_invited := COALESCE((NEW.raw_user_meta_data->>'is_invited')::boolean, false);
  v_role := lower(COALESCE(NEW.raw_user_meta_data->>'role', CASE WHEN v_is_invited THEN 'viewer' ELSE 'admin' END));
  IF v_role NOT IN ('admin', 'manager', 'seller', 'artisan', 'stockist', 'viewer') THEN
    v_role := CASE WHEN v_is_invited THEN 'viewer' ELSE 'admin' END;
  END IF;
  v_role_label := COALESCE(
    NEW.raw_user_meta_data->>'role_label',
    CASE
      WHEN v_role = 'admin' THEN 'Administrador'
      WHEN v_role = 'manager' THEN 'Gestor de Ateliê'
      WHEN v_role = 'seller' THEN 'Comercial / Vendas'
      WHEN v_role = 'artisan' THEN 'Artesão / Produção'
      WHEN v_role = 'stockist' THEN 'Estoquista'
      ELSE 'Visualizador'
    END
  );

  -- 1) Se o cadastro veio de convite explícito via metadata
  IF v_is_invited AND (NEW.raw_user_meta_data->>'tenant_id') IS NOT NULL THEN
    v_tenant_id := NEW.raw_user_meta_data->>'tenant_id';
    v_atelier_id := NULLIF(NEW.raw_user_meta_data->>'atelier_id', '');
    v_preset := CASE
      WHEN v_role = 'admin' THEN 'admin'
      WHEN v_role = 'manager' THEN 'manager'
      WHEN v_role = 'seller' THEN 'commercial'
      WHEN v_role = 'stockist' THEN 'stockist'
      WHEN v_role = 'artisan' THEN 'production'
      ELSE 'custom'
    END;
    IF EXISTS (SELECT 1 FROM public.tenants WHERE id = v_tenant_id) THEN
      INSERT INTO public.profiles (id, tenant_id, atelier_id, email, name, role, role_label, is_owner, is_active, rbac_preset)
      VALUES (NEW.id, v_tenant_id, v_atelier_id, v_email, v_name, v_role, v_role_label, false, true, v_preset)
      ON CONFLICT (id) DO NOTHING;
      RETURN NEW;
    END IF;
  END IF;

  -- 2) Se há convite pendente válido na tabela public.invitations para este e-mail
  IF v_email <> '' AND to_regclass('public.invitations') IS NOT NULL THEN
    SELECT id, tenant_id, atelier_id, role
      INTO v_pending_invite
    FROM public.invitations
    WHERE lower(email) = v_email
      AND accepted_at IS NULL
      AND expires_at > v_now
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_pending_invite.id IS NOT NULL THEN
      v_role := lower(COALESCE(v_pending_invite.role, 'viewer'));
      v_preset := CASE
        WHEN v_role = 'admin' THEN 'admin'
        WHEN v_role = 'manager' THEN 'manager'
        WHEN v_role = 'seller' THEN 'commercial'
        WHEN v_role = 'stockist' THEN 'stockist'
        WHEN v_role = 'artisan' THEN 'production'
        ELSE 'custom'
      END;
      v_role_label := CASE
        WHEN v_role = 'admin' THEN 'Administrador'
        WHEN v_role = 'manager' THEN 'Gestor de Ateliê'
        WHEN v_role = 'seller' THEN 'Comercial / Vendas'
        WHEN v_role = 'stockist' THEN 'Estoquista'
        WHEN v_role = 'artisan' THEN 'Artesão / Produção'
        ELSE 'Visualizador'
      END;
      INSERT INTO public.profiles (id, tenant_id, atelier_id, email, name, role, role_label, is_owner, is_active, rbac_preset)
      VALUES (NEW.id, v_pending_invite.tenant_id, v_pending_invite.atelier_id, v_email, v_name, v_role, v_role_label, false, true, v_preset)
      ON CONFLICT (id) DO NOTHING;
      RETURN NEW;
    END IF;
  END IF;

  -- 3) Cadastro normal de novo Titular (cria tenant + profile owner + subscription trial 20d + elegibilidade)
  v_tenant_id := COALESCE(
    NEW.raw_user_meta_data->>'tenant_id',
    'tenant_' || replace(gen_random_uuid()::text, '-', '')
  );
  v_slug := trim(both '-' from lower(regexp_replace(v_company, '[^a-zA-Z0-9]+', '-', 'g')));
  IF v_slug = '' THEN v_slug := 'atelie'; END IF;
  v_slug := v_slug || '-' || substr(replace(NEW.id::text, '-', ''), 1, 6);

  SELECT EXISTS (
    SELECT 1 FROM public.trial_eligibility WHERE identity_key = v_email OR lower(email) = v_email
  ) INTO v_trial_already_used;

  INSERT INTO public.tenants (id, name, slug, email, status, owner_id, plan_id)
  VALUES (
    v_tenant_id,
    v_company,
    v_slug,
    v_email,
    CASE WHEN v_trial_already_used THEN 'suspended' ELSE 'trial' END,
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'plan_id', 'basic')
  )
  ON CONFLICT (id) DO UPDATE
    SET owner_id = COALESCE(public.tenants.owner_id, EXCLUDED.owner_id);

  INSERT INTO public.profiles (id, tenant_id, email, name, role, role_label, is_owner, is_active, rbac_preset)
  VALUES (NEW.id, v_tenant_id, v_email, v_name, 'admin', 'Administrador', true, true, 'admin')
  ON CONFLICT (id) DO NOTHING;

  IF v_trial_already_used THEN
    INSERT INTO public.subscriptions (
      tenant_id, owner_user_id, plan_id, status, canonical_status,
      billing_cycle, price_brl, current_period_start, current_period_end,
      trial_used
    )
    VALUES (
      v_tenant_id, NEW.id, 'basic', 'expired', 'TRIAL_EXPIRED',
      'monthly', 0, v_now, v_now, true
    )
    ON CONFLICT (tenant_id) DO UPDATE
      SET owner_user_id = COALESCE(public.subscriptions.owner_user_id, EXCLUDED.owner_user_id);
  ELSE
    INSERT INTO public.subscriptions (
      tenant_id, owner_user_id, plan_id, status, canonical_status,
      billing_cycle, price_brl, current_period_start, current_period_end,
      trial_started_at, trial_ends_at, trial_used
    )
    VALUES (
      v_tenant_id, NEW.id, 'basic', 'trialing', 'TRIAL',
      'monthly', 0, v_now, v_trial_end,
      v_now, v_trial_end, true
    )
    ON CONFLICT (tenant_id) DO UPDATE
      SET owner_user_id = COALESCE(public.subscriptions.owner_user_id, EXCLUDED.owner_user_id);

    INSERT INTO public.trial_eligibility (identity_key, email, user_id, tenant_id, started_at)
    VALUES (v_email, v_email, NEW.id, v_tenant_id, v_now)
    ON CONFLICT (identity_key) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 6. Índices de performance e correlação Conta <-> Equipe <-> Assinatura
CREATE INDEX IF NOT EXISTS idx_profiles_email_lower ON public.profiles(lower(email));
CREATE INDEX IF NOT EXISTS idx_profiles_tenant_email ON public.profiles(tenant_id, lower(email));
CREATE INDEX IF NOT EXISTS idx_subscriptions_owner_user_id ON public.subscriptions(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_tenants_owner_id ON public.tenants(owner_id);
CREATE INDEX IF NOT EXISTS idx_tenants_email_lower ON public.tenants(lower(email));
CREATE INDEX IF NOT EXISTS idx_invitations_token_hash ON public.invitations(token_hash);
