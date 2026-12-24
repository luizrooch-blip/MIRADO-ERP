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
