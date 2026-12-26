import {
  authenticateRequest,
  getTenantSubscriptionState,
  isTenantBillingOwner,
  matchesTenant,
} from '../../../../lib/server/erp-backend';
import { resolveConfiguredPlans } from '../../../../domain/billing/plans';
import { BillingService } from '../../../../domain/billing/BillingService';
import { getCurrentMonthLocalIso } from '../../../../utils/date';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import {
  fetchSubscriptionByTenant,
  rowToSubscription,
} from '../../../../lib/billing/supabase-subscriptions';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = authenticateRequest(request);
  if (errorResponse) return errorResponse;

  // Prefer Supabase persisted subscription when available (source of truth in production)
  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    try {
      const supaSub = await fetchSubscriptionByTenant(supabaseAdmin, tenantId);
      if (supaSub) {
        const localIdx = db.subscriptions.findIndex((s: any) => s.organizationId === tenantId);
        const fallback = localIdx !== -1 ? db.subscriptions[localIdx] : undefined;
        const merged = rowToSubscription(supaSub, fallback);
        if (localIdx !== -1) db.subscriptions[localIdx] = merged;
        else db.subscriptions.push(merged);
      }
    } catch (error) {
      console.error(
        '[billing/subscription] Falha ao carregar assinatura do Supabase; usando dados locais:',
        error instanceof Error ? error.message : error
      );
    }
  }

  const state = getTenantSubscriptionState(db, tenantId);
  const sub = state.subscription;
  const configuredPlans = resolveConfiguredPlans(db.settings?.billingConfig);
  const plan = configuredPlans.find((p) => p.id === sub.planId) || configuredPlans[0];
  const currentMonth = getCurrentMonthLocalIso();
  let invoices = (db.billingInvoices || []).filter((inv: any) => inv.tenantId === tenantId);

  if (supabaseAdmin) {
    try {
      const { data: supaInvoices, error: invoicesError } = await supabaseAdmin
        .from('billing_invoices')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('issued_at', { ascending: false })
        .limit(50);
      if (invoicesError) {
        console.error(
          '[billing/subscription] Falha ao carregar faturas do Supabase:',
          invoicesError.message
        );
      } else if (supaInvoices && supaInvoices.length > 0) {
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
    } catch (error) {
      console.error(
        '[billing/subscription] Erro inesperado ao carregar faturas do Supabase; usando dados locais:',
        error instanceof Error ? error.message : error
      );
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
