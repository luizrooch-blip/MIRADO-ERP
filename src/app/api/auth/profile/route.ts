import { authenticateRequestAsync, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import { isUuid } from '../../../../lib/stripe/service';

export async function GET(request: Request) {
  const { user: reqUser, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const user = db.users.find((u) => u.id === reqUser.id);
  if (!user) {
    return Response.json({
      id: reqUser.id,
      name: reqUser.name,
      username: reqUser.username,
      email: reqUser.email,
      role: reqUser.role,
      tenantId,
      isOwner: Boolean(reqUser.isOwner),
      isAdmin: Boolean(reqUser.isAdmin),
      rbacPreset: reqUser.rbacPreset,
      rbacMatrix: reqUser.rbacMatrix,
      photo: '',
      preferences: { theme: 'light', language: 'pt-BR' },
    });
  }

  return Response.json({
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: reqUser.role || user.role,
    tenantId: reqUser.tenantId || user.tenantId || tenantId,
    isOwner: Boolean(reqUser.isOwner ?? user.isOwner),
    isAdmin: Boolean(reqUser.isAdmin ?? user.isAdmin),
    rbacPreset: reqUser.rbacPreset || user.rbacPreset,
    rbacMatrix: reqUser.rbacMatrix || user.rbacMatrix,
    photo: user.photo,
    preferences: user.preferences,
  });
}

export async function PUT(request: Request) {
  const { user: reqUser, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const { name, photo, photoUrl, preferences } = await request.json().catch(() => ({}));
  const userIdx = db.users.findIndex((u) => u.id === reqUser.id);

  if (userIdx !== -1) {
    if (name) db.users[userIdx].name = name;
    if (photo !== undefined) db.users[userIdx].photo = photo;
    if (photoUrl !== undefined) db.users[userIdx].photoUrl = photoUrl;
    if (preferences) db.users[userIdx].preferences = { ...db.users[userIdx].preferences, ...preferences };
    saveDb(db);
  }

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin && isUuid(reqUser.id)) {
    const patch: Record<string, any> = {};
    if (name) patch.name = name;
    if (photoUrl !== undefined) patch.photo_url = photoUrl;
    if (Object.keys(patch).length > 0) {
      const { error: profErr } = await supabaseAdmin
        .from('profiles')
        .update(patch)
        .eq('id', reqUser.id);
      if (profErr) {
        console.error('[api/auth/profile] Erro ao atualizar profile no Supabase:', profErr.message);
      }
    }
  }

  writeAuditLog(db, reqUser.email, 'Perfil atualizado', 'Atualização dos dados cadastrais e preferências', tenantId || 'tenant_atelie_sagrado');

  if (userIdx !== -1) {
    const { password: _p, ...safeUser } = db.users[userIdx];
    return Response.json({ success: true, user: safeUser });
  }
  return Response.json({ success: true, user: { ...reqUser, ...(name ? { name } : {}) } });
}
