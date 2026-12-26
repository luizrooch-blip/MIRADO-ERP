import { authenticateRequest, checkRole, matchesTenant, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['ADMIN', 'PRODUÇÃO', 'ESTOQUISTA']);
  if (roleError) return roleError;

  const idx = db.inventory.findIndex((i) => i.id === params.id && matchesTenant(i, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Insumo não encontrado nesta organização.' }, { status: 404 });

  const updateData = { ...(await request.json().catch(() => ({}))) };
  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  if (updateData.quantity !== undefined) updateData.quantity = Math.max(0, Number(updateData.quantity) || 0);
  if (updateData.unitValue !== undefined) updateData.unitValue = Math.max(0, Number(updateData.unitValue) || 0);
  if (updateData.minQuantity !== undefined) updateData.minQuantity = Math.max(0, Number(updateData.minQuantity) || 0);
  db.inventory[idx] = { ...db.inventory[idx], ...updateData, updatedAt: new Date().toISOString() };
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Insumo atualizado', `Ajustado insumo ${db.inventory[idx].name}`, tenantId);
  return Response.json(db.inventory[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['ADMIN']);
  if (roleError) return roleError;

  const idx = db.inventory.findIndex((i) => i.id === params.id && matchesTenant(i, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Insumo não encontrado nesta organização.' }, { status: 404 });

  const name = db.inventory[idx].name;
  db.inventory[idx].isDeleted = true;
  db.inventory[idx].status = 'inactive';
  db.inventory[idx].deletedAt = new Date().toISOString();
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Insumo deletado', `Arquivado insumo ${name}`, tenantId);
  return Response.json({ success: true });
}
