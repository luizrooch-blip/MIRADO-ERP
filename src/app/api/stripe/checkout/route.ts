import { authenticateRequestAsync, checkRole, requireBillingOwner } from '../../../../lib/server/erp-backend';
import { createStripeCheckoutSession } from '../../../../lib/stripe/service';
import type { BillingCycle } from '../../../../domain/types/auth';

const VALID_CYCLES = new Set<BillingCycle>(['monthly', 'quarterly', 'semiannual', 'annual']);

function resolveSafeRedirectUrl(
  rawUrl: unknown,
  fallbackUrl: string,
  allowedOrigin: string
): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallbackUrl;
  try {
    const parsed = new URL(rawUrl.trim());
    const allowed = new URL(allowedOrigin);
    if (parsed.origin === allowed.origin && (parsed.protocol === 'https:' || parsed.protocol === 'http:')) {
      return parsed.toString();
    }
  } catch {
    // ignore malformed URL
  }
  return fallbackUrl;
}

export async function POST(request: Request) {
  const { user, tenantId: authTenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json().catch(() => ({}));
    const requestOrigin = new URL(request.url).origin;
    const origin = (
      request.headers.get('origin') ||
      process.env.NEXT_PUBLIC_APP_URL ||
      requestOrigin
    ).replace(/\/$/, '');

    const mode = body.mode === 'payment' ? 'payment' : 'subscription';
    // Only the primary workspace owner may contract or change the subscription
    if (mode === 'subscription') {
      const ownerError = requireBillingOwner(user, db, authTenantId);
      if (ownerError) return ownerError;
    } else {
      const roleError = checkRole(user, ['VENDEDOR', 'ADMIN']);
      if (roleError) return roleError;
    }
    const requestedTenantId = body.tenantId ? String(body.tenantId) : authTenantId;
    if (requestedTenantId !== authTenantId) {
      return Response.json(
        { success: false, error: 'Isolamento Multi-Tenant: organização inválida para esta sessão.' },
        { status: 403 }
      );
    }

    const billingCycle: BillingCycle = VALID_CYCLES.has(body.billingCycle)
      ? body.billingCycle
      : 'monthly';

    const defaultSuccessUrl = `${origin}/?checkout=success&cycle=${billingCycle}&session_id={CHECKOUT_SESSION_ID}`;
    const defaultCancelUrl = `${origin}/?checkout=cancelled&cycle=${billingCycle}`;

    const result = await createStripeCheckoutSession({
      mode,
      tenantId: authTenantId,
      ownerUserId: user.id,
      customerEmail: body.customerEmail || user.email,
      customerName: body.customerName || user.name,
      billingCycle,
      amountBrl: typeof body.amountBrl === 'number' ? body.amountBrl : undefined,
      description: body.description,
      receivableId: body.receivableId,
      orderId: body.orderId,
      successUrl: resolveSafeRedirectUrl(body.successUrl, defaultSuccessUrl, origin),
      cancelUrl: resolveSafeRedirectUrl(body.cancelUrl, defaultCancelUrl, origin),
    });

    return Response.json({ success: true, ...result });
  } catch (error) {
    console.error('[api/stripe/checkout] Erro:', error);
    return Response.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao criar sessão de checkout Stripe.',
      },
      { status: 500 }
    );
  }
}
