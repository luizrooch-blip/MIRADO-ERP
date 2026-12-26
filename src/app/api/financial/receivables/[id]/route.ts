import { authenticateRequest, checkRole, matchesTenant, saveDb, writeAuditLog } from '../../../../../lib/server/erp-backend';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const idx = db.receivables.findIndex((r) => r.id === params.id && matchesTenant(r, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a receber não encontrada.' }, { status: 404 });

  const updateData = { ...(await request.json().catch(() => ({}))) };
  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  db.receivables[idx] = { ...db.receivables[idx], ...updateData };
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Conta a Receber alterada', `Atualizada conta #${db.receivables[idx].description}`, tenantId);
  return Response.json(db.receivables[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['ADMIN']);
  if (roleError) return roleError;

  const idx = db.receivables.findIndex((r) => r.id === params.id && matchesTenant(r, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a receber não encontrada.' }, { status: 404 });

  const desc = db.receivables[idx].description;
  db.receivables.splice(idx, 1);
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Conta a Receber removida', `Removido título ${desc}`, tenantId);
  return Response.json({ success: true });
}
