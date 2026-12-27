import { cookies } from 'next/headers';
import { getDb, signJwt, verifyJwt } from '../../../../lib/server/erp-backend';
import { isSupabaseConfigured } from '../../../../lib/supabase/client';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';

export async function POST(request: Request) {
  const { refreshToken } = await request.json().catch(() => ({}));
  if (!refreshToken || typeof refreshToken !== 'string') {
    return Response.json({ error: 'Bad Request', message: 'Refresh token não fornecido.' }, { status: 400 });
  }

  // First attempt local HS256 JWT refresh
  const payload = verifyJwt(refreshToken);
  if (payload?.id) {
    const db = getDb();
    const user = db.users.find((u) => u.id === payload.id && u.isDeleted !== true);
    if (!user) {
      return Response.json({ error: 'Não encontrado', message: 'Usuário não encontrado.' }, { status: 404 });
    }
    if (user.isActive === false || user.removedAt) {
      return Response.json({ error: 'Acesso suspenso', message: 'Seu acesso está suspenso.' }, { status: 403 });
    }

    const userTenant = user.tenantId || 'tenant_atelie_sagrado';
    const newPayload = {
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

    return Response.json({
      provider: 'local',
      accessToken: signJwt(newPayload, 3600),
      refreshToken: signJwt({ id: user.id, tokenVersion: 1 }, 86400 * 7),
    });
  }

  // Otherwise refresh Supabase Auth session
  if (isSupabaseConfigured()) {
    try {
      const cookieStore = await cookies();
      const supabase = createSupabaseServerClient(cookieStore);
      const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
      if (error || !data.session) {
        return Response.json({ error: 'Sessão Expirada', message: error?.message || 'Refresh token inválido ou expirado.' }, { status: 403 });
      }
      return Response.json({
        provider: 'supabase',
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      });
    } catch {
      return Response.json({ error: 'Sessão Expirada', message: 'Falha ao renovar sessão Supabase.' }, { status: 403 });
    }
  }

  return Response.json({ error: 'Sessão Expirada', message: 'Refresh token inválido ou expirado.' }, { status: 403 });
}
