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
  mapAtelierRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../lib/server/erp-supabase';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const { operatorId, action } = await request.json().catch(() => ({}));
  const supabase = getSupabaseDb();

  if (supabase) {
    const [{ data: atelier, error: atlErr }, { data: op }] = await Promise.all([
      supabase.from('ateliers').select('*').eq('id', params.id).eq('tenant_id', tenantId).maybeSingle(),
      supabase.from('profiles').select('id, name').eq('id', operatorId).eq('tenant_id', tenantId).maybeSingle(),
    ]);
    if (atlErr) return supabaseErrorResponse('ateliers:operators:POST', atlErr);
    if (!atelier) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado nesta organização.' }, { status: 404 });
    if (!op) return Response.json({ error: 'Não encontrado', message: 'Operador não encontrado nesta organização.' }, { status: 404 });

    const currentOps: string[] = Array.isArray(atelier.operator_ids) ? [...atelier.operator_ids] : [];
    const nextOps =
      action === 'remove'
        ? currentOps.filter((id) => id !== operatorId)
        : Array.from(new Set([...currentOps, operatorId]));

    const { data: updated, error: updErr } = await supabase
      .from('ateliers')
      .update({ operator_ids: nextOps })
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (updErr) return supabaseErrorResponse('ateliers:operators:POST:update', updErr);

    await supabase
      .from('profiles')
      .update({ atelier_id: action === 'remove' ? null : params.id })
      .eq('id', operatorId)
      .eq('tenant_id', tenantId);

    await recordAuditLogAsync(
      db,
      user.email,
      'Operador em Ateliê',
      `${action === 'remove' ? 'Removido' : 'Associado'} operador ${op.name} ao ateliê ${atelier.name}`,
      tenantId
    );
    return Response.json({ success: true, atelier: mapAtelierRow(updated) });
  }

  const idx = db.ateliers.findIndex((a) => a.id === params.id && matchesTenant(a, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado nesta organização.' }, { status: 404 });

  const operator = db.users.find((u) => u.id === operatorId && matchesTenant(u, tenantId));
  if (!operator) return Response.json({ error: 'Não encontrado', message: 'Operador não encontrado nesta organização.' }, { status: 404 });

  const atelier = db.ateliers[idx];
  atelier.operatorIds = atelier.operatorIds || [];

  if (action === 'remove') {
    atelier.operatorIds = atelier.operatorIds.filter((id: string) => id !== operatorId);
  } else if (!atelier.operatorIds.includes(operatorId)) {
    atelier.operatorIds.push(operatorId);
  }

  saveDb(db);
  writeAuditLog(db, user.email, 'Operador em Ateliê', `${action === 'remove' ? 'Removido' : 'Associado'} operador ${operator.name} ao ateliê ${atelier.name}`, tenantId);
  return Response.json({ success: true, atelier });
}
