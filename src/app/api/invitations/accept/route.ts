import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import {
  getDb,
  hashPassword,
  mapSupabaseRoleToRbac,
  saveDb,
  validatePasswordPolicy,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import { buildRbacPresetMatrix } from '../../../../domain/types/rbac';

export const dynamic = 'force-dynamic';

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function findAuthUserIdByEmail(
  supabase: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  email: string
): Promise<string | null> {
  const cleanEmail = email.toLowerCase();

  // Fast path: indexed profiles lookup
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id')
    .ilike('email', cleanEmail)
    .limit(1)
    .maybeSingle();
  if (existingProfile?.id) {
    return existingProfile.id;
  }

  // Fallback: paginate through Supabase Auth users safely (no 200-user silent cap)
  let page = 1;
  const perPage = 200;
  while (page <= 50) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) break;
    const matched = (data.users as Array<{ id: string; email?: string }>).find(
      (u) => String(u.email || '').toLowerCase() === cleanEmail
    );
    if (matched?.id) return matched.id;
    if (data.users.length < perPage) break;
    page++;
  }

  return null;
}

async function findInvitationByToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const supabase = createSupabaseAdminClient();
  const db = getDb();

  if (supabase) {
    const { data, error } = await supabase
      .from('invitations')
      .select('id, tenant_id, atelier_id, email, role, expires_at, accepted_at, created_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();
    if (!error && data) {
      const { data: tenant } = await supabase
        .from('tenants')
        .select('name')
        .eq('id', data.tenant_id)
        .maybeSingle();
      return {
        invitation: data,
        companyName: tenant?.name || 'MIRADO',
        source: 'supabase' as const,
        db,
        supabase,
      };
    }
  }

  const localInv = (db.teamInvitations || []).find((i: any) => i.token_hash === tokenHash);
  if (localInv) {
    const tenant = db.tenants.find((t: any) => t.id === localInv.tenant_id);
    return {
      invitation: localInv,
      companyName: localInv.company_name || tenant?.nomeFantasia || tenant?.name || 'MIRADO',
      source: 'local' as const,
      db,
      supabase,
    };
  }

  return { invitation: null, companyName: 'MIRADO', source: 'none' as const, db, supabase };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawToken = String(searchParams.get('token') || '').trim();
  if (!rawToken || rawToken.length < 16) {
    return Response.json({ error: 'Token de convite inválido.' }, { status: 400 });
  }

  const { invitation, companyName } = await findInvitationByToken(rawToken);
  if (!invitation) {
    return Response.json({ error: 'Convite não encontrado ou revogado.' }, { status: 404 });
  }

  const expired = new Date(invitation.expires_at).getTime() < Date.now();
  const accepted = Boolean(invitation.accepted_at);

  return Response.json({
    email: invitation.email,
    role: invitation.role,
    companyName,
    expiresAt: invitation.expires_at,
    expired,
    accepted,
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const rawToken = String(body.token || '').trim();
  const name = String(body.name || '').trim();
  const password = String(body.password || '');

  if (!rawToken || rawToken.length < 16) {
    return Response.json({ error: 'Token de convite inválido.' }, { status: 400 });
  }
  if (!name || name.length < 2) {
    return Response.json({ error: 'Informe seu nome completo.' }, { status: 400 });
  }
  const pwdCheck = validatePasswordPolicy(password);
  if (!pwdCheck.valid) {
    return Response.json({ error: pwdCheck.message }, { status: 400 });
  }

  const { invitation, source, db, supabase } = await findInvitationByToken(rawToken);
  if (!invitation) {
    return Response.json({ error: 'Convite não encontrado ou revogado.' }, { status: 404 });
  }
  if (invitation.accepted_at) {
    return Response.json({ error: 'Este convite já foi utilizado.' }, { status: 409 });
  }
  if (new Date(invitation.expires_at).getTime() < Date.now()) {
    return Response.json({ error: 'Este convite expirou. Solicite um novo link ao administrador.' }, { status: 410 });
  }

  const now = new Date().toISOString();
  const mappedRole = mapSupabaseRoleToRbac(invitation.role);
  const rbacMatrix = buildRbacPresetMatrix(mappedRole.preset);
  const email = String(invitation.email).trim().toLowerCase();
  const tenantId = String(invitation.tenant_id);

  let resolvedUserId = 'u_inv_' + Date.now();

  if (source === 'supabase' && supabase) {
    let authUserId: string | null = null;
    let previousTenantId: string | null = null;
    let isBrandNewAuthUser = false;

    const { data: createdAuth, error: authErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        name,
        tenant_id: tenantId,
        atelier_id: invitation.atelier_id || undefined,
        role: mappedRole.supabaseRole,
        role_label: mappedRole.label,
        is_invited: true,
      },
    });

    if (createdAuth?.user?.id) {
      authUserId = createdAuth.user.id;
      isBrandNewAuthUser = true;
    } else if (authErr && authErr.message.toLowerCase().includes('already')) {
      authUserId = await findAuthUserIdByEmail(supabase, email);
      if (!authUserId) {
        return Response.json(
          { error: 'Não foi possível localizar a conta existente no Supabase Auth.' },
          { status: 400 }
        );
      }

      const { data: existingProf } = await supabase
        .from('profiles')
        .select('tenant_id, is_owner')
        .eq('id', authUserId)
        .maybeSingle();

      // Safety guard: do NOT silently hijack an active owner of a different real workspace
      if (existingProf?.is_owner && existingProf.tenant_id && existingProf.tenant_id !== tenantId) {
        return Response.json(
          {
            error:
              'Este e-mail já é administrador titular de outro ateliê. Utilize outro e-mail para aceitar este convite de equipe.',
          },
          { status: 409 }
        );
      }
      previousTenantId = existingProf?.tenant_id || null;

      const { error: updErr } = await supabase.auth.admin.updateUserById(authUserId, {
        password,
        email_confirm: true,
        user_metadata: {
          name,
          tenant_id: tenantId,
          atelier_id: invitation.atelier_id || undefined,
          role: mappedRole.supabaseRole,
          role_label: mappedRole.label,
          is_invited: true,
        },
      });
      if (updErr) {
        console.error('[api/invitations/accept] Erro ao atualizar usuário existente:', updErr.message);
        return Response.json({ error: `Falha ao ativar acesso: ${updErr.message}` }, { status: 400 });
      }
    } else if (authErr) {
      return Response.json({ error: `Falha ao criar conta: ${authErr.message}` }, { status: 400 });
    }

    if (!authUserId) {
      return Response.json({ error: 'Não foi possível registrar o usuário.' }, { status: 500 });
    }

    resolvedUserId = authUserId;

    // Atomically mark invitation accepted FIRST (prevents double-accept race condition)
    const { data: markedInvite, error: invUpdErr } = await supabase
      .from('invitations')
      .update({ accepted_at: now })
      .eq('id', invitation.id)
      .eq('tenant_id', tenantId)
      .is('accepted_at', null)
      .select('id')
      .maybeSingle();

    if (invUpdErr) {
      console.error('[api/invitations/accept] Erro ao marcar convite como aceito:', invUpdErr.message);
      return Response.json({ error: 'Erro ao concluir o aceite do convite.' }, { status: 500 });
    }
    if (!markedInvite?.id) {
      return Response.json({ error: 'Este convite já foi utilizado.' }, { status: 409 });
    }

    // Bind collaborator profile strictly to invited workspace with is_owner = false
    const { error: profErr } = await supabase.from('profiles').upsert(
      {
        id: authUserId,
        email,
        name,
        tenant_id: tenantId,
        atelier_id: invitation.atelier_id || null,
        role: mappedRole.supabaseRole,
        role_label: mappedRole.label,
        is_owner: false,
        is_active: true,
        rbac_preset: mappedRole.preset,
        rbac_matrix: rbacMatrix,
        suspended_at: null,
        removed_at: null,
      },
      { onConflict: 'id' }
    );
    if (profErr) {
      console.error('[api/invitations/accept] Erro ao gravar profile:', profErr.message);
      return Response.json(
        { error: `Erro ao vincular perfil ao ambiente: ${profErr.message}` },
        { status: 500 }
      );
    }

    // If a brand-new user somehow spawned an orphan tenant (e.g. older trigger), clean it up safely
    if (isBrandNewAuthUser && previousTenantId && previousTenantId !== tenantId) {
      await supabase.from('subscriptions').delete().eq('tenant_id', previousTenantId);
      await supabase.from('trial_eligibility').delete().eq('tenant_id', previousTenantId);
      await supabase.from('tenants').delete().eq('id', previousTenantId);
    }
  } else {
    invitation.accepted_at = now;
  }

  // Mirror in local runtime DB using the REAL Supabase Auth UUID
  const existingIdx = db.users.findIndex(
    (u: any) =>
      u.id === resolvedUserId ||
      (String(u.email || '').toLowerCase() === email && u.tenantId === tenantId)
  );
  const memberRecord = {
    id: resolvedUserId,
    tenantId,
    activeTenantId: tenantId,
    atelierId: invitation.atelier_id || null,
    name,
    username: email.split('@')[0],
    email,
    password: hashPassword(password),
    role: mappedRole.appRole,
    roleLabel: mappedRole.label,
    isAdmin: mappedRole.preset === 'admin',
    isOwner: false, // Never grant billing ownership to invited team members
    isActive: true,
    removedAt: undefined,
    rbacPreset: mappedRole.preset,
    rbacMatrix,
    permissions: {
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
      users: rbacMatrix.team.view,
    },
    createdAt: now,
  };

  if (existingIdx === -1) {
    db.users.push(memberRecord);
  } else {
    db.users[existingIdx] = {
      ...db.users[existingIdx],
      ...memberRecord,
    };
  }

  saveDb(db);
  writeAuditLog(
    db,
    email,
    'Convite aceito',
    `${name} (${email}) ingressou no ambiente com perfil ${mappedRole.preset} (isOwner: false).`,
    tenantId
  );

  return Response.json({
    accepted: true,
    userId: resolvedUserId,
    email,
    role: mappedRole.supabaseRole,
    roleLabel: mappedRole.label,
    isOwner: false,
  });
}
