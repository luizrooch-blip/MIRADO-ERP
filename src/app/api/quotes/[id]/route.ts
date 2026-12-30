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
  mapQuoteRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'quotes', 'edit', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const updateData = { ...(await request.json().catch(() => ({}))) };
  const supabase = getSupabaseDb();

  if (supabase) {
    const patch: Record<string, any> = {};
    if (updateData.clientId !== undefined) patch.client_id = updateData.clientId || null;
    if (updateData.clientName !== undefined) patch.client_name = updateData.clientName;
    if (Array.isArray(updateData.items)) patch.items = updateData.items;
    if (updateData.subtotal !== undefined) patch.subtotal = Number(updateData.subtotal) || 0;
    if (updateData.discount !== undefined) patch.discount = Number(updateData.discount) || 0;
    if (updateData.shipping !== undefined) patch.shipping = Number(updateData.shipping) || 0;
    if (updateData.total !== undefined) patch.total = Number(updateData.total) || 0;
    if (updateData.status !== undefined) patch.status = updateData.status;
    if (updateData.date !== undefined) patch.date = updateData.date;
    if (updateData.validUntil !== undefined) patch.valid_until = updateData.validUntil || null;
    if (updateData.notes !== undefined) patch.notes = updateData.notes;
    if (updateData.source !== undefined) patch.source = updateData.source || null;
    if (updateData.studioCreationId !== undefined) patch.studio_creation_id = updateData.studioCreationId || null;
    if (updateData.studioShareSlug !== undefined) patch.studio_share_slug = updateData.studioShareSlug || null;
    if (updateData.studioRequestId !== undefined) patch.studio_request_id = updateData.studioRequestId || null;
    if (updateData.studioRequestCode !== undefined) patch.studio_request_code = updateData.studioRequestCode || null;
    if (updateData.costSnapshot !== undefined) patch.cost_snapshot = updateData.costSnapshot || null;
    if (updateData.convertedOrderId !== undefined) patch.converted_order_id = updateData.convertedOrderId || null;
    if (updateData.convertedOrderNumber !== undefined) patch.converted_order_number = updateData.convertedOrderNumber || null;
    if (updateData.productionDays !== undefined) patch.production_days = Number(updateData.productionDays) || null;
    if (updateData.snapshot !== undefined) patch.snapshot = updateData.snapshot || null;
    if (updateData.isDeleted !== undefined) patch.is_deleted = Boolean(updateData.isDeleted);

    const { data, error } = await supabase
      .from('quotes')
      .update(patch)
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('*')
      .maybeSingle();

    if (error) return supabaseErrorResponse('quotes:PUT', error);
    if (!data) {
      return Response.json({ error: 'Não encontrado', message: 'Orçamento não encontrado nesta organização.' }, { status: 404 });
    }

    await recordAuditLogAsync(db, user.email, 'Orçamento alterado', `Atualizado orçamento para ${data.client_name}`, tenantId);
    return Response.json(mapQuoteRow(data));
  }

  const idx = db.quotes.findIndex((q) => q.id === params.id && matchesTenant(q, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Orçamento não encontrado nesta organização.' }, { status: 404 });

  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  db.quotes[idx] = { ...db.quotes[idx], ...updateData };
  saveDb(db);
  writeAuditLog(db, user.email, 'Orçamento alterado', `Atualizado orçamento para ${db.quotes[idx].clientName}`, tenantId);
  return Response.json(db.quotes[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'quotes', 'delete', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('quotes')
      .update({ is_deleted: true })
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('id')
      .maybeSingle();
    if (error) return supabaseErrorResponse('quotes:DELETE', error);
    if (!data) {
      return Response.json({ error: 'Não encontrado', message: 'Orçamento não encontrado nesta organização.' }, { status: 404 });
    }
    return Response.json({ success: true });
  }

  const idx = db.quotes.findIndex((q) => q.id === params.id && matchesTenant(q, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Orçamento não encontrado nesta organização.' }, { status: 404 });

  db.quotes[idx] = { ...db.quotes[idx], isDeleted: true };
  saveDb(db);
  return Response.json({ success: true });
}
