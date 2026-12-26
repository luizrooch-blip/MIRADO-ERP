import { authenticateRequest, checkRole, matchesTenant, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const idx = db.quotes.findIndex((q) => q.id === params.id && matchesTenant(q, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Orçamento não encontrado nesta organização.' }, { status: 404 });

  const updateData = { ...(await request.json().catch(() => ({}))) };
  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  db.quotes[idx] = { ...db.quotes[idx], ...updateData };
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Orçamento alterado', `Atualizado orçamento para ${db.quotes[idx].clientName}`, tenantId);
  return Response.json(db.quotes[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const idx = db.quotes.findIndex((q) => q.id === params.id && matchesTenant(q, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Orçamento não encontrado nesta organização.' }, { status: 404 });

  db.quotes.splice(idx, 1);
  await saveDb(db);
  return Response.json({ success: true });
}
