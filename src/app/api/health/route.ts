import { isSupabaseConfigured } from '../../../lib/supabase/client';
import { isSupabaseAdminConfigured } from '../../../lib/supabase/admin';
import { isStripeConfigured } from '../../../lib/stripe/client';
import { isResendConfigured } from '../../../lib/email/resend';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    stack: {
      framework: 'Next.js 14 (App Router)',
      react: '18',
      runtime: 'Next.js API Routes + Server Components',
      supabaseClient: isSupabaseConfigured(),
      supabaseAdmin: isSupabaseAdminConfigured(),
      stripe: isStripeConfigured(),
      resend: isResendConfigured(),
      geminiOcr: Boolean(process.env.GEMINI_API_KEY),
      meshy3d: Boolean(process.env.MESHY_API_KEY),
      gatewayWebhook: Boolean(process.env.GATEWAY_WEBHOOK_SECRET),
    },
  });
}
