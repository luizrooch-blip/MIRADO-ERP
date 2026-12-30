import { authenticateRequestAsync, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import { isUuid } from '../../../../lib/stripe/service';
import { validatePublicImageField } from '../../../../lib/security/fileValidation';

export async function GET(request: Request) {
  const { user: reqUser, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const user = db.users.find((u) => u.id === reqUser.id);
  const supabaseAdmin = createSupabaseAdminClient();
  let supaProfile: Record<string, any> | null = null;
  let supaMeta: Record<string, any> = {};

  if (supabaseAdmin && isUuid(reqUser.id)) {
    const [{ data: pRow }, authUserRes] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('name, email, phone, photo_url, role, role_label, tenant_id, is_owner, rbac_preset, rbac_matrix')
        .eq('id', reqUser.id)
        .maybeSingle(),
      supabaseAdmin.auth.admin.getUserById(reqUser.id).catch(() => ({ data: { user: null } })),
    ]);
    supaProfile = pRow || null;
    supaMeta = (authUserRes?.data?.user?.user_metadata as Record<string, any>) || {};
  }

  return Response.json({
    id: reqUser.id,
    name: supaProfile?.name || user?.name || reqUser.name,
    username: user?.username || reqUser.username,
    email: supaProfile?.email || user?.email || reqUser.email,
    phone: supaProfile?.phone || supaMeta.phone || user?.phone || '',
    companyName: supaMeta.company_name || (user as any)?.companyName || '',
    role: reqUser.role || user?.role,
    tenantId: reqUser.tenantId || user?.tenantId || tenantId,
    isOwner: Boolean(reqUser.isOwner ?? user?.isOwner),
    isAdmin: Boolean(reqUser.isAdmin ?? user?.isAdmin),
    rbacPreset: reqUser.rbacPreset || user?.rbacPreset,
    rbacMatrix: reqUser.rbacMatrix || user?.rbacMatrix,
    photo: user?.photo || '',
    photoUrl: supaProfile?.photo_url || supaMeta.avatar_url || user?.photoUrl || '',
    preferences: user?.preferences || { theme: 'light', language: 'pt-BR' },
  });
}

