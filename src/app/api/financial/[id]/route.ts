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
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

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
      .from('financial_transactions')
      .update({ is_deleted: true })
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('id, value')
      .maybeSingle();
    if (error) return supabaseErrorResponse('financial:DELETE', error);
    if (!data) {
      return Response.json({ error: 'Não encontrado', message: 'Lançamento não encontrado nesta organização.' }, { status: 404 });
    }
    await recordAuditLogAsync(
      db,
      user.email,
      'Lançamento financeiro excluído',
      `Arquivado lançamento R$ ${Number(data.value || 0).toFixed(2)}`,
      tenantId
    );
    return Response.json({ success: true });
  }

  const idx = db.transactions.findIndex((t) => t.id === params.id && matchesTenant(t, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Lançamento não encontrado nesta organização.' }, { status: 404 });

  const value = Number(db.transactions[idx].value || 0);
  db.transactions.splice(idx, 1);
  saveDb(db);
  writeAuditLog(db, user.email, 'Lançamento financeiro excluído', `Removido lançamento R$ ${value.toFixed(2)}`, tenantId);
  return Response.json({ success: true });
}
