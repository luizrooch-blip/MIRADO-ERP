-- =============================================================================
-- MIRADO — ERP & Ateliê Católico (Setup Consolidado Idempotente)
-- Inclui: 001 a 015 (schema inicial, RLS, upgrades, profiles, Studio 2D, RBAC, hardening, Trial 20 dias/Stripe, blindagem Owner/Profiles, tabelas completas do ERP, workflow da Central do Ateliê, alinhamento Supabase Advisors/Storage, schema ERP P0 e Gestão Inteligente/Compras/Suporte Online)
-- Seguro para rodar mesmo se alguma tabela já existir parcialmente no banco.
-- =============================================================================

-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Schema Inicial PostgreSQL (Supabase)
-- Multi-tenant com isolamento por tenant_id e suporte a Stripe + Resend
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Organizações / Tenants
CREATE TABLE IF NOT EXISTS public.tenants (
  id TEXT PRIMARY KEY DEFAULT ('tenant_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  document TEXT,
  razao_social TEXT,
  nome_fantasia TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  primary_color TEXT NOT NULL DEFAULT '#D4A039',
  plan_id TEXT NOT NULL DEFAULT 'basic',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trial', 'suspended', 'cancelled')),
  owner_id UUID,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Perfis de Usuários (vinculados ao auth.users do Supabase)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  atelier_id TEXT,
  email TEXT NOT NULL,
  username TEXT,
  name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'manager', 'seller', 'artisan', 'stockist', 'viewer')),
  role_label TEXT,
  photo_url TEXT,
  is_owner BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  preferences JSONB NOT NULL DEFAULT '{"theme": "light", "language": "pt-BR"}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- Garantia de compatibilidade caso public.profiles já existisse com outro schema
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS atelier_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role_label TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{"theme":"light","language":"pt-BR"}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_profiles_tenant_id ON public.profiles(tenant_id);

-- 3. Ateliês Operacionais
CREATE TABLE IF NOT EXISTS public.ateliers (
  id TEXT PRIMARY KEY DEFAULT ('atl_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- Garantia de compatibilidade caso alguma tabela já existisse sem tenant_id
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'ateliers','subscriptions','billing_invoices','clients','inventory_items',
    'products','quotes','orders','financial_transactions','payment_charges','audit_logs'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE', t);
    END IF;
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_ateliers_tenant_id ON public.ateliers(tenant_id);

-- 4. Assinaturas (Integração Stripe + Controle de Ciclos)
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id TEXT PRIMARY KEY DEFAULT ('sub_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL DEFAULT 'basic',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trialing', 'past_due', 'canceled', 'expired')),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'quarterly', 'semiannual', 'annual')),
  price_brl NUMERIC(12, 2) NOT NULL DEFAULT 49.90,
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  stripe_price_id TEXT,
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  canceled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_customer ON public.subscriptions(stripe_customer_id);

-- 5. Faturas de Assinatura
CREATE TABLE IF NOT EXISTS public.billing_invoices (
  id TEXT PRIMARY KEY DEFAULT ('inv_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subscription_id TEXT REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  invoice_number TEXT NOT NULL,
  amount_brl NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'open', 'void', 'uncollectible')),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  stripe_invoice_id TEXT UNIQUE,
  hosted_invoice_url TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_billing_invoices_tenant_id ON public.billing_invoices(tenant_id);

