import type Stripe from 'stripe';
import type { BillingCycle } from '../../domain/types/auth';
import { BillingService } from '../../domain/billing/BillingService';
import { getStripeClient, isStripeConfigured } from './client';
import { createSupabaseAdminClient } from '../supabase/admin';
import { sendTransactionalEmail } from '../email/resend';
import {
  subscriptionRenewedEmailTemplate,
  paymentFailedEmailTemplate,
  subscriptionCanceledEmailTemplate,
} from '../email/templates';
import { getDb, saveDb, writeAuditLog } from '../server/erp-backend';

export interface CreateCheckoutInput {
  mode: 'subscription' | 'payment';
  tenantId: string;
  ownerUserId?: string;
  customerEmail?: string;
  customerName?: string;
  billingCycle?: BillingCycle;
  amountBrl?: number;
  description?: string;
  receivableId?: string;
  orderId?: string;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutSessionResult {
  provider: 'stripe' | 'sandbox';
  sessionId: string;
  url: string | null;
}

function getConfiguredPriceId(cycle: BillingCycle): string | undefined {
  switch (cycle) {
    case 'monthly':
      return process.env.STRIPE_PRICE_MONTHLY?.trim() || undefined;
    case 'quarterly':
      return process.env.STRIPE_PRICE_QUARTERLY?.trim() || undefined;
    case 'semiannual':
      return process.env.STRIPE_PRICE_SEMIANNUAL?.trim() || undefined;
    case 'annual':
      return process.env.STRIPE_PRICE_ANNUAL?.trim() || undefined;
    default:
      return undefined;
  }
}

export function isUuid(value?: string | null): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Ensures the tenant row exists in Supabase before upserting its subscription (FK-safe).
 * Logs explicit Supabase PostgREST errors instead of silently ignoring them.
 */
export async function syncSubscriptionToSupabase(params: {
  tenantId: string;
  tenantName?: string;
  tenantEmail?: string;
  tenantSlug?: string;
  tenantStatus?: 'active' | 'trial' | 'suspended' | 'cancelled';
  ownerUserId?: string;
  planId?: string;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired' | 'suspended' | 'incomplete';
  canonicalStatus: 'TRIAL' | 'TRIAL_EXPIRED' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELED' | 'PENDING';
  billingCycle: BillingCycle;
  priceBrl: number;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  stripePriceId?: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  trialUsed?: boolean;
  cancelAtPeriodEnd?: boolean;
  canceledAt?: string | null;
  reactivatedAt?: string | null;
}): Promise<{ synced: boolean; errors: string[] }> {
  const supabaseAdmin = createSupabaseAdminClient();
  if (!supabaseAdmin) {
    return { synced: false, errors: ['Supabase Admin não configurado no servidor.'] };
  }

  const errors: string[] = [];

  // 1. Ensure tenant row exists first (prevents FK error on subscriptions.tenant_id)
  const slugBase = (params.tenantSlug || params.tenantId)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .slice(0, 60);

  const { error: tenantCheckErr, data: existingTenant } = await supabaseAdmin
    .from('tenants')
    .select('id')
    .eq('id', params.tenantId)
    .maybeSingle();

  if (tenantCheckErr) {
    console.error('[supabase] Erro ao verificar tenant:', tenantCheckErr.message);
    errors.push(`tenant_check: ${tenantCheckErr.message}`);
  } else if (!existingTenant) {
    const insertPayload: Record<string, any> = {
      id: params.tenantId,
      name: params.tenantName || 'Ateliê MIRADO',
      slug: `${slugBase}-${Date.now().toString(36).slice(-4)}`,
      email: params.tenantEmail || null,
      status: params.tenantStatus || (params.canonicalStatus === 'ACTIVE' ? 'active' : 'trial'),
      plan_id: params.planId || 'basic',
    };
    if (isUuid(params.ownerUserId)) {
      insertPayload.owner_id = params.ownerUserId;
    }
    const { error: tenantInsertErr } = await supabaseAdmin
      .from('tenants')
      .upsert(insertPayload, { onConflict: 'id' });
    if (tenantInsertErr) {
      console.error('[supabase] Erro ao criar tenant:', tenantInsertErr.message);
      errors.push(`tenant_upsert: ${tenantInsertErr.message}`);
    }
  } else if (params.tenantStatus || isUuid(params.ownerUserId)) {
    const tenantUpdatePatch: Record<string, any> = {};
    if (params.tenantStatus) {
      tenantUpdatePatch.status = params.tenantStatus;
      tenantUpdatePatch.plan_id = params.planId || 'basic';
    }
    if (isUuid(params.ownerUserId)) {
      const { data: currentTenant } = await supabaseAdmin
        .from('tenants')
        .select('owner_id')
        .eq('id', params.tenantId)
        .maybeSingle();
      if (!currentTenant?.owner_id) {
        tenantUpdatePatch.owner_id = params.ownerUserId;
      }
    }
    if (Object.keys(tenantUpdatePatch).length > 0) {
      const { error: tenantUpdateErr } = await supabaseAdmin
        .from('tenants')
        .update(tenantUpdatePatch)
        .eq('id', params.tenantId);
      if (tenantUpdateErr) {
        console.error('[supabase] Erro ao atualizar tenant:', tenantUpdateErr.message);
        errors.push(`tenant_update: ${tenantUpdateErr.message}`);
      }
    }
  }

  // 2. Upsert subscription with full compatibility fallback if migration 008 columns aren't applied yet
  const fullSubPayload: Record<string, any> = {
    tenant_id: params.tenantId,
    plan_id: params.planId || 'basic',
    status: params.status,
    canonical_status: params.canonicalStatus,
    billing_cycle: params.billingCycle,
    price_brl: params.priceBrl,
    stripe_customer_id: params.stripeCustomerId ?? null,
    stripe_subscription_id: params.stripeSubscriptionId ?? null,
    current_period_start: params.currentPeriodStart,
    current_period_end: params.currentPeriodEnd,
    cancel_at_period_end: Boolean(params.cancelAtPeriodEnd),
    canceled_at: params.canceledAt ?? null,
    trial_used: Boolean(params.trialUsed),
  };
  if (params.stripePriceId) fullSubPayload.stripe_price_id = params.stripePriceId;
  if (isUuid(params.ownerUserId)) fullSubPayload.owner_user_id = params.ownerUserId;
  if (params.trialStartedAt !== undefined) fullSubPayload.trial_started_at = params.trialStartedAt;
  if (params.trialEndsAt !== undefined) fullSubPayload.trial_ends_at = params.trialEndsAt;
  if (params.reactivatedAt !== undefined) fullSubPayload.reactivated_at = params.reactivatedAt;

  const { error: subErr } = await supabaseAdmin
    .from('subscriptions')
    .upsert(fullSubPayload, { onConflict: 'tenant_id' });

  if (subErr) {
    console.error('[supabase] Erro ao sincronizar assinatura (schema completo):', subErr.message);
    // Fallback for databases where migration 008 columns (canonical_status, trial_used, etc.) aren't applied yet
    const baseStatus =
      params.status === 'suspended' || params.status === 'incomplete'
        ? 'expired'
        : params.status;
    const { error: fallbackErr } = await supabaseAdmin
      .from('subscriptions')
      .upsert(
        {
          tenant_id: params.tenantId,
          plan_id: params.planId || 'basic',
          status: baseStatus,
          billing_cycle: params.billingCycle,
          price_brl: params.priceBrl,
          stripe_customer_id: params.stripeCustomerId ?? null,
          stripe_subscription_id: params.stripeSubscriptionId ?? null,
          current_period_start: params.currentPeriodStart,
          current_period_end: params.currentPeriodEnd,
          cancel_at_period_end: Boolean(params.cancelAtPeriodEnd),
          canceled_at: params.canceledAt ?? null,
        },
        { onConflict: 'tenant_id' }
      );
    if (fallbackErr) {
      console.error('[supabase] Erro ao sincronizar assinatura (fallback):', fallbackErr.message);
      errors.push(`subscription_upsert: ${fallbackErr.message}`);
    } else {
      errors.push(`migration_008_missing: ${subErr.message}`);
    }
  }

  return { synced: !errors.some((e) => e.startsWith('subscription_upsert:')), errors };
}

const CYCLE_INTERVALS: Record<
  BillingCycle,
  { interval: 'month' | 'year'; interval_count: number }
> = {
  monthly: { interval: 'month', interval_count: 1 },
  quarterly: { interval: 'month', interval_count: 3 },
  semiannual: { interval: 'month', interval_count: 6 },
  annual: { interval: 'year', interval_count: 1 },
};

/**
 * Reuses an existing Stripe Customer strictly bound to this workspace (tenantId)
 * or creates a new one. NEVER hijacks a customer belonging to another tenant.
 */
async function ensureStripeCustomer(
  stripe: Stripe,
  tenantId: string,
  email?: string,
  name?: string,
  ownerUserId?: string
): Promise<string | undefined> {
  if (!email) return undefined;
  try {
    // 1. Reuse already linked customer stored in Supabase subscriptions
    const supabaseAdmin = createSupabaseAdminClient();
    if (supabaseAdmin) {
      const { data: subRow } = await supabaseAdmin
        .from('subscriptions')
        .select('stripe_customer_id')
        .eq('tenant_id', tenantId)
        .maybeSingle();
      if (subRow?.stripe_customer_id) {
        try {
          const existingById = await stripe.customers.retrieve(subRow.stripe_customer_id);
          if (!('deleted' in existingById && existingById.deleted)) {
            return existingById.id;
          }
        } catch {
          // Stale customer id in DB — continue and create/find strictly matching tenantId
        }
      }
    }

    // 2. Look up by email, matching STRICTLY metadata.tenantId === tenantId
    const existing = await stripe.customers.list({ email, limit: 10 });
    const matched = existing.data.find((c) => c.metadata?.tenantId === tenantId);
    if (matched) {
      return matched.id;
    }

    // 3. Create isolated Stripe customer bound to tenantId and ownerUserId
    const metadata: Record<string, string> = { tenantId };
    if (ownerUserId) metadata.ownerUserId = ownerUserId;

    const created = await stripe.customers.create({
      email,
      name: name || 'Ateliê MIRADO',
      metadata,
    });
    return created.id;
  } catch (err) {
    console.error('[stripe] Erro ao garantir Stripe Customer:', err);
    return undefined;
  }
}

function inferBillingCycleFromStripeSub(sub: Stripe.Subscription): BillingCycle {
  const metaCycle = sub.metadata?.billingCycle;
  if (
    metaCycle === 'monthly' ||
    metaCycle === 'quarterly' ||
    metaCycle === 'semiannual' ||
    metaCycle === 'annual'
  ) {
    return metaCycle;
  }
  const price = sub.items?.data?.[0]?.price;
  const interval = price?.recurring?.interval;
  const count = price?.recurring?.interval_count || 1;
  if (interval === 'year') return 'annual';
  if (interval === 'month' && count >= 6) return 'semiannual';
  if (interval === 'month' && count >= 3) return 'quarterly';
  return 'monthly';
}

export interface ClaimedStripeSubscription {
  claimed: boolean;
  customerId?: string;
  subscriptionId?: string;
  priceId?: string | null;
  billingCycle?: BillingCycle;
  priceBrl?: number;
  status?: 'active' | 'trialing' | 'past_due';
  canonicalStatus?: 'ACTIVE' | 'TRIAL' | 'PAST_DUE';
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  trialEndsAt?: string | null;
}

/**
 * Checks whether the given e-mail already has an active/trialing Stripe subscription
 * (e.g. purchased via Stripe Payment Link or prior Checkout before signup) that is NOT
 * bound to another existing workspace, and links it safely to the newly created account.
 */
export async function findAndClaimStripeSubscriptionByEmail(params: {
  tenantId: string;
  ownerUserId?: string;
  email: string;
}): Promise<ClaimedStripeSubscription> {
  const stripe = getStripeClient();
  if (!stripe || !isStripeConfigured() || !params.email) {
    return { claimed: false };
  }

  try {
    const cleanEmail = params.email.trim().toLowerCase();
    const customers = await stripe.customers.list({ email: cleanEmail, limit: 10 });
    if (!customers.data.length) return { claimed: false };

    const supabaseAdmin = createSupabaseAdminClient();

    for (const customer of customers.data) {
      if ((customer as unknown as { deleted?: boolean }).deleted) continue;

      // Guard: never hijack a customer bound to a different active tenant in Supabase
      if (supabaseAdmin) {
        const { data: boundSub } = await supabaseAdmin
          .from('subscriptions')
          .select('tenant_id')
          .eq('stripe_customer_id', customer.id)
          .neq('tenant_id', params.tenantId)
          .limit(1)
          .maybeSingle();
        if (boundSub?.tenant_id) continue;
      }

      const subs = await stripe.subscriptions.list({
        customer: customer.id,
        status: 'all',
        limit: 10,
      });

      const eligible = subs.data.find(
        (s) => s.status === 'active' || s.status === 'trialing' || s.status === 'past_due'
      );
      if (!eligible) continue;

      // Check subscription id isn't already bound to another tenant
      if (supabaseAdmin) {
        const { data: boundBySubId } = await supabaseAdmin
          .from('subscriptions')
          .select('tenant_id')
          .eq('stripe_subscription_id', eligible.id)
          .neq('tenant_id', params.tenantId)
          .limit(1)
          .maybeSingle();
        if (boundBySubId?.tenant_id) continue;
      }

      const cycle = inferBillingCycleFromStripeSub(eligible);
      const pricing = BillingService.getCyclePrice(cycle);
      const priceObj = eligible.items?.data?.[0]?.price;
      const unitAmount = priceObj?.unit_amount;
      const priceBrl = typeof unitAmount === 'number' && unitAmount > 0 ? unitAmount / 100 : pricing.total;

      const itemPeriodStart = (eligible as any).current_period_start ?? eligible.items?.data?.[0]?.current_period_start;
      const itemPeriodEnd = (eligible as any).current_period_end ?? eligible.items?.data?.[0]?.current_period_end;
      const currentPeriodStart = itemPeriodStart
        ? new Date(itemPeriodStart * 1000).toISOString()
        : new Date().toISOString();
      const currentPeriodEnd = itemPeriodEnd
        ? new Date(itemPeriodEnd * 1000).toISOString()
        : new Date(Date.now() + pricing.durationDays * 86_400_000).toISOString();
      const trialEndsAt = eligible.trial_end ? new Date(eligible.trial_end * 1000).toISOString() : null;

      const mapped = mapStripeSubscriptionStatus(eligible.status);
      const status: 'active' | 'trialing' | 'past_due' =
        mapped.legacy === 'trialing'
          ? 'trialing'
          : mapped.legacy === 'past_due'
            ? 'past_due'
            : 'active';
      const canonicalStatus: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' =
        status === 'trialing' ? 'TRIAL' : status === 'past_due' ? 'PAST_DUE' : 'ACTIVE';

      // Bind metadata on Stripe Customer & Subscription to this newly registered tenant
      try {
        await stripe.customers.update(customer.id, {
          metadata: {
            ...(customer.metadata || {}),
            tenantId: params.tenantId,
            ...(params.ownerUserId ? { ownerUserId: params.ownerUserId } : {}),
            linkedEmail: cleanEmail,
          },
        });
        await stripe.subscriptions.update(eligible.id, {
          metadata: {
            ...(eligible.metadata || {}),
            tenantId: params.tenantId,
            ...(params.ownerUserId ? { ownerUserId: params.ownerUserId } : {}),
            billingCycle: cycle,
          },
        });
      } catch (metaErr) {
        console.warn('[stripe] Não foi possível atualizar metadata no vínculo:', metaErr);
      }

      return {
        claimed: true,
        customerId: customer.id,
        subscriptionId: eligible.id,
        priceId: priceObj?.id || null,
        billingCycle: cycle,
        priceBrl,
        status,
        canonicalStatus,
        currentPeriodStart,
        currentPeriodEnd,
        trialEndsAt,
      };
    }

    return { claimed: false };
  } catch (err) {
    console.warn('[stripe] Erro ao buscar assinatura prévia por e-mail:', err);
    return { claimed: false };
  }
}

/**
 * Correlates a newly registered account/workspace with a Stripe Customer immediately
 * at signup (non-blocking: trial remains active even if Stripe is unreachable).
 */
export async function ensureAndLinkStripeCustomerForAccount(params: {
  tenantId: string;
  ownerUserId?: string;
  email: string;
  name: string;
}): Promise<{ customerId: string | null; linked: boolean; error?: string }> {
  const stripe = getStripeClient();
  if (!stripe || !isStripeConfigured()) {
    return { customerId: null, linked: false, error: 'Stripe não configurada no servidor.' };
  }

  try {
    const customerId = await ensureStripeCustomer(
      stripe,
      params.tenantId,
      params.email,
      params.name,
      params.ownerUserId
    );
    if (!customerId) {
      return { customerId: null, linked: false, error: 'Falha ao criar cliente na Stripe.' };
    }

    const supabaseAdmin = createSupabaseAdminClient();
    if (supabaseAdmin) {
      const updatePatch: Record<string, any> = { stripe_customer_id: customerId };
      if (isUuid(params.ownerUserId)) {
        updatePatch.owner_user_id = params.ownerUserId;
      }
      const { error } = await supabaseAdmin
        .from('subscriptions')
        .update(updatePatch)
        .eq('tenant_id', params.tenantId);
      if (error) {
        console.error('[supabase] Erro ao vincular stripe_customer_id no cadastro:', error.message);
        return { customerId, linked: false, error: error.message };
      }
    }

    try {
      const localDb = getDb();
      const idx = localDb.subscriptions.findIndex((s) => s.organizationId === params.tenantId);
      if (idx !== -1) {
        localDb.subscriptions[idx].providerCustomerId = customerId;
        localDb.subscriptions[idx].provider = 'stripe';
        saveDb(localDb);
      }
    } catch {
      // non-fatal local mirror
    }

    return { customerId, linked: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[stripe] Exceção ao correlacionar conta na Stripe:', msg);
    return { customerId: null, linked: false, error: msg };
  }
}

export async function createStripeCheckoutSession(
  input: CreateCheckoutInput
): Promise<CheckoutSessionResult> {
  const stripe = getStripeClient();

  if (!stripe || !isStripeConfigured()) {
    return {
      provider: 'sandbox',
      sessionId: `cs_sandbox_${Date.now()}`,
      url: null,
    };
  }

  const customerId = await ensureStripeCustomer(
    stripe,
    input.tenantId,
    input.customerEmail,
    input.customerName,
    input.ownerUserId
  );

  if (input.mode === 'subscription') {
    const cycle: BillingCycle = input.billingCycle || 'monthly';
    const configuredPriceId = getConfiguredPriceId(cycle);
    const pricing = BillingService.getCyclePrice(cycle);

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = configuredPriceId
      ? [{ price: configuredPriceId, quantity: 1 }]
      : [
          {
            price_data: {
              currency: 'brl',
              unit_amount: Math.round(pricing.total * 100),
              recurring: CYCLE_INTERVALS[cycle],
              product_data: {
                name: `MIRADO ERP — ${pricing.label}`,
                description:
                  'Assinatura com acesso integral ao MIRADO — ERP & Ateliê Católico',
              },
            },
            quantity: 1,
          },
        ];

    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        ...(customerId ? { customer: customerId } : { customer_email: input.customerEmail }),
        line_items: lineItems,
        allow_promotion_codes: true,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        client_reference_id: input.tenantId,
        metadata: {
          tenantId: input.tenantId,
          ownerUserId: input.ownerUserId || '',
          billingCycle: cycle,
          kind: 'erp_subscription',
        },
        subscription_data: {
          metadata: {
            tenantId: input.tenantId,
            ownerUserId: input.ownerUserId || '',
            billingCycle: cycle,
          },
        },
      });
    } catch (stripeErr: any) {
      const code = stripeErr?.code || '';
      const rawMsg = stripeErr instanceof Error ? stripeErr.message : String(stripeErr);
      console.error('[stripe] Erro ao criar Checkout Session:', code, rawMsg);
      if (configuredPriceId && (code === 'resource_missing' || rawMsg.includes('No such price'))) {
        throw new Error(
          `O preço configurado na variável STRIPE_PRICE_${cycle.toUpperCase()} (${configuredPriceId}) não foi encontrado nesta conta/modo da Stripe.`
        );
      }
      throw new Error(`Erro da Stripe ao criar sessão de checkout: ${rawMsg}`);
    }

