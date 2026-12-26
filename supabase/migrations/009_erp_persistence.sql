-- =============================================================================
-- MIRADO — ERP & Ateliê Católico
-- Migration 009: Persistência ERP em Supabase (substitui data/database.json)
--
-- 1. Alinha o schema vivo (workspace/uuid) com o modelo do ERP (tenant/ids string)
-- 2. Adiciona colunas `erp_id` + `data jsonb` para persistência fiel dos registros
-- 3. Cria tabelas para coleções que ainda não existiam no Postgres
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tenants <-> Workspaces e alinhamento de subscriptions
-- -----------------------------------------------------------------------------
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES public.workspaces(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Quando existe exatamente um tenant e um workspace, eles representam o mesmo ambiente.
UPDATE public.tenants t
SET workspace_id = w.id
FROM (SELECT id FROM public.workspaces ORDER BY created_at LIMIT 1) w
WHERE t.workspace_id IS NULL
  AND (SELECT count(*) FROM public.tenants) = 1
  AND (SELECT count(*) FROM public.workspaces) = 1;

-- Assinaturas do ERP são por tenant e podem existir sem workspace (owner ainda sem auth.users)
ALTER TABLE public.subscriptions ALTER COLUMN workspace_id DROP NOT NULL;

UPDATE public.subscriptions s
SET tenant_id = t.id
FROM public.tenants t
WHERE s.tenant_id IS NULL
  AND t.workspace_id = s.workspace_id;

UPDATE public.subscriptions s
SET tenant_id = t.id
FROM (SELECT id FROM public.tenants ORDER BY created_at LIMIT 1) t
WHERE s.tenant_id IS NULL
  AND (SELECT count(*) FROM public.tenants) = 1;

-- Necessário para o upsert por tenant_id (register e Stripe já usam onConflict: 'tenant_id')
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_tenant_id_key
  ON public.subscriptions (tenant_id);

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS erp_id TEXT,
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb;

-- -----------------------------------------------------------------------------
-- 2. Tabelas de negócio: workspace_id opcional, erp_id + data para o JSON do ERP
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'ateliers',
    'audit_logs',
    'billing_invoices',
    'clients',
    'financial_transactions',
    'inventory_items',
    'orders',
    'payment_charges',
    'products',
    'quotes'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS erp_id TEXT', tbl);
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT ''{}''::jsonb', tbl);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN workspace_id DROP NOT NULL', tbl);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (tenant_id)', 'idx_' || tbl || '_tenant_id', tbl);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (tenant_id, erp_id)', 'idx_' || tbl || '_erp_id', tbl);
  END LOOP;
END $$;

-- Tabelas do Studio já usam ids text do ERP; só falta o documento completo
ALTER TABLE public.studio_clients
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.studio_creations
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.studio_requests
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.studio_configs
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.trial_eligibility
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb;

-- -----------------------------------------------------------------------------
-- 3. Novas tabelas para coleções do ERP sem equivalente no Postgres
-- -----------------------------------------------------------------------------

-- Usuários do ERP (login local com hash próprio; não depende de auth.users)
CREATE TABLE IF NOT EXISTS public.erp_users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  email TEXT NOT NULL,
  username TEXT,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'VENDEDOR',
  password_hash TEXT,
  is_owner BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_erp_users_email ON public.erp_users (lower(email));
CREATE INDEX IF NOT EXISTS idx_erp_users_tenant_id ON public.erp_users (tenant_id);

-- Configurações por tenant (settings, gateway de pagamento e preferências)
CREATE TABLE IF NOT EXISTS public.erp_tenant_settings (
  tenant_id TEXT PRIMARY KEY,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  notification_prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tarefas de produção
CREATE TABLE IF NOT EXISTS public.production_tasks (
  id UUID PRIMARY KEY,
  erp_id TEXT,
  tenant_id TEXT,
  workspace_id UUID,
  order_id UUID,
  order_erp_id TEXT,
  order_number TEXT,
  product_id TEXT,
  product_name TEXT,
  status TEXT NOT NULL DEFAULT 'todo',
  responsible TEXT,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_production_tasks_tenant_id ON public.production_tasks (tenant_id);
CREATE INDEX IF NOT EXISTS idx_production_tasks_order ON public.production_tasks (order_erp_id);

-- Contas a pagar
CREATE TABLE IF NOT EXISTS public.payables (
  id UUID PRIMARY KEY,
  erp_id TEXT,
  tenant_id TEXT,
  workspace_id UUID,
  description TEXT NOT NULL DEFAULT '',
  supplier_name TEXT,
  category TEXT,
  issue_date DATE,
  due_date DATE,
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payables_tenant_id ON public.payables (tenant_id);

-- Contas a receber
CREATE TABLE IF NOT EXISTS public.receivables (
  id UUID PRIMARY KEY,
  erp_id TEXT,
  tenant_id TEXT,
  workspace_id UUID,
  description TEXT NOT NULL DEFAULT '',
  client_name TEXT,
  order_number TEXT,
  category TEXT,
  issue_date DATE,
  due_date DATE,
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  received_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_receivables_tenant_id ON public.receivables (tenant_id);

-- Notificações internas
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY,
  erp_id TEXT,
  tenant_id TEXT,
  workspace_id UUID,
  title TEXT NOT NULL DEFAULT '',
  message TEXT,
  type TEXT NOT NULL DEFAULT 'info',
  is_read BOOLEAN NOT NULL DEFAULT false,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_tenant_id ON public.notifications (tenant_id);

-- Códigos de recuperação de senha
CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  user_id TEXT,
  token TEXT NOT NULL,
  expires_at TIMESTAMPTZ,
  used BOOLEAN NOT NULL DEFAULT false,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_email ON public.password_reset_tokens (lower(email));

-- Convites locais de equipe (fallback quando o fluxo Supabase de convites não é usado)
CREATE TABLE IF NOT EXISTS public.erp_team_invitations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  atelier_id TEXT,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'VENDEDOR',
  company_name TEXT,
  token_hash TEXT,
  expires_at TIMESTAMPTZ,
  accepted_at TIMESTAMPTZ,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_erp_team_invitations_tenant_id ON public.erp_team_invitations (tenant_id);

-- -----------------------------------------------------------------------------
-- 4. RLS: dados de ERP são acessados apenas pelo servidor (service_role).
--    Nenhuma policy permissiva é criada para anon/authenticated.
-- -----------------------------------------------------------------------------
ALTER TABLE public.erp_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_tenant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receivables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_team_invitations ENABLE ROW LEVEL SECURITY;
