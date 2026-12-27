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
} from '../../../lib/server/erp-backend';
import { getPlanById } from '../../../domain/billing/plans';
import { buildRbacPresetMatrix } from '../../../domain/types/rbac';
import { createSupabaseAdminClient } from '../../../lib/supabase/admin';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'view', ['ADMIN']);
  if (roleError) return roleError;

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    const { data: profiles, error } = await supabaseAdmin
      .from('profiles')
      .select('id, tenant_id, atelier_id, name, email, phone, role, role_label, is_owner, is_active, photo_url, rbac_preset, rbac_matrix, created_at')
      .eq('tenant_id', tenantId)
      .is('removed_at', null)
      .order('created_at', { ascending: true });
    if (!error && profiles) {
      return Response.json(
        profiles.map((p: any) => ({
          id: p.id,
          tenantId: p.tenant_id,
          atelierId: p.atelier_id,
          username: String(p.email || '').split('@')[0],
          name: p.name,
          email: p.email,
          phone: p.phone || '',
          role: p.role_label || p.role,
          isAdmin: p.role === 'admin' || Boolean(p.is_owner),
          isOwner: Boolean(p.is_owner),
          isActive: p.is_active !== false,
          photoUrl: p.photo_url || '',
          rbacPreset: p.rbac_preset,
          rbacMatrix: p.rbac_matrix,
          createdAt: p.created_at,
        }))
      );
    }
  }

  const safeUsers = db.users
    .filter((u) => matchesTenant(u, tenantId))
    .map(({ password: _p, ...rest }) => rest);

  return Response.json(safeUsers);
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'team', 'create', ['ADMIN']);
  if (roleError) return roleError;

  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const { username, name, email, password, role, isActive, photoUrl, permissions, phone, atelierIds } = body;
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!cleanName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return Response.json({ error: 'Validation', message: 'Nome e e-mail válido são obrigatórios para novo operador.' }, { status: 400 });
  }

  // Require explicit secure password (no hardcoded default password!)
  const pwdCheck = validatePasswordPolicy(password);
  if (!pwdCheck.valid) {
    return Response.json(
      {
        error: 'Validation',
        message: `${pwdCheck.message} Para que o próprio colaborador defina sua senha, use o fluxo de Convite em Configurações → Equipe.`,
      },
      { status: 400 }
    );
  }

  const orgSub = db.subscriptions.find((s) => s.organizationId === tenantId);
  const plan = getPlanById(orgSub?.planId || 'basic');
  const maxUsers = plan.limits.maxUsers;
  const currentNonAdminUsers = db.users.filter((u) => matchesTenant(u, tenantId) && !u.isOwner && !u.isAdmin && u.role !== 'ADMIN');
  if (maxUsers !== -1 && maxUsers < 9999 && currentNonAdminUsers.length >= maxUsers) {
    return Response.json(
      {
        error: 'Limite de Operadores Atingido',
        message: `Limite atingido. O seu plano permite até ${maxUsers} operadores adicionais.`,
      },
      { status: 429 }
    );
  }

  const mappedRole = mapSupabaseRoleToRbac(role || 'seller');
  const rbacMatrix = buildRbacPresetMatrix(mappedRole.preset);
  let newUserId = body.id || 'user_' + Date.now();

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    const { data: createdAuth, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: {
        name: cleanName,
        tenant_id: tenantId,
        role: mappedRole.supabaseRole,
        role_label: mappedRole.label,
        is_invited: true,
      },
    });
    if (authErr || !createdAuth?.user?.id) {
      const msg = authErr?.message || 'Erro ao criar conta no Supabase Auth.';
      const status = msg.toLowerCase().includes('already') ? 409 : 400;
      return Response.json({ error: 'AuthError', message: msg }, { status });
    }
    newUserId = createdAuth.user.id;

    const { error: profErr } = await supabaseAdmin.from('profiles').upsert(
      {
        id: newUserId,
        tenant_id: tenantId,
        atelier_id: Array.isArray(atelierIds) && atelierIds[0] ? String(atelierIds[0]) : null,
        email: cleanEmail,
        name: cleanName,
        phone: phone ? String(phone).trim() : null,
        role: mappedRole.supabaseRole,
        role_label: mappedRole.label,
        is_owner: false, // Never grant billing ownership to created operators
        is_active: isActive !== false,
        photo_url: photoUrl || null,
        rbac_preset: mappedRole.preset,
        rbac_matrix: rbacMatrix,
      },
      { onConflict: 'id' }
    );
    if (profErr) {
      console.error('[api/users] Erro ao gravar profile no Supabase:', profErr.message);
      return Response.json({ error: profErr.message }, { status: 500 });
    }
  }

  const newUser = {
    id: newUserId,
    username: username || cleanEmail.split('@')[0],
    name: cleanName,
    email: cleanEmail,
    phone: phone || '',
    password: hashPassword(password),
    role: mappedRole.appRole,
    roleLabel: mappedRole.label,
    isAdmin: mappedRole.preset === 'admin',
    isOwner: false,
    tenantId,
    activeTenantId: tenantId,
    atelierIds: atelierIds || [],
    isActive: isActive !== false,
    photoUrl: photoUrl || '',
    rbacPreset: mappedRole.preset,
    rbacMatrix,
    permissions: permissions || {
      dashboard: rbacMatrix.dashboard.view,
      inventory: rbacMatrix.inventory.view,
      purchases: rbacMatrix.purchases.view,
      products: rbacMatrix.products.view,
      pricing: rbacMatrix.pricing.view,
      clients: rbacMatrix.clients.view,
      quotes: rbacMatrix.quotes.view,
      orders: rbacMatrix.orders.view,
      production: rbacMatrix.production.view,
      financial: rbacMatrix.financial.view,
      settings: rbacMatrix.settings.view,
    },
    createdAt: new Date().toISOString(),
  };

  const existingIdx = db.users.findIndex(
    (u) => u.id === newUser.id || (u.email.toLowerCase() === cleanEmail && matchesTenant(u, tenantId))
  );
  if (existingIdx !== -1) {
    db.users[existingIdx] = { ...db.users[existingIdx], ...newUser };
  } else {
    db.users.push(newUser);
  }

  if (Array.isArray(atelierIds) && atelierIds.length > 0) {
    db.ateliers.forEach((a) => {
      if (a.organizationId === tenantId && atelierIds.includes(a.id)) {
        a.operatorIds = Array.from(new Set([...(a.operatorIds || []), newUser.id]));
      }
    });
  }

  saveDb(db);
  writeAuditLog(db, user.email, 'Usuário Cadastrado', `Cadastrado operador ${newUser.name} (${newUser.email}) com cargo ${newUser.role} na organização ${tenantId}`, tenantId);
  const { password: _p, ...safeUser } = newUser;
  return Response.json(safeUser, { status: 201 });
}
