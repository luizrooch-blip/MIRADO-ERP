import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../../../lib/server/erp-backend';
import {
  getSupabaseDb,
  mapAtelierRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../../lib/server/erp-supabase';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; operatorId: string }> }
) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data: atelier, error } = await supabase
      .from('ateliers')
      .select('*')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();
    if (error) return supabaseErrorResponse('ateliers:operators:DELETE', error);
    if (!atelier) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado nesta organização.' }, { status: 404 });

    const nextOps = (Array.isArray(atelier.operator_ids) ? atelier.operator_ids : []).filter(
      (id: string) => id !== params.operatorId
    );
    const { data: updated, error: updErr } = await supabase
      .from('ateliers')
      .update({ operator_ids: nextOps })
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (updErr) return supabaseErrorResponse('ateliers:operators:DELETE:update', updErr);

    await supabase
      .from('profiles')
      .update({ atelier_id: null })
      .eq('id', params.operatorId)
      .eq('tenant_id', tenantId);

    await recordAuditLogAsync(
      db,
      user.email,
      'Operador Desvinculado',
      `Operador ${params.operatorId} desvinculado do ateliê ${atelier.name}`,
      tenantId
    );
    return Response.json({ success: true, atelier: mapAtelierRow(updated) });
  }

  const idx = db.ateliers.findIndex((a) => a.id === params.id && matchesTenant(a, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado nesta organização.' }, { status: 404 });

  db.ateliers[idx].operatorIds = (db.ateliers[idx].operatorIds || []).filter((id: string) => id !== params.operatorId);
  saveDb(db);
  writeAuditLog(db, user.email, 'Operador Desvinculado', `Operador ${params.operatorId} desvinculado do ateliê ${db.ateliers[idx].name}`, tenantId);
  return Response.json({ success: true, atelier: db.ateliers[idx] });
}