    // Save customer link locally and in Supabase without unlocking paid access (webhook/verify is source of truth)
    try {
      const db = getDb();
      const idx = db.subscriptions.findIndex((s) => s.organizationId === input.tenantId);
      if (idx !== -1 && customerId) {
        db.subscriptions[idx].providerCustomerId = customerId;
        db.subscriptions[idx].provider = 'stripe';
        saveDb(db);
      }
      const supabaseAdmin = createSupabaseAdminClient();
      if (supabaseAdmin && customerId) {
        const { error: custErr } = await supabaseAdmin
          .from('subscriptions')
          .update({ stripe_customer_id: customerId })
          .eq('tenant_id', input.tenantId);
        if (custErr) {
          console.error('[supabase] Erro ao vincular stripe_customer_id:', custErr.message);
        }
      }
    } catch (err) {
      console.error('[stripe] Erro ao salvar vínculo do cliente:', err);
    }

    return {
      provider: 'stripe',
      sessionId: session.id,
      url: session.url,
    };
  }

  const amountCents = Math.max(100, Math.round((input.amountBrl || 0) * 100));
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    ...(customerId ? { customer: customerId } : { customer_email: input.customerEmail }),
    line_items: [
      {
        price_data: {
          currency: 'brl',
          unit_amount: amountCents,
          product_data: {
            name: input.description || 'Pedido MIRADO — Ateliê Católico',
          },
        },
        quantity: 1,
      },
    ],
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    metadata: {
      tenantId: input.tenantId,
      receivableId: input.receivableId || '',
      orderId: input.orderId || '',
      kind: 'customer_charge',
    },
  });

  return {
    provider: 'stripe',
    sessionId: session.id,
    url: session.url,
  };
}

