-- ============================================================================
-- Migration 009: Alinhamento do schema de assinaturas/faturas ao tenant_id
--
-- Chave canônica: public.subscriptions.tenant_id (TEXT -> public.tenants.id)
--                  public.billing_invoices.tenant_id (TEXT -> public.tenants.id)
--
-- Contexto: a tabela `subscriptions` em produção foi criada por um schema
-- legado (workspace_id UUID + coluna plan). Como a migration 001 usa
-- CREATE TABLE IF NOT EXISTS, as constraints de tenant_id nunca foram aplicadas.
-- Esta migration:
--   1. Garante as colunas canônicas e relaxa as colunas legadas workspace_id.
--   2. Faz backfill de tenant_id a partir de workspace_id (profiles, workspaces).
--   3. Remove duplicidades por tenant e falha explicitamente se houver órfãos.
--   4. Aplica NOT NULL, UNIQUE e FK em tenant_id; uniques de Stripe.
--   5. Mantém `plan` espelhando `plan_id` (coluna legada, somente leitura).
-- Idempotente: pode ser executada mais de uma vez com segurança.
-- ============================================================================

-- 1. Colunas canônicas e legadas garantidas em ambos os ambientes
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS tenant_id TEXT,
  ADD COLUMN IF NOT EXISTS workspace_id UUID,
  ADD COLUMN IF NOT EXISTS plan TEXT,
  ADD COLUMN IF NOT EXISTS plan_id TEXT,
  ADD COLUMN IF NOT EXISTS owner_user_id UUID,
  ADD COLUMN IF NOT EXISTS canonical_status TEXT,
  ADD COLUMN IF NOT EXISTS trial_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_used BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reactivated_at TIMESTAMPTZ;

ALTER TABLE public.billing_invoices
  ADD COLUMN IF NOT EXISTS tenant_id TEXT,
  ADD COLUMN IF NOT EXISTS workspace_id UUID;

-- Colunas legadas não podem bloquear inserts que usam apenas tenant_id
DO $body$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'subscriptions'
      AND column_name = 'workspace_id' AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.subscriptions ALTER COLUMN workspace_id DROP NOT NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'billing_invoices'
      AND column_name = 'workspace_id' AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.billing_invoices ALTER COLUMN workspace_id DROP NOT NULL;
  END IF;
END $body$;

-- 2. Backfill de subscriptions.tenant_id
-- 2.1 Perfil com active_workspace_id já vinculado a um tenant
DO $body$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'active_workspace_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'tenant_id'
  ) THEN
    EXECUTE $sql$
      UPDATE public.subscriptions s
      SET tenant_id = p.tenant_id
      FROM public.profiles p
      WHERE s.tenant_id IS NULL
        AND s.workspace_id IS NOT NULL
        AND p.active_workspace_id = s.workspace_id
        AND p.tenant_id IS NOT NULL
    $sql$;
  END IF;
END $body$;

-- 2.2 Mapeamento via tabela legada workspaces -> tenants
DO $body$
BEGIN
  IF to_regclass('public.workspaces') IS NOT NULL THEN
    -- Dono do workspace
    EXECUTE $sql$
      UPDATE public.subscriptions s
      SET tenant_id = m.tenant_id
      FROM public.workspaces w
      CROSS JOIN LATERAL (
        SELECT t.id AS tenant_id
        FROM public.tenants t
        WHERE w.owner_id IS NOT NULL AND t.owner_id = w.owner_id
        ORDER BY t.created_at ASC NULLS LAST
        LIMIT 1
      ) m
      WHERE s.tenant_id IS NULL AND s.workspace_id = w.id
    $sql$;

    -- Mesmo e-mail
    EXECUTE $sql$
      UPDATE public.subscriptions s
      SET tenant_id = m.tenant_id
      FROM public.workspaces w
      CROSS JOIN LATERAL (
        SELECT t.id AS tenant_id
        FROM public.tenants t
        WHERE w.email IS NOT NULL AND t.email IS NOT NULL
          AND lower(t.email) = lower(w.email)
        ORDER BY t.created_at ASC NULLS LAST
        LIMIT 1
      ) m
      WHERE s.tenant_id IS NULL AND s.workspace_id = w.id
    $sql$;

    -- Slug/nome normalizado (ex.: workspace "usetronos" -> tenant "usetronos-69193058")
    EXECUTE $sql$
      UPDATE public.subscriptions s
      SET tenant_id = m.tenant_id
      FROM public.workspaces w
      CROSS JOIN LATERAL (
        SELECT t.id AS tenant_id
        FROM public.tenants t
        WHERE (w.slug IS NOT NULL AND w.slug <> '' AND (t.slug = w.slug OR t.slug LIKE w.slug || '-%'))
           OR lower(regexp_replace(coalesce(t.name, ''), '[^a-zA-Z0-9]+', '', 'g'))
              = lower(regexp_replace(coalesce(w.name, ''), '[^a-zA-Z0-9]+', '', 'g'))
        ORDER BY
          (w.slug IS NOT NULL AND t.slug = w.slug) DESC,
          t.created_at ASC NULLS LAST
        LIMIT 1
      ) m
      WHERE s.tenant_id IS NULL AND s.workspace_id = w.id
        AND coalesce(w.name, '') <> ''
    $sql$;

    -- Workspace sem tenant correspondente: cria tenant determinístico
    EXECUTE $sql$
      INSERT INTO public.tenants (id, name, slug, email, owner_id, status)
      SELECT
        'tenant_' || replace(w.id::text, '-', ''),
        COALESCE(NULLIF(w.name, ''), 'Ateliê importado'),
        'workspace-' || replace(w.id::text, '-', ''),
        w.email,
        w.owner_id,
        'trial'
      FROM public.workspaces w
      WHERE EXISTS (
        SELECT 1 FROM public.subscriptions s
        WHERE s.tenant_id IS NULL AND s.workspace_id = w.id
      )
      ON CONFLICT DO NOTHING
    $sql$;
  END IF;
