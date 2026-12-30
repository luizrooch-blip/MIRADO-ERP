import { cookies } from 'next/headers';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '../../../lib/supabase/server';

export const dynamic = 'force-dynamic';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

function resolveSafeNext(rawNext: string | null, origin: string, host: string, type: EmailOtpType | null): string {
  const fallback = type === 'recovery' ? '/reset-password' : '/';
  if (!rawNext) return fallback;
  try {
    const parsed = new URL(rawNext, origin);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.host === host &&
      !parsed.pathname.startsWith('//') &&
      !parsed.pathname.startsWith('/\\')
    ) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // ignore malformed URL
  }
  return fallback;
}

/**
 * Official Next.js SSR Supabase Auth token_hash exchange endpoint (/auth/confirm).
 * Supports default & PKCE email templates for password recovery, signup confirmation,
 * magic links, and team invitations without custom SMTP.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const rawType = requestUrl.searchParams.get('type') as EmailOtpType | null;
  const type = rawType && ALLOWED_OTP_TYPES.has(rawType) ? rawType : null;
  const next = resolveSafeNext(
    requestUrl.searchParams.get('next'),
    requestUrl.origin,
    requestUrl.host,
    type
  );

  if (tokenHash && type) {
    try {
      const cookieStore = await cookies();
      const supabase = createSupabaseServerClient(cookieStore);
      const { error } = await supabase.auth.verifyOtp({
        type,
        token_hash: tokenHash,
      });

      if (!error) {
        return Response.redirect(new URL(next, requestUrl.origin));
      }
    } catch (err) {
      console.error('[auth/confirm] Erro ao validar token_hash:', err);
    }
  }

  const errorMode = type === 'recovery' ? 'recover' : 'login';
  return Response.redirect(
    new URL(`/auth?mode=${errorMode}&error_code=otp_expired`, requestUrl.origin)
  );
}