function mapStripeSubscriptionStatus(
  stripeStatus: Stripe.Subscription.Status
): {
  legacy: 'active' | 'trialing' | 'past_due' | 'canceled' | 'suspended' | 'incomplete';
  canonical: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'CANCELED' | 'SUSPENDED' | 'PENDING';
} {
  switch (stripeStatus) {
    case 'active':
      return { legacy: 'active', canonical: 'ACTIVE' };
    case 'trialing':
      return { legacy: 'trialing', canonical: 'TRIAL' };
    case 'past_due':
      return { legacy: 'past_due', canonical: 'PAST_DUE' };
    case 'unpaid':
    case 'paused':
      return { legacy: 'suspended', canonical: 'SUSPENDED' };
    case 'canceled':
      return { legacy: 'canceled', canonical: 'CANCELED' };
    case 'incomplete':
    case 'incomplete_expired':
    default:
      return { legacy: 'incomplete', canonical: 'PENDING' };
  }
}

/**
 * Server-side confirmation of a completed Stripe Checkout Session.
 * Used on return from Stripe Checkout (?checkout=success&session_id=...) and safe to run alongside webhooks.
 */
export async function confirmAndSyncStripeCheckoutSession(
  sessionId: string,
  expectedTenantId: string
): Promise<{
  activated: boolean;
  status: string;
  subscription?: any;
  supabaseSynced?: boolean;
  supabaseErrors?: string[];
  message: string;
}> {
  const stripe = getStripeClient();
  if (!stripe || !isStripeConfigured()) {
    throw new Error('Stripe não configurada no servidor.');
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['subscription', 'subscription.latest_invoice'],
  });

  const sessionTenantId = session.metadata?.tenantId || session.client_reference_id || '';
  if (!sessionTenantId || sessionTenantId !== expectedTenantId) {
    throw new Error('Esta sessão de checkout não pertence ao ateliê autenticado.');
  }

  const isPaid =
    session.payment_status === 'paid' ||
    session.payment_status === 'no_payment_required' ||
    session.status === 'complete';

  if (!isPaid) {
    return {
      activated: false,
      status: session.payment_status || session.status || 'pending',
      message: 'Pagamento ainda aguardando confirmação da Stripe.',
    };
  }

  const cycle = (session.metadata?.billingCycle as BillingCycle) || 'monthly';
  const pricing = BillingService.getCyclePrice(cycle);
  const customerId =
    typeof session.customer === 'string' ? session.customer : session.customer?.id || null;
  const expandedSub =
    session.subscription && typeof session.subscription === 'object'
      ? (session.subscription as Stripe.Subscription)
      : null;
  const subscriptionId =
    typeof session.subscription === 'string'
      ? session.subscription
      : expandedSub?.id || null;

  const fallbackPeriod = BillingService.calculatePeriod(cycle);
  const periodStartUnix = (expandedSub as any)?.current_period_start;
  const periodEndUnix = (expandedSub as any)?.current_period_end;
  const period = {
    start:
      typeof periodStartUnix === 'number'
        ? new Date(periodStartUnix * 1000).toISOString()
        : fallbackPeriod.start,
    end:
      typeof periodEndUnix === 'number'
        ? new Date(periodEndUnix * 1000).toISOString()
        : fallbackPeriod.end,
  };

  const localDb = getDb();
  const idx = localDb.subscriptions.findIndex((s) => s.organizationId === expectedTenantId);
  if (idx !== -1) {
    localDb.subscriptions[idx] = BillingService.activatePaidSubscription(
      localDb.subscriptions[idx],
      cycle,
      {
        provider: 'stripe',
        providerCustomerId: customerId || undefined,
        providerSubscriptionId: subscriptionId || undefined,
        periodStart: period.start,
        periodEnd: period.end,
      }
    );
  } else {
    const base = BillingService.createTrialSubscription(expectedTenantId);
    localDb.subscriptions.push(
      BillingService.activatePaidSubscription(base, cycle, {
        provider: 'stripe',
        providerCustomerId: customerId || undefined,
        providerSubscriptionId: subscriptionId || undefined,
        periodStart: period.start,
        periodEnd: period.end,
      })
    );
  }

  const tenant = localDb.tenants.find((t) => t.id === expectedTenantId);
  if (tenant) tenant.status = 'active';
  const activeLocalSub = localDb.subscriptions.find((s) => s.organizationId === expectedTenantId);

  writeAuditLog(
    localDb,
    'stripe@verify-session',
    'Assinatura Confirmada via Stripe',
    `Checkout verificado (${session.id}) · ciclo ${pricing.label} · ambiente ${expectedTenantId}`,
    expectedTenantId
  );

  const syncRes = await syncSubscriptionToSupabase({
    tenantId: expectedTenantId,
    tenantName: tenant?.name || session.customer_details?.name || 'Ateliê MIRADO',
    tenantEmail: tenant?.email || session.customer_details?.email || session.customer_email || undefined,
    tenantSlug: tenant?.slug,
    tenantStatus: 'active',
    ownerUserId: tenant?.ownerId,
    planId: 'basic',
    status: 'active',
    canonicalStatus: 'ACTIVE',
    billingCycle: cycle,
    priceBrl: pricing.total,
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscriptionId,
    currentPeriodStart: period.start,
    currentPeriodEnd: period.end,
    trialUsed: true,
    cancelAtPeriodEnd: Boolean(expandedSub?.cancel_at_period_end),
    reactivatedAt: new Date().toISOString(),
  });

  // Persist invoice if expanded from Stripe subscription
  const latestInvoice =
    expandedSub?.latest_invoice && typeof expandedSub.latest_invoice === 'object'
      ? (expandedSub.latest_invoice as Stripe.Invoice)
      : null;
  if (latestInvoice && latestInvoice.id) {
    const amountBrl = (latestInvoice.amount_paid || Math.round(pricing.total * 100)) / 100;
    const invoiceNumber =
      latestInvoice.number || `STRIPE-${latestInvoice.id.slice(-8).toUpperCase()}`;

    localDb.billingInvoices = [
      {
        id: latestInvoice.id,
        tenantId: expectedTenantId,
        number: invoiceNumber,
        date: new Date().toISOString().slice(0, 10),
        amount: amountBrl,
        status: 'paid',
        planName: 'Plano MIRADO Completo',
        billingCycle: cycle,
        pdfUrl: latestInvoice.hosted_invoice_url || undefined,
      },
      ...(localDb.billingInvoices || []).filter((i) => i.id !== latestInvoice.id),
    ];
    saveDb(localDb);

    const supabaseAdmin = createSupabaseAdminClient();
    if (supabaseAdmin) {
      const { data: subRow } = await supabaseAdmin
        .from('subscriptions')
        .select('id')
        .eq('tenant_id', expectedTenantId)
        .maybeSingle();
      const { error: invErr } = await supabaseAdmin.from('billing_invoices').upsert(
        {
          tenant_id: expectedTenantId,
          subscription_id: subRow?.id || null,
          invoice_number: invoiceNumber,
          amount_brl: amountBrl,
          status: 'paid',
          billing_cycle: cycle,
          stripe_invoice_id: latestInvoice.id,
          hosted_invoice_url: latestInvoice.hosted_invoice_url || null,
        },
        { onConflict: 'stripe_invoice_id' }
      );
      if (invErr) {
        console.error('[supabase] Erro ao salvar fatura do Stripe:', invErr.message);
      }
    }
  }

  return {
    activated: true,
    status: 'active',
    subscription: activeLocalSub,
    supabaseSynced: syncRes.synced,
    supabaseErrors: syncRes.errors,
    message: `Assinatura confirmada! Ciclo ${pricing.label} ativado com sucesso.`,
  };
}

