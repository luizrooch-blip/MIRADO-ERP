import {
  authenticateRequest,
  checkPermission,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  buildRbacPresetMatrix,
  type RbacPresetId,
} from '../../../../domain/types/rbac';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'view', ['ADMIN']);
  if (roleError) return roleError;

  const tenant = db.tenants.find((t) => t.id === tenantId);
  const members = db.users
    .filter((u) => matchesTenant(u, tenantId))
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      isOwner: Boolean(u.isOwner || tenant?.ownerId === u.id),
      isActive: u.isActive !== false,
      rbacPreset: (u.rbacPreset || (u.isOwner || String(u.role).toUpperCase() === 'ADMIN' ? 'admin' : 'custom')) as RbacPresetId,
      rbacMatrix: u.rbacMatrix || buildRbacPresetMatrix(u.isOwner || String(u.role).toUpperCase() === 'ADMIN' ? 'admin' : 'commercial'),
    }));

  return Response.json({ members, ownerId: tenant?.ownerId || null });
}

export async function PATCH(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'edit', ['ADMIN']);
  if (roleError) return roleError;

  const body = await request.json().catch(() => ({}));
  const targetUserId = String(body.userId || '').trim();
  const tenant = db.tenants.find((t) => t.id === tenantId);
  const idx = db.users.findIndex((u) => u.id === targetUserId && matchesTenant(u, tenantId));

  if (idx === -1) {
    return Response.json({ error: 'Não encontrado', message: 'Membro não encontrado neste ambiente.' }, { status: 404 });
  }

  const target = db.users[idx];
  const isOwner = Boolean(target.isOwner || tenant?.ownerId === target.id);

  // Protect the primary workspace owner from lockout/downgrade/removal
  if (isOwner && (body.isActive === false || body.remove === true || (body.rbacPreset && body.rbacPreset !== 'admin'))) {
    return Response.json(
      {
        error: 'Operação protegida',
        message: 'O administrador principal do ambiente não pode ser rebaixado, suspenso ou removido.',
      },
      { status: 403 }
    );
  }

  if (body.remove === true) {
    // Soft removal preserving all audit history!
    target.isActive = false;
    target.removedAt = new Date().toISOString();
    target.removedBy = user.email;
    db.users[idx] = target;
    await saveDb(db);
    await writeAuditLog(db, user.email, 'Membro removido da equipe', `Acesso encerrado para ${target.email} (histórico preservado).`, tenantId);
    return Response.json({ removed: true });
  }

  if (typeof body.isActive === 'boolean') target.isActive = body.isActive;
  if (body.rbacPreset) target.rbacPreset = body.rbacPreset;
  if (body.rbacMatrix && typeof body.rbacMatrix === 'object') {
    target.rbacMatrix = body.rbacMatrix;
    // Also mirror boolean view flags for backward compatibility with existing guards
    target.permissions = {
      ...(target.permissions || {}),
      dashboard: Boolean(body.rbacMatrix.dashboard?.view),
      inventory: Boolean(body.rbacMatrix.inventory?.view),
      purchases: Boolean(body.rbacMatrix.purchases?.view),
      products: Boolean(body.rbacMatrix.products?.view),
      pricing: Boolean(body.rbacMatrix.pricing?.view),
      clients: Boolean(body.rbacMatrix.clients?.view),
      quotes: Boolean(body.rbacMatrix.quotes?.view),
      orders: Boolean(body.rbacMatrix.orders?.view),
      production: Boolean(body.rbacMatrix.production?.view),
      financial: Boolean(body.rbacMatrix.financial?.view),
      settings: Boolean(body.rbacMatrix.settings?.view),
      users: Boolean(body.rbacMatrix.team?.view),
    };
  }

  db.users[idx] = target;
  await saveDb(db);
  await writeAuditLog(
    db,
    user.email,
    'Permissões atualizadas',
    `Matriz RBAC atualizada para ${target.email} (perfil: ${target.rbacPreset || 'custom'}).`,
    tenantId
  );

  return Response.json({
    member: {
      id: target.id,
      name: target.name,
      email: target.email,
      isOwner,
      isActive: target.isActive !== false,
      rbacPreset: target.rbacPreset,
      rbacMatrix: target.rbacMatrix,
    },
  });
}
