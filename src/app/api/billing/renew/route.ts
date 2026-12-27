import { authenticateRequestAsync, requireBillingOwner, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { BillingService } from '../../../../domain/billing/BillingService';
import { isStripeConfigured } from '../../../../lib/stripe/client';
import { syncSubscriptionToSupabase } from '../../../../lib/stripe/service';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const ownerError = requireBillingOwner(user, db, tenantId);
  if (ownerError) return ownerError;

  // Never allow activating/renewing without payment in production or when Stripe is configured
  if (process.env.NODE_ENV === 'production' || isStripeConfigured()) {
    return Response.json(
      {
        error: 'Checkout obrigatório',
        requiresCheckout: true,
        checkoutEndpoint: '/api/stripe/checkout',
        message: 'A renovação da assinatura deve ser concluída via Stripe Checkout para confirmar o pagamento.',
      },
      { status: 402 }
    );
  }

  const { cycle } = await request.json().catch(() => ({}));
  let subIdx = db.subscriptions.findIndex((s) => s.organizationId === tenantId);
  if (subIdx === -1) {
    db.subscriptions.push(BillingService.createInitialSubscription(tenantId, 'basic' as any));
    subIdx = db.subscriptions.length - 1;
  }

  db.subscriptions[subIdx] = BillingService.renew(db.subscriptions[subIdx], cycle);
  const renewedSub = db.subscriptions[subIdx];
  const tenant = db.tenants.find((t) => t.id === tenantId);
  if (tenant) tenant.status = 'active';
  saveDb(db);

  await syncSubscriptionToSupabase({
    tenantId,
    tenantName: tenant?.name || user.name || 'Ateliê MIRADO',
    tenantEmail: tenant?.email || user.email,
    tenantSlug: tenant?.slug,
    tenantStatus: 'active',
    ownerUserId: tenant?.ownerId || user.id,
    planId: renewedSub.planId || 'basic',
    status: 'active',
    canonicalStatus: 'ACTIVE',
    billingCycle: renewedSub.billingCycle || 'monthly',
    priceBrl: Number(renewedSub.price ?? 0),
    stripeCustomerId: renewedSub.providerCustomerId || null,
    stripeSubscriptionId: renewedSub.providerSubscriptionId || null,
    currentPeriodStart: renewedSub.currentPeriodStart,
    currentPeriodEnd: renewedSub.currentPeriodEnd,
    trialUsed: true,
    cancelAtPeriodEnd: false,
    reactivatedAt: renewedSub.reactivatedAt || new Date().toISOString(),
  });

  writeAuditLog(db, user.email, 'Assinatura Renovada (Sandbox)', `Renovação sandbox para ciclo ${cycle || renewedSub.billingCycle} na organização ${tenantId}`, tenantId);
  return Response.json({
    success: true,
    sandbox: true,
    subscription: renewedSub,
    message: 'Assinatura renovada em modo sandbox (Stripe não configurada).',
  });
}