export async function PUT(request: Request) {
  const { user: reqUser, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const body = await request.json().catch(() => ({}));
  const rawName = typeof body.name === 'string' ? body.name.trim() : undefined;
  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : undefined;
  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : undefined;
  const rawCompanyName = typeof body.companyName === 'string' ? body.companyName.trim() : undefined;
  const rawPhoto = body.photo !== undefined ? String(body.photo || '') : undefined;
  const rawPhotoUrl = body.photoUrl !== undefined ? String(body.photoUrl || '') : undefined;
  const preferences = body.preferences && typeof body.preferences === 'object' ? body.preferences : undefined;

  if (rawName !== undefined && rawName.length < 2) {
    return Response.json(
      { error: 'Validação', message: 'O nome completo deve ter pelo menos 2 caracteres.' },
      { status: 400 }
    );
  }

  if (rawEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return Response.json(
      { error: 'Validação', message: 'Informe um endereço de e-mail válido.' },
      { status: 400 }
    );
  }

  let validatedPhotoUrl: string | undefined = undefined;
  if (rawPhotoUrl !== undefined) {
    if (rawPhotoUrl === '') {
      validatedPhotoUrl = '';
    } else if (rawPhotoUrl.startsWith('blob:')) {
      return Response.json(
        { error: 'Imagem inválida', message: 'Envie a imagem novamente pelo seletor de arquivos para salvá-la corretamente.' },
        { status: 400 }
      );
    } else {
      const check = validatePublicImageField(rawPhotoUrl, 2 * 1024 * 1024);
      if (!check.ok) {
        return Response.json({ error: 'Imagem inválida', message: check.message }, { status: 400 });
      }
      validatedPhotoUrl = check.value;
    }
  }

  const userIdx = db.users.findIndex((u) => u.id === reqUser.id);
  if (userIdx !== -1) {
    if (rawName !== undefined) db.users[userIdx].name = rawName;
    if (rawEmail !== undefined) db.users[userIdx].email = rawEmail;
    if (rawPhone !== undefined) db.users[userIdx].phone = rawPhone;
    if (rawCompanyName !== undefined) (db.users[userIdx] as any).companyName = rawCompanyName;
    if (rawPhoto !== undefined) db.users[userIdx].photo = rawPhoto;
    if (validatedPhotoUrl !== undefined) db.users[userIdx].photoUrl = validatedPhotoUrl;
    if (preferences) {
      db.users[userIdx].preferences = { ...db.users[userIdx].preferences, ...preferences };
    }
    saveDb(db);
  }

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin && isUuid(reqUser.id)) {
    const profilePatch: Record<string, any> = {};
    if (rawName !== undefined) profilePatch.name = rawName;
    if (rawPhone !== undefined) profilePatch.phone = rawPhone;
    if (validatedPhotoUrl !== undefined) profilePatch.photo_url = validatedPhotoUrl;

    if (Object.keys(profilePatch).length > 0) {
      const { error: profErr } = await supabaseAdmin
        .from('profiles')
        .update(profilePatch)
        .eq('id', reqUser.id);
      if (profErr) {
        console.error('[api/auth/profile] Erro ao atualizar profile no Supabase:', profErr.message);
        return Response.json(
          { error: 'DatabaseError', message: `Não foi possível atualizar o perfil no banco de dados: ${profErr.message}` },
          { status: 500 }
        );
      }
    }

    // Update Auth metadata so company_name, phone, name and avatar stay synchronized across reloads
    try {
      const { data: existingAuth } = await supabaseAdmin.auth.admin.getUserById(reqUser.id);
      const currentMeta = (existingAuth?.user?.user_metadata as Record<string, any>) || {};
      const nextMeta: Record<string, any> = { ...currentMeta };
      if (rawName !== undefined) {
        nextMeta.name = rawName;
        nextMeta.full_name = rawName;
      }
      if (rawPhone !== undefined) nextMeta.phone = rawPhone;
      if (rawCompanyName !== undefined) nextMeta.company_name = rawCompanyName;
      if (validatedPhotoUrl !== undefined && !validatedPhotoUrl.startsWith('data:')) {
        nextMeta.avatar_url = validatedPhotoUrl;
      }

      const authPatch: Record<string, any> = { user_metadata: nextMeta };
      if (
        rawEmail !== undefined &&
        existingAuth?.user?.email &&
        rawEmail !== existingAuth.user.email.toLowerCase()
      ) {
        authPatch.email = rawEmail;
      }

      const { error: authErr } = await supabaseAdmin.auth.admin.updateUserById(reqUser.id, authPatch);
      if (authErr) {
        console.error('[api/auth/profile] Erro ao atualizar auth metadata:', authErr.message);
        if (authPatch.email) {
          return Response.json(
            { error: 'AuthError', message: `Não foi possível atualizar o e-mail: ${authErr.message}` },
            { status: 400 }
          );
        }
      }
    } catch (err) {
      console.error('[api/auth/profile] Falha ao sincronizar auth metadata:', err);
    }
  }

  writeAuditLog(
    db,
    rawEmail || reqUser.email,
    'Perfil atualizado',
    'Atualização dos dados cadastrais e preferências do usuário',
    tenantId || 'tenant_atelie_sagrado'
  );

  const safeUpdated = {
    ...(userIdx !== -1 ? (() => { const { password: _p, ...rest } = db.users[userIdx]; return rest; })() : reqUser),
    ...(rawName !== undefined ? { name: rawName } : {}),
    ...(rawEmail !== undefined ? { email: rawEmail } : {}),
    ...(rawPhone !== undefined ? { phone: rawPhone } : {}),
    ...(rawCompanyName !== undefined ? { companyName: rawCompanyName } : {}),
    ...(validatedPhotoUrl !== undefined ? { photoUrl: validatedPhotoUrl } : {}),
    ...(preferences ? { preferences } : {}),
  };

  return Response.json({ success: true, user: safeUpdated });
}
