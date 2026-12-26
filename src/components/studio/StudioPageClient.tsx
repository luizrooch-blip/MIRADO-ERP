'use client';

import React from 'react';
import dynamic from 'next/dynamic';

const StudioVirtualApp = dynamic(
  () => import('./StudioVirtualApp').then((m) => m.StudioVirtualApp),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--fg)]">
        <p className="text-sm font-medium">Carregando Studio 2D...</p>
      </div>
    ),
  }
);

export function StudioPageClient({
  initialTenantId,
  initialShareSlug,
}: {
  initialTenantId: string;
  initialShareSlug: string;
}) {
  return <StudioVirtualApp initialTenantId={initialTenantId} initialShareSlug={initialShareSlug} />;
}
