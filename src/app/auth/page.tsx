import React from 'react';
import { ErpClientShell } from '../../components/ErpClientShell';
import { isSupabaseConfigured } from '../../lib/supabase/client';
import { isStripeConfigured } from '../../lib/stripe/client';
import { isResendConfigured } from '../../lib/email/resend';
import type { BillingCycle } from '../../domain/types/auth';

export const dynamic = 'force-dynamic';

const VALID_CYCLES = new Set<BillingCycle>(['monthly', 'quarterly', 'semiannual', 'annual']);
const VALID_MODES = new Set(['login', 'register', 'recover', 'verify', 'reset']);

export default async function AuthRoutePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolved = searchParams ? await searchParams : {};
  const rawMode = typeof resolved.mode === 'string' ? resolved.mode : 'login';
  const rawCycle = typeof resolved.cycle === 'string' ? resolved.cycle : 'semiannual';

  const initialAuthMode = (VALID_MODES.has(rawMode) ? rawMode : 'login') as
    | 'login'
    | 'register'
    | 'recover'
    | 'verify'
    | 'reset';
  const initialBillingCycle = (
    VALID_CYCLES.has(rawCycle as BillingCycle) ? rawCycle : 'semiannual'
  ) as BillingCycle;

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
      initialAuthMode={initialAuthMode}
      initialBillingCycle={initialBillingCycle}
    />
  );
}
