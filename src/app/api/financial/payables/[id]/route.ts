import { authenticateRequest, checkRole, matchesTenant, saveDb, writeAuditLog } from '../../../../../lib/server/erp-backend';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const idx = db.payables.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a pagar não encontrada.' }, { status: 404 });

  const updateData = { ...(await request.json().catch(() => ({}))) };
  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  db.payables[idx] = { ...db.payables[idx], ...updateData };
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Conta a Pagar alterada', `Atualizada conta #${db.payables[idx].description}`, tenantId);
  return Response.json(db.payables[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['ADMIN']);
  if (roleError) return roleError;

  const idx = db.payables.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a pagar não encontrada.' }, { status: 404 });

  const desc = db.payables[idx].description;
  db.payables.splice(idx, 1);
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Conta a Pagar removida', `Removido título ${desc}`, tenantId);
  return Response.json({ success: true });
}