-- 6. Clientes (CRM)
CREATE TABLE IF NOT EXISTS public.clients (
  id TEXT PRIMARY KEY DEFAULT ('cli_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'PF' CHECK (type IN ('PF', 'PJ')),
  name TEXT NOT NULL,
  document TEXT,
  email TEXT,
  phone TEXT,
  whatsapp TEXT,
  address JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clients_tenant_id ON public.clients(tenant_id);

-- 7. Estoque de Insumos
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id TEXT PRIMARY KEY DEFAULT ('mat_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  supplier TEXT,
  unit TEXT NOT NULL DEFAULT 'unidade',
  quantity NUMERIC(14, 4) NOT NULL DEFAULT 0,
  min_quantity NUMERIC(14, 4) NOT NULL DEFAULT 0,
  unit_value NUMERIC(12, 4) NOT NULL DEFAULT 0,
  calc_method TEXT NOT NULL DEFAULT 'fixed',
  status TEXT NOT NULL DEFAULT 'active',
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_tenant_id ON public.inventory_items(tenant_id);

-- 8. Catálogo de Produtos (Ficha Técnica / BOM)
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY DEFAULT ('prd_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sku TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  production_time_min INTEGER NOT NULL DEFAULT 30,
  final_weight_g NUMERIC(10, 2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  composition JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active',
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_tenant_id ON public.products(tenant_id);

-- 9. Orçamentos
CREATE TABLE IF NOT EXISTS public.quotes (
  id TEXT PRIMARY KEY DEFAULT ('quo_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  client_id TEXT REFERENCES public.clients(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  shipping NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quotes_tenant_id ON public.quotes(tenant_id);

-- 10. Pedidos de Venda & Chão de Fábrica (Kanban @dnd-kit)
CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY DEFAULT ('ord_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  client_id TEXT REFERENCES public.clients(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'received',
  priority TEXT NOT NULL DEFAULT 'Média' CHECK (priority IN ('Baixa', 'Média', 'Alta', 'Urgente')),
  responsible TEXT,
  due_date DATE,
  timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  archived_at TIMESTAMPTZ,
  is_cancelled BOOLEAN NOT NULL DEFAULT false,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_status ON public.orders(tenant_id, status);

-- 11. Movimentações Financeiras, Contas a Pagar/Receber & Cobranças Gateway
CREATE TABLE IF NOT EXISTS public.financial_transactions (
  id TEXT PRIMARY KEY DEFAULT ('fin_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  category TEXT NOT NULL,
  contact_name TEXT,
  value NUMERIC(12, 2) NOT NULL,
  occurred_on DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT,
  notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_financial_tenant_date ON public.financial_transactions(tenant_id, occurred_on);

CREATE TABLE IF NOT EXISTS public.payment_charges (
  id TEXT PRIMARY KEY DEFAULT ('chg_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_document TEXT,
  amount NUMERIC(12, 2) NOT NULL,
  method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider TEXT NOT NULL DEFAULT 'stripe',
  external_session_id TEXT UNIQUE,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_charges_tenant_id ON public.payment_charges(tenant_id);

-- 12. Trilha de Auditoria
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY DEFAULT ('log_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_id ON public.audit_logs(tenant_id);


-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Row Level Security (RLS) & Provisionamento Automático
-- Garante isolamento estrito multi-tenant no PostgreSQL (Supabase)
-- =============================================================================

-- Funções auxiliares de contexto do usuário autenticado
CREATE OR REPLACE FUNCTION public.current_user_tenant_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tenant_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = true
  );
$$;

-- Trigger para provisionar Tenant + Profile + Assinatura no cadastro via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id TEXT;
  v_company_name TEXT;
  v_slug TEXT;
BEGIN
  v_company_name := COALESCE(NEW.raw_user_meta_data->>'company_name', split_part(NEW.email, '@', 1) || ' Ateliê');
  v_slug := regexp_replace(lower(v_company_name), '[^a-z0-9]+', '-', 'g') || '-' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  v_tenant_id := COALESCE(NEW.raw_user_meta_data->>'tenant_id', 'tenant_' || substr(replace(NEW.id::text, '-', ''), 1, 16));

  INSERT INTO public.tenants (id, name, slug, email, owner_id, plan_id, status)
  VALUES (
    v_tenant_id,
    v_company_name,
    v_slug,
    NEW.email,
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'plan_id', 'basic'),
    'active'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, tenant_id, email, name, role, role_label, is_owner)
  VALUES (
    NEW.id,
    v_tenant_id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'role', 'admin'),
    'Administrador Titular',
    true
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.subscriptions (tenant_id, plan_id, status, billing_cycle, price_brl)
  VALUES (v_tenant_id, 'basic', 'trialing', 'monthly', 49.90)
  ON CONFLICT (tenant_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Habilitar RLS em todas as tabelas
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ateliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Políticas de Isolamento Multi-Tenant
DROP POLICY IF EXISTS "tenants_select_own" ON public.tenants;
CREATE POLICY "tenants_select_own" ON public.tenants
  FOR SELECT USING (id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "tenants_update_admin" ON public.tenants;
CREATE POLICY "tenants_update_admin" ON public.tenants
  FOR UPDATE USING (id = public.current_user_tenant_id() AND public.is_current_user_admin());

DROP POLICY IF EXISTS "profiles_select_tenant" ON public.profiles;
CREATE POLICY "profiles_select_tenant" ON public.profiles
  FOR SELECT USING (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "profiles_update_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_self_or_admin" ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR (tenant_id = public.current_user_tenant_id() AND public.is_current_user_admin()));

DROP POLICY IF EXISTS "ateliers_tenant_isolation" ON public.ateliers;
CREATE POLICY "ateliers_tenant_isolation" ON public.ateliers
  FOR ALL USING (tenant_id = public.current_user_tenant_id())
  WITH CHECK (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "subscriptions_select_tenant" ON public.subscriptions;
CREATE POLICY "subscriptions_select_tenant" ON public.subscriptions
  FOR SELECT USING (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "billing_invoices_select_tenant" ON public.billing_invoices;
CREATE POLICY "billing_invoices_select_tenant" ON public.billing_invoices
  FOR SELECT USING (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "clients_tenant_isolation" ON public.clients;
CREATE POLICY "clients_tenant_isolation" ON public.clients
  FOR ALL USING (tenant_id = public.current_user_tenant_id())
  WITH CHECK (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "inventory_tenant_isolation" ON public.inventory_items;
CREATE POLICY "inventory_tenant_isolation" ON public.inventory_items
  FOR ALL USING (tenant_id = public.current_user_tenant_id())
  WITH CHECK (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "products_tenant_isolation" ON public.products;
CREATE POLICY "products_tenant_isolation" ON public.products
  FOR ALL USING (tenant_id = public.current_user_tenant_id())
  WITH CHECK (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "quotes_tenant_isolation" ON public.quotes;
CREATE POLICY "quotes_tenant_isolation" ON public.quotes
  FOR ALL USING (tenant_id = public.current_user_tenant_id())
  WITH CHECK (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "orders_tenant_isolation" ON public.orders;
CREATE POLICY "orders_tenant_isolation" ON public.orders
  FOR ALL USING (tenant_id = public.current_user_tenant_id())
  WITH CHECK (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "financial_tenant_isolation" ON public.financial_transactions;
CREATE POLICY "financial_tenant_isolation" ON public.financial_transactions
  FOR ALL USING (tenant_id = public.current_user_tenant_id())
  WITH CHECK (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "payment_charges_tenant_isolation" ON public.payment_charges;
CREATE POLICY "payment_charges_tenant_isolation" ON public.payment_charges
  FOR ALL USING (tenant_id = public.current_user_tenant_id())
  WITH CHECK (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "audit_logs_select_tenant" ON public.audit_logs;
CREATE POLICY "audit_logs_select_tenant" ON public.audit_logs
  FOR SELECT USING (tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "audit_logs_insert_tenant" ON public.audit_logs;
CREATE POLICY "audit_logs_insert_tenant" ON public.audit_logs
  FOR INSERT WITH CHECK (tenant_id = public.current_user_tenant_id());


-- =============================================================================
-- MIRADO — ERP & Ateliê Católico
-- Migration 003: Upgrades de Segurança, Convites, Storage & 2FA
-- Adaptado das melhores práticas do projeto de referência dashboard-white-main
-- =============================================================================

-- 1. Perfil: idioma, caminho de foto protegido (gravado apenas pelo servidor)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'pt'
    CHECK (language IN ('pt', 'en', 'es')),
  ADD COLUMN IF NOT EXISTS avatar_path TEXT;

-- 2. Orçamentos: token seguro para compartilhamento público controlado
ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS share_token TEXT UNIQUE
    CHECK (share_token IS NULL OR length(share_token) >= 32);

-- 3. Convites de Equipe Multi-Tenant (token armazenado apenas como hash SHA-256)
CREATE TABLE IF NOT EXISTS public.invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  atelier_id TEXT,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer'
    CHECK (role IN ('admin', 'manager', 'seller', 'artisan', 'stockist', 'viewer')),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invitations_tenant_id ON public.invitations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_invitations_email ON public.invitations(lower(email));

ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invitations_admin_manage" ON public.invitations;
CREATE POLICY "invitations_admin_manage" ON public.invitations
  FOR ALL
  USING (tenant_id = public.current_user_tenant_id() AND public.is_current_user_admin())
  WITH CHECK (tenant_id = public.current_user_tenant_id() AND public.is_current_user_admin());

-- 4. Função auxiliar de verificação em duas etapas (MFA / 2FA)
CREATE OR REPLACE FUNCTION public.second_step_ok()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(auth.jwt()->>'aal', 'aal1') = 'aal2'
    OR NOT EXISTS (
      SELECT 1 FROM auth.mfa_factors
      WHERE user_id = auth.uid() AND status = 'verified'
    );
$$;

REVOKE EXECUTE ON FUNCTION public.second_step_ok() FROM public;
GRANT EXECUTE ON FUNCTION public.second_step_ok() TO authenticated, service_role;

-- 5. Buckets de Storage do Supabase (privados, isolados por tenant_id/...)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('mirado-fotos', 'mirado-fotos', false, 2097152, ARRAY['image/webp', 'image/png', 'image/jpeg']),
  ('mirado-documentos', 'mirado-documentos', false, 10485760, ARRAY['application/pdf', 'image/png', 'image/jpeg']),
  ('mirado-studio', 'mirado-studio', false, 15728640, ARRAY['model/gltf-binary', 'image/webp', 'image/png', 'image/jpeg'])
ON CONFLICT (id) DO NOTHING;

-- Políticas de Storage por prefixo <tenant_id>/...
DROP POLICY IF EXISTS "mirado_storage_read_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_read_tenant" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = public.current_user_tenant_id()
    AND public.second_step_ok()
  );

DROP POLICY IF EXISTS "mirado_storage_write_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_write_tenant" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = public.current_user_tenant_id()
    AND public.second_step_ok()
  );

DROP POLICY IF EXISTS "mirado_storage_delete_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_delete_tenant" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = public.current_user_tenant_id()
    AND public.is_current_user_admin()
    AND public.second_step_ok()
  );

-- 6. Atualização de cor padrão para novos tenants MIRADO (Cobalt)
ALTER TABLE public.tenants
  ALTER COLUMN primary_color SET DEFAULT '#2D5BE3';


-- =============================================================================
-- MIRADO — Patch 004: Ajustar tabela legada public.profiles
-- Sua tabela profiles antiga possui active_workspace_id, mas faltam as colunas
-- abaixo para o isolamento multi-tenant completo do MIRADO.
-- =============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS atelier_id TEXT,
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'admin',
  ADD COLUMN IF NOT EXISTS role_label TEXT,
  ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'pt',
  ADD COLUMN IF NOT EXISTS avatar_path TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_tenant_id ON public.profiles(tenant_id);

-- Garantir funções auxiliares e RLS de profiles
CREATE OR REPLACE FUNCTION public.current_user_tenant_id()
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT tenant_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.second_step_ok()
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(auth.jwt()->>'aal', 'aal1') = 'aal2'
    OR NOT EXISTS (
      SELECT 1 FROM auth.mfa_factors
      WHERE user_id = auth.uid() AND status = 'verified'
    );
$$;

DROP POLICY IF EXISTS "profiles_select_tenant" ON public.profiles;
CREATE POLICY "profiles_select_tenant" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR tenant_id = public.current_user_tenant_id());

DROP POLICY IF EXISTS "profiles_update_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_self_or_admin" ON public.profiles
  FOR UPDATE USING (
    id = auth.uid()
    OR (tenant_id = public.current_user_tenant_id() AND public.is_current_user_admin())
  );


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
  erp_client_id TEXT REFERENCES public.clients(id) ON DELETE SET NULL,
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
  erp_client_id TEXT REFERENCES public.clients(id) ON DELETE SET NULL,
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
  quote_id TEXT REFERENCES public.quotes(id) ON DELETE SET NULL,
  order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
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
  ADD COLUMN IF NOT EXISTS origin_quote_id TEXT REFERENCES public.quotes(id) ON DELETE SET NULL;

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
  quote_id TEXT REFERENCES public.quotes(id) ON DELETE SET NULL,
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


-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 007: Security Hardening (Supabase Advisors)
-- Aditiva, idempotente e segura para RLS existente.
-- =============================================================================

-- 1. Fixar search_path em public.set_updated_at()
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_updated_at'
  ) THEN
    ALTER FUNCTION public.set_updated_at() SET search_path = public;
  END IF;
END $$;

-- 2. Trigger functions: bloquear execução via RPC por anon e authenticated
DO $$
BEGIN
  IF to_regprocedure('public.handle_new_auth_user()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.prevent_last_admin_removal()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.prevent_last_admin_removal() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.set_updated_at()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- 3. Funções de negócio / helpers de RLS: revogar de anon e PUBLIC (manter authenticated/service_role)
DO $$
BEGIN
  IF to_regprocedure('public.accept_workspace_invite(text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.accept_workspace_invite(text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.accept_workspace_invite(text) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.create_workspace_with_owner(text,text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.create_workspace_with_owner(text, text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.create_workspace_with_owner(text, text) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.current_user_email()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.current_user_email() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.current_user_email() TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.current_user_tenant_id()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.current_user_tenant_id() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.current_user_tenant_id() TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.is_current_user_admin()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.is_current_user_admin() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.is_workspace_admin(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.is_workspace_admin(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.is_workspace_admin(uuid) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.is_workspace_member(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.is_workspace_member(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid) TO authenticated, service_role;
  END IF;
  IF to_regprocedure('public.second_step_ok()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.second_step_ok() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.second_step_ok() TO authenticated, service_role;
  END IF;
END $$;

-- 4. Garantir índices perdidos na correção da 005
CREATE INDEX IF NOT EXISTS idx_studio_creations_tenant_status ON public.studio_creations(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_studio_creations_slug ON public.studio_creations(share_slug);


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


-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 011
-- Tabelas faltantes do ERP (production_tasks, payables, receivables,
-- notifications, tenant_settings, password_reset_tokens, agenda_activities),
-- alinhamento de colunas nas tabelas existentes e RLS otimizada com (SELECT ...).
-- Totalmente idempotente e compatível com PKs TEXT ou UUID existentes.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Alinhamento defensivo de colunas em tabelas já criadas (001–010)
-- -----------------------------------------------------------------------------
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.ateliers
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS manager_id TEXT,
  ADD COLUMN IF NOT EXISTS operator_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cpf TEXT,
  ADD COLUMN IF NOT EXISTS cnpj TEXT,
  ADD COLUMN IF NOT EXISTS cep TEXT,
  ADD COLUMN IF NOT EXISTS street TEXT,
  ADD COLUMN IF NOT EXISTS number TEXT,
  ADD COLUMN IF NOT EXISTS complement TEXT,
  ADD COLUMN IF NOT EXISTS neighborhood TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS responsavel TEXT,
  ADD COLUMN IF NOT EXISTS nome_fantasia TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS purchase_unit TEXT,
  ADD COLUMN IF NOT EXISTS stock_unit TEXT,
  ADD COLUMN IF NOT EXISTS consumption_unit TEXT,
  ADD COLUMN IF NOT EXISTS package_qty NUMERIC(14, 4) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS package_weight_g NUMERIC(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS conversion_factor NUMERIC(14, 4) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS weight_g NUMERIC(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reserved NUMERIC(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS material_type TEXT,
  ADD COLUMN IF NOT EXISTS dimensions TEXT,
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS purchase_url TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS movements JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS image TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS quote_number TEXT,
  ADD COLUMN IF NOT EXISTS date DATE,
  ADD COLUMN IF NOT EXISTS valid_until DATE,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS converted_order_id TEXT,
  ADD COLUMN IF NOT EXISTS converted_order_number TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS origin_quote_id TEXT,
  ADD COLUMN IF NOT EXISTS origin_quote_code TEXT,
  ADD COLUMN IF NOT EXISTS date DATE,
  ADD COLUMN IF NOT EXISTS production_progress INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS occurred_on DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS reconciled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reconciled_to_id TEXT,
  ADD COLUMN IF NOT EXISTS reconciled_to_type TEXT,
  ADD COLUMN IF NOT EXISTS reconciled_to_number TEXT,
  ADD COLUMN IF NOT EXISTS payable_id TEXT,
  ADD COLUMN IF NOT EXISTS receivable_id TEXT,
  ADD COLUMN IF NOT EXISTS charge_id TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.payment_charges
  ADD COLUMN IF NOT EXISTS receivable_id TEXT,
  ADD COLUMN IF NOT EXISTS pix_copy_paste TEXT,
  ADD COLUMN IF NOT EXISTS installments INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS gateway_name TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refund_reason TEXT,
  ADD COLUMN IF NOT EXISTS webhook_received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- -----------------------------------------------------------------------------
-- 2. Novas tabelas faltantes do ERP
-- Nota: colunas de referência cruzada para clients/orders/quotes são TEXT
-- indexadas para manter compatibilidade com bancos onde PKs legadas são UUID.
-- -----------------------------------------------------------------------------

-- 2.1 Tarefas de Produção (Chão de Fábrica / Kanban)
CREATE TABLE IF NOT EXISTS public.production_tasks (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id TEXT,
  order_number TEXT,
  product_id TEXT,
  product_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'producing', 'quality_check', 'done')),
  responsible TEXT,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  time_spent_minutes INTEGER NOT NULL DEFAULT 0,
  total_estimated_minutes INTEGER NOT NULL DEFAULT 60,
  is_cancelled BOOLEAN NOT NULL DEFAULT false,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.2 Contas a Pagar
CREATE TABLE IF NOT EXISTS public.payables (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Compra de Materiais',
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  installment_number INTEGER NOT NULL DEFAULT 1,
  total_installments INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partially_paid', 'paid', 'overdue', 'cancelled')),
  payment_date DATE,
  payment_method TEXT,
  barcode TEXT,
  pix_key TEXT,
  notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.3 Contas a Receber
CREATE TABLE IF NOT EXISTS public.receivables (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  client_name TEXT NOT NULL,
  client_id TEXT,
  order_id TEXT,
  order_number TEXT,
  category TEXT NOT NULL DEFAULT 'Venda de Produtos',
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  received_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (received_amount >= 0),
  installment_number INTEGER NOT NULL DEFAULT 1,
  total_installments INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partially_received', 'received', 'overdue', 'cancelled')),
  receipt_date DATE,
  payment_method TEXT,
  payment_link TEXT,
  gateway_charge_id TEXT,
  pix_copy_paste TEXT,
  notes TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.4 Notificações do Sistema
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'error')),
  is_read BOOLEAN NOT NULL DEFAULT false,
  link TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.5 Configurações e Gateway por Tenant
CREATE TABLE IF NOT EXISTS public.tenant_settings (
  tenant_id TEXT PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment_config JSONB NOT NULL DEFAULT '{"enabled":false,"gateway":"pix_bacen","pixKey":"","autoReconcile":true,"sandbox":false}'::jsonb,
  notification_prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.6 Agenda e Atividades
CREATE TABLE IF NOT EXISTS public.agenda_activities (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  activity_date DATE NOT NULL DEFAULT CURRENT_DATE,
  activity_time TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  type TEXT NOT NULL DEFAULT 'general',
  related_id TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.7 Tokens de Recuperação de Senha (somente service_role, hash SHA-256)
CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  email TEXT NOT NULL,
  user_id TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- -----------------------------------------------------------------------------
-- 2.8 Garantia defensiva de colunas caso alguma tabela acima já existisse
-- com schema legado (evita ERROR 42703 em índices, triggers ou RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.production_tasks
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS order_id TEXT,
  ADD COLUMN IF NOT EXISTS order_number TEXT,
  ADD COLUMN IF NOT EXISTS product_id TEXT,
  ADD COLUMN IF NOT EXISTS product_name TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'todo',
  ADD COLUMN IF NOT EXISTS responsible TEXT,
  ADD COLUMN IF NOT EXISTS start_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS end_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS time_spent_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_estimated_minutes INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.payables
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS supplier_name TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Compra de Materiais',
  ADD COLUMN IF NOT EXISTS issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS installment_number INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS total_installments INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_date DATE,
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS barcode TEXT,
  ADD COLUMN IF NOT EXISTS pix_key TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.receivables
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS client_name TEXT,
  ADD COLUMN IF NOT EXISTS client_id TEXT,
  ADD COLUMN IF NOT EXISTS order_id TEXT,
  ADD COLUMN IF NOT EXISTS order_number TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Venda de Produtos',
  ADD COLUMN IF NOT EXISTS issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS received_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS installment_number INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS total_installments INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS receipt_date DATE,
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS payment_link TEXT,
  ADD COLUMN IF NOT EXISTS gateway_charge_id TEXT,
  ADD COLUMN IF NOT EXISTS pix_copy_paste TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS user_id UUID,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS message TEXT,
  ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'info',
  ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS link TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.tenant_settings
  ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS payment_config JSONB NOT NULL DEFAULT '{"enabled":false,"gateway":"pix_bacen","pixKey":"","autoReconcile":true,"sandbox":false}'::jsonb,
  ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.agenda_activities
  ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS activity_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS activity_time TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS related_id TEXT,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.password_reset_tokens
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS user_id TEXT,
  ADD COLUMN IF NOT EXISTS token_hash TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS used BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- -----------------------------------------------------------------------------
-- 3. Índices de performance (FK tenant_id + filtros frequentes + ordenação)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_production_tasks_tenant_status ON public.production_tasks(tenant_id, status) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_production_tasks_tenant_order ON public.production_tasks(tenant_id, order_id);

CREATE INDEX IF NOT EXISTS idx_payables_tenant_status_due ON public.payables(tenant_id, status, due_date) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_receivables_tenant_status_due ON public.receivables(tenant_id, status, due_date) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_receivables_tenant_order ON public.receivables(tenant_id, order_id);

CREATE INDEX IF NOT EXISTS idx_notifications_tenant_created ON public.notifications(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_tenant_unread ON public.notifications(tenant_id, is_read) WHERE is_read = false;

CREATE INDEX IF NOT EXISTS idx_agenda_tenant_date ON public.agenda_activities(tenant_id, activity_date) WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_password_reset_email ON public.password_reset_tokens(lower(email));
CREATE INDEX IF NOT EXISTS idx_password_reset_expires ON public.password_reset_tokens(expires_at) WHERE used = false;

CREATE INDEX IF NOT EXISTS idx_clients_tenant_active ON public.clients(tenant_id) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_inventory_tenant_active ON public.inventory_items(tenant_id) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_products_tenant_active ON public.products(tenant_id) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_quotes_tenant_active ON public.quotes(tenant_id) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_orders_tenant_active ON public.orders(tenant_id, created_at DESC) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_financial_tenant_active ON public.financial_transactions(tenant_id, occurred_on DESC) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_payment_charges_tenant_receivable ON public.payment_charges(tenant_id, receivable_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created ON public.audit_logs(tenant_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. Row Level Security (RLS) otimizada com (SELECT public.current_user_tenant_id())
-- Avalia o contexto uma única vez por statement (5–10x mais rápido em tabelas grandes).
-- -----------------------------------------------------------------------------
ALTER TABLE public.production_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receivables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;

-- Novas tabelas multi-tenant
DROP POLICY IF EXISTS "production_tasks_tenant_isolation" ON public.production_tasks;
CREATE POLICY "production_tasks_tenant_isolation" ON public.production_tasks
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "payables_tenant_isolation" ON public.payables;
CREATE POLICY "payables_tenant_isolation" ON public.payables
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "receivables_tenant_isolation" ON public.receivables;
CREATE POLICY "receivables_tenant_isolation" ON public.receivables
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "notifications_tenant_isolation" ON public.notifications;
CREATE POLICY "notifications_tenant_isolation" ON public.notifications
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "tenant_settings_select_tenant" ON public.tenant_settings;
CREATE POLICY "tenant_settings_select_tenant" ON public.tenant_settings
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "tenant_settings_write_admin" ON public.tenant_settings;
CREATE POLICY "tenant_settings_write_admin" ON public.tenant_settings
  FOR ALL TO authenticated
  USING (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  )
  WITH CHECK (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  );

DROP POLICY IF EXISTS "agenda_activities_tenant_isolation" ON public.agenda_activities;
CREATE POLICY "agenda_activities_tenant_isolation" ON public.agenda_activities
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "password_reset_tokens_service_only" ON public.password_reset_tokens;
CREATE POLICY "password_reset_tokens_service_only" ON public.password_reset_tokens
  FOR ALL
  USING ((SELECT auth.role()) = 'service_role')
  WITH CHECK ((SELECT auth.role()) = 'service_role');

-- Otimização das políticas existentes em tabelas operacionais (initplan cache)
DROP POLICY IF EXISTS "ateliers_tenant_isolation" ON public.ateliers;
CREATE POLICY "ateliers_tenant_isolation" ON public.ateliers
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "clients_tenant_isolation" ON public.clients;
CREATE POLICY "clients_tenant_isolation" ON public.clients
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "inventory_tenant_isolation" ON public.inventory_items;
CREATE POLICY "inventory_tenant_isolation" ON public.inventory_items
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "products_tenant_isolation" ON public.products;
CREATE POLICY "products_tenant_isolation" ON public.products
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "quotes_tenant_isolation" ON public.quotes;
CREATE POLICY "quotes_tenant_isolation" ON public.quotes
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "orders_tenant_isolation" ON public.orders;
CREATE POLICY "orders_tenant_isolation" ON public.orders
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "financial_tenant_isolation" ON public.financial_transactions;
CREATE POLICY "financial_tenant_isolation" ON public.financial_transactions
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "payment_charges_tenant_isolation" ON public.payment_charges;
CREATE POLICY "payment_charges_tenant_isolation" ON public.payment_charges
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "audit_logs_select_tenant" ON public.audit_logs;
CREATE POLICY "audit_logs_select_tenant" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "audit_logs_insert_tenant" ON public.audit_logs;
CREATE POLICY "audit_logs_insert_tenant" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

-- Trigger genérico de updated_at para manter rastreabilidade
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'ateliers','clients','inventory_items','products','quotes','orders',
    'financial_transactions','payment_charges','production_tasks',
    'payables','receivables','tenant_settings','agenda_activities'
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


-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 012: Fluxo Completo Central do Ateliê
-- Aditiva e idempotente — preserva 100% dos registros e status legados
-- =============================================================================

ALTER TABLE public.studio_requests
  ADD COLUMN IF NOT EXISTS order_id TEXT,
  ADD COLUMN IF NOT EXISTS order_number TEXT;

-- Atualiza constraint de status para contemplar o fluxo completo:
-- Recebida -> Análise -> Aguardando/Em Precificação -> Precificação Concluída
-- -> Orçamento em Preparação / Preparado -> Enviado -> Aguardando Resposta
-- -> Aprovado / Recusado -> Convertida em Pedido
ALTER TABLE public.studio_requests
  DROP CONSTRAINT IF EXISTS studio_requests_status_check;

ALTER TABLE public.studio_requests
  ADD CONSTRAINT studio_requests_status_check CHECK (status IN (
    'pendente_avaliacao',
    'em_analise',
    'aguardando_informacoes',
    'aguardando_precificacao',
    'em_precificacao',
    'precificacao_concluida',
    'orcamento_em_preparacao',
    'aprovado_internamente',
    'convertido_orcamento',
    'orcamento_enviado',
    'aguardando_resposta_cliente',
    'orcamento_aprovado',
    'orcamento_recusado',
    'convertida_pedido',
    'concluido',
    'recusado',
    'cancelado'
  ));

CREATE INDEX IF NOT EXISTS idx_studio_requests_tenant_quote ON public.studio_requests(tenant_id, quote_id);
CREATE INDEX IF NOT EXISTS idx_studio_requests_tenant_order ON public.studio_requests(tenant_id, order_id);


-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 013
-- Alinhamento completo de Segurança, RLS InitPlan, Storage Upsert e Índices FK
-- Seguindo as recomendações oficiais do Supabase Database Linter & Advisors.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Hardening de funções auxiliares e revogação de EXECUTE público/anônimo
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_email()
RETURNS text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT lower(coalesce((SELECT auth.jwt()) ->> 'email', ''));
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_tenant_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.tenant_id
  FROM public.profiles p
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND p.id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND p.id = (SELECT auth.uid())
      AND p.role = 'admin'
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_current_user_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    LEFT JOIN public.tenants t ON t.id = p.tenant_id
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND (p.is_owner = true OR t.owner_id = (SELECT auth.uid()))
  );
$$;

CREATE OR REPLACE FUNCTION public.second_step_ok()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
    OR NOT EXISTS (
      SELECT 1
      FROM auth.mfa_factors mf
      WHERE (SELECT auth.uid()) IS NOT NULL
        AND mf.user_id = (SELECT auth.uid())
        AND mf.status = 'verified'
    );
$$;

REVOKE EXECUTE ON FUNCTION public.current_user_tenant_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_tenant_id() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.current_user_email() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_email() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_current_user_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_current_user_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_owner() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.second_step_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.second_step_ok() TO authenticated, service_role;

DO $$
BEGIN
  IF to_regprocedure('public.accept_workspace_invite(text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.accept_workspace_invite(text) FROM PUBLIC, anon, authenticated';
  END IF;
  IF to_regprocedure('public.create_workspace_with_owner(text,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.create_workspace_with_owner(text,text) FROM PUBLIC, anon, authenticated';
  END IF;
  IF to_regprocedure('public.is_workspace_admin(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.is_workspace_admin(uuid) FROM PUBLIC, anon';
  END IF;
  IF to_regprocedure('public.is_workspace_member(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.is_workspace_member(uuid) FROM PUBLIC, anon';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. Remoção de auth.role() depreciado + políticas explícitas service_role
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "password_reset_tokens_service_only" ON public.password_reset_tokens;
CREATE POLICY "password_reset_tokens_service_only" ON public.password_reset_tokens
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "stripe_webhook_events_service_only" ON public.stripe_webhook_events;
CREATE POLICY "stripe_webhook_events_service_only" ON public.stripe_webhook_events
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "trial_eligibility_service_only" ON public.trial_eligibility;
CREATE POLICY "trial_eligibility_service_only" ON public.trial_eligibility
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DO $$
BEGIN
  IF to_regclass('public.erp_users') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "erp_users_service_only" ON public.erp_users';
    EXECUTE 'CREATE POLICY "erp_users_service_only" ON public.erp_users FOR ALL TO service_role USING (true) WITH CHECK (true)';
  END IF;
  IF to_regclass('public.erp_tenant_settings') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "erp_tenant_settings_service_only" ON public.erp_tenant_settings';
    EXECUTE 'CREATE POLICY "erp_tenant_settings_service_only" ON public.erp_tenant_settings FOR ALL TO service_role USING (true) WITH CHECK (true)';
  END IF;
  IF to_regclass('public.erp_team_invitations') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "erp_team_invitations_service_only" ON public.erp_team_invitations';
    EXECUTE 'CREATE POLICY "erp_team_invitations_service_only" ON public.erp_team_invitations FOR ALL TO service_role USING (true) WITH CHECK (true)';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Consolidação de políticas RLS duplicadas e otimização InitPlan (SELECT ...)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "ateliers_ws_isolation" ON public.ateliers;
DROP POLICY IF EXISTS "audit_logs_ws_select" ON public.audit_logs;
DROP POLICY IF EXISTS "billing_invoices_ws_select" ON public.billing_invoices;
DROP POLICY IF EXISTS "clients_ws_isolation" ON public.clients;
DROP POLICY IF EXISTS "financial_ws_isolation" ON public.financial_transactions;
DROP POLICY IF EXISTS "inventory_ws_isolation" ON public.inventory_items;
DROP POLICY IF EXISTS "orders_ws_isolation" ON public.orders;
DROP POLICY IF EXISTS "payment_charges_ws_isolation" ON public.payment_charges;
DROP POLICY IF EXISTS "products_ws_isolation" ON public.products;
DROP POLICY IF EXISTS "quotes_ws_isolation" ON public.quotes;
DROP POLICY IF EXISTS "subscriptions_select_member" ON public.subscriptions;
DROP POLICY IF EXISTS "profiles_select_self_or_coworker" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;

-- profiles (TO authenticated + initPlan)
DROP POLICY IF EXISTS "profiles_insert_self" ON public.profiles;
CREATE POLICY "profiles_insert_self" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "profiles_select_tenant" ON public.profiles;
CREATE POLICY "profiles_select_tenant" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR tenant_id = (SELECT public.current_user_tenant_id())
  );

DROP POLICY IF EXISTS "profiles_update_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_self_or_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (
      tenant_id = (SELECT public.current_user_tenant_id())
      AND (SELECT public.is_current_user_admin())
    )
  )
  WITH CHECK (
    (
      id = (SELECT auth.uid())
      AND tenant_id = (SELECT public.current_user_tenant_id())
    )
    OR (
      tenant_id = (SELECT public.current_user_tenant_id())
      AND (SELECT public.is_current_user_admin())
    )
  );

-- tenants, invitations, subscriptions, billing_invoices (TO authenticated + initPlan)
DROP POLICY IF EXISTS "tenants_select_own" ON public.tenants;
CREATE POLICY "tenants_select_own" ON public.tenants
  FOR SELECT TO authenticated
  USING (id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "tenants_update_admin" ON public.tenants;
CREATE POLICY "tenants_update_admin" ON public.tenants
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT public.current_user_tenant_id())
    AND ((SELECT public.is_current_user_owner()) OR (SELECT public.is_current_user_admin()))
  )
  WITH CHECK (id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "invitations_admin_manage" ON public.invitations;
CREATE POLICY "invitations_admin_manage" ON public.invitations
  FOR ALL TO authenticated
  USING (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  )
  WITH CHECK (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  );

DROP POLICY IF EXISTS "subscriptions_select_tenant" ON public.subscriptions;
CREATE POLICY "subscriptions_select_tenant" ON public.subscriptions
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "billing_invoices_select_tenant" ON public.billing_invoices;
CREATE POLICY "billing_invoices_select_tenant" ON public.billing_invoices
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()));

-- tenant_settings: separar escrita de SELECT para eliminar multiple_permissive_policies
DROP POLICY IF EXISTS "tenant_settings_write_admin" ON public.tenant_settings;
DROP POLICY IF EXISTS "tenant_settings_insert_admin" ON public.tenant_settings;
DROP POLICY IF EXISTS "tenant_settings_update_admin" ON public.tenant_settings;
DROP POLICY IF EXISTS "tenant_settings_delete_admin" ON public.tenant_settings;

CREATE POLICY "tenant_settings_insert_admin" ON public.tenant_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  );

CREATE POLICY "tenant_settings_update_admin" ON public.tenant_settings
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  )
  WITH CHECK (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  );

CREATE POLICY "tenant_settings_delete_admin" ON public.tenant_settings
  FOR DELETE TO authenticated
  USING (
    tenant_id = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
  );

-- Studio 2D tables (TO authenticated + initPlan)
DROP POLICY IF EXISTS "studio_configs_tenant_isolation" ON public.studio_configs;
CREATE POLICY "studio_configs_tenant_isolation" ON public.studio_configs
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "studio_clients_tenant_isolation" ON public.studio_clients;
CREATE POLICY "studio_clients_tenant_isolation" ON public.studio_clients
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "studio_creations_tenant_isolation" ON public.studio_creations;
CREATE POLICY "studio_creations_tenant_isolation" ON public.studio_creations
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

DROP POLICY IF EXISTS "studio_requests_tenant_isolation" ON public.studio_requests;
CREATE POLICY "studio_requests_tenant_isolation" ON public.studio_requests
  FOR ALL TO authenticated
  USING (tenant_id = (SELECT public.current_user_tenant_id()))
  WITH CHECK (tenant_id = (SELECT public.current_user_tenant_id()));

-- Tabelas legadas workspaces / workspace_members (otimização InitPlan caso existam no banco)
DO $$
BEGIN
  IF to_regclass('public.workspaces') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "workspaces_select_member" ON public.workspaces';
    EXECUTE 'CREATE POLICY "workspaces_select_member" ON public.workspaces FOR SELECT TO authenticated USING (public.is_workspace_member(id) OR owner_id = (SELECT auth.uid()))';
    EXECUTE 'DROP POLICY IF EXISTS "workspaces_insert_owner" ON public.workspaces';
    EXECUTE 'CREATE POLICY "workspaces_insert_owner" ON public.workspaces FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()))';
    EXECUTE 'DROP POLICY IF EXISTS "workspaces_delete_owner" ON public.workspaces';
    EXECUTE 'CREATE POLICY "workspaces_delete_owner" ON public.workspaces FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()))';
  END IF;
  IF to_regclass('public.workspace_members') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "workspace_members_delete_admin_or_self" ON public.workspace_members';
    EXECUTE 'CREATE POLICY "workspace_members_delete_admin_or_self" ON public.workspace_members FOR DELETE TO authenticated USING (public.is_workspace_admin(workspace_id) OR user_id = (SELECT auth.uid()))';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. Storage RLS completa com suporte a UPSERT (SELECT + INSERT + UPDATE + DELETE)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "mirado_storage_read_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_read_tenant" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.second_step_ok())
  );

DROP POLICY IF EXISTS "mirado_storage_write_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_write_tenant" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.second_step_ok())
  );

DROP POLICY IF EXISTS "mirado_storage_update_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_update_tenant" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.second_step_ok())
  )
  WITH CHECK (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.second_step_ok())
  );

DROP POLICY IF EXISTS "mirado_storage_delete_tenant" ON storage.objects;
CREATE POLICY "mirado_storage_delete_tenant" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('mirado-fotos', 'mirado-documentos', 'mirado-studio')
    AND (storage.foldername(name))[1] = (SELECT public.current_user_tenant_id())
    AND (SELECT public.is_current_user_admin())
    AND (SELECT public.second_step_ok())
  );

-- -----------------------------------------------------------------------------
-- 5. Remoção de índices duplicados e cobertura de Foreign Keys
-- -----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_inventory_tenant_id;
DROP INDEX IF EXISTS public.idx_password_reset_email;
DROP INDEX IF EXISTS public.idx_profiles_email;

CREATE INDEX IF NOT EXISTS idx_billing_invoices_subscription_id ON public.billing_invoices(subscription_id);
CREATE INDEX IF NOT EXISTS idx_invitations_invited_by ON public.invitations(invited_by);
CREATE INDEX IF NOT EXISTS idx_orders_client_id ON public.orders(client_id);
CREATE INDEX IF NOT EXISTS idx_orders_origin_quote_id ON public.orders(origin_quote_id);
CREATE INDEX IF NOT EXISTS idx_payment_charges_order_id ON public.payment_charges(order_id);
CREATE INDEX IF NOT EXISTS idx_quotes_client_id ON public.quotes(client_id);
CREATE INDEX IF NOT EXISTS idx_quotes_studio_creation_id ON public.quotes(studio_creation_id);
CREATE INDEX IF NOT EXISTS idx_quotes_studio_request_id ON public.quotes(studio_request_id);
CREATE INDEX IF NOT EXISTS idx_studio_clients_erp_client_id ON public.studio_clients(erp_client_id);
CREATE INDEX IF NOT EXISTS idx_studio_creations_erp_client_id ON public.studio_creations(erp_client_id);
CREATE INDEX IF NOT EXISTS idx_studio_creations_order_id ON public.studio_creations(order_id);
CREATE INDEX IF NOT EXISTS idx_studio_creations_quote_id ON public.studio_creations(quote_id);
CREATE INDEX IF NOT EXISTS idx_studio_creations_studio_client_id ON public.studio_creations(studio_client_id);
CREATE INDEX IF NOT EXISTS idx_studio_requests_quote_id ON public.studio_requests(quote_id);
CREATE INDEX IF NOT EXISTS idx_trial_eligibility_tenant_id ON public.trial_eligibility(tenant_id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'workspace_id'
  ) THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_tenants_workspace_id ON public.tenants(workspace_id)';
  END IF;
  IF to_regclass('public.deals') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_deals_created_by ON public.deals(created_by)';
  END IF;
  IF to_regclass('public.leads') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_leads_created_by ON public.leads(created_by)';
  END IF;
  IF to_regclass('public.workspace_invites') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_workspace_invites_invited_by ON public.workspace_invites(invited_by)';
  END IF;
END $$;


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
