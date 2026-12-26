import { authenticateRequest, checkRole, requireBillingOwner } from '../../../../lib/server/erp-backend';
import { createStripeCheckoutSession } from '../../../../lib/stripe/service';
import type { BillingCycle } from '../../../../domain/types/auth';

const VALID_CYCLES = new Set<BillingCycle>(['monthly', 'quarterly', 'semiannual', 'annual']);

export async function POST(request: Request) {
  const { user, tenantId: authTenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const origin =
      request.headers.get('origin') ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'http://localhost:3000';

    const mode = body.mode === 'payment' ? 'payment' : 'subscription';
    // Collaborators must never contract or change the workspace subscription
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

    const result = await createStripeCheckoutSession({
      mode,
      tenantId: authTenantId,
      customerEmail: body.customerEmail || user.email,
      customerName: body.customerName || user.name,
      billingCycle,
      amountBrl: typeof body.amountBrl === 'number' ? body.amountBrl : undefined,
      description: body.description,
      receivableId: body.receivableId,
      orderId: body.orderId,
      successUrl:
        body.successUrl ||
        `${origin}/?checkout=success&cycle=${billingCycle}&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl:
        body.cancelUrl ||
        `${origin}/?checkout=cancelled&cycle=${billingCycle}`,
    });

    return Response.json({ success: true, ...result });
  } catch (error) {
    return Response.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao criar sessão de checkout Stripe.',
      },
      { status: 500 }
    );
  }
}
