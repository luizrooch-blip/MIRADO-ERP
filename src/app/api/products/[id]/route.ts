import { authenticateRequest, checkRole, matchesTenant, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['ADMIN']);
  if (roleError) return roleError;

  const idx = db.products.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Produto não encontrado nesta organização.' }, { status: 404 });

  const updateData = { ...(await request.json().catch(() => ({}))) };
  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  db.products[idx] = { ...db.products[idx], ...updateData };
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Produto atualizado', `Ajustado produto ${db.products[idx].name}`, tenantId);
  return Response.json(db.products[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['ADMIN']);
  if (roleError) return roleError;

  const idx = db.products.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Produto não encontrado nesta organização.' }, { status: 404 });

  const name = db.products[idx].name;
  db.products.splice(idx, 1);
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Produto deletado', `Removido produto ${name}`, tenantId);
  return Response.json({ success: true });
}
