-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 014
-- Alinhamento completo de schema entre PostgreSQL (Supabase), APIs REST e TS:
--   1. Colunas faltantes em inventory_items (reorder_point, average_cost, aquisição)
--   2. Colunas de custeio em products
--   3. Múltiplos endereços (addresses JSONB) em clients
--   4. Ciclo de vida, histórico e snapshot em quotes (retrocompatível)
--   5. Rastreamento de etapa/fila/entrega em orders
--   6. Constraint production_tasks.status incluindo 'finishing'
--   7. Constraint notifications.type e metadados (dedupe_key, deep-link, RBAC)
--   8. Coluna module em audit_logs
-- Totalmente idempotente e seguro para reexecução.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. inventory_items — ponto de reposição, custo médio e detalhes de aquisição
-- -----------------------------------------------------------------------------
ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS reorder_point NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS average_cost NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS available NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS quantity_origin TEXT,
  ADD COLUMN IF NOT EXISTS conversion_factor_origin TEXT,
  ADD COLUMN IF NOT EXISTS purchase_price NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS freight_cost NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS discount_cost NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS tax_cost NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS additional_expenses NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS total_acquisition_cost NUMERIC(14, 4);

-- -----------------------------------------------------------------------------
-- 2. products — parâmetros detalhados de custo e variações de pagamento
-- -----------------------------------------------------------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS loss_percent NUMERIC(8, 4),
  ADD COLUMN IF NOT EXISTS labor_hourly_rate NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS cost_embalagem NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS cost_energia NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS cost_ferramentas NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS cost_operacional NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS target_margin_percent NUMERIC(8, 4),
  ADD COLUMN IF NOT EXISTS payment_variations JSONB NOT NULL DEFAULT '[]'::jsonb;

-- -----------------------------------------------------------------------------
-- 3. clients — múltiplos endereços
-- -----------------------------------------------------------------------------
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS addresses JSONB NOT NULL DEFAULT '[]'::jsonb;

-- -----------------------------------------------------------------------------
-- 4. quotes — histórico, arquivamento, prazo de produção e snapshot
-- -----------------------------------------------------------------------------
ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS production_days INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot JSONB,
  ADD COLUMN IF NOT EXISTS history JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expired_at TIMESTAMPTZ;

DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.quotes'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.quotes DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.quotes
  ADD CONSTRAINT quotes_status_check
  CHECK (status IN (
    'analysis', 'pending', 'approved', 'rejected', 'converted',
    'draft', 'awaiting_send', 'sent', 'expired', 'archived'
  ));

CREATE INDEX IF NOT EXISTS idx_quotes_tenant_archived_valid
  ON public.quotes (tenant_id, is_deleted, is_archived, valid_until);

-- -----------------------------------------------------------------------------
-- 5. orders — rastreamento de etapa, fila manual, entrega e falta de material
-- -----------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS status_changed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS queue_position INTEGER,
  ADD COLUMN IF NOT EXISTS awaiting_material BOOLEAN NOT NULL DEFAULT false;

-- -----------------------------------------------------------------------------
-- 6. production_tasks — incluir 'finishing' na CHECK constraint de status
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.production_tasks'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.production_tasks DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.production_tasks
  ADD CONSTRAINT production_tasks_status_check
  CHECK (status IN ('todo', 'in_progress', 'producing', 'finishing', 'quality_check', 'done'));

-- -----------------------------------------------------------------------------
-- 7. notifications — alinhar types, deduplicação, deep-link e RBAC
-- -----------------------------------------------------------------------------
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS severity TEXT NOT NULL DEFAULT 'info',
  ADD COLUMN IF NOT EXISTS entity_type TEXT,
  ADD COLUMN IF NOT EXISTS entity_id TEXT,
  ADD COLUMN IF NOT EXISTS required_module TEXT,
  ADD COLUMN IF NOT EXISTS dedupe_key TEXT,
  ADD COLUMN IF NOT EXISTS snoozed_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false;

DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.notifications'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%type%'
  LOOP
    EXECUTE format('ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'info', 'success', 'warning', 'error',
    'low_stock', 'critical_stock', 'delayed_order',
    'due_soon', 'quote_expiring', 'stalled_order',
    'restock', 'studio_request', 'support_reply'
  ));

CREATE INDEX IF NOT EXISTS idx_notifications_tenant_unread
  ON public.notifications (tenant_id, is_deleted, is_read, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_tenant_dedupe_active
  ON public.notifications (tenant_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL AND is_deleted = false AND resolved_at IS NULL;

-- -----------------------------------------------------------------------------
-- 8. audit_logs — coluna module para filtragem por módulo na UI
-- -----------------------------------------------------------------------------
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS module TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_module_created
  ON public.audit_logs (tenant_id, module, created_at DESC);
