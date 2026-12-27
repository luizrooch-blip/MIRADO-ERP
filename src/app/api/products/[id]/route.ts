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
  mapProductRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'products', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const updateData = { ...(await request.json().catch(() => ({}))) };
  const supabase = getSupabaseDb();

  if (supabase) {
    const patch: Record<string, any> = {};
    if (updateData.sku !== undefined) patch.sku = updateData.sku;
    if (updateData.name !== undefined) patch.name = updateData.name;
    if (updateData.category !== undefined) patch.category = updateData.category;
    if (updateData.description !== undefined) patch.description = updateData.description;
    if (updateData.image !== undefined) patch.image = updateData.image;
    if (updateData.productionTimeMin !== undefined) patch.production_time_min = Math.max(0, Number(updateData.productionTimeMin) || 0);
    if (updateData.finalWeightG !== undefined) patch.final_weight_g = Math.max(0, Number(updateData.finalWeightG) || 0);
    if (updateData.sellingPrice !== undefined) patch.selling_price = Math.max(0, Number(updateData.sellingPrice) || 0);
    if (Array.isArray(updateData.composition)) patch.composition = updateData.composition;
    if (updateData.status !== undefined) patch.status = updateData.status;

    const { data, error } = await supabase
      .from('products')
      .update(patch)
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('*')
      .maybeSingle();

    if (error) return supabaseErrorResponse('products:PUT', error);
    if (!data) {
      return Response.json({ error: 'Não encontrado', message: 'Produto não encontrado nesta organização.' }, { status: 404 });
    }

    await recordAuditLogAsync(db, user.email, 'Produto atualizado', `Ajustado produto ${data.name}`, tenantId);
    return Response.json(mapProductRow(data));
  }

  const idx = db.products.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Produto não encontrado nesta organização.' }, { status: 404 });

  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  db.products[idx] = { ...db.products[idx], ...updateData };
  saveDb(db);
  writeAuditLog(db, user.email, 'Produto atualizado', `Ajustado produto ${db.products[idx].name}`, tenantId);
  return Response.json(db.products[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'products', 'delete', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('products')
      .update({ is_deleted: true, status: 'inactive' })
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('id, name')
      .maybeSingle();

    if (error) return supabaseErrorResponse('products:DELETE', error);
    if (!data) {
      return Response.json({ error: 'Não encontrado', message: 'Produto não encontrado nesta organização.' }, { status: 404 });
    }

    await recordAuditLogAsync(db, user.email, 'Produto deletado', `Arquivado produto ${data.name}`, tenantId);
    return Response.json({ success: true });
  }

  const idx = db.products.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Produto não encontrado nesta organização.' }, { status: 404 });

  const name = db.products[idx].name;
  db.products.splice(idx, 1);
  saveDb(db);
  writeAuditLog(db, user.email, 'Produto deletado', `Removido produto ${name}`, tenantId);
  return Response.json({ success: true });
}
