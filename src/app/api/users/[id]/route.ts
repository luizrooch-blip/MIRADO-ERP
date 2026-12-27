import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  hashPassword,
  mapSupabaseRoleToRbac,
  matchesTenant,
  saveDb,
  validatePasswordPolicy,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import { isUuid } from '../../../../lib/stripe/service';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const updateData = { ...(await request.json().catch(() => ({}))) };
  delete updateData.tenantId;
  delete updateData.activeTenantId;
  delete updateData.id;
  delete updateData.isOwner; // Billing ownership cannot be mutated here

  if (updateData.password !== undefined && updateData.password !== '') {
    const pwdCheck = validatePasswordPolicy(updateData.password);
    if (!pwdCheck.valid) {
      return Response.json({ error: 'Validation', message: pwdCheck.message }, { status: 400 });
    }
  } else {
    delete updateData.password;
  }

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin && isUuid(params.id)) {
    const { data: targetProf } = await supabaseAdmin
      .from('profiles')
      .select('id, email, name, is_owner, role')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (!targetProf) {
      return Response.json({ error: 'Não encontrado', message: 'Usuário não encontrado nesta organização.' }, { status: 404 });
    }

    if (targetProf.is_owner && (updateData.isActive === false || (updateData.role && mapSupabaseRoleToRbac(updateData.role).supabaseRole !== 'admin'))) {
      return Response.json(
        { error: 'Operação protegida', message: 'O administrador titular não pode ser rebaixado ou suspenso.' },
        { status: 403 }
      );
    }

    const patch: Record<string, any> = {};
    if (updateData.name) patch.name = updateData.name;
    if (updateData.phone !== undefined) patch.phone = updateData.phone;
    if (updateData.photoUrl !== undefined) patch.photo_url = updateData.photoUrl;
    if (typeof updateData.isActive === 'boolean') {
      patch.is_active = updateData.isActive;
      patch.suspended_at = updateData.isActive ? null : new Date().toISOString();
    }
    if (updateData.role && !targetProf.is_owner) {
      const mapped = mapSupabaseRoleToRbac(updateData.role);
      patch.role = mapped.supabaseRole;
      patch.role_label = mapped.label;
      patch.rbac_preset = mapped.preset;
    }

    if (Object.keys(patch).length > 0) {
      const { error: profErr } = await supabaseAdmin
        .from('profiles')
        .update(patch)
        .eq('id', params.id)
        .eq('tenant_id', tenantId);
      if (profErr) {
        return Response.json({ error: profErr.message }, { status: 500 });
      }
    }

    if (updateData.password) {
      const { error: pwdErr } = await supabaseAdmin.auth.admin.updateUserById(params.id, {
        password: updateData.password,
      });
      if (pwdErr) {
        return Response.json({ error: pwdErr.message }, { status: 500 });
      }
    }
  }

  const userIdx = db.users.findIndex((u) => u.id === params.id && matchesTenant(u, tenantId));
  if (userIdx === -1) {
    if (supabaseAdmin && isUuid(params.id)) {
      writeAuditLog(db, user.email, 'Usuário Atualizado', `Atualizado operador ${params.id} no Supabase (${tenantId})`, tenantId);
      return Response.json({ id: params.id, updated: true });
    }
    return Response.json({ error: 'Não encontrado', message: 'Usuário não encontrado nesta organização.' }, { status: 404 });
  }

  const target = db.users[userIdx];
  const tenant = db.tenants.find((t) => t.id === tenantId);
  const isOwner = Boolean(target.isOwner || tenant?.ownerId === target.id);
  if (isOwner && (updateData.isActive === false || (updateData.role && mapSupabaseRoleToRbac(updateData.role).supabaseRole !== 'admin'))) {
    return Response.json(
      { error: 'Operação protegida', message: 'O administrador titular não pode ser rebaixado ou suspenso.' },
      { status: 403 }
    );
  }

  if (updateData.password) {
    updateData.password = hashPassword(updateData.password);
  }
  if (updateData.role && updateData.isAdmin === undefined) {
    updateData.isAdmin = mapSupabaseRoleToRbac(updateData.role).supabaseRole === 'admin';
  }

  db.users[userIdx] = { ...db.users[userIdx], ...updateData };
  saveDb(db);
  writeAuditLog(db, user.email, 'Usuário Atualizado', `Atualizado operador ${db.users[userIdx].name} na organização ${tenantId}`, tenantId);

  const { password: _p, ...safeUser } = db.users[userIdx];
  return Response.json(safeUser);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'delete', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  if (user.id === params.id) {
    return Response.json({ error: 'Operação Inválida', message: 'Não é permitido excluir o próprio usuário logado.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin && isUuid(params.id)) {
    const { data: targetProf } = await supabaseAdmin
      .from('profiles')
      .select('id, email, name, is_owner')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();

    if (!targetProf) {
      return Response.json({ error: 'Não encontrado', message: 'Usuário não encontrado nesta organização.' }, { status: 404 });
    }
    if (targetProf.is_owner) {
      return Response.json(
        { error: 'Operação protegida', message: 'O administrador titular não pode ser removido.' },
        { status: 403 }
      );
    }

    // Soft delete preserving audit trail and foreign keys
    const { error: rmErr } = await supabaseAdmin
      .from('profiles')
      .update({ is_active: false, removed_at: now })
      .eq('id', params.id)
      .eq('tenant_id', tenantId);
    if (rmErr) {
      return Response.json({ error: rmErr.message }, { status: 500 });
    }
  }

  const userIdx = db.users.findIndex((u) => u.id === params.id && matchesTenant(u, tenantId));
  if (userIdx === -1) {
    if (supabaseAdmin && isUuid(params.id)) {
      writeAuditLog(db, user.email, 'Usuário Removido', `Acesso encerrado para ${params.id} (histórico preservado)`, tenantId);
      return Response.json({ success: true, message: 'Acesso do usuário encerrado com sucesso.' });
    }
    return Response.json({ error: 'Não encontrado', message: 'Usuário não encontrado nesta organização.' }, { status: 404 });
  }

  const target = db.users[userIdx];
  const tenant = db.tenants.find((t) => t.id === tenantId);
  if (target.isOwner || tenant?.ownerId === target.id) {
    return Response.json(
      { error: 'Operação protegida', message: 'O administrador titular não pode ser removido.' },
      { status: 403 }
    );
  }

  // Soft delete locally too
  target.isActive = false;
  target.removedAt = now;
  target.removedBy = user.email;
  db.users[userIdx] = target;
  saveDb(db);
  writeAuditLog(db, user.email, 'Usuário Removido', `Acesso encerrado para ${target.name} (${target.email})`, tenantId);
  return Response.json({ success: true, message: 'Acesso do usuário encerrado com sucesso.' });
}
