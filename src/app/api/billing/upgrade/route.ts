import { authenticateRequestAsync, requireBillingOwner, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { getPlanById } from '../../../../domain/billing/plans';
import { BillingService } from '../../../../domain/billing/BillingService';
import { isStripeConfigured } from '../../../../lib/stripe/client';
import { syncSubscriptionToSupabase } from '../../../../lib/stripe/service';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const ownerError = requireBillingOwner(user, db, tenantId);
  if (ownerError) return ownerError;

  // Never allow bypassing Stripe payment in production or when Stripe is configured
  if (process.env.NODE_ENV === 'production' || isStripeConfigured()) {
    return Response.json(
      {
        error: 'Checkout obrigatório',
        requiresCheckout: true,
        checkoutEndpoint: '/api/stripe/checkout',
        message: 'Para alterar ou ativar seu plano, conclua o pagamento seguro através do Stripe Checkout.',
      },
      { status: 402 }
    );
  }

  const { planId, billingCycle } = await request.json().catch(() => ({}));
  if (!planId) {
    return Response.json({ error: 'Bad Request', message: 'Identificador do plano é obrigatório.' }, { status: 400 });
  }

  const subIdx = db.subscriptions.findIndex((s) => s.organizationId === tenantId);
  const currentSub = subIdx !== -1 ? db.subscriptions[subIdx] : BillingService.createInitialSubscription(tenantId, 'free_trial');
  const upgraded = BillingService.upgradeSubscription(currentSub, planId, billingCycle || currentSub.billingCycle || 'monthly');

  if (subIdx !== -1) db.subscriptions[subIdx] = upgraded;
  else db.subscriptions.push(upgraded);

  const tenant = db.tenants.find((t) => t.id === tenantId);
  if (tenant) {
    tenant.planId = planId;
    tenant.status = 'active';
  }

  saveDb(db);
  await syncSubscriptionToSupabase({
    tenantId,
    tenantName: tenant?.name || user.name || 'Ateliê MIRADO',
    tenantEmail: tenant?.email || user.email,
    tenantSlug: tenant?.slug,
    tenantStatus: 'active',
    ownerUserId: tenant?.ownerId || user.id,
    planId,
    status: 'active',
    canonicalStatus: 'ACTIVE',
    billingCycle: upgraded.billingCycle || 'monthly',
    priceBrl: Number(upgraded.price ?? 0),
    stripeCustomerId: upgraded.providerCustomerId || null,
    stripeSubscriptionId: upgraded.providerSubscriptionId || null,
    currentPeriodStart: upgraded.currentPeriodStart,
    currentPeriodEnd: upgraded.currentPeriodEnd,
    trialUsed: true,
    cancelAtPeriodEnd: false,
    reactivatedAt: upgraded.reactivatedAt || null,
  });

  writeAuditLog(db, user.email, 'Plano Atualizado (Sandbox)', `Upgrade em modo sandbox da organização ${tenantId} para o plano ${planId}`, tenantId);
  return Response.json({
    success: true,
    sandbox: true,
    subscription: upgraded,
    plan: getPlanById(planId),
    message: 'Upgrade realizado em modo sandbox (Stripe não configurada).',
  });
}
