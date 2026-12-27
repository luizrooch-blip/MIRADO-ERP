-- =============================================================================
-- Migration 009: Fix handle_new_auth_user role casing, unique slug & RLS safety
-- Corrige falha silenciosa no signup do Supabase Auth (CHECK constraint de role
-- e colisão de tenants.slug UNIQUE) e garante is_owner = true.
-- Totalmente idempotente — seguro para reexecutar em projetos existentes.
-- =============================================================================

-- Normalizar eventuais perfis antigos salvos com 'ADMIN' maiúsculo
UPDATE public.profiles
SET role = lower(role)
WHERE role IN ('ADMIN', 'MANAGER', 'SELLER', 'ARTISAN', 'STOCKIST', 'VIEWER');

-- Atualizar função handle_new_auth_user()
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id TEXT;
  v_company TEXT;
  v_name TEXT;
  v_email TEXT;
  v_slug TEXT;
  v_role TEXT;
  v_role_label TEXT;
  v_is_invited BOOLEAN;
  v_trial_already_used BOOLEAN;
  v_now TIMESTAMPTZ := now();
  v_trial_end TIMESTAMPTZ := now() + interval '20 days';
BEGIN
  v_email := lower(COALESCE(NEW.email, ''));
  v_name := COALESCE(NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'full_name', 'Administrador');
  v_company := COALESCE(NEW.raw_user_meta_data->>'company_name', v_name || ' Ateliê');
  v_is_invited := COALESCE((NEW.raw_user_meta_data->>'is_invited')::boolean, false);
  v_role := lower(COALESCE(NEW.raw_user_meta_data->>'role', CASE WHEN v_is_invited THEN 'viewer' ELSE 'admin' END));
  IF v_role NOT IN ('admin', 'manager', 'seller', 'artisan', 'stockist', 'viewer') THEN
    v_role := CASE WHEN v_is_invited THEN 'viewer' ELSE 'admin' END;
  END IF;
  v_role_label := COALESCE(
    NEW.raw_user_meta_data->>'role_label',
    CASE WHEN v_is_invited THEN 'Colaborador' ELSE 'Administrador' END
  );

  -- Invited collaborator: bind to existing workspace WITHOUT creating a new tenant or trial
  IF v_is_invited AND (NEW.raw_user_meta_data->>'tenant_id') IS NOT NULL THEN
    v_tenant_id := NEW.raw_user_meta_data->>'tenant_id';
    IF EXISTS (SELECT 1 FROM public.tenants WHERE id = v_tenant_id) THEN
      INSERT INTO public.profiles (id, tenant_id, email, name, role, role_label, is_owner, is_active)
      VALUES (NEW.id, v_tenant_id, v_email, v_name, v_role, v_role_label, false, true)
      ON CONFLICT (id) DO NOTHING;
      RETURN NEW;
    END IF;
  END IF;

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

  INSERT INTO public.tenants (id, name, slug, email, status, owner_id)
  VALUES (
    v_tenant_id,
    v_company,
    v_slug,
    v_email,
    CASE WHEN v_trial_already_used THEN 'suspended' ELSE 'trial' END,
    NEW.id
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, tenant_id, email, name, role, role_label, is_owner, is_active)
  VALUES (NEW.id, v_tenant_id, v_email, v_name, 'admin', 'Administrador', true, true)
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
    ON CONFLICT (tenant_id) DO NOTHING;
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
    ON CONFLICT (tenant_id) DO NOTHING;

    INSERT INTO public.trial_eligibility (identity_key, email, user_id, tenant_id, started_at)
    VALUES (v_email, v_email, NEW.id, v_tenant_id, v_now)
    ON CONFLICT (identity_key) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

-- Garantir trigger conectada
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
