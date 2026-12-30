-- =============================================================================
-- MIRADO ERP — Migration 016
-- Reestruturação do Módulo Financeiro & Controladoria:
--   1. public.financial_accounts (carteiras & contas bancárias/caixa)
--   2. public.financial_categories (plano de categorias gerenciais editável)
--   3. public.owner_draws (pró-labore, distribuição de lucros, retiradas)
--   4. public.financial_losses (perdas produtivas, desperdício e retrabalho)
--   5. Colunas de rastreabilidade em financial_transactions, payables e receivables
-- Totalmente idempotente, com RLS initplan e triggers de updated_at.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Carteiras Empresariais e Contas de Caixa
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.financial_accounts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'cash' CHECK (type IN (
    'cash', 'checking', 'savings', 'digital_wallet', 'card_settlement', 'other'
  )),
  institution TEXT,
  initial_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  initial_balance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  color TEXT,
  notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fin_accounts_tenant_active
  ON public.financial_accounts (tenant_id, is_active)
  WHERE is_deleted = false;

-- -----------------------------------------------------------------------------
-- 2. Categorias Gerenciais Editáveis (Controladoria)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.financial_categories (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category_group TEXT NOT NULL CHECK (category_group IN (
    'revenue', 'direct_cost', 'indirect_cost', 'admin_expense',
    'commercial_expense', 'financial_expense', 'loss', 'pro_labore',
    'profit_distribution', 'extraordinary_withdrawal', 'tax',
    'transfer', 'adjustment'
  )),
  cost_behavior TEXT NOT NULL DEFAULT 'variable' CHECK (cost_behavior IN ('fixed', 'variable')),
  default_recurrence TEXT NOT NULL DEFAULT 'none' CHECK (default_recurrence IN (
    'none', 'weekly', 'monthly', 'quarterly', 'yearly'
  )),
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fin_categories_tenant_group
  ON public.financial_categories (tenant_id, category_group)
  WHERE is_active = true;

-- -----------------------------------------------------------------------------
-- 3. Pró-labore, Distribuição de Lucros e Retiradas Extraordinárias
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.owner_draws (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN (
    'pro_labore', 'profit_distribution', 'extraordinary_withdrawal'
  )),
  month TEXT NOT NULL, -- YYYY-MM
  planned_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (planned_amount >= 0),
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  charges_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (charges_amount >= 0),
  draw_date DATE NOT NULL DEFAULT CURRENT_DATE,
  account_id TEXT,
  payment_method TEXT,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('planned', 'paid', 'cancelled')),
  transaction_id TEXT,
  notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_owner_draws_tenant_month
  ON public.owner_draws (tenant_id, month, kind)
  WHERE is_deleted = false;

-- -----------------------------------------------------------------------------
-- 4. Registro de Perdas Financeiras e Produtivas
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.financial_losses (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  loss_date DATE NOT NULL DEFAULT CURRENT_DATE,
  loss_type TEXT NOT NULL CHECK (loss_type IN (
    'waste', 'damaged', 'production_error', 'rework', 'discarded_product'
  )),
  source_module TEXT NOT NULL DEFAULT 'manual' CHECK (source_module IN (
    'inventory', 'production', 'manual'
  )),
  source_id TEXT,
  product_id TEXT,
  product_name TEXT,
  inventory_item_id TEXT,
  inventory_item_name TEXT,
  order_id TEXT,
  order_number TEXT,
  quantity NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit_cost NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  total_cost NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  reason TEXT NOT NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fin_losses_tenant_date
  ON public.financial_losses (tenant_id, loss_date DESC)
  WHERE is_deleted = false;

-- -----------------------------------------------------------------------------
-- 5. Colunas de rastreabilidade nas tabelas financeiras existentes
-- -----------------------------------------------------------------------------
ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS movement_kind TEXT,
  ADD COLUMN IF NOT EXISTS is_transfer BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS transfer_group_id TEXT,
  ADD COLUMN IF NOT EXISTS account_id TEXT,
  ADD COLUMN IF NOT EXISTS destination_account_id TEXT,
  ADD COLUMN IF NOT EXISTS category_group TEXT,
  ADD COLUMN IF NOT EXISTS cost_behavior TEXT,
  ADD COLUMN IF NOT EXISTS gross_amount NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS fee_amount NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS net_amount NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS is_adjustment BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_reversal BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reversed_transaction_id TEXT,
  ADD COLUMN IF NOT EXISTS reversal_reason TEXT,
  ADD COLUMN IF NOT EXISTS tx_status TEXT NOT NULL DEFAULT 'posted',
  ADD COLUMN IF NOT EXISTS order_id TEXT,
  ADD COLUMN IF NOT EXISTS order_number TEXT,
  ADD COLUMN IF NOT EXISTS purchase_id TEXT,
  ADD COLUMN IF NOT EXISTS production_task_id TEXT,
  ADD COLUMN IF NOT EXISTS owner_draw_id TEXT,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT,
  ADD COLUMN IF NOT EXISTS attachment_url TEXT;

CREATE INDEX IF NOT EXISTS idx_fin_tx_tenant_account
  ON public.financial_transactions (tenant_id, account_id, occurred_on DESC)
  WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_fin_tx_tenant_transfer_group
  ON public.financial_transactions (tenant_id, transfer_group_id)
  WHERE transfer_group_id IS NOT NULL;

ALTER TABLE public.payables
  ADD COLUMN IF NOT EXISTS category_group TEXT,
  ADD COLUMN IF NOT EXISTS cost_behavior TEXT,
  ADD COLUMN IF NOT EXISTS recurrence TEXT DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS recurrence_source_id TEXT,
  ADD COLUMN IF NOT EXISTS purchase_id TEXT,
  ADD COLUMN IF NOT EXISTS purchase_number TEXT,
  ADD COLUMN IF NOT EXISTS account_id TEXT,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT,
  ADD COLUMN IF NOT EXISTS attachment_url TEXT;

ALTER TABLE public.receivables
  ADD COLUMN IF NOT EXISTS down_payment NUMERIC(14, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gross_amount NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(14, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fee_amount NUMERIC(14, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_amount NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS account_id TEXT;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) com initplan cache (SELECT ...)
-- -----------------------------------------------------------------------------
ALTER TABLE public.financial_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.owner_draws ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_losses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fin_accounts_tenant_isolation" ON public.financial_accounts;
CREATE POLICY "fin_accounts_tenant_isolation" ON public.financial_accounts
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "fin_categories_tenant_isolation" ON public.financial_categories;
CREATE POLICY "fin_categories_tenant_isolation" ON public.financial_categories
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "owner_draws_tenant_isolation" ON public.owner_draws;
CREATE POLICY "owner_draws_tenant_isolation" ON public.owner_draws
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "fin_losses_tenant_isolation" ON public.financial_losses;
CREATE POLICY "fin_losses_tenant_isolation" ON public.financial_losses
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

-- -----------------------------------------------------------------------------
-- 7. Triggers updated_at
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'financial_accounts', 'financial_categories', 'owner_draws', 'financial_losses'
  ] LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', tbl, tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at()',
        tbl, tbl
      );
    END IF;
  END LOOP;
END $$;
