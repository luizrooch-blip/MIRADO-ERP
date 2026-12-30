-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 015
-- Novas estruturas para Gestão Inteligente (Fases 2 e 3):
--   1. public.inventory_movements (rastreabilidade analítica de consumo/compras)
--   2. public.purchases & public.purchase_items (registro estruturado de compras)
--   3. public.support_tickets, support_messages & support_attachments (Suporte Online)
-- Totalmente idempotente, com RLS estrita por tenant_id e índices otimizados.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Movimentações normalizadas de estoque (ranking, Curva ABC e previsão)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  inventory_item_id TEXT NOT NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN (
    'entrada', 'saida', 'reserva', 'liberacao_reserva',
    'ajuste', 'perda', 'devolucao', 'conferencia'
  )),
  source_type TEXT CHECK (source_type IN (
    'compra', 'orcamento', 'pedido', 'producao',
    'inventario', 'conferencia', 'estorno'
  )),
  source_id TEXT,
  source_code TEXT,
  amount NUMERIC(14, 4) NOT NULL CHECK (amount >= 0),
  balance_before NUMERIC(14, 4) NOT NULL DEFAULT 0,
  balance_after NUMERIC(14, 4) NOT NULL DEFAULT 0,
  unit_value NUMERIC(14, 4) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14, 4) NOT NULL DEFAULT 0,
  reason TEXT,
  actor_name TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inv_movements_tenant_date
  ON public.inventory_movements (tenant_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_inv_movements_tenant_item_date
  ON public.inventory_movements (tenant_id, inventory_item_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_inv_movements_tenant_source
  ON public.inventory_movements (tenant_id, source_type, occurred_at DESC);

ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "inv_movements_tenant_select" ON public.inventory_movements;
CREATE POLICY "inv_movements_tenant_select" ON public.inventory_movements
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "inv_movements_tenant_insert" ON public.inventory_movements;
CREATE POLICY "inv_movements_tenant_insert" ON public.inventory_movements
  FOR INSERT TO authenticated
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

-- -----------------------------------------------------------------------------
-- 2. Compras e Itens de Compra (integráveis com Contas a Pagar)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.purchases (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  purchase_number TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  invoice_number TEXT,
  purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_mode TEXT NOT NULL DEFAULT 'paid' CHECK (payment_mode IN ('paid', 'payable')),
  payment_method TEXT DEFAULT 'Pix',
  payable_id TEXT,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  freight_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('draft', 'ordered', 'received', 'cancelled')),
  notes TEXT,
  created_by TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.purchase_items (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  purchase_id TEXT NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  inventory_item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  quantity NUMERIC(14, 4) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'unidade',
  unit_cost NUMERIC(14, 4) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14, 4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchases_tenant_date
  ON public.purchases (tenant_id, is_deleted, purchase_date DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_items_tenant_item
  ON public.purchase_items (tenant_id, inventory_item_id, created_at DESC);

ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "purchases_tenant_all" ON public.purchases;
CREATE POLICY "purchases_tenant_all" ON public.purchases
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "purchase_items_tenant_all" ON public.purchase_items;
CREATE POLICY "purchase_items_tenant_all" ON public.purchase_items
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

-- -----------------------------------------------------------------------------
-- 3. Central de Atendimento e Suporte Online (estritamente isolada por tenant)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  ticket_number TEXT NOT NULL,
  created_by_id TEXT,
  created_by_name TEXT,
  created_by_email TEXT,
  category TEXT NOT NULL CHECK (category IN (
    'tecnico', 'duvidas', 'financeiro', 'estoque_compras',
    'studio_2d', 'orcamentos_pedidos', 'sugestoes'
  )),
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN (
    'open', 'in_progress', 'waiting_user', 'resolved', 'closed'
  )),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  unread_for_tenant INTEGER NOT NULL DEFAULT 0,
  unread_for_support INTEGER NOT NULL DEFAULT 0,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.support_messages (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  ticket_id TEXT NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('tenant_user', 'support_agent')),
  sender_id TEXT,
  sender_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.support_attachments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  ticket_id TEXT NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  message_id TEXT NOT NULL REFERENCES public.support_messages(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  data_url TEXT,
  storage_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_tenant_status
  ON public.support_tickets (tenant_id, status, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_messages_ticket
  ON public.support_messages (tenant_id, ticket_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_support_attachments_ticket
  ON public.support_attachments (tenant_id, ticket_id);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "support_tickets_tenant_all" ON public.support_tickets;
CREATE POLICY "support_tickets_tenant_all" ON public.support_tickets
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "support_messages_tenant_all" ON public.support_messages;
CREATE POLICY "support_messages_tenant_all" ON public.support_messages
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "support_attachments_tenant_all" ON public.support_attachments;
CREATE POLICY "support_attachments_tenant_all" ON public.support_attachments
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));
