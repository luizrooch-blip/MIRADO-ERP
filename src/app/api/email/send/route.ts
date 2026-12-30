import { authenticateRequestAsync, checkRole, checkSubscriptionAccessAsync } from '../../../../lib/server/erp-backend';
import {
  isResendConfigured,
  sendTransactionalEmail,
  translateSupabaseEmailError,
} from '../../../../lib/email/resend';
import { isSupabaseConfigured } from '../../../../lib/supabase/client';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';
import {
  welcomeEmailTemplate,
  orderConfirmationEmailTemplate,
  passwordResetEmailTemplate,
  subscriptionRenewedEmailTemplate,
} from '../../../../lib/email/templates';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  try {
    const body = await request.json();
    const { to, template, data, subject, html } = body;

    if (!to) {
      return Response.json(
        { success: false, error: 'Destinatário (to) é obrigatório.' },
        { status: 400 }
      );
    }

    let finalSubject = subject as string | undefined;
    let finalHtml = html as string | undefined;

    if (template === 'welcome') {
      const tpl = welcomeEmailTemplate(data || { name: 'Artesão', atelierName: 'Seu Ateliê' });
      finalSubject = tpl.subject;
      finalHtml = tpl.html;
    } else if (template === 'order_confirmation') {
      const tpl = orderConfirmationEmailTemplate(
        data || { clientName: 'Cliente', orderNumber: '0001', totalFormatted: 'R$ 0,00' }
      );
      finalSubject = tpl.subject;
      finalHtml = tpl.html;
    } else if (template === 'password_reset') {
      const tpl = passwordResetEmailTemplate(data || { resetCode: 'REC-0000', email: String(to) });
      finalSubject = tpl.subject;
      finalHtml = tpl.html;
    } else if (template === 'subscription_renewed') {
      const tpl = subscriptionRenewedEmailTemplate(
        data || {
          atelierName: 'Seu Ateliê',
          cycleLabel: 'Mensal',
          amountFormatted: 'R$ 49,90',
          nextRenewalDate: '--/--/----',
        }
      );
      finalSubject = tpl.subject;
      finalHtml = tpl.html;
    }

    if (!finalSubject || !finalHtml) {
      return Response.json(
        { success: false, error: 'Informe um template válido ou subject + html.' },
        { status: 400 }
      );
    }

    if (!isResendConfigured() && isSupabaseConfigured() && template === 'password_reset') {
      const origin = (
        request.headers.get('origin') ||
        process.env.NEXT_PUBLIC_APP_URL ||
        'http://localhost:3000'
      ).replace(/\/$/, '');
      const supabase = createSupabaseServerClient();
      const targetEmail = Array.isArray(to) ? String(to[0] || '').trim() : String(to).trim();
      const { error: supaErr } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: `${origin}/reset-password`,
      });
      if (supaErr) {
        return Response.json(
          {
            success: false,
            provider: 'supabase',
            error: translateSupabaseEmailError(supaErr.message),
          },
          { status: 429 }
        );
      }
      return Response.json({ success: true, provider: 'supabase' }, { status: 200 });
    }

    const result = await sendTransactionalEmail({
      to,
      subject: finalSubject,
      html: finalHtml,
    });

    return Response.json(result, { status: result.success ? 200 : 500 });
  } catch (error) {
    return Response.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao processar envio de e-mail.',
      },
      { status: 500 }
    );
  }
}
