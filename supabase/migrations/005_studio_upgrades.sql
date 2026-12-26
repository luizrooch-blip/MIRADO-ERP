-- =============================================================================
-- MIRADO ERP - Migration 005: Studio Virtual Multi-Tenant & Composição Custom
-- Aditiva e idempotente (não remove nem altera dados existentes)
-- =============================================================================

-- 1. Configurações do Studio por tenant (materiais calibrados, modelos e regras)
CREATE TABLE IF NOT EXISTS public.studio_configs (
  tenant_id TEXT PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  materials JSONB NOT NULL DEFAULT '{}'::jsonb,
  templates JSONB NOT NULL DEFAULT '[]'::jsonb,
  rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Clientes externos do Studio Virtual (isolados por tenant_id)
CREATE TABLE IF NOT EXISTS public.studio_clients (
  id TEXT PRIMARY KEY DEFAULT ('stc_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  erp_client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ,
  UNIQUE (tenant_id, email)
);

CREATE INDEX IF NOT EXISTS idx_studio_clients_tenant_id ON public.studio_clients(tenant_id);

-- 3. Criações personalizadas do Studio (versionamento, BOM, custo e vínculo)
CREATE TABLE IF NOT EXISTS public.studio_creations (
  id TEXT PRIMARY KEY DEFAULT ('stc_cr_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  share_slug TEXT NOT NULL UNIQUE,
  studio_client_id TEXT REFERENCES public.studio_clients(id) ON DELETE SET NULL,
  erp_client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  client_name TEXT,
  client_email TEXT,
  name TEXT NOT NULL,
  template_id TEXT NOT NULL,
  template_name TEXT NOT NULL,
  construction_mode TEXT NOT NULL DEFAULT 'chain' CHECK (construction_mode IN ('wired', 'chain', 'cord')),
  metal_tier TEXT NOT NULL DEFAULT 'standard' CHECK (metal_tier IN ('standard', 'premium')),
  slots JSONB NOT NULL DEFAULT '{}'::jsonb,
  personalization JSONB NOT NULL DEFAULT '{}'::jsonb,
  bom_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  cost_breakdown JSONB,
  estimated_price NUMERIC(12, 2),
  estimated_weight_g NUMERIC(10, 2) NOT NULL DEFAULT 0,
  composition_description TEXT,
  preview_image_path TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'saved' CHECK (status IN ('saved', 'quote_requested', 'quoted', 'converted')),
  quote_id UUID REFERENCES public.quotes(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_studio_creations_tenant_status ON public.studio_creations(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_studio_creations_slug ON public.studio_creations(share_slug);

-- 4. Campos opcionais para rastrear composições personalizadas em orçamentos/pedidos
ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS source TEXT,
  ADD COLUMN IF NOT EXISTS studio_creation_id TEXT REFERENCES public.studio_creations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS studio_share_slug TEXT;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS origin_quote_id UUID REFERENCES public.quotes(id) ON DELETE SET NULL;

-- 5. RLS estrita por tenant_id (isolamento total entre ateliês)
ALTER TABLE public.studio_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_creations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS studio_configs_tenant_isolation ON public.studio_configs;
CREATE POLICY studio_configs_tenant_isolation ON public.studio_configs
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

DROP POLICY IF EXISTS studio_clients_tenant_isolation ON public.studio_clients;
CREATE POLICY studio_clients_tenant_isolation ON public.studio_clients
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

DROP POLICY IF EXISTS studio_creations_tenant_isolation ON public.studio_creations;
CREATE POLICY studio_creations_tenant_isolation ON public.studio_creations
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
