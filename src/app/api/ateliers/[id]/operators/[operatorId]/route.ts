import { authenticateRequest, checkRole, matchesTenant, saveDb, writeAuditLog } from '../../../../../../lib/server/erp-backend';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; operatorId: string }> }
) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['ADMIN']);
  if (roleError) return roleError;

  const idx = db.ateliers.findIndex((a) => a.id === params.id && matchesTenant(a, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado nesta organização.' }, { status: 404 });

  db.ateliers[idx].operatorIds = (db.ateliers[idx].operatorIds || []).filter((id: string) => id !== params.operatorId);
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Operador Desvinculado', `Operador ${params.operatorId} desvinculado do ateliê ${db.ateliers[idx].name}`, tenantId);
  return Response.json({ success: true, atelier: db.ateliers[idx] });
}
