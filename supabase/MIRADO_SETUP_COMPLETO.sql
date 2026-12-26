-- =============================================================================
-- MIRADO — ERP & Ateliê Católico (Setup Consolidado Idempotente)
-- Inclui: 001 a 008 (schema inicial, RLS, upgrades, profiles, Studio 2D, RBAC, hardening e Trial 20 dias/Stripe)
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

  INSERT INTO public.tenants (id, name, slug, email, status, owner_id)
  VALUES (
    v_tenant_id,
    v_company,
    lower(regexp_replace(v_company, '[^a-zA-Z0-9]+', '-', 'g')),
    v_email,
    CASE WHEN v_trial_already_used THEN 'suspended' ELSE 'trial' END,
    NEW.id
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, tenant_id, email, name, role, role_label)
  VALUES (NEW.id, v_tenant_id, v_email, v_name, 'ADMIN', 'Administrador')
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