export async function processStripeWebhookEvent(
  rawBody: string | Buffer,
  signature: string | null
): Promise<{
  received: boolean;
  eventType: string;
  handled: boolean;
  duplicate?: boolean;
}> {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripe || !webhookSecret) {
    throw new Error('Stripe ou STRIPE_WEBHOOK_SECRET não configurados no ambiente.');
  }

  if (!signature) {
    throw new Error('Cabeçalho stripe-signature ausente.');
  }

  const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  const supabaseAdmin = createSupabaseAdminClient();
  const localDb = getDb();

  // STRICT IDEMPOTENCY CHECK (prevents duplicate processing across webhook retries)
  if (supabaseAdmin) {
    try {
      const { data: existing } = await supabaseAdmin
        .from('stripe_webhook_events')
        .select('event_id')
        .eq('event_id', event.id)
        .maybeSingle();
      if (existing) {
        return { received: true, eventType: event.type, handled: true, duplicate: true };
      }
    } catch {
      // table may not exist before migration 008 — fall back to local registry check
    }
  }

  const alreadyProcessedLocally = (localDb.stripeWebhookEvents || []).some(
    (e) => e.eventId === event.id
  );
  if (alreadyProcessedLocally) {
    return { received: true, eventType: event.type, handled: true, duplicate: true };
  }

  const recordEventProcessed = async () => {
    const processedAt = new Date().toISOString();
    localDb.stripeWebhookEvents = [
      ...(localDb.stripeWebhookEvents || []).slice(-500),
      { eventId: event.id, eventType: event.type, processedAt },
    ];
    saveDb(localDb);

    if (supabaseAdmin) {
      try {
        await supabaseAdmin.from('stripe_webhook_events').upsert(
          {
            event_id: event.id,
            event_type: event.type,
            processed_at: processedAt,
          },
          { onConflict: 'event_id' }
        );
      } catch {
        // ignore if migration 008 not applied yet
      }
    }
  };

  let handled = false;

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const tenantId = session.metadata?.tenantId || session.client_reference_id || undefined;
      const kind = session.metadata?.kind;

      if (kind === 'erp_subscription' && tenantId) {
        const cycle = (session.metadata?.billingCycle as BillingCycle) || 'monthly';
        const fallbackPeriod = BillingService.calculatePeriod(cycle);
        const pricing = BillingService.getCyclePrice(cycle);
        const customerId =
          typeof session.customer === 'string' ? session.customer : session.customer?.id || null;
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id || null;

        let period = fallbackPeriod;
        let stripePriceId: string | null = null;
        let cancelAtPeriodEnd = false;
        let ownerUserId = session.metadata?.ownerUserId || undefined;

        if (subscriptionId) {
          try {
            const retrievedSub = await stripe.subscriptions.retrieve(subscriptionId);
            const ps = (retrievedSub as any)?.current_period_start;
            const pe = (retrievedSub as any)?.current_period_end;
            if (typeof ps === 'number' && typeof pe === 'number') {
              period = {
                start: new Date(ps * 1000).toISOString(),
                end: new Date(pe * 1000).toISOString(),
              };
            }
            cancelAtPeriodEnd = Boolean(retrievedSub.cancel_at_period_end);
            stripePriceId = retrievedSub.items?.data?.[0]?.price?.id || null;
            if (!ownerUserId && retrievedSub.metadata?.ownerUserId) {
              ownerUserId = retrievedSub.metadata.ownerUserId;
            }
          } catch (err) {
            console.error('[stripe] Aviso ao ler assinatura no webhook checkout.session.completed:', err);
          }
        }

        // Update local DB subscription (ends trial and reactivates workspace if expired)
        const idx = localDb.subscriptions.findIndex((s) => s.organizationId === tenantId);
        if (idx !== -1) {
          localDb.subscriptions[idx] = BillingService.activatePaidSubscription(
            localDb.subscriptions[idx],
            cycle,
            {
              provider: 'stripe',
              providerCustomerId: customerId || undefined,
              providerSubscriptionId: subscriptionId || undefined,
              periodStart: period.start,
              periodEnd: period.end,
            }
          );
        } else {
          const base = BillingService.createTrialSubscription(tenantId, ownerUserId);
          localDb.subscriptions.push(
            BillingService.activatePaidSubscription(base, cycle, {
              provider: 'stripe',
              providerCustomerId: customerId || undefined,
              providerSubscriptionId: subscriptionId || undefined,
              periodStart: period.start,
              periodEnd: period.end,
            })
          );
        }

        const tenant = localDb.tenants.find((t) => t.id === tenantId);
        if (tenant) tenant.status = 'active';

        writeAuditLog(
          localDb,
          'stripe@webhook',
          'Assinatura Ativada via Stripe',
          `Checkout confirmado (${session.id}) · ciclo ${pricing.label} · ambiente ${tenantId}`,
          tenantId
        );

        await syncSubscriptionToSupabase({
          tenantId,
          tenantName: tenant?.name || session.customer_details?.name || 'Ateliê MIRADO',
          tenantEmail: tenant?.email || session.customer_details?.email || session.customer_email || undefined,
          tenantSlug: tenant?.slug,
          tenantStatus: 'active',
          ownerUserId: ownerUserId || tenant?.ownerId,
          planId: 'basic',
          status: 'active',
          canonicalStatus: 'ACTIVE',
          billingCycle: cycle,
          priceBrl: pricing.total,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          stripePriceId,
          currentPeriodStart: period.start,
          currentPeriodEnd: period.end,
          trialUsed: true,
          cancelAtPeriodEnd,
          reactivatedAt: new Date().toISOString(),
        });

        const customerEmail = session.customer_details?.email || session.customer_email;
        if (customerEmail) {
          try {
            const tpl = subscriptionRenewedEmailTemplate({
              atelierName: session.customer_details?.name || 'Ateliê MIRADO',
              cycleLabel: pricing.label,
              amountFormatted: `R$ ${pricing.total.toFixed(2).replace('.', ',')}`,
              nextRenewalDate: new Date(period.end).toLocaleDateString('pt-BR'),
            });
            await sendTransactionalEmail({
              to: customerEmail,
              subject: tpl.subject,
              html: tpl.html,
            });
          } catch {
            // do not fail webhook on email error
          }
        }
        handled = true;
      }

      if (kind === 'customer_charge' && supabaseAdmin) {
        const { error: chargeErr } = await supabaseAdmin
          .from('payment_charges')
          .update({ status: 'paid' })
          .eq('external_session_id', session.id);
        if (chargeErr) {
          console.error('[supabase] Erro ao atualizar cobrança:', chargeErr.message);
        }
        handled = true;
      }
      break;
    }

    case 'invoice.paid': {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId =
        typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;

      if (customerId) {
        const amountBrl = (invoice.amount_paid || 0) / 100;
        const invoiceNumber =
          invoice.number || `STRIPE-${invoice.id.slice(-8).toUpperCase()}`;

        const localSub = localDb.subscriptions.find(
          (s) => s.providerCustomerId === customerId
        );
        if (localSub) {
          localSub.status = 'active';
          localSub.canonicalStatus = 'ACTIVE';
          localDb.billingInvoices = [
            {
              id: invoice.id,
              tenantId: localSub.organizationId,
              number: invoiceNumber,
              date: new Date().toISOString().slice(0, 10),
              amount: amountBrl,
              status: 'paid',
              planName: 'Plano MIRADO Completo',
              billingCycle: localSub.billingCycle || 'monthly',
              pdfUrl: invoice.hosted_invoice_url || undefined,
            },
            ...(localDb.billingInvoices || []).filter((i) => i.id !== invoice.id),
          ];
        }

        if (supabaseAdmin) {
          const { data: sub, error: subFindErr } = await supabaseAdmin
            .from('subscriptions')
            .select('id, tenant_id, billing_cycle')
            .eq('stripe_customer_id', customerId)
            .maybeSingle();

          if (subFindErr) {
            console.error('[supabase] Erro ao buscar assinatura em invoice.paid:', subFindErr.message);
          }

          if (sub) {
            const { error: subUpdErr } = await supabaseAdmin
              .from('subscriptions')
              .update({ status: 'active', canonical_status: 'ACTIVE' })
              .eq('id', sub.id);
            if (subUpdErr) {
              await supabaseAdmin
                .from('subscriptions')
                .update({ status: 'active' })
                .eq('id', sub.id);
              console.error('[supabase] Erro ao ativar assinatura em invoice.paid:', subUpdErr.message);
            }

            await supabaseAdmin
              .from('tenants')
              .update({ status: 'active' })
              .eq('id', sub.tenant_id);

            const { error: invErr } = await supabaseAdmin.from('billing_invoices').upsert(
              {
                tenant_id: sub.tenant_id,
                subscription_id: sub.id,
                invoice_number: invoiceNumber,
                amount_brl: amountBrl,
                status: 'paid',
                billing_cycle: sub.billing_cycle,
                stripe_invoice_id: invoice.id,
                hosted_invoice_url: invoice.hosted_invoice_url || null,
              },
              { onConflict: 'stripe_invoice_id' }
            );
            if (invErr) {
              console.error('[supabase] Erro ao salvar fatura em invoice.paid:', invErr.message);
            }
          }
        }
        handled = true;
      }
      break;
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId =
        typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
      if (customerId) {
        const localSub = localDb.subscriptions.find(
          (s) => s.providerCustomerId === customerId
        );
        if (localSub) {
          localSub.status = 'past_due';
          localSub.canonicalStatus = 'PAST_DUE';
          writeAuditLog(
            localDb,
            'stripe@webhook',
            'Pagamento em Atraso',
            `Falha na cobrança da fatura ${invoice.id} para cliente ${customerId}.`,
            localSub.organizationId
          );
        }

        if (supabaseAdmin) {
          await supabaseAdmin
            .from('subscriptions')
            .update({ status: 'past_due', canonical_status: 'PAST_DUE' })
            .eq('stripe_customer_id', customerId);
        }

        const recipientEmail =
          invoice.customer_email ||
          (typeof invoice.customer === 'object' && invoice.customer && 'email' in invoice.customer
            ? invoice.customer.email
            : null);
        if (recipientEmail) {
          try {
            const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
            const tpl = paymentFailedEmailTemplate({
              atelierName: localSub?.organizationId ? (localDb.tenants.find((t) => t.id === localSub.organizationId)?.name || 'Ateliê MIRADO') : 'Ateliê MIRADO',
              billingUrl: `${appUrl}/?view=subscription`,
            });
            await sendTransactionalEmail({
              to: recipientEmail,
              subject: tpl.subject,
              html: tpl.html,
            });
          } catch {
            // do not fail webhook on email error
          }
        }
        handled = true;
      }
      break;
    }

    case 'customer.subscription.updated': {
      const stripeSub = event.data.object as Stripe.Subscription;
      const mapped = mapStripeSubscriptionStatus(stripeSub.status);
      const localSub = localDb.subscriptions.find(
        (s) =>
          s.providerSubscriptionId === stripeSub.id ||
          (stripeSub.metadata?.tenantId &&
            s.organizationId === stripeSub.metadata.tenantId)
      );
      if (localSub) {
        localSub.status = mapped.legacy;
        localSub.canonicalStatus = mapped.canonical;
        localSub.cancelAtPeriodEnd = Boolean(stripeSub.cancel_at_period_end);
        localSub.providerSubscriptionId = stripeSub.id;
      }

      if (supabaseAdmin) {
        const tenantIdFromMeta = stripeSub.metadata?.tenantId;
        const periodStartUnix = (stripeSub as any)?.current_period_start;
        const periodEndUnix = (stripeSub as any)?.current_period_end;
        const updatePayload: Record<string, any> = {
          status: mapped.legacy,
          canonical_status: mapped.canonical,
          cancel_at_period_end: Boolean(stripeSub.cancel_at_period_end),
          stripe_subscription_id: stripeSub.id,
        };
        if (typeof periodStartUnix === 'number') {
          updatePayload.current_period_start = new Date(periodStartUnix * 1000).toISOString();
        }
        if (typeof periodEndUnix === 'number') {
          updatePayload.current_period_end = new Date(periodEndUnix * 1000).toISOString();
        }
        if (typeof stripeSub.customer === 'string') {
          updatePayload.stripe_customer_id = stripeSub.customer;
        }
        const priceId = stripeSub.items?.data?.[0]?.price?.id;
        if (priceId) {
          updatePayload.stripe_price_id = priceId;
        }
        const matchCol = tenantIdFromMeta ? 'tenant_id' : 'stripe_subscription_id';
        const matchVal = tenantIdFromMeta || stripeSub.id;
        const { error: updErr } = await supabaseAdmin
          .from('subscriptions')
          .update(updatePayload)
          .eq(matchCol, matchVal);
        if (updErr) {
          const baseStatus =
            mapped.legacy === 'suspended' || mapped.legacy === 'incomplete'
              ? 'expired'
              : mapped.legacy;
          await supabaseAdmin
            .from('subscriptions')
            .update({
              status: baseStatus,
              cancel_at_period_end: Boolean(stripeSub.cancel_at_period_end),
              stripe_subscription_id: stripeSub.id,
            })
            .eq(matchCol, matchVal);
          console.error('[supabase] Erro em customer.subscription.updated:', updErr.message);
        }

        const targetTenantId =
          tenantIdFromMeta || localSub?.organizationId || null;
        if (targetTenantId) {
          const mappedTenantStatus =
            mapped.canonical === 'ACTIVE'
              ? 'active'
              : mapped.canonical === 'TRIAL'
                ? 'trial'
                : mapped.canonical === 'CANCELED'
                  ? 'cancelled'
                  : 'suspended';
          await supabaseAdmin
            .from('tenants')
            .update({ status: mappedTenantStatus })
            .eq('id', targetTenantId);
        }
      }
      handled = true;
      break;
    }

    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      const localSub = localDb.subscriptions.find(
        (s) =>
          s.providerSubscriptionId === sub.id ||
          (sub.metadata?.tenantId && s.organizationId === sub.metadata.tenantId)
      );
      if (localSub) {
        localSub.status = 'canceled';
        localSub.canonicalStatus = 'CANCELED';
        localSub.canceledAt = new Date().toISOString();
        const t = localDb.tenants.find((x) => x.id === localSub.organizationId);
        if (t) t.status = 'cancelled';
        writeAuditLog(
          localDb,
          'stripe@webhook',
          'Assinatura Cancelada',
          `Assinatura ${sub.id} encerrada pelo Stripe. Dados permanecem preservados.`,
          localSub.organizationId
        );
      }

      if (supabaseAdmin) {
        const tenantIdFromMeta = sub.metadata?.tenantId || localSub?.organizationId;
        await supabaseAdmin
          .from('subscriptions')
          .update({
            status: 'canceled',
            canonical_status: 'CANCELED',
            canceled_at: new Date().toISOString(),
          })
          .eq(tenantIdFromMeta ? 'tenant_id' : 'stripe_subscription_id', tenantIdFromMeta || sub.id);

        if (tenantIdFromMeta) {
          await supabaseAdmin
            .from('tenants')
            .update({ status: 'cancelled' })
            .eq('id', tenantIdFromMeta);
        }
      }

      if (localSub) {
        const tenant = localDb.tenants.find((t) => t.id === localSub.organizationId);
        if (tenant?.email) {
          try {
            const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
            const tpl = subscriptionCanceledEmailTemplate({
              atelierName: tenant.name || 'Ateliê MIRADO',
              plansUrl: `${appUrl}/planos`,
            });
            await sendTransactionalEmail({
              to: tenant.email,
              subject: tpl.subject,
              html: tpl.html,
            });
          } catch {
            // do not fail webhook on email error
          }
        }
      }
      handled = true;
      break;
    }

    default:
      handled = false;
  }

  await recordEventProcessed();
  return { received: true, eventType: event.type, handled };
}
