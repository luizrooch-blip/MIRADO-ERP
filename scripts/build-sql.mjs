import fs from 'node:fs';

const p1 = fs.readFileSync('supabase/migrations/001_initial_schema.sql', 'utf8');
const p2 = fs.readFileSync('supabase/migrations/002_rls_policies.sql', 'utf8');
const p3 = fs.readFileSync('supabase/migrations/003_mirado_upgrades.sql', 'utf8');
const p4 = fs.readFileSync('supabase/migrations/004_patch_profiles.sql', 'utf8');
const p5 = fs.readFileSync('supabase/migrations/005_studio_upgrades.sql', 'utf8');
const p6 = fs.readFileSync('supabase/migrations/006_mirada_master_evolution.sql', 'utf8');
const p7 = fs.readFileSync('supabase/migrations/007_security_hardening.sql', 'utf8');
const p8 = fs.readFileSync('supabase/migrations/008_trial_20_days.sql', 'utf8');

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

const header = `-- =============================================================================
-- MIRADO — ERP & Ateliê Católico (Setup Consolidado Idempotente)
-- Inclui: 001 a 008 (schema inicial, RLS, upgrades, profiles, Studio 2D, RBAC, hardening e Trial 20 dias/Stripe)
-- Seguro para rodar mesmo se alguma tabela já existir parcialmente no banco.
-- =============================================================================\n\n`;

fs.writeFileSync('supabase/MIRADO_SETUP_COMPLETO.sql', header + [p1Final, p2Final, p3, p4, p5, p6, p7, p8].join('\n\n'), 'utf8');
console.log('OK - supabase/MIRADO_SETUP_COMPLETO.sql rebuilt cleanly (001..008, UTF-8, idempotent)');
