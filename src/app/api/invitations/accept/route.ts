import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import {
  getDb,
  hashPassword,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import { buildRbacPresetMatrix, type RbacPresetId } from '../../../../domain/types/rbac';

export const dynamic = 'force-dynamic';

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function mapRoleToPreset(role: string): { appRole: string; preset: RbacPresetId } {
  switch (String(role || '').toLowerCase()) {
    case 'admin':
      return { appRole: 'ADMIN', preset: 'admin' };
    case 'manager':
      return { appRole: 'GERENTE', preset: 'manager' };
    case 'seller':
      return { appRole: 'VENDEDOR', preset: 'commercial' };
    case 'stockist':
      return { appRole: 'ESTOQUISTA', preset: 'stockist' };
    case 'artisan':
      return { appRole: 'PRODUÇÃO', preset: 'production' };
    default:
      return { appRole: 'VISUALIZADOR', preset: 'custom' };
  }
}

async function findInvitationByToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const supabase = createSupabaseAdminClient();
  const db = await getDb();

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
  if (password.length < 8) {
    return Response.json({ error: 'A senha deve ter pelo menos 8 caracteres.' }, { status: 400 });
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
  const { appRole, preset } = mapRoleToPreset(invitation.role);
  const rbacMatrix = buildRbacPresetMatrix(preset);
  const email = String(invitation.email).trim().toLowerCase();
  const tenantId = String(invitation.tenant_id);

  // Sync Supabase Auth user when configured
  if (source === 'supabase' && supabase) {
    const { data: createdAuth, error: authErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, tenant_id: tenantId, role: invitation.role },
    });

    if (authErr && !authErr.message.toLowerCase().includes('already')) {
      return Response.json({ error: `Falha ao criar conta: ${authErr.message}` }, { status: 400 });
    }

    if (createdAuth?.user?.id) {
      await supabase.from('profiles').upsert(
        {
          id: createdAuth.user.id,
          email,
          name,
          tenant_id: tenantId,
          atelier_id: invitation.atelier_id || null,
          role: invitation.role,
          is_owner: false,
          is_active: true,
          rbac_preset: preset,
          rbac_matrix: rbacMatrix,
        },
        { onConflict: 'id' }
      );
    }

    await supabase
      .from('invitations')
      .update({ accepted_at: now })
      .eq('id', invitation.id)
      .eq('tenant_id', tenantId);
  } else {
    invitation.accepted_at = now;
  }

  // Mirror in local runtime DB for immediate login & permissions enforcement
  const existingIdx = db.users.findIndex(
    (u: any) => String(u.email).toLowerCase() === email && u.tenantId === tenantId
  );
  if (existingIdx === -1) {
    db.users.push({
      id: 'u_inv_' + Date.now(),
      tenantId,
      activeTenantId: tenantId,
      atelierId: invitation.atelier_id || null,
      name,
      username: email.split('@')[0],
      email,
      password: hashPassword(password),
      role: appRole,
      isAdmin: preset === 'admin',
      isOwner: false,
      isActive: true,
      rbacPreset: preset,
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
    });
  } else {
    db.users[existingIdx] = {
      ...db.users[existingIdx],
      name,
      password: hashPassword(password),
      isActive: true,
      removedAt: undefined,
      role: appRole,
      rbacPreset: preset,
      rbacMatrix,
    };
  }

  await saveDb(db);
  await writeAuditLog(
    db,
    email,
    'Convite aceito',
    `${name} (${email}) ingressou no ambiente com perfil ${preset}.`,
    tenantId
  );

  return Response.json({ accepted: true, email, role: invitation.role });
}
