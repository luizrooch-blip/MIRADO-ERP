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

const CYCLE_TO_ENV_PRICE: Record<BillingCycle, string | undefined> = {
  monthly: process.env.STRIPE_PRICE_MONTHLY,
  quarterly: process.env.STRIPE_PRICE_QUARTERLY,
  semiannual: process.env.STRIPE_PRICE_SEMIANNUAL,
  annual: process.env.STRIPE_PRICE_ANNUAL,
};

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
 * Reuses an existing Stripe Customer bound to the workspace or creates one safely.
 */
async function ensureStripeCustomer(
  stripe: Stripe,
  tenantId: string,
  email?: string,
  name?: string
): Promise<string | undefined> {
  if (!email) return undefined;
  try {
    const existing = await stripe.customers.list({ email, limit: 5 });
    const matched =
      existing.data.find((c) => c.metadata?.tenantId === tenantId) || existing.data[0];
    if (matched) {
      if (matched.metadata?.tenantId !== tenantId) {
        await stripe.customers.update(matched.id, {
          metadata: { ...matched.metadata, tenantId },
        });
      }
      return matched.id;
    }

    const created = await stripe.customers.create({
      email,
      name: name || 'Ateliê MIRADO',
      metadata: { tenantId },
    });
    return created.id;
  } catch {
    return undefined;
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
    input.customerName
  );

  if (input.mode === 'subscription') {
    const cycle: BillingCycle = input.billingCycle || 'monthly';
    const configuredPriceId = CYCLE_TO_ENV_PRICE[cycle];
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

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      ...(customerId ? { customer: customerId } : { customer_email: input.customerEmail }),
      line_items: lineItems,
      allow_promotion_codes: true,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      client_reference_id: input.tenantId,
      metadata: {
        tenantId: input.tenantId,
        billingCycle: cycle,
        kind: 'erp_subscription',
      },
      subscription_data: {
        metadata: {
          tenantId: input.tenantId,
          billingCycle: cycle,
        },
      },
    });

    // Save customer link locally without unlocking paid access (webhook is source of truth)
    try {
      const db = await getDb();
      const idx = db.subscriptions.findIndex((s) => s.organizationId === input.tenantId);
      if (idx !== -1 && customerId) {
        db.subscriptions[idx].providerCustomerId = customerId;
        db.subscriptions[idx].provider = 'stripe';
        await saveDb(db);
      }
    } catch {
      // ignore local sync fallback errors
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
  const localDb = await getDb();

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
    await saveDb(localDb);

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
        const period = BillingService.calculatePeriod(cycle);
        const pricing = BillingService.getCyclePrice(cycle);
        const customerId =
          typeof session.customer === 'string' ? session.customer : session.customer?.id || null;
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id || null;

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
          const base = BillingService.createTrialSubscription(tenantId);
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

        const tenantIdx = localDb.tenants.findIndex((t) => t.id === tenantId);
        if (tenantIdx !== -1) localDb.tenants[tenantIdx].status = 'active';

        await writeAuditLog(
          localDb,
          'stripe@webhook',
          'Assinatura Ativada via Stripe',
          `Checkout confirmado (${session.id}) · ciclo ${pricing.label} · ambiente ${tenantId}`,
          tenantId
        );

        if (supabaseAdmin) {
          await supabaseAdmin
            .from('subscriptions')
            .upsert(
              {
                tenant_id: tenantId,
                plan_id: 'basic',
                status: 'active',
                canonical_status: 'ACTIVE',
                billing_cycle: cycle,
                price_brl: pricing.total,
                stripe_customer_id: customerId,
                stripe_subscription_id: subscriptionId,
                current_period_start: period.start,
                current_period_end: period.end,
                cancel_at_period_end: false,
                trial_used: true,
                reactivated_at: new Date().toISOString(),
              },
              { onConflict: 'tenant_id' }
            );
          await supabaseAdmin
            .from('tenants')
            .update({ status: 'active' })
            .eq('id', tenantId);
        }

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
        await supabaseAdmin
          .from('payment_charges')
          .update({ status: 'paid' })
          .eq('external_session_id', session.id);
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
          const { data: sub } = await supabaseAdmin
            .from('subscriptions')
            .select('id, tenant_id, billing_cycle')
            .eq('stripe_customer_id', customerId)
            .maybeSingle();

          if (sub) {
            await supabaseAdmin
              .from('subscriptions')
              .update({ status: 'active', canonical_status: 'ACTIVE' })
              .eq('id', sub.id);

            await supabaseAdmin.from('billing_invoices').upsert(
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
          await writeAuditLog(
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
        await supabaseAdmin
          .from('subscriptions')
          .update({
            status: mapped.legacy,
            canonical_status: mapped.canonical,
            cancel_at_period_end: Boolean(stripeSub.cancel_at_period_end),
          })
          .eq('stripe_subscription_id', stripeSub.id);
      }
      handled = true;
      break;
    }

    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      const localSub = localDb.subscriptions.find(
        (s) => s.providerSubscriptionId === sub.id
      );
      if (localSub) {
        localSub.status = 'canceled';
        localSub.canonicalStatus = 'CANCELED';
        localSub.canceledAt = new Date().toISOString();
        await writeAuditLog(
          localDb,
          'stripe@webhook',
          'Assinatura Cancelada',
          `Assinatura ${sub.id} encerrada pelo Stripe. Dados permanecem preservados.`,
          localSub.organizationId
        );
      }

      if (supabaseAdmin) {
        await supabaseAdmin
          .from('subscriptions')
          .update({
            status: 'canceled',
            canonical_status: 'CANCELED',
            canceled_at: new Date().toISOString(),
          })
          .eq('stripe_subscription_id', sub.id);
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
