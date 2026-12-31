import {
  computeTenantInventoryAvailability,
  getDb,
  getTenantSettings,
  getTenantStudioConfig,
  matchesTenant,
} from '../../../../lib/server/erp-backend';
import {
  computeInventoryAvailabilityAsync,
  getSupabaseDb,
  getTenantSettingsAsync,
  getTenantStudioConfigAsync,
  mapInventoryRow,
  resolvePublicTenantIdAsync,
} from '../../../../lib/server/erp-supabase';
import { buildStudioCatalogMaterial } from '../../../../lib/studio/catalogHelpers';
import type { StudioAtelierPublicInfo, StudioCatalogMaterial } from '../../../../types/studio';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const requestedTenant = searchParams.get('tenantId') || searchParams.get('atelier') || 'tenant_atelie_sagrado';

  const db = getDb();
  const supabase = getSupabaseDb();
  let tenantId = requestedTenant;
  let matchedTenant: any = null;
  let studioConfig: any;
  let settings: any;
  let availableMap: Map<string, number>;
  let activeInventory: any[];

  if (supabase) {
    const resolvedId = await resolvePublicTenantIdAsync(requestedTenant);
    tenantId = resolvedId || requestedTenant;
    const [tenantRes, cfg, sett, availRes] = await Promise.all([
      supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle(),
      getTenantStudioConfigAsync(db, tenantId),
      getTenantSettingsAsync(db, tenantId),
      computeInventoryAvailabilityAsync(supabase, tenantId),
    ]);
    matchedTenant = tenantRes.data;
    studioConfig = cfg;
    settings = sett;
    availableMap = availRes.availableMap;
    activeInventory = availRes.inventoryRows
      .filter((row: any) => row.status !== 'inactive')
      .map(mapInventoryRow);
  } else {
    matchedTenant =
      db.tenants.find((t) => t.id === requestedTenant || t.slug === requestedTenant) ||
      db.tenants[0];
    tenantId = matchedTenant?.id || 'tenant_atelie_sagrado';
    studioConfig = getTenantStudioConfig(db, tenantId);
    settings = getTenantSettings(db, tenantId);
    availableMap = computeTenantInventoryAvailability(db, tenantId);
    activeInventory = db.inventory.filter(
      (item) => matchesTenant(item, tenantId) && item.status !== 'inactive'
    );
  }

  const publicRules = {
    ...studioConfig.rules,
    showPrices: false,
  };

  const materials: StudioCatalogMaterial[] = [];
  activeInventory.forEach((item) => {
    const cfg = studioConfig.materials[item.id];
    if (cfg && cfg.enabled === false) return;
    const available = availableMap.get(item.id) ?? 0;
    const mat = buildStudioCatalogMaterial(item, cfg, available, publicRules, settings);
    mat.estimatedUnitPrice = undefined;
    mat.priceAddon = undefined;
    materials.push(mat);
  });

  materials.sort((a, b) => {
    const orderA = studioConfig.materials[a.id]?.sortOrder ?? 9999;
    const orderB = studioConfig.materials[b.id]?.sortOrder ?? 9999;
    if (orderA !== orderB) return orderA - orderB;
    return a.displayName.localeCompare(b.displayName, 'pt-BR');
  });

  const enabledTemplates = studioConfig.templates
    .filter((t: any) => t.enabled !== false)
    .sort((a: any, b: any) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));

  const atelier: StudioAtelierPublicInfo = {
    tenantId,
    companyName:
      matchedTenant?.nome_fantasia ||
      matchedTenant?.nomeFantasia ||
      matchedTenant?.name ||
      settings.companyName ||
      'MIRADO',
    logo: settings.logo || '📿',
    slogan: settings.slogan || 'Personalização Artesanal 2D',
    primaryColor: settings.primaryColor || matchedTenant?.primary_color || matchedTenant?.primaryColor || '#2D5BE3',
    phone: settings.phone || matchedTenant?.phone || '',
    whatsapp: settings.whatsapp || settings.phone || matchedTenant?.phone || '',
    email: settings.email || matchedTenant?.email || '',
    address: settings.address || matchedTenant?.address || '',
  };

  const publicMaterialConfigs: Record<string, any> = {};
  Object.entries(studioConfig.materials || {}).forEach(([id, cfg]: [string, any]) => {
    if (!cfg || typeof cfg !== 'object') return;
    const { priceAddon: _ignoredAddon, ...safeCfg } = cfg;
    publicMaterialConfigs[id] = safeCfg;
  });

  return Response.json(
    {
      atelier,
      rules: publicRules,
      templates: enabledTemplates,
      materials,
      materialConfigs: publicMaterialConfigs,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        Pragma: 'no-cache',
      },
    }
  );
}
