import React from 'react';
import { StudioPageClient } from '../../components/studio/StudioPageClient';

export const dynamic = 'force-dynamic';

export default async function StudioVirtualPage({
  searchParams,
}: {
  searchParams?: Promise<{ tenant?: string; atelier?: string; share?: string }>;
}) {
  const resolved = (await searchParams) || {};
  const tenantId = resolved.tenant || resolved.atelier || 'tenant_atelie_sagrado';
  const shareSlug = resolved.share || '';

  return <StudioPageClient initialTenantId={tenantId} initialShareSlug={shareSlug} />;
}