END $body$;

-- 2.3 Fallback: workspace_id sem registro em workspaces (ou tabela ausente)
INSERT INTO public.tenants (id, name, slug, email, owner_id, status)
SELECT DISTINCT
  'tenant_' || replace(s.workspace_id::text, '-', ''),
  'Ateliê importado',
  'workspace-' || replace(s.workspace_id::text, '-', ''),
  NULL,
  NULL,
  'trial'
FROM public.subscriptions s
WHERE s.tenant_id IS NULL AND s.workspace_id IS NOT NULL
ON CONFLICT DO NOTHING;

UPDATE public.subscriptions s
SET tenant_id = 'tenant_' || replace(s.workspace_id::text, '-', '')
WHERE s.tenant_id IS NULL
  AND s.workspace_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.tenants t
    WHERE t.id = 'tenant_' || replace(s.workspace_id::text, '-', '')
  );

-- 2.4 tenant_id apontando para tenant inexistente: cria registro mínimo
INSERT INTO public.tenants (id, name, slug, status)
SELECT DISTINCT
  s.tenant_id,
  'Ateliê importado',
  'workspace-' || replace(s.tenant_id, '-', ''),
  'trial'
FROM public.subscriptions s
LEFT JOIN public.tenants t ON t.id = s.tenant_id
WHERE s.tenant_id IS NOT NULL AND t.id IS NULL
ON CONFLICT DO NOTHING;

-- 2.5 Linhas sem nenhuma chave de tenant não podem ser associadas com segurança:
-- falha explicitamente em vez de apagar dados de cobrança.
DO $body$
DECLARE
  v_orphans INTEGER;
BEGIN
  SELECT count(*) INTO v_orphans FROM public.subscriptions WHERE tenant_id IS NULL;
  IF v_orphans > 0 THEN
    RAISE EXCEPTION
      'Migration 009: % assinatura(s) sem tenant_id/workspace_id mapeável. Corrija manualmente antes de continuar.',
      v_orphans;
  END IF;
END $body$;

-- 3. Deduplicação por tenant_id (mantém a linha mais "completa"/recente)
WITH ranked AS (
  SELECT
    ctid,
    row_number() OVER (
      PARTITION BY tenant_id
      ORDER BY
        (stripe_subscription_id IS NOT NULL) DESC,
        updated_at DESC NULLS LAST,
        created_at DESC NULLS LAST,
        id
    ) AS rn
  FROM public.subscriptions
)
DELETE FROM public.subscriptions s
USING ranked r
WHERE s.ctid = r.ctid AND r.rn > 1;

