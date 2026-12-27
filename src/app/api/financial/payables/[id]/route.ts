import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../../lib/server/erp-backend';
import {
  getSupabaseDb,
  mapPayableRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../lib/server/erp-supabase';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'edit', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const updateData = { ...(await request.json().catch(() => ({}))) };
  const supabase = getSupabaseDb();

  if (supabase) {
    const patch: Record<string, any> = {};
    if (updateData.description !== undefined) patch.description = updateData.description;
    if (updateData.supplierName !== undefined) patch.supplier_name = updateData.supplierName;
    if (updateData.category !== undefined) patch.category = updateData.category;
    if (updateData.issueDate !== undefined) patch.issue_date = updateData.issueDate;
    if (updateData.dueDate !== undefined) patch.due_date = updateData.dueDate;
    if (updateData.amount !== undefined) patch.amount = Math.max(0, Number(updateData.amount) || 0);
    if (updateData.paidAmount !== undefined) patch.paid_amount = Math.max(0, Number(updateData.paidAmount) || 0);
    if (updateData.status !== undefined) patch.status = updateData.status;
    if (updateData.paymentDate !== undefined) patch.payment_date = updateData.paymentDate || null;
    if (updateData.paymentMethod !== undefined) patch.payment_method = updateData.paymentMethod;
    if (updateData.barcode !== undefined) patch.barcode = updateData.barcode;
    if (updateData.pixKey !== undefined) patch.pix_key = updateData.pixKey;
    if (updateData.notes !== undefined) patch.notes = updateData.notes;

    const { data, error } = await supabase
      .from('payables')
      .update(patch)
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('*')
      .maybeSingle();
    if (error) return supabaseErrorResponse('payables:PUT', error);
    if (!data) return Response.json({ error: 'Não encontrado', message: 'Conta a pagar não encontrada.' }, { status: 404 });

    await recordAuditLogAsync(db, user.email, 'Conta a Pagar alterada', `Atualizada conta #${data.description}`, tenantId);
    return Response.json(mapPayableRow(data));
  }

  const idx = db.payables.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a pagar não encontrada.' }, { status: 404 });

  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  db.payables[idx] = { ...db.payables[idx], ...updateData };
  saveDb(db);
  writeAuditLog(db, user.email, 'Conta a Pagar alterada', `Atualizada conta #${db.payables[idx].description}`, tenantId);
  return Response.json(db.payables[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'delete', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('payables')
      .update({ is_deleted: true })
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('id, description')
      .maybeSingle();
    if (error) return supabaseErrorResponse('payables:DELETE', error);
    if (!data) return Response.json({ error: 'Não encontrado', message: 'Conta a pagar não encontrada.' }, { status: 404 });

    await recordAuditLogAsync(db, user.email, 'Conta a Pagar removida', `Arquivado título ${data.description}`, tenantId);
    return Response.json({ success: true });
  }

  const idx = db.payables.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a pagar não encontrada.' }, { status: 404 });

  const desc = db.payables[idx].description;
  db.payables.splice(idx, 1);
  saveDb(db);
  writeAuditLog(db, user.email, 'Conta a Pagar removida', `Removido título ${desc}`, tenantId);
  return Response.json({ success: true });
}
