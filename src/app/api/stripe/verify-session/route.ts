import { authenticateRequestAsync, requireBillingOwner } from '../../../../lib/server/erp-backend';
import { confirmAndSyncStripeCheckoutSession } from '../../../../lib/stripe/service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const ownerError = requireBillingOwner(user, db, tenantId);
  if (ownerError) return ownerError;

  try {
    const body = await request.json().catch(() => ({}));
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';

    if (!sessionId || !sessionId.startsWith('cs_')) {
      return Response.json(
        { success: false, error: 'sessionId do checkout Stripe inválido ou ausente.' },
        { status: 400 }
      );
    }

    const result = await confirmAndSyncStripeCheckoutSession(sessionId, tenantId);
    return Response.json({ success: true, ...result });
  } catch (error) {
    console.error('[api/stripe/verify-session] Erro:', error);
    return Response.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao confirmar sessão do Stripe.',
      },
      { status: 500 }
    );
  }
}