-- 4. Backfill de billing_invoices.tenant_id
DO $body$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'billing_invoices' AND column_name = 'workspace_id'
  ) THEN
    -- Via assinatura que compartilha o workspace
    EXECUTE $sql$
      UPDATE public.billing_invoices i
      SET tenant_id = s.tenant_id
      FROM public.subscriptions s
      WHERE i.tenant_id IS NULL
        AND i.workspace_id IS NOT NULL
        AND s.workspace_id = i.workspace_id
        AND s.tenant_id IS NOT NULL
    $sql$;

    -- Garante tenant determinístico para faturas legadas restantes
    EXECUTE $sql$
      INSERT INTO public.tenants (id, name, slug, status)
      SELECT DISTINCT
        'tenant_' || replace(i.workspace_id::text, '-', ''),
        'Ateliê importado',
        'workspace-' || replace(i.workspace_id::text, '-', ''),
        'trial'
      FROM public.billing_invoices i
      WHERE i.tenant_id IS NULL AND i.workspace_id IS NOT NULL
      ON CONFLICT DO NOTHING
    $sql$;

    EXECUTE $sql$
      UPDATE public.billing_invoices i
      SET tenant_id = 'tenant_' || replace(i.workspace_id::text, '-', '')
      WHERE i.tenant_id IS NULL AND i.workspace_id IS NOT NULL
    $sql$;
  END IF;
END $body$;

DO $body$
DECLARE
  v_orphans INTEGER;
BEGIN
  SELECT count(*) INTO v_orphans FROM public.billing_invoices WHERE tenant_id IS NULL;
  IF v_orphans > 0 THEN
    RAISE EXCEPTION
      'Migration 009: % fatura(s) sem tenant_id/workspace_id mapeável. Corrija manualmente antes de continuar.',
      v_orphans;
  END IF;
END $body$;

-- 5. Normaliza plano legado (plan) espelhando plan_id
UPDATE public.subscriptions
SET plan_id = COALESCE(NULLIF(plan_id, ''), NULLIF(plan, ''), 'basic')
WHERE plan_id IS NULL OR plan_id = '';

UPDATE public.subscriptions
SET plan = plan_id
WHERE plan IS DISTINCT FROM plan_id;

-- Normaliza canonical_status inconsistente com o status persistido
-- (linhas antigas receberam o default 'TRIAL' da migration 008 mesmo com status 'active')
UPDATE public.subscriptions
SET canonical_status = CASE status
  WHEN 'active' THEN 'ACTIVE'
  WHEN 'trialing' THEN 'TRIAL'
  WHEN 'past_due' THEN 'PAST_DUE'
  WHEN 'canceled' THEN 'CANCELED'
  WHEN 'suspended' THEN 'SUSPENDED'
  WHEN 'expired' THEN CASE
    WHEN stripe_subscription_id IS NOT NULL THEN 'SUSPENDED'
    ELSE 'TRIAL_EXPIRED'
  END
  WHEN 'incomplete' THEN 'PENDING'
  ELSE canonical_status
END
WHERE canonical_status IS NULL OR canonical_status = ''
   OR canonical_status <> CASE status
    WHEN 'active' THEN 'ACTIVE'
    WHEN 'trialing' THEN 'TRIAL'
    WHEN 'past_due' THEN 'PAST_DUE'
    WHEN 'canceled' THEN 'CANCELED'
    WHEN 'suspended' THEN 'SUSPENDED'
    WHEN 'expired' THEN CASE
      WHEN stripe_subscription_id IS NOT NULL THEN 'SUSPENDED'
      ELSE 'TRIAL_EXPIRED'
    END
    WHEN 'incomplete' THEN 'PENDING'
    ELSE canonical_status
  END;

-- 6. Constraints canônicas
ALTER TABLE public.subscriptions
  ALTER COLUMN tenant_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_tenant_id_key
  ON public.subscriptions (tenant_id);

CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_stripe_customer_id_key
  ON public.subscriptions (stripe_customer_id);

CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_stripe_subscription_id_key
  ON public.subscriptions (stripe_subscription_id);

DO $body$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.subscriptions'::regclass
      AND conname = 'subscriptions_tenant_id_fkey'
  ) THEN
    ALTER TABLE public.subscriptions
      ADD CONSTRAINT subscriptions_tenant_id_fkey
      FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $body$;

ALTER TABLE public.billing_invoices
  ALTER COLUMN tenant_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS billing_invoices_stripe_invoice_id_key
  ON public.billing_invoices (stripe_invoice_id);

DO $body$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.billing_invoices'::regclass
      AND conname = 'billing_invoices_tenant_id_fkey'
  ) THEN
    ALTER TABLE public.billing_invoices
      ADD CONSTRAINT billing_invoices_tenant_id_fkey
      FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $body$;
