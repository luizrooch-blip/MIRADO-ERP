import { isSupabaseConfigured } from '../../../lib/supabase/client';
import { isSupabaseAdminConfigured } from '../../../lib/supabase/admin';
import { isStripeConfigured } from '../../../lib/stripe/client';
import { isResendConfigured } from '../../../lib/email/resend';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ready = {
    supabaseClient: isSupabaseConfigured(),
    supabaseAdmin: isSupabaseAdminConfigured(),
    jwtSecretConfigured: Boolean(process.env.JWT_SECRET),
    encryptionKeyConfigured: Boolean(process.env.ENCRYPTION_KEY),
  };

  return Response.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
    region: process.env.VERCEL_REGION || 'local',
    stack: {
      framework: 'Next.js 16 (App Router)',
      react: '19',
      runtime: 'Next.js API Routes + Server Components',
      ...ready,
      appUrlConfigured: Boolean(process.env.NEXT_PUBLIC_APP_URL),
      stripe: isStripeConfigured(),
      resend: isResendConfigured(),
      geminiOcr: Boolean(process.env.GEMINI_API_KEY),
      meshy3d: Boolean(process.env.MESHY_API_KEY),
      gatewayWebhook: Boolean(process.env.GATEWAY_WEBHOOK_SECRET),
      cronSecretConfigured: Boolean(process.env.CRON_SECRET),
      billingStrictMode: process.env.NODE_ENV === 'production' || isStripeConfigured(),
    },
  });
}
