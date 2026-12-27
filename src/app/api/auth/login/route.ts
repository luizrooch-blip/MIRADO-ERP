import { cookies } from 'next/headers';
import {
  getDb,
  hashPassword,
  mapSupabaseRoleToRbac,
  saveDb,
  signJwt,
  verifyPassword,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import { isSupabaseConfigured } from '../../../../lib/supabase/client';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import { buildRbacPresetMatrix, type RbacPresetId } from '../../../../domain/types/rbac';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const { email, username, emailOrUsername, password } = body;
  const loginIdentifier = String(emailOrUsername || email || username || '').trim();

  if (!loginIdentifier || !password || typeof password !== 'string') {
    return Response.json(
      { error: 'Bad Request', message: 'Identificador (e-mail ou usuário) e senha são obrigatórios.' },
      { status: 400 }
    );
  }

  const db = getDb();

  // Authoritative Supabase Auth path when configured and identifier is an email
  if (isSupabaseConfigured() && loginIdentifier.includes('@')) {
    try {
      const cookieStore = await cookies();
      const supabase = createSupabaseServerClient(cookieStore);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginIdentifier.toLowerCase(),
        password,
      });

      if (error || !data.user || !data.session) {
        return Response.json(
          { error: 'Não autorizado', message: error?.message || 'Credenciais inválidas.' },
          { status: 401 }
        );
      }

      const supabaseAdmin = createSupabaseAdminClient() || supabase;
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('tenant_id, role, role_label, is_owner, is_active, name, photo_url, rbac_preset, rbac_matrix, suspended_at, removed_at')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profile && (profile.is_active === false || profile.suspended_at || profile.removed_at)) {
        await supabase.auth.signOut();
        return Response.json(
          { error: 'Acesso suspenso', message: 'Seu acesso a este ambiente foi suspenso pelo administrador.' },
          { status: 403 }
        );
      }

      const tenantId = profile?.tenant_id || data.user.user_metadata?.tenant_id || '';
      const mapped = mapSupabaseRoleToRbac(profile?.role || (profile?.is_owner ? 'admin' : 'viewer'));
      const preset = (profile?.rbac_preset || (profile?.is_owner ? 'admin' : mapped.preset)) as RbacPresetId;
      const hasMatrix =
        profile?.rbac_matrix &&
        typeof profile.rbac_matrix === 'object' &&
        Object.keys(profile.rbac_matrix).length > 0;
      const rbacMatrix = hasMatrix ? profile!.rbac_matrix : buildRbacPresetMatrix(preset);
      const userEmail = String(data.user.email || loginIdentifier).toLowerCase();

      writeAuditLog(
        db,
        userEmail,
        'Login efetuado (Supabase)',
        `Acesso como ${mapped.appRole} (owner: ${Boolean(profile?.is_owner)}) na organização ${tenantId}`,
        tenantId || 'tenant_atelie_sagrado'
      );

      return Response.json({
        provider: 'supabase',
        user: {
          id: data.user.id,
          name: profile?.name || data.user.user_metadata?.name || userEmail.split('@')[0],
          username: data.user.user_metadata?.username || userEmail.split('@')[0],
          email: userEmail,
          role: profile?.is_owner ? 'ADMIN' : mapped.appRole,
          roleLabel: profile?.role_label || mapped.label,
          isOwner: Boolean(profile?.is_owner),
          isAdmin: Boolean(profile?.is_owner || mapped.appRole === 'ADMIN'),
          tenantId,
          activeTenantId: tenantId,
          photoUrl: profile?.photo_url || '',
          rbacPreset: preset,
          rbacMatrix,
        },
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      });
    } catch (err) {
      console.error('[api/auth/login] Erro Supabase Auth:', err);
      return Response.json(
        { error: 'Não autorizado', message: 'Falha ao autenticar no Supabase Auth.' },
        { status: 401 }
      );
    }
  }

  // Local fallback path (offline mode / legacy non-email username)
  const userIdx = db.users.findIndex(
    (u) =>
      u.isDeleted !== true &&
      ((u.email && u.email.toLowerCase() === loginIdentifier.toLowerCase()) ||
        (u.username && u.username.toLowerCase() === loginIdentifier.toLowerCase()))
  );
  const user = userIdx !== -1 ? db.users[userIdx] : null;
  if (user && (user.isActive === false || user.removedAt)) {
    return Response.json(
      { error: 'Acesso suspenso', message: 'Seu acesso a este ambiente foi suspenso ou encerrado pelo administrador.' },
      { status: 403 }
    );
  }

  const verification = user ? verifyPassword(password, user.password) : { valid: false, needsRehash: false };

  if (!user || !verification.valid) {
    return Response.json(
      { error: 'Não autorizado', message: 'Credenciais inválidas. Verifique seu e-mail/usuário e senha.' },
      { status: 401 }
    );
  }

  if (verification.needsRehash) {
    db.users[userIdx].password = hashPassword(password);
    saveDb(db);
  }

  const userTenant = user.tenantId || 'tenant_atelie_sagrado';
  const payload = {
    id: user.id,
    name: user.name,
    username: user.username || user.name,
    email: user.email,
    role: user.role,
    isOwner: Boolean(user.isOwner),
    isAdmin: Boolean(user.isAdmin || String(user.role).toUpperCase() === 'ADMIN'),
    tenantId: userTenant,
    activeTenantId: userTenant,
  };

  const accessToken = signJwt(payload, 3600);
  const refreshToken = signJwt({ id: user.id, tokenVersion: 1 }, 86400 * 7);

  writeAuditLog(db, user.email, 'Login efetuado', `Acesso ao sistema como ${user.role} na organização ${userTenant}`, userTenant);

  return Response.json({
    provider: 'local',
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      isOwner: Boolean(user.isOwner),
      isAdmin: Boolean(user.isAdmin || String(user.role).toUpperCase() === 'ADMIN'),
      tenantId: userTenant,
      activeTenantId: userTenant,
      photo: user.photo,
      preferences: user.preferences,
      rbacPreset: user.rbacPreset,
      rbacMatrix: user.rbacMatrix,
    },
    accessToken,
    refreshToken,
  });
}
