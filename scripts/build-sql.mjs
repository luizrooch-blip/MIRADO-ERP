import fs from 'node:fs';

const p1 = fs.readFileSync('supabase/migrations/001_initial_schema.sql', 'utf8');
const p2 = fs.readFileSync('supabase/migrations/002_rls_policies.sql', 'utf8');
const p3 = fs.readFileSync('supabase/migrations/003_mirado_upgrades.sql', 'utf8');
const p4 = fs.readFileSync('supabase/migrations/004_patch_profiles.sql', 'utf8');
const p5 = fs.readFileSync('supabase/migrations/005_studio_upgrades.sql', 'utf8');
const p6 = fs.readFileSync('supabase/migrations/006_mirada_master_evolution.sql', 'utf8');
const p7 = fs.readFileSync('supabase/migrations/007_security_hardening.sql', 'utf8');
const p8 = fs.readFileSync('supabase/migrations/008_trial_20_days.sql', 'utf8');
const p9 = fs.readFileSync('supabase/migrations/009_fix_auth_billing_constraints.sql', 'utf8');
const p10 = fs.readFileSync('supabase/migrations/010_security_rls_and_billing_owner.sql', 'utf8');
const p11 = fs.readFileSync('supabase/migrations/011_erp_core_tables_and_rls.sql', 'utf8');
const p12 = fs.readFileSync('supabase/migrations/012_studio_request_workflow_statuses.sql', 'utf8');
const p13 = fs.readFileSync('supabase/migrations/013_supabase_security_rls_and_storage_alignment.sql', 'utf8');
const p14 = fs.readFileSync('supabase/migrations/014_erp_schema_alignment.sql', 'utf8');
const p15 = fs.readFileSync('supabase/migrations/015_intelligence_purchases_support.sql', 'utf8');

const guardProfiles = `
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
`;

const extraGuards = `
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
`;

const p1Final = p1
  .replace('CREATE INDEX IF NOT EXISTS idx_profiles_tenant_id', () => guardProfiles + '\nCREATE INDEX IF NOT EXISTS idx_profiles_tenant_id')
  .replace('CREATE INDEX IF NOT EXISTS idx_ateliers_tenant_id', () => extraGuards + '\nCREATE INDEX IF NOT EXISTS idx_ateliers_tenant_id');

const p2Final = p2.replace(
  /CREATE POLICY "([^"]+)" ON ([a-zA-Z0-9_.]+)/g,
  'DROP POLICY IF EXISTS "$1" ON $2;\nCREATE POLICY "$1" ON $2'
);

// Align FK column types in 005/006 with 001 TEXT primary keys on fresh installs
const p5Fixed = p5
  .replace(/UUID REFERENCES public\.clients\(id\)/g, 'TEXT REFERENCES public.clients(id)')
  .replace(/UUID REFERENCES public\.quotes\(id\)/g, 'TEXT REFERENCES public.quotes(id)')
  .replace(/UUID REFERENCES public\.orders\(id\)/g, 'TEXT REFERENCES public.orders(id)');
const p6Fixed = p6
  .replace(/UUID REFERENCES public\.quotes\(id\)/g, 'TEXT REFERENCES public.quotes(id)');

const header = `-- =============================================================================
-- MIRADO — ERP & Ateliê Católico (Setup Consolidado Idempotente)
-- Inclui: 001 a 015 (schema inicial, RLS, upgrades, profiles, Studio 2D, RBAC, hardening, Trial 20 dias/Stripe, blindagem Owner/Profiles, tabelas completas do ERP, workflow da Central do Ateliê, alinhamento Supabase Advisors/Storage, schema ERP P0 e Gestão Inteligente/Compras/Suporte Online)
-- Seguro para rodar mesmo se alguma tabela já existir parcialmente no banco.
-- =============================================================================\n\n`;

fs.writeFileSync('supabase/MIRADO_SETUP_COMPLETO.sql', header + [p1Final, p2Final, p3, p4, p5Fixed, p6Fixed, p7, p8, p9, p10, p11, p12, p13, p14, p15].join('\n\n'), 'utf8');
console.log('OK - supabase/MIRADO_SETUP_COMPLETO.sql rebuilt cleanly (001..015, UTF-8, idempotent)');
