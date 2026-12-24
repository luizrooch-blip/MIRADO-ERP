import {
  computeTenantInventoryAvailability,
  getDb,
  getTenantSettings,
  getTenantStudioConfig,
  matchesTenant,
  resolvePublicTenantId,
} from '../../../../lib/server/erp-backend';
import { calculateCreationBom, DEFAULT_ROSARY_TEMPLATES } from '../../../../lib/studio/catalogHelpers';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const db = getDb();
  const body = await request.json().catch(() => ({}));
  const tenantId = resolvePublicTenantId(db, body.tenantId || body.atelier);
  const studioConfig = getTenantStudioConfig(db, tenantId);
  const settings = getTenantSettings(db, tenantId);

  const templateId = String(body.templateId || DEFAULT_ROSARY_TEMPLATES[0].id);
  const slots = body.slots && typeof body.slots === 'object' ? body.slots : {};

  const template =
    studioConfig.templates.find((t) => t.id === templateId && t.enabled !== false) ||
    studioConfig.templates.find((t) => t.enabled !== false) ||
    DEFAULT_ROSARY_TEMPLATES[0];

  const availableMap = computeTenantInventoryAvailability(db, tenantId);
  const inventoryMap = new Map<string, any>();
  db.inventory.filter((i) => matchesTenant(i, tenantId)).forEach((i) => inventoryMap.set(i.id, i));

  const bomCalc = calculateCreationBom(
    template,
    slots,
    inventoryMap,
    availableMap,
    studioConfig.materials,
    studioConfig.rules,
    settings
  );

  return Response.json({
    bom: bomCalc.bom,
    estimatedPrice: studioConfig.rules.showPrices ? bomCalc.estimatedPrice : undefined,
    estimatedWeightG: bomCalc.estimatedWeightG,
    allStockSufficient: bomCalc.allStockSufficient,
    missingMaterials: bomCalc.missingMaterials,
    compositionDescription: bomCalc.compositionDescription,
  });
}
