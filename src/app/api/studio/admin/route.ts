import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  computeTenantInventoryAvailability,
  getTenantSettings,
  getTenantStudioConfig,
  matchesTenant,
  saveDb,
  updateTenantStudioConfig,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  computeInventoryAvailabilityAsync,
  getSupabaseDb,
  getTenantSettingsAsync,
  getTenantStudioConfigAsync,
  mapInventoryRow,
  mapQuoteRow,
  mapStudioCreationRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
  updateTenantStudioConfigAsync,
} from '../../../../lib/server/erp-supabase';
import { buildStudioCatalogMaterial } from '../../../../lib/studio/catalogHelpers';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'studio', 'view', ['ADMIN', 'VENDEDOR', 'ESTOQUISTA', 'PRODUÇÃO']);
  if (roleError) return roleError;

  const supabase = getSupabaseDb();
  let studioConfig: any;
  let settings: any;
  let availableMap: Map<string, number>;
  let invList: any[];
  let creations: any[];
  let quotes: any[];

  if (supabase) {
    const [cfg, sett, availRes, creationsRes, quotesRes] = await Promise.all([
      getTenantStudioConfigAsync(db, tenantId),
      getTenantSettingsAsync(db, tenantId),
      computeInventoryAvailabilityAsync(supabase, tenantId),
      supabase.from('studio_creations').select('*').eq('tenant_id', tenantId).order('updated_at', { ascending: false }),
      supabase.from('quotes').select('*').eq('tenant_id', tenantId).eq('source', 'studio_virtual').eq('is_deleted', false).order('created_at', { ascending: false }),
    ]);
    studioConfig = cfg;
    settings = sett;
    availableMap = availRes.availableMap;
    invList = availRes.inventoryRows.map(mapInventoryRow);
    creations = (creationsRes.data || []).map(mapStudioCreationRow);
    quotes = (quotesRes.data || []).map(mapQuoteRow);
  } else {
    studioConfig = getTenantStudioConfig(db, tenantId);
    settings = getTenantSettings(db, tenantId);
    availableMap = computeTenantInventoryAvailability(db, tenantId);
    invList = db.inventory.filter((i) => matchesTenant(i, tenantId));
    creations = db.studioCreations
      .filter((c) => c.tenantId === tenantId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    quotes = db.quotes
      .filter((q) => matchesTenant(q, tenantId) && q.source === 'studio_virtual')
      .sort((a, b) => new Date(b.createdAt || b.date).getTime() - new Date(a.createdAt || a.date).getTime());
  }

  const inventory = invList.map((item) => {
    const available = availableMap.get(item.id) ?? 0;
    const cfg = studioConfig.materials[item.id];
    const preview = buildStudioCatalogMaterial(item, cfg, available, studioConfig.rules, settings);
    return {
      ...item,
      available,
      studioConfig: cfg
        ? {
            ...cfg,
            inventoryId: item.id,
            enabled: cfg.enabled !== false,
            role: preview.role,
            allowedRoles: preview.allowedRoles,
            displayName: cfg.displayName?.trim() || preview.displayName,
            colorName: cfg.colorName?.trim() || preview.colorName,
            hexColor: cfg.hexColor?.trim() || preview.hexColor,
            finish: preview.finish,
            beadSizeMm: preview.beadSizeMm,
            shape: preview.shape,
            useSolidColor:
              cfg.useSolidColor === true
                ? true
                : cfg.useSolidColor === false
                ? false
                : !item.imageUrl,
            updatedAt: cfg.updatedAt || item.createdAt || new Date().toISOString(),
          }
        : {
            inventoryId: item.id,
            enabled: item.status !== 'inactive',
            role: preview.role,
            allowedRoles: preview.allowedRoles,
            displayName: preview.displayName,
            colorName: preview.colorName,
            hexColor: preview.hexColor,
            finish: preview.finish,
            beadSizeMm: preview.beadSizeMm,
            shape: preview.shape,
            useSolidColor: !item.imageUrl,
            updatedAt: item.createdAt || new Date().toISOString(),
          },
    };
  });

  return Response.json(
    { config: studioConfig, inventory, creations, quotes },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

export async function PATCH(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'studio', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const supabase = getSupabaseDb();

  if (body.materialUpdate && body.materialUpdate.inventoryId) {
    try {
      const current = supabase
        ? await getTenantStudioConfigAsync(db, tenantId)
        : getTenantStudioConfig(db, tenantId);
      const invId = String(body.materialUpdate.inventoryId);
      const existingMat = current.materials[invId] || { inventoryId: invId };
      const mergedMat = {
        ...existingMat,
        ...body.materialUpdate,
        inventoryId: invId,
        ...(typeof body.materialUpdate.useSolidColor === 'boolean'
          ? { useSolidColor: body.materialUpdate.useSolidColor }
          : {}),
        ...(Array.isArray(body.materialUpdate.allowedRoles)
          ? { allowedRoles: Array.from(new Set(body.materialUpdate.allowedRoles)) }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      const updatedMaterials = {
        ...current.materials,
        [invId]: mergedMat,
      };
      const updated = supabase
        ? await updateTenantStudioConfigAsync(db, tenantId, { materials: updatedMaterials })
        : updateTenantStudioConfig(db, tenantId, { materials: updatedMaterials });
      if (!supabase) saveDb(db);
      await recordAuditLogAsync(db, user.email, 'Material Studio configurado', `Material ${invId} atualizado no Studio Virtual.`, tenantId);
      return Response.json(
        { config: updated },
        { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
      );
    } catch (err: any) {
      return supabaseErrorResponse('studio:admin:PATCH', err);
    }
  }

  const patch: any = {};
  if (body.materials) patch.materials = body.materials;
  if (Array.isArray(body.templates)) patch.templates = body.templates;
  if (body.rules) patch.rules = body.rules;

  try {
    const updated = supabase
      ? await updateTenantStudioConfigAsync(db, tenantId, patch)
      : updateTenantStudioConfig(db, tenantId, patch);
    if (!supabase) {
      saveDb(db);
      writeAuditLog(db, user.email, 'Configuração Studio Virtual', 'Parâmetros do Studio Virtual atualizados.', tenantId);
    } else {
      await recordAuditLogAsync(db, user.email, 'Configuração Studio Virtual', 'Parâmetros do Studio Virtual atualizados.', tenantId);
    }
    return Response.json({ config: updated });
  } catch (err: any) {
    return supabaseErrorResponse('studio:admin:PATCH', err);
  }
}
