import {
  authenticateRequestAsync,
  getTenantSubscriptionState,
  isTenantBillingOwner,
  matchesTenant,
} from '../../../../lib/server/erp-backend';
import { resolveConfiguredPlans } from '../../../../domain/billing/plans';
import { BillingService } from '../../../../domain/billing/BillingService';
import { getCurrentMonthLocalIso } from '../../../../utils/date';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import { syncSubscriptionToSupabase } from '../../../../lib/stripe/service';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  // Prefer Supabase persisted subscription when available (source of truth in production)
  const supabaseAdmin = createSupabaseAdminClient();
  let foundInSupabase = false;
  if (supabaseAdmin) {
    try {
      const { data: supaSub, error: supaErr } = await supabaseAdmin
        .from('subscriptions')
        .select('*')
        .eq('tenant_id', tenantId)
        .maybeSingle();

      if (supaErr) {
        console.error('[api/billing/subscription] Erro ao buscar assinatura no Supabase:', supaErr.message);
      }

      if (supaSub) {
        foundInSupabase = true;
        const localIdx = db.subscriptions.findIndex((s: any) => s.organizationId === tenantId);
        const merged = {
          ...(localIdx !== -1 ? db.subscriptions[localIdx] : {}),
          id: supaSub.id,
          organizationId: supaSub.tenant_id,
          ownerUserId: supaSub.owner_user_id || undefined,
          planId: supaSub.plan_id || 'basic',
          status: supaSub.status,
          canonicalStatus: supaSub.canonical_status || undefined,
          billingCycle: supaSub.billing_cycle || 'monthly',
          price: Number(supaSub.price_brl ?? 0),
          currency: 'BRL',
          currentPeriodStart: supaSub.current_period_start,
          currentPeriodEnd: supaSub.current_period_end,
          trialStartedAt: supaSub.trial_started_at || undefined,
          trialEndsAt: supaSub.trial_ends_at || undefined,
          trialUsed: Boolean(supaSub.trial_used),
          reactivatedAt: supaSub.reactivated_at || undefined,
          cancelAtPeriodEnd: Boolean(supaSub.cancel_at_period_end),
          canceledAt: supaSub.canceled_at || undefined,
          providerCustomerId: supaSub.stripe_customer_id || undefined,
          providerSubscriptionId: supaSub.stripe_subscription_id || undefined,
        };
        if (localIdx !== -1) db.subscriptions[localIdx] = merged;
        else db.subscriptions.push(merged);
      }
    } catch (err) {
      console.error('[api/billing/subscription] Exceção ao ler Supabase:', err);
    }
  }

  const state = getTenantSubscriptionState(db, tenantId);
  const sub = state.subscription;

  // Backfill missing Supabase subscription record automatically on first authenticated read
  if (supabaseAdmin && !foundInSupabase) {
    const tenant = db.tenants.find((t: any) => t.id === tenantId);
    syncSubscriptionToSupabase({
      tenantId,
      tenantName: tenant?.name || user.name || 'Ateliê MIRADO',
      tenantEmail: tenant?.email || user.email,
      tenantSlug: tenant?.slug,
      tenantStatus: state.isTrial ? 'trial' : state.isExpired ? 'suspended' : 'active',
      ownerUserId: tenant?.ownerId || undefined,
      planId: sub.planId || 'basic',
      status: sub.status,
      canonicalStatus: state.canonicalStatus,
      billingCycle: sub.billingCycle || 'monthly',
      priceBrl: Number(sub.price ?? 0),
      stripeCustomerId: sub.providerCustomerId || null,
      stripeSubscriptionId: sub.providerSubscriptionId || null,
      currentPeriodStart: sub.currentPeriodStart || new Date().toISOString(),
      currentPeriodEnd: sub.currentPeriodEnd || new Date().toISOString(),
      trialStartedAt: sub.trialStartedAt || null,
      trialEndsAt: sub.trialEndsAt || null,
      trialUsed: Boolean(sub.trialUsed),
      cancelAtPeriodEnd: Boolean(sub.cancelAtPeriodEnd),
      canceledAt: sub.canceledAt || null,
      reactivatedAt: sub.reactivatedAt || null,
    }).catch((err) => console.error('[api/billing/subscription] Erro ao backfill no Supabase:', err));
  }
  const configuredPlans = resolveConfiguredPlans(db.settings?.billingConfig);
  const plan = configuredPlans.find((p) => p.id === sub.planId) || configuredPlans[0];
  const currentMonth = getCurrentMonthLocalIso();
  let invoices = (db.billingInvoices || []).filter((inv: any) => inv.tenantId === tenantId);

  if (supabaseAdmin) {
    try {
      const { data: supaInvoices } = await supabaseAdmin
        .from('billing_invoices')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('issued_at', { ascending: false })
        .limit(50);
      if (supaInvoices && supaInvoices.length > 0) {
        invoices = supaInvoices.map((inv: any) => ({
          id: inv.id,
          number: inv.invoice_number,
          date: String(inv.issued_at || '').slice(0, 10),
          amount: Number(inv.amount_brl || 0),
          status: inv.status === 'paid' ? 'paid' : 'pending',
          planName: 'Plano MIRADO Completo',
          billingCycle: inv.billing_cycle || 'monthly',
          pdfUrl: inv.hosted_invoice_url || undefined,
        }));
      }
    } catch {
      // keep local invoices
    }
  }

  return Response.json({
    subscription: sub,
    canonicalStatus: state.canonicalStatus,
    statusLabel: BillingService.getStatusLabel(state.canonicalStatus),
    writeAllowed: state.writeAllowed,
    trialStartedAt: sub.trialStartedAt || sub.startedAt || null,
    trialEndsAt: sub.trialEndsAt || null,
    trialUsed: Boolean(sub.trialUsed),
    reactivatedAt: sub.reactivatedAt || null,
    trialStage: state.trialStage,
    plan,
    cycleOptions: plan.cycles || [],
    invoices,
    canManageSubscription: isTenantBillingOwner(user, db, tenantId),
    usage: {
      ordersThisMonth: db.orders.filter(
        (o) =>
          matchesTenant(o, tenantId) &&
          !o.isCancelled &&
          (o.date || o.createdAt || '').startsWith(currentMonth)
      ).length,
      quotesThisMonth: db.quotes.filter(
        (q) =>
          matchesTenant(q, tenantId) &&
          (q.date || q.createdAt || '').startsWith(currentMonth)
      ).length,
      usersCount: db.users.filter((u) => matchesTenant(u, tenantId) && u.isDeleted !== true).length,
      ateliersCount: db.ateliers.filter((a) => matchesTenant(a, tenantId)).length,
      productsCount: db.products.filter((p) => matchesTenant(p, tenantId)).length,
    },
    limits: plan.limits,
    features: plan.features,
    isExpired: state.isExpired,
    isTrial: state.isTrial,
    isTrialExpired: state.isTrialExpired,
    trialDaysRemaining: state.trialDaysRemaining,
    daysUntilRenewal: state.daysRemaining,
  });
}
