import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  mapPresetToSupabaseRole,
  mapSupabaseRoleToRbac,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import {
  buildRbacPresetMatrix,
  RBAC_PRESET_LABELS,
  type RbacMatrix,
  type RbacPresetId,
} from '../../../../domain/types/rbac';

export const dynamic = 'force-dynamic';

const VALID_PRESETS = new Set<RbacPresetId>([
  'admin',
  'manager',
  'commercial',
  'stockist',
  'production',
  'financial',
  'custom',
]);

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'view', ['ADMIN']);
  if (roleError) return roleError;

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    const [{ data: profiles, error }, { data: supaTenant }] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('id, name, email, role, role_label, is_owner, is_active, rbac_preset, rbac_matrix, suspended_at, removed_at')
        .eq('tenant_id', tenantId)
        .is('removed_at', null)
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('tenants')
        .select('owner_id')
        .eq('id', tenantId)
        .maybeSingle(),
    ]);

    if (error) {
      console.error('[api/team/permissions] Erro ao listar profiles no Supabase:', error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    const ownerId = supaTenant?.owner_id || db.tenants.find((t) => t.id === tenantId)?.ownerId || null;
    const members = (profiles || []).map((p: any) => {
      const isOwner = Boolean(p.is_owner || (ownerId && ownerId === p.id));
      const mapped = mapSupabaseRoleToRbac(p.role || (isOwner ? 'admin' : 'viewer'));
      const rawPreset = String(p.rbac_preset || '') as RbacPresetId;
      const rbacPreset: RbacPresetId = isOwner
        ? 'admin'
        : VALID_PRESETS.has(rawPreset)
          ? rawPreset
          : mapped.preset;
      const hasMatrix =
        p.rbac_matrix && typeof p.rbac_matrix === 'object' && Object.keys(p.rbac_matrix).length > 0;
      const rbacMatrix: RbacMatrix = isOwner
        ? buildRbacPresetMatrix('admin')
        : hasMatrix
          ? (p.rbac_matrix as RbacMatrix)
          : buildRbacPresetMatrix(rbacPreset);

      return {
        id: p.id,
        name: p.name || p.email?.split('@')[0] || 'Colaborador',
        email: p.email,
        role: isOwner ? 'ADMIN' : mapped.appRole,
        roleLabel: p.role_label || RBAC_PRESET_LABELS[rbacPreset] || mapped.label,
        isOwner,
        isActive: p.is_active !== false && !p.suspended_at && !p.removed_at,
        rbacPreset,
        rbacMatrix,
      };
    });

    return Response.json({ members, ownerId, source: 'supabase' });
  }

  const tenant = db.tenants.find((t) => t.id === tenantId);
  const members = db.users
    .filter((u) => matchesTenant(u, tenantId) && !u.removedAt)
    .map((u) => {
      const isOwner = Boolean(u.isOwner || tenant?.ownerId === u.id);
      const preset = (u.rbacPreset || (isOwner || String(u.role).toUpperCase() === 'ADMIN' ? 'admin' : 'commercial')) as RbacPresetId;
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isOwner,
        isActive: u.isActive !== false,
        rbacPreset: preset,
        rbacMatrix: u.rbacMatrix || buildRbacPresetMatrix(preset),
      };
    });

  return Response.json({ members, ownerId: tenant?.ownerId || null, source: 'local' });
}

