import crypto from 'crypto';
import { getDb, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { isResendConfigured, sendTransactionalEmail } from '../../../../lib/email/resend';
import { passwordResetEmailTemplate } from '../../../../lib/email/templates';
import { isSupabaseConfigured } from '../../../../lib/supabase/client';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';

export async function POST(request: Request) {
  const { email } = await request.json().catch(() => ({}));
  if (!email || typeof email !== 'string') {
    return Response.json({ error: 'Bad Request', message: 'E-mail é obrigatório para recuperação de senha.' }, { status: 400 });
  }

  const db = getDb();
  const cleanEmail = email.trim().toLowerCase();

  // Trigger Supabase Auth recovery email when configured (anti-enumeration preserved)
  if (isSupabaseConfigured()) {
    try {
      const headerOrigin = request.headers.get('origin');
      const forwardedHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
      const forwardedProto = request.headers.get('x-forwarded-proto') || 'https';
      const origin = (
        (headerOrigin && headerOrigin.startsWith('http') ? headerOrigin : '') ||
        (forwardedHost ? `${forwardedProto}://${forwardedHost}` : '') ||
        process.env.NEXT_PUBLIC_APP_URL ||
        'http://localhost:3000'
      ).replace(/\/$/, '');
      const supabase = createSupabaseServerClient();
      await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${origin}/reset-password`,
      });
    } catch {
      // Never disclose account existence
    }
  }

  const user = db.users.find((u) => u.isDeleted !== true && u.email && u.email.toLowerCase() === cleanEmail);
  const resetCode = 'REC-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const expiresAt = Date.now() + 15 * 60 * 1000;

  db.passwordResetTokens = db.passwordResetTokens.filter((t) => t.email.toLowerCase() !== cleanEmail);
  if (user) {
    db.passwordResetTokens.push({ email: cleanEmail, userId: user.id, token: resetCode, expiresAt, used: false });
    saveDb(db);
    writeAuditLog(
      db,
      cleanEmail,
      'Recuperação Solicitada',
      'Solicitação de recuperação de senha registrada com validade de 15 minutos.',
      user.tenantId || 'tenant_atelie_sagrado'
    );

    if (isResendConfigured()) {
      try {
        const tpl = passwordResetEmailTemplate({ resetCode, email: cleanEmail });
        await sendTransactionalEmail({
          to: cleanEmail,
          subject: tpl.subject,
          html: tpl.html,
        });
      } catch {
        // Email transport errors must not reveal account existence
      }
    }
  }

  return Response.json({
    success: true,
    message: `Se o e-mail ${cleanEmail} estiver cadastrado no MIRADO, você receberá as instruções de recuperação em sua caixa de entrada.`,
  });
}
