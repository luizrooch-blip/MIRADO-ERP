import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  getTenantStudioConfig,
  matchesTenant,
  saveDb,
  updateTenantSettings,
} from '../../../../../lib/server/erp-backend';
import {
  getSupabaseDb,
  getTenantStudioConfigAsync,
  isUuid,
  mapClientRow,
  mapQuoteRow,
  mapStudioCreationRow,
  resolveSupabaseUuid,
  supabaseErrorResponse,
  toClientRow,
  updateTenantSettingsAsync,
} from '../../../../../lib/server/erp-supabase';

function belongsToTenantRaw(item: any, tenantId: string): boolean {
  const owner = item?.tenantId || item?.organizationId || 'tenant_atelie_sagrado';
  return owner === tenantId;
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'studio', 'edit', ['ADMIN']);
  if (permError) return permError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const supabase = getSupabaseDb();

  if (supabase) {
    try {
      if (Array.isArray(body.inventory) && body.inventory.length > 0) {
        const rows = body.inventory.map((i: any) => {
          const rawId = String(i.id || '').trim();
          const uuidId = resolveSupabaseUuid(tenantId, rawId || `inv_${Date.now()}`);
          return {
            id: uuidId,
            erp_id: rawId || uuidId,
            tenant_id: tenantId,
            code: i.code || '',
            name: i.name || 'Insumo',
            category: i.category || 'Outros',
            description: i.description || '',
            supplier: i.supplier || '',
            unit: i.unit || i.stockUnit || 'unidade',
            purchase_unit: i.purchaseUnit || i.unit || 'unidade',
            stock_unit: i.stockUnit || i.unit || 'unidade',
            consumption_unit: i.consumptionUnit || i.unit || 'unidade',
            package_qty: Number(i.packageQty) || 1,
            package_weight_g: Number(i.packageWeightG) || 0,
            conversion_factor: Number(i.conversionFactor) || 1,
            weight_g: Number(i.weightG) || 0,
            quantity: Math.max(0, Number(i.quantity) || 0),
            reserved: Math.max(0, Number(i.reserved) || 0),
            min_quantity: Math.max(0, Number(i.minQuantity) || 0),
            ...(i.reorderPoint !== undefined ? { reorder_point: Math.max(0, Number(i.reorderPoint) || 0) } : {}),
            unit_value: Math.max(0, Number(i.unitValue) || 0),
            ...(i.averageCost !== undefined ? { average_cost: Math.max(0, Number(i.averageCost) || 0) } : {}),
            calc_method: i.calcMethod || 'fixed',
            material_type: i.materialType || '',
            dimensions: i.dimensions || '',
            image_url: i.imageUrl || '',
            purchase_url: i.purchaseUrl || '',
            notes: i.notes || '',
            movements: Array.isArray(i.movements) ? i.movements : [],
            status: i.status || 'active',
            is_deleted: Boolean(i.isDeleted),
          };
        });
        const { error } = await supabase.from('inventory_items').upsert(rows, { onConflict: 'id' });
        if (error) return supabaseErrorResponse('studio:sync:inventory', error);
      }

      if (Array.isArray(body.products) && body.products.length > 0) {
        const rows = body.products.map((p: any) => {
          const rawId = String(p.id || '').trim();
          const uuidId = resolveSupabaseUuid(tenantId, rawId || `prod_${Date.now()}`);
          return {
            id: uuidId,
            erp_id: rawId || uuidId,
            tenant_id: tenantId,
            sku: p.sku || '',
            name: p.name || 'Produto',
            category: p.category || 'Outros',
            description: p.description || '',
            image: typeof p.image === 'string' ? p.image : '',
            production_time_min: Math.max(0, Number(p.productionTimeMin) || 0),
            final_weight_g: Math.max(0, Number(p.finalWeightG) || 0),
            selling_price: Math.max(0, Number(p.sellingPrice) || 0),
            composition: Array.isArray(p.composition) ? p.composition : [],
            status: p.status || 'active',
            is_deleted: Boolean(p.isDeleted),
          };
        });
        const { error } = await supabase.from('products').upsert(rows, { onConflict: 'id' });
        if (error) return supabaseErrorResponse('studio:sync:products', error);
      }

      if (Array.isArray(body.quotes) && body.quotes.length > 0) {
        const rows = body.quotes.map((q: any) => {
          const rawId = String(q.id || '').trim();
          const uuidId = resolveSupabaseUuid(tenantId, rawId || `qt_${Date.now()}`);
          return {
            id: uuidId,
            erp_id: rawId || uuidId,
            tenant_id: tenantId,
            quote_number: q.quoteNumber || null,
            client_id: isUuid(q.clientId) ? q.clientId : null,
            client_name: q.clientName || 'Cliente',
            items: Array.isArray(q.items) ? q.items : [],
            subtotal: Number(q.subtotal) || 0,
            discount: Number(q.discount) || 0,
            shipping: Number(q.shipping) || 0,
            total: Number(q.total) || 0,
            status: q.status || 'pending',
            date: q.date || null,
            valid_until: q.validUntil || null,
            notes: q.notes || null,
            source: q.source || null,
            studio_creation_id: q.studioCreationId || null,
            studio_share_slug: q.studioShareSlug || null,
            studio_request_id: q.studioRequestId || null,
            studio_request_code: q.studioRequestCode || null,
            cost_snapshot: q.costSnapshot || null,
            converted_order_id: q.convertedOrderId || null,
            converted_order_number: q.convertedOrderNumber || null,
            ...(q.productionDays !== undefined ? { production_days: Number(q.productionDays) || null } : {}),
            ...(q.snapshot !== undefined ? { snapshot: q.snapshot } : {}),
            is_deleted: Boolean(q.isDeleted),
          };
        });
        const { error } = await supabase.from('quotes').upsert(rows, { onConflict: 'id' });
        if (error) return supabaseErrorResponse('studio:sync:quotes', error);
      }

      if (Array.isArray(body.clients) && body.clients.length > 0) {
        const rows = body.clients.map((c: any) => {
          const rawId = String(c.id || '').trim();
          const uuidId = resolveSupabaseUuid(tenantId, rawId || `cli_${Date.now()}`);
          return {
            ...toClientRow(c, tenantId, uuidId),
            erp_id: rawId || uuidId,
          };
        });
        const { error } = await supabase.from('clients').upsert(rows, { onConflict: 'id' });
        if (error) return supabaseErrorResponse('studio:sync:clients', error);
      }

      if (body.settings && typeof body.settings === 'object') {
        const safeSettings = { ...body.settings };
        delete safeSettings.billingConfig;
        await updateTenantSettingsAsync(db, tenantId, safeSettings);
      }

      const [quotesRes, clientsRes, creationsRes, studioConfig] = await Promise.all([
        supabase.from('quotes').select('*').eq('tenant_id', tenantId).eq('source', 'studio_virtual').eq('is_deleted', false),
        supabase.from('clients').select('*').eq('tenant_id', tenantId).eq('is_deleted', false),
        supabase.from('studio_creations').select('*').eq('tenant_id', tenantId),
        getTenantStudioConfigAsync(db, tenantId),
      ]);

      return Response.json({
        synced: true,
        source: 'supabase',
        studioQuotes: (quotesRes.data || []).map(mapQuoteRow),
        studioClients: (clientsRes.data || [])
          .filter((c: any) => String(c.id || '').startsWith('cli_st_'))
          .map(mapClientRow),
        studioCreations: (creationsRes.data || []).map(mapStudioCreationRow),
        studioConfig,
      });
    } catch (err: any) {
      return supabaseErrorResponse('studio:sync', err);
    }
  }

  if (Array.isArray(body.inventory)) {
    const incomingIds = new Set(body.inventory.map((i: any) => i.id));
    const otherTenantsInventory = db.inventory.filter((i) => !belongsToTenantRaw(i, tenantId));
    const preservedCurrent = db.inventory.filter(
      (i) => belongsToTenantRaw(i, tenantId) && i.isDeleted === true && !incomingIds.has(i.id)
    );
    const normalizedIncoming = body.inventory.map((i: any) => ({ ...i, tenantId }));
    db.inventory = [...otherTenantsInventory, ...preservedCurrent, ...normalizedIncoming];
  }

  if (Array.isArray(body.products)) {
    const otherTenantsProducts = db.products.filter((p) => !belongsToTenantRaw(p, tenantId));
    const normalizedProducts = body.products.map((p: any) => ({ ...p, tenantId }));
    db.products = [...otherTenantsProducts, ...normalizedProducts];
  }

  if (Array.isArray(body.quotes)) {
    const incomingIds = new Set(body.quotes.map((q: any) => q.id));
    const otherTenantsQuotes = db.quotes.filter((q) => !belongsToTenantRaw(q, tenantId));
    const serverStudioQuotes = db.quotes.filter(
      (q) => belongsToTenantRaw(q, tenantId) && q.source === 'studio_virtual' && !incomingIds.has(q.id)
    );
    const normalizedQuotes = body.quotes.map((q: any) => ({ ...q, tenantId }));
    db.quotes = [...otherTenantsQuotes, ...normalizedQuotes, ...serverStudioQuotes];
  }

  if (Array.isArray(body.clients)) {
    const incomingIds = new Set(body.clients.map((c: any) => c.id));
    const otherTenantsClients = db.clients.filter((c) => !belongsToTenantRaw(c, tenantId));
    const serverStudioClients = db.clients.filter(
      (c) => belongsToTenantRaw(c, tenantId) && !incomingIds.has(c.id)
    );
    const normalizedClients = body.clients.map((c: any) => ({ ...c, tenantId }));
    db.clients = [...otherTenantsClients, ...normalizedClients, ...serverStudioClients];
  }

  if (body.settings && typeof body.settings === 'object') {
    const safeSettings = { ...body.settings };
    delete safeSettings.billingConfig;
    updateTenantSettings(db, tenantId, safeSettings);
  }

  saveDb(db);

  const studioQuotes = db.quotes.filter(
    (q) => matchesTenant(q, tenantId) && q.source === 'studio_virtual'
  );
  const studioClients = db.clients.filter(
    (c) => matchesTenant(c, tenantId) && String(c.id || '').startsWith('cli_st_')
  );
  const studioConfig = getTenantStudioConfig(db, tenantId);
  const studioCreations = db.studioCreations.filter((c) => c.tenantId === tenantId);

  return Response.json({
    synced: true,
    source: 'local',
    studioQuotes,
    studioClients,
    studioCreations,
    studioConfig,
  });
}