export async function PATCH(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const targetUserId = String(body.userId || '').trim();
  if (!targetUserId) {
    return Response.json({ error: 'userId é obrigatório.' }, { status: 400 });
  }

  const nextPreset: RbacPresetId | undefined =
    body.rbacPreset && VALID_PRESETS.has(body.rbacPreset) ? body.rbacPreset : undefined;
  const nextMatrix: RbacMatrix | undefined =
    body.rbacMatrix && typeof body.rbacMatrix === 'object' ? body.rbacMatrix : undefined;
  const now = new Date().toISOString();

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    const [{ data: supaProfile, error: findErr }, { data: supaTenant }] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('id, email, name, role, is_owner, is_active, rbac_preset, rbac_matrix')
        .eq('id', targetUserId)
        .eq('tenant_id', tenantId)
        .maybeSingle(),
      supabaseAdmin
        .from('tenants')
        .select('owner_id')
        .eq('id', tenantId)
        .maybeSingle(),
    ]);

    if (findErr) {
      return Response.json({ error: findErr.message }, { status: 500 });
    }
    if (!supaProfile) {
      return Response.json({ error: 'Não encontrado', message: 'Membro não encontrado neste ambiente.' }, { status: 404 });
    }

    const isOwner = Boolean(supaProfile.is_owner || (supaTenant?.owner_id && supaTenant.owner_id === supaProfile.id));

    // Protect the primary billing owner from lockout, downgrade, or removal
    if (
      isOwner &&
      (body.isActive === false || body.remove === true || (nextPreset && nextPreset !== 'admin'))
    ) {
      return Response.json(
        {
          error: 'Operação protegida',
          message: 'O administrador titular do ambiente não pode ser rebaixado, suspenso ou removido.',
        },
        { status: 403 }
      );
    }

    // Never allow escalating or transferring billing ownership via permissions endpoint
    const patch: Record<string, any> = { updated_at: now };

    if (body.remove === true) {
      patch.is_active = false;
      patch.removed_at = now;
    } else {
      if (typeof body.isActive === 'boolean') {
        patch.is_active = body.isActive;
        patch.suspended_at = body.isActive ? null : now;
      }
      if (nextPreset) {
        patch.rbac_preset = nextPreset;
        patch.role = mapPresetToSupabaseRole(nextPreset);
        patch.role_label = RBAC_PRESET_LABELS[nextPreset];
      }
      if (nextMatrix) {
        patch.rbac_matrix = nextMatrix;
      }
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('profiles')
      .update(patch)
      .eq('id', targetUserId)
      .eq('tenant_id', tenantId)
      .select('id, name, email, role, role_label, is_owner, is_active, rbac_preset, rbac_matrix')
      .single();

    if (updErr) {
      console.error('[api/team/permissions] Erro ao atualizar profile no Supabase:', updErr.message);
      return Response.json({ error: updErr.message }, { status: 500 });
    }

    // Mirror into local runtime DB
    const localIdx = db.users.findIndex((u) => u.id === targetUserId && matchesTenant(u, tenantId));
    if (localIdx !== -1) {
      if (body.remove === true) {
        db.users[localIdx].isActive = false;
        db.users[localIdx].removedAt = now;
        db.users[localIdx].removedBy = user.email;
      } else {
        if (typeof body.isActive === 'boolean') db.users[localIdx].isActive = body.isActive;
        if (nextPreset) db.users[localIdx].rbacPreset = nextPreset;
        if (nextMatrix) db.users[localIdx].rbacMatrix = nextMatrix;
      }
      saveDb(db);
    }

    writeAuditLog(
      db,
      user.email,
      body.remove ? 'Membro removido da equipe' : 'Permissões atualizadas',
      body.remove
        ? `Acesso encerrado para ${supaProfile.email} (histórico preservado no Supabase).`
        : `Matriz RBAC atualizada para ${supaProfile.email} (perfil: ${updated.rbac_preset}).`,
      tenantId
    );

    if (body.remove === true) {
      return Response.json({ removed: true });
    }

    return Response.json({
      member: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        roleLabel: updated.role_label,
        isOwner: Boolean(updated.is_owner),
        isActive: updated.is_active !== false,
        rbacPreset: updated.rbac_preset,
        rbacMatrix: updated.rbac_matrix,
      },
    });
  }

  // Local fallback when Supabase Admin is not configured
  const tenant = db.tenants.find((t) => t.id === tenantId);
  const idx = db.users.findIndex((u) => u.id === targetUserId && matchesTenant(u, tenantId));

  if (idx === -1) {
    return Response.json({ error: 'Não encontrado', message: 'Membro não encontrado neste ambiente.' }, { status: 404 });
  }

  const target = db.users[idx];
  const isOwner = Boolean(target.isOwner || tenant?.ownerId === target.id);

  if (isOwner && (body.isActive === false || body.remove === true || (nextPreset && nextPreset !== 'admin'))) {
    return Response.json(
      {
        error: 'Operação protegida',
        message: 'O administrador titular do ambiente não pode ser rebaixado, suspenso ou removido.',
      },
      { status: 403 }
    );
  }

  if (body.remove === true) {
    target.isActive = false;
    target.removedAt = now;
    target.removedBy = user.email;
    db.users[idx] = target;
    saveDb(db);
    writeAuditLog(db, user.email, 'Membro removido da equipe', `Acesso encerrado para ${target.email} (histórico preservado).`, tenantId);
    return Response.json({ removed: true });
  }

  if (typeof body.isActive === 'boolean') target.isActive = body.isActive;
  if (nextPreset) target.rbacPreset = nextPreset;
  if (nextMatrix) {
    target.rbacMatrix = nextMatrix;
    target.permissions = {
      ...(target.permissions || {}),
      dashboard: Boolean(nextMatrix.dashboard?.view),
      inventory: Boolean(nextMatrix.inventory?.view),
      purchases: Boolean(nextMatrix.purchases?.view),
      products: Boolean(nextMatrix.products?.view),
      pricing: Boolean(nextMatrix.pricing?.view),
      clients: Boolean(nextMatrix.clients?.view),
      quotes: Boolean(nextMatrix.quotes?.view),
      orders: Boolean(nextMatrix.orders?.view),
      production: Boolean(nextMatrix.production?.view),
      financial: Boolean(nextMatrix.financial?.view),
      settings: Boolean(nextMatrix.settings?.view),
      users: Boolean(nextMatrix.team?.view),
    };
  }

  db.users[idx] = target;
  saveDb(db);
  writeAuditLog(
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
