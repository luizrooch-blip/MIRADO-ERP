-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 006: Evolução Mestre (Studio 2D, Solicitações, RBAC)
-- Aditiva e idempotente — não remove nem altera dados existentes
-- =============================================================================

-- 1. Solicitações comerciais vindas do Studio 2D (sem preço público)
CREATE TABLE IF NOT EXISTS public.studio_requests (
  id TEXT PRIMARY KEY DEFAULT ('sol_' || replace(gen_random_uuid()::text, '-', '')),
  code TEXT NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  client_name TEXT NOT NULL,
  client_whatsapp TEXT NOT NULL,
  template_id TEXT NOT NULL,
  template_name TEXT NOT NULL,
  original_slots JSONB NOT NULL DEFAULT '{}'::jsonb,
  original_bom JSONB NOT NULL DEFAULT '[]'::jsonb,
  original_personalization JSONB NOT NULL DEFAULT '{}'::jsonb,
  adjusted_slots JSONB,
  adjusted_bom JSONB,
  client_photo_original_path TEXT,
  client_photo_processed_path TEXT,
  preview_image_path TEXT,
  composition_description TEXT,
  status TEXT NOT NULL DEFAULT 'pendente_avaliacao' CHECK (status IN (
    'pendente_avaliacao',
    'em_analise',
    'aguardando_informacoes',
    'em_precificacao',
    'aprovado_internamente',
    'convertido_orcamento',
    'orcamento_enviado',
    'concluido',
    'recusado',
    'cancelado'
  )),
  assigned_to TEXT,
  internal_notes TEXT,
  cost_snapshot JSONB,
  quote_id UUID REFERENCES public.quotes(id) ON DELETE SET NULL,
  quote_number TEXT,
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_studio_requests_tenant_status ON public.studio_requests(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_studio_requests_created_at ON public.studio_requests(created_at DESC);

-- 2. Snapshot de custo congelado e origem em Orçamentos
ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS studio_request_id TEXT REFERENCES public.studio_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS studio_request_code TEXT,
  ADD COLUMN IF NOT EXISTS cost_snapshot JSONB;

-- 3. Matriz RBAC granular nos perfis de colaboradores (13 módulos x 5 ações)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rbac_preset TEXT NOT NULL DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS rbac_matrix JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;

-- 4. RLS estrita por tenant_id em studio_requests
ALTER TABLE public.studio_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS studio_requests_tenant_isolation ON public.studio_requests;
CREATE POLICY studio_requests_tenant_isolation ON public.studio_requests
  FOR ALL
  USING (
    tenant_id IN (
      SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  )
  WITH CHECK (
    tenant_id IN (
      SELECT p.tenant_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );
