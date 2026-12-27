import { authenticateRequestAsync, requireBillingOwner, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { BillingService } from '../../../../domain/billing/BillingService';
import { getStripeClient } from '../../../../lib/stripe/client';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import { syncSubscriptionToSupabase } from '../../../../lib/stripe/service';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const ownerError = requireBillingOwner(user, db, tenantId);
  if (ownerError) return ownerError;

  // Hydrate subscription from Supabase so cold starts always act on the real Stripe subscription
  let subIdx = db.subscriptions.findIndex((s) => s.organizationId === tenantId);
  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    const { data: supaSub } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('tenant_id', tenantId)
      .maybeSingle();
    if (supaSub) {
      const merged = {
        ...(subIdx !== -1 ? db.subscriptions[subIdx] : {}),
        id: supaSub.id,
        organizationId: supaSub.tenant_id,
        ownerUserId: supaSub.owner_user_id || undefined,
        planId: supaSub.plan_id || 'basic',
        status: supaSub.status,
        canonicalStatus: supaSub.canonical_status || undefined,
        billingCycle: supaSub.billing_cycle || 'monthly',
        price: Number(supaSub.price_brl ?? 0),
        currentPeriodStart: supaSub.current_period_start,
        currentPeriodEnd: supaSub.current_period_end,
        cancelAtPeriodEnd: Boolean(supaSub.cancel_at_period_end),
        canceledAt: supaSub.canceled_at || undefined,
        providerCustomerId: supaSub.stripe_customer_id || undefined,
        providerSubscriptionId: supaSub.stripe_subscription_id || undefined,
      };
      if (subIdx !== -1) db.subscriptions[subIdx] = merged;
      else {
        db.subscriptions.push(merged);
        subIdx = db.subscriptions.length - 1;
      }
    }
  }

  if (subIdx === -1) {
    return Response.json({ error: 'Não encontrado', message: 'Assinatura não encontrada para esta organização.' }, { status: 404 });
  }

  const currentSub = db.subscriptions[subIdx];
  const currentCanonical = BillingService.resolveCanonicalState(currentSub);

  // Only undo a scheduled cancellation or reactivate a still-valid trial;
  // expired/canceled subscriptions MUST go through Stripe Checkout.
  if (
    currentCanonical !== 'TRIAL' &&
    !(currentCanonical === 'ACTIVE' && currentSub.cancelAtPeriodEnd) &&
    process.env.NODE_ENV === 'production'
  ) {
    return Response.json(
      {
        error: 'Checkout obrigatório',
        requiresCheckout: true,
        checkoutEndpoint: '/api/stripe/checkout',
        message: 'Para reativar uma assinatura encerrada ou vencida, conclua um novo pagamento via Stripe Checkout.',
      },
      { status: 402 }
    );
  }

  const stripe = getStripeClient();
  if (stripe && currentSub.providerSubscriptionId) {
    try {
      await stripe.subscriptions.update(currentSub.providerSubscriptionId, {
        cancel_at_period_end: false,
      });
    } catch (err) {
      console.error('[api/billing/reactivate] Erro ao reativar assinatura no Stripe:', err);
      return Response.json(
        {
          error: 'Erro na Stripe',
          message: 'Não foi possível reativar a renovação automática na Stripe. Tente novamente ou inicie um novo checkout.',
        },
        { status: 502 }
      );
    }
  }

  db.subscriptions[subIdx] = BillingService.reactivate(currentSub);
  const updatedSub = db.subscriptions[subIdx];

  saveDb(db);
  const tenant = db.tenants.find((t) => t.id === tenantId);
  const canonical = BillingService.resolveCanonicalState(updatedSub);
  await syncSubscriptionToSupabase({
    tenantId,
    tenantName: tenant?.name || user.name || 'Ateliê MIRADO',
    tenantEmail: tenant?.email || user.email,
    tenantSlug: tenant?.slug,
    tenantStatus: canonical === 'TRIAL' ? 'trial' : 'active',
    ownerUserId: tenant?.ownerId || user.id,
    planId: updatedSub.planId || 'basic',
    status: updatedSub.status,
    canonicalStatus: canonical,
    billingCycle: updatedSub.billingCycle || 'monthly',
    priceBrl: Number(updatedSub.price ?? 0),
    stripeCustomerId: updatedSub.providerCustomerId || null,
    stripeSubscriptionId: updatedSub.providerSubscriptionId || null,
    currentPeriodStart: updatedSub.currentPeriodStart,
    currentPeriodEnd: updatedSub.currentPeriodEnd,
    trialUsed: true,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    reactivatedAt: updatedSub.reactivatedAt || new Date().toISOString(),
  });

  writeAuditLog(db, user.email, 'Assinatura Reativada', `Renovação automática reativada na organização ${tenantId}`, tenantId);
  return Response.json({ success: true, subscription: updatedSub, message: 'Assinatura reativada com sucesso!' });
}
