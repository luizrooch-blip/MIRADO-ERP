import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  getSupabaseDb,
  mapInventoryRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'inventory', 'edit', ['ADMIN', 'PRODUÇÃO', 'ESTOQUISTA']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const updateData = { ...(await request.json().catch(() => ({}))) };
  const supabase = getSupabaseDb();

  if (supabase) {
    const patch: Record<string, any> = {};
    if (updateData.code !== undefined) patch.code = updateData.code;
    if (updateData.name !== undefined) patch.name = updateData.name;
    if (updateData.category !== undefined) patch.category = updateData.category;
    if (updateData.description !== undefined) patch.description = updateData.description;
    if (updateData.supplier !== undefined) patch.supplier = updateData.supplier;
    if (updateData.unit !== undefined) patch.unit = updateData.unit;
    if (updateData.purchaseUnit !== undefined) patch.purchase_unit = updateData.purchaseUnit;
    if (updateData.stockUnit !== undefined) patch.stock_unit = updateData.stockUnit;
    if (updateData.consumptionUnit !== undefined) patch.consumption_unit = updateData.consumptionUnit;
    if (updateData.packageQty !== undefined) patch.package_qty = Number(updateData.packageQty) || 1;
    if (updateData.packageWeightG !== undefined) patch.package_weight_g = Number(updateData.packageWeightG) || 0;
    if (updateData.conversionFactor !== undefined) patch.conversion_factor = Number(updateData.conversionFactor) || 1;
    if (updateData.weightG !== undefined) patch.weight_g = Number(updateData.weightG) || 0;
    if (updateData.quantity !== undefined) patch.quantity = Math.max(0, Number(updateData.quantity) || 0);
    if (updateData.reserved !== undefined) patch.reserved = Math.max(0, Number(updateData.reserved) || 0);
    if (updateData.minQuantity !== undefined) patch.min_quantity = Math.max(0, Number(updateData.minQuantity) || 0);
    if (updateData.reorderPoint !== undefined) patch.reorder_point = Math.max(0, Number(updateData.reorderPoint) || 0);
    if (updateData.unitValue !== undefined) patch.unit_value = Math.max(0, Number(updateData.unitValue) || 0);
    if (updateData.averageCost !== undefined) patch.average_cost = Math.max(0, Number(updateData.averageCost) || 0);
    if (updateData.quantityOrigin !== undefined) patch.quantity_origin = updateData.quantityOrigin;
    if (updateData.conversionFactorOrigin !== undefined) patch.conversion_factor_origin = updateData.conversionFactorOrigin;
    if (updateData.purchasePrice !== undefined) patch.purchase_price = Math.max(0, Number(updateData.purchasePrice) || 0);
    if (updateData.freightCost !== undefined) patch.freight_cost = Math.max(0, Number(updateData.freightCost) || 0);
    if (updateData.discountCost !== undefined) patch.discount_cost = Math.max(0, Number(updateData.discountCost) || 0);
    if (updateData.taxCost !== undefined) patch.tax_cost = Math.max(0, Number(updateData.taxCost) || 0);
    if (updateData.additionalExpenses !== undefined) patch.additional_expenses = Math.max(0, Number(updateData.additionalExpenses) || 0);
    if (updateData.totalAcquisitionCost !== undefined) patch.total_acquisition_cost = Math.max(0, Number(updateData.totalAcquisitionCost) || 0);
    if (updateData.calcMethod !== undefined) patch.calc_method = updateData.calcMethod;
    if (updateData.materialType !== undefined) patch.material_type = updateData.materialType;
    if (updateData.dimensions !== undefined) patch.dimensions = updateData.dimensions;
    if (updateData.imageUrl !== undefined) patch.image_url = updateData.imageUrl;
    if (updateData.purchaseUrl !== undefined) patch.purchase_url = updateData.purchaseUrl;
    if (updateData.notes !== undefined) patch.notes = updateData.notes;
    if (Array.isArray(updateData.movements)) patch.movements = updateData.movements;
    if (updateData.status !== undefined) patch.status = updateData.status;

    const { data, error } = await supabase
      .from('inventory_items')
      .update(patch)
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('*')
      .maybeSingle();

    if (error) return supabaseErrorResponse('inventory:PUT', error);
    if (!data) {
      return Response.json({ error: 'Não encontrado', message: 'Insumo não encontrado nesta organização.' }, { status: 404 });
    }

    await recordAuditLogAsync(db, user.email, 'Insumo atualizado', `Ajustado insumo ${data.name}`, tenantId);
    return Response.json(mapInventoryRow(data));
  }

  const idx = db.inventory.findIndex((i) => i.id === params.id && matchesTenant(i, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Insumo não encontrado nesta organização.' }, { status: 404 });

  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  if (updateData.quantity !== undefined) updateData.quantity = Math.max(0, Number(updateData.quantity) || 0);
  if (updateData.unitValue !== undefined) updateData.unitValue = Math.max(0, Number(updateData.unitValue) || 0);
  if (updateData.minQuantity !== undefined) updateData.minQuantity = Math.max(0, Number(updateData.minQuantity) || 0);
  db.inventory[idx] = { ...db.inventory[idx], ...updateData, updatedAt: new Date().toISOString() };
  saveDb(db);
  writeAuditLog(db, user.email, 'Insumo atualizado', `Ajustado insumo ${db.inventory[idx].name}`, tenantId);
  return Response.json(db.inventory[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'inventory', 'delete', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('inventory_items')
      .update({
        is_deleted: true,
        status: 'inactive',
        deleted_at: new Date().toISOString(),
      })
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('id, name')
      .maybeSingle();

    if (error) return supabaseErrorResponse('inventory:DELETE', error);
    if (!data) {
      return Response.json({ error: 'Não encontrado', message: 'Insumo não encontrado nesta organização.' }, { status: 404 });
    }

    await recordAuditLogAsync(db, user.email, 'Insumo deletado', `Arquivado insumo ${data.name}`, tenantId);
    return Response.json({ success: true });
  }

  const idx = db.inventory.findIndex((i) => i.id === params.id && matchesTenant(i, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Insumo não encontrado nesta organização.' }, { status: 404 });

  const name = db.inventory[idx].name;
  db.inventory[idx].isDeleted = true;
  db.inventory[idx].status = 'inactive';
  db.inventory[idx].deletedAt = new Date().toISOString();
  saveDb(db);
  writeAuditLog(db, user.email, 'Insumo deletado', `Arquivado insumo ${name}`, tenantId);
  return Response.json({ success: true });
}
