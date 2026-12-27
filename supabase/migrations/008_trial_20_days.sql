-- ============================================================================
-- Migration 008: Trial Gratuito de 20 Dias, Estados Canônicos & Idempotência Stripe
-- ============================================================================

-- 1. Ampliar tabela subscriptions com campos de trial, reativação e status canônico
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS plan_id TEXT NOT NULL DEFAULT 'basic',
  ADD COLUMN IF NOT EXISTS owner_user_id UUID,
  ADD COLUMN IF NOT EXISTS trial_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_used BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reactivated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS canonical_status TEXT NOT NULL DEFAULT 'TRIAL';

-- Atualizar CHECK constraint de status para incluir suspended e incomplete
ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_status_check;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_status_check
  CHECK (status IN ('active', 'trialing', 'past_due', 'canceled', 'expired', 'suspended', 'incomplete'));

ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_canonical_status_check;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_canonical_status_check
  CHECK (canonical_status IN ('TRIAL', 'TRIAL_EXPIRED', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELED', 'PENDING'));

-- 2. Tabela de elegibilidade de trial (previne reinício abusivo de períodos gratuitos)
CREATE TABLE IF NOT EXISTS public.trial_eligibility (
  identity_key TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  user_id UUID,
  tenant_id TEXT REFERENCES public.tenants(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trial_eligibility_email ON public.trial_eligibility (lower(email));

-- 3. Tabela de idempotência para webhooks do Stripe
CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE public.trial_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

-- Somente service_role gerencia idempotência e elegibilidade global
DROP POLICY IF EXISTS "trial_eligibility_service_only" ON public.trial_eligibility;
CREATE POLICY "trial_eligibility_service_only" ON public.trial_eligibility
  FOR ALL USING (auth.role() = 'service_role');

DROP POLICY IF EXISTS "stripe_webhook_events_service_only" ON public.stripe_webhook_events;
CREATE POLICY "stripe_webhook_events_service_only" ON public.stripe_webhook_events
  FOR ALL USING (auth.role() = 'service_role');

-- 4. Atualizar trigger de novo usuário para iniciar AUTOMATICAMENTE o trial de 20 dias corridos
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
  v_trial_already_used BOOLEAN;
  v_now TIMESTAMPTZ := now();
  v_trial_end TIMESTAMPTZ := now() + interval '20 days';
BEGIN
  v_email := lower(COALESCE(NEW.email, ''));
  v_name := COALESCE(NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'full_name', 'Administrador');
  v_company := COALESCE(NEW.raw_user_meta_data->>'company_name', v_name || ' Ateliê');
  v_tenant_id := COALESCE(
    NEW.raw_user_meta_data->>'tenant_id',
    'tenant_' || replace(gen_random_uuid()::text, '-', '')
  );

  SELECT EXISTS (
    SELECT 1 FROM public.trial_eligibility WHERE identity_key = v_email OR lower(email) = v_email
  ) INTO v_trial_already_used;

  v_slug := trim(both '-' from lower(regexp_replace(v_company, '[^a-zA-Z0-9]+', '-', 'g')));
  IF v_slug = '' THEN v_slug := 'atelie'; END IF;
  v_slug := v_slug || '-' || substr(replace(NEW.id::text, '-', ''), 1, 6);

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

  INSERT INTO public.profiles (id, tenant_id, email, name, role, role_label, is_owner)
  VALUES (NEW.id, v_tenant_id, v_email, v_name, 'admin', 'Administrador', true)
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
