import { Resend } from 'resend';

let resendInstance: Resend | null = null;

/**
 * Returns true only when custom transactional email via Resend is explicitly active.
 * When EMAIL_PROVIDER=supabase (default), the system uses Supabase Auth's built-in
 * email service without custom SMTP or Resend.
 */
export function isResendConfigured(): boolean {
  const provider = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  if (provider === 'supabase') {
    return false;
  }
  const key = process.env.RESEND_API_KEY?.trim();
  return Boolean(key && key.startsWith('re_'));
}

export function getResendClient(): Resend | null {
  if (!isResendConfigured()) {
    return null;
  }
  if (!resendInstance) {
    resendInstance = new Resend(process.env.RESEND_API_KEY!.trim());
  }
  return resendInstance;
}

/**
 * Translates raw Supabase Auth built-in email errors (no custom SMTP) into clear pt-BR messages.
 */
export function translateSupabaseEmailError(rawMessage?: string | null): string {
  const msg = String(rawMessage || '').trim();
  const lower = msg.toLowerCase();

  if (!msg) {
    return 'Não foi possível disparar o e-mail pelo provedor padrão da Supabase.';
  }
  if (lower.includes('rate limit') || lower.includes('over_email_send_rate_limit') || lower.includes('for security purposes')) {
    return 'Limite temporário do e-mail padrão da Supabase atingido (sem SMTP customizado o limite é reduzido por hora). Aguarde alguns minutos e tente novamente.';
  }
  if (lower.includes('not authorized') || lower.includes('authorized') || lower.includes('organization')) {
    return 'No modo de e-mail padrão da Supabase (sem SMTP customizado), o envio automático só entrega para e-mails membros da organização do projeto Supabase.';
  }
  if (lower.includes('already been registered') || lower.includes('already registered') || lower.includes('user already exists')) {
    return 'Este e-mail já possui conta no Supabase Auth; utilize o link direto de convite abaixo para vincular o acesso.';
  }
  if (lower.includes('error sending invite email') || lower.includes('error sending recovery email')) {
    return 'O provedor de e-mail padrão da Supabase (sem SMTP customizado) recusou o disparo externo (limite por hora ou destinatário fora da organização do projeto).';
  }
  return msg;
}

export interface SendEmailPayload {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
}

export interface SendEmailResult {
  success: boolean;
  provider: 'resend' | 'sandbox';
  id?: string;
  error?: string;
}

export async function sendTransactionalEmail(payload: SendEmailPayload): Promise<SendEmailResult> {
  const resend = getResendClient();
  const from = process.env.RESEND_FROM_EMAIL || 'MIRADO ERP <onboarding@resend.dev>';

  if (!resend) {
    return {
      success: true,
      provider: 'sandbox',
      id: `supabase_default_noop_${Date.now()}`,
    };
  }

  try {
    const { data, error } = await resend.emails.send({
      from,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      replyTo: payload.replyTo,
    });

    if (error) {
      return {
        success: false,
        provider: 'resend',
        error: error.message,
      };
    }

    return {
      success: true,
      provider: 'resend',
      id: data?.id,
    };
  } catch (err) {
    return {
      success: false,
      provider: 'resend',
      error: err instanceof Error ? err.message : 'Erro ao enviar e-mail via Resend.',
    };
  }
}
