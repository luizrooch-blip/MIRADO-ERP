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
  mapReceivableRow,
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
    if (updateData.clientName !== undefined) patch.client_name = updateData.clientName;
    if (updateData.category !== undefined) patch.category = updateData.category;
    if (updateData.issueDate !== undefined) patch.issue_date = updateData.issueDate;
    if (updateData.dueDate !== undefined) patch.due_date = updateData.dueDate;
    if (updateData.amount !== undefined) patch.amount = Math.max(0, Number(updateData.amount) || 0);
    if (updateData.receivedAmount !== undefined) patch.received_amount = Math.max(0, Number(updateData.receivedAmount) || 0);
    if (updateData.status !== undefined) patch.status = updateData.status;
    if (updateData.receiptDate !== undefined) patch.receipt_date = updateData.receiptDate || null;
    if (updateData.paymentMethod !== undefined) patch.payment_method = updateData.paymentMethod;
    if (updateData.notes !== undefined) patch.notes = updateData.notes;

    const { data, error } = await supabase
      .from('receivables')
      .update(patch)
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('*')
      .maybeSingle();
    if (error) return supabaseErrorResponse('receivables:PUT', error);
    if (!data) return Response.json({ error: 'Não encontrado', message: 'Conta a receber não encontrada.' }, { status: 404 });

    await recordAuditLogAsync(db, user.email, 'Conta a Receber alterada', `Atualizada conta #${data.description}`, tenantId);
    return Response.json(mapReceivableRow(data));
  }

  const idx = db.receivables.findIndex((r) => r.id === params.id && matchesTenant(r, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a receber não encontrada.' }, { status: 404 });

  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  db.receivables[idx] = { ...db.receivables[idx], ...updateData };
  saveDb(db);
  writeAuditLog(db, user.email, 'Conta a Receber alterada', `Atualizada conta #${db.receivables[idx].description}`, tenantId);
  return Response.json(db.receivables[idx]);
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
      .from('receivables')
      .update({ is_deleted: true })
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('id, description')
      .maybeSingle();
    if (error) return supabaseErrorResponse('receivables:DELETE', error);
    if (!data) return Response.json({ error: 'Não encontrado', message: 'Conta a receber não encontrada.' }, { status: 404 });

    await recordAuditLogAsync(db, user.email, 'Conta a Receber removida', `Arquivado título ${data.description}`, tenantId);
    return Response.json({ success: true });
  }

  const idx = db.receivables.findIndex((r) => r.id === params.id && matchesTenant(r, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a receber não encontrada.' }, { status: 404 });

  const desc = db.receivables[idx].description;
  db.receivables.splice(idx, 1);
  saveDb(db);
  writeAuditLog(db, user.email, 'Conta a Receber removida', `Removido título ${desc}`, tenantId);
  return Response.json({ success: true });
}
