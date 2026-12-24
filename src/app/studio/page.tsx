import React from 'react';
import dynamicImport from 'next/dynamic';

export const dynamic = 'force-dynamic';

const StudioVirtualApp = dynamicImport(
  () => import('../../components/studio/StudioVirtualApp').then((m) => m.StudioVirtualApp),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--fg)]">
        <p className="text-sm font-medium">Carregando Estúdio 3D...</p>
      </div>
    ),
  }
);

export default function StudioVirtualPage({
  searchParams,
}: {
  searchParams?: { tenant?: string; atelier?: string; share?: string };
}) {
  const tenantId = searchParams?.tenant || searchParams?.atelier || 'tenant_atelie_sagrado';
  const shareSlug = searchParams?.share || '';

  return <StudioVirtualApp initialTenantId={tenantId} initialShareSlug={shareSlug} />;
}
