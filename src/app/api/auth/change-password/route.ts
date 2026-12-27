import { createClient } from '@supabase/supabase-js';
import {
  authenticateRequestAsync,
  hashPassword,
  saveDb,
  validatePasswordPolicy,
  verifyPassword,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import { isUuid } from '../../../../lib/stripe/service';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const { currentPassword, newPassword } = await request.json().catch(() => ({}));
  if (!currentPassword || typeof currentPassword !== 'string') {
    return Response.json({ error: 'Bad Request', message: 'Senha atual e nova senha são obrigatórias.' }, { status: 400 });
  }
  const pwdCheck = validatePasswordPolicy(newPassword);
  if (!pwdCheck.valid) {
    return Response.json({ error: 'Validation', message: pwdCheck.message }, { status: 400 });
  }

  const supabaseAdmin = createSupabaseAdminClient();
  const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supaAnon =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  if (supabaseAdmin && isUuid(user.id) && supaUrl && supaAnon) {
    const verifier = createClient(supaUrl, supaAnon, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: verifyErr } = await verifier.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (verifyErr) {
      return Response.json({ error: 'InvalidPassword', message: 'A senha atual informada está incorreta.' }, { status: 400 });
    }
    const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      password: newPassword,
    });
    if (updErr) {
      return Response.json({ error: 'AuthError', message: updErr.message }, { status: 500 });
    }

    const userIdx = db.users.findIndex((u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase());
    if (userIdx !== -1) {
      db.users[userIdx].password = hashPassword(newPassword);
      saveDb(db);
    }

    writeAuditLog(db, user.email, 'Senha Alterada', 'Senha alterada pelo próprio usuário (Supabase Auth).', tenantId);
    return Response.json({ success: true, message: 'Senha alterada com sucesso.' });
  }

  const userIdx = db.users.findIndex((u) => u.id === user.id);
  if (userIdx === -1) {
    return Response.json({ error: 'NotFound', message: 'Usuário não localizado.' }, { status: 404 });
  }

  const verification = verifyPassword(currentPassword, db.users[userIdx].password);
  if (!verification.valid) {
    return Response.json({ error: 'InvalidPassword', message: 'A senha atual informada está incorreta.' }, { status: 400 });
  }

  db.users[userIdx].password = hashPassword(newPassword);
  saveDb(db);
  writeAuditLog(db, user.email, 'Senha Alterada', 'Senha alterada pelo próprio usuário.', tenantId);

  return Response.json({ success: true, message: 'Senha alterada com sucesso.' });
}
