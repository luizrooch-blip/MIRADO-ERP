import React from 'react';
import { ErpClientShell } from '../../components/ErpClientShell';
import { isSupabaseConfigured } from '../../lib/supabase/client';
import { isStripeConfigured } from '../../lib/stripe/client';
import { isResendConfigured } from '../../lib/email/resend';

export const dynamic = 'force-dynamic';

export default function ResetPasswordPage() {
  const stackCapabilities = {
    supabase: isSupabaseConfigured(),
    stripe: isStripeConfigured(),
    resend: isResendConfigured(),
    geminiOcr: Boolean(process.env.GEMINI_API_KEY),
  };

  return (
    <ErpClientShell
      stackCapabilities={stackCapabilities}
      initialScreen="auth"
      initialAuthMode="reset"
    />
  );
}
