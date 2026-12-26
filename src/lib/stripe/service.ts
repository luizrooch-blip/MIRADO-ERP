import type Stripe from 'stripe';
import type { BillingCycle } from '../../domain/types/auth';
import type { Subscription } from '../../domain/billing/types';
import { BillingService } from '../../domain/billing/BillingService';
import { getStripeClient, isStripeConfigured } from './client';
import { createSupabaseAdminClient } from '../supabase/admin';
import {
  assertSupabaseOk,
  isMissingTableError,
  updateSubscriptionByTenant,
  upsertSubscriptionWithClient,
} from '../billing/supabase-subscriptions';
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

export class StripeWebhookError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'StripeWebhookError';
    this.status = status;
  }
}

const VALID_BILLING_CYCLES: BillingCycle[] = ['monthly', 'quarterly', 'semiannual', 'annual'];

function normalizeBillingCycle(value?: string | null): BillingCycle {
  return VALID_BILLING_CYCLES.includes(value as BillingCycle)
    ? (value as BillingCycle)
    : 'monthly';
}

function getStripeSubscriptionPeriod(stripeSub: Stripe.Subscription): {
  start?: string;
  end?: string;
} {
  const raw = stripeSub as unknown as {
    current_period_start?: number;
    current_period_end?: number;
    items?: {
      data?: Array<{ current_period_start?: number; current_period_end?: number }>;
    };
  };
  const item = raw.items?.data?.[0];
  const start = raw.current_period_start ?? item?.current_period_start;
  const end = raw.current_period_end ?? item?.current_period_end;
  return {
    start: typeof start === 'number' ? new Date(start * 1000).toISOString() : undefined,
    end: typeof end === 'number' ? new Date(end * 1000).toISOString() : undefined,
  };
}

function getInvoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const raw = invoice as unknown as { subscription?: string | { id?: string } | null };
  if (typeof raw.subscription === 'string') return raw.subscription;
  if (raw.subscription && typeof raw.subscription === 'object' && raw.subscription.id) {
    return raw.subscription.id;
  }
  return null;
}

function getInvoiceMetadataTenantId(invoice: Stripe.Invoice): string | undefined {
  const raw = invoice as unknown as {
    subscription_details?: { metadata?: Record<string, string> };
    parent?: { subscription_details?: { metadata?: Record<string, string> } };
  };
  return (
    raw.parent?.subscription_details?.metadata?.tenantId ||
    raw.subscription_details?.metadata?.tenantId ||
    undefined
  );
}

function getStripeCustomerId(source: { customer?: string | { id?: string } | null }): string | null {
  if (typeof source.customer === 'string') return source.customer;
  return source.customer?.id || null;
}

function slugifyTenant(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'atelie'
  );
}

/**
 * Garante que o tenant exista no Supabase e esteja com o status desejado.
 * O webhook pode chegar antes do tenant ser provisionado pelo registro/auth trigger.
 */
async function ensureSupabaseTenant(
  supabaseAdmin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  tenantId: string,
  status: 'active' | 'trial' | 'suspended' | 'cancelled',
  fallback?: { name?: string | null; email?: string | null; slug?: string | null }
): Promise<void> {
  const nowIso = new Date().toISOString();
  const { data: updated, error: updateError } = await supabaseAdmin
    .from('tenants')
    .update({ status, updated_at: nowIso })
    .eq('id', tenantId)
    .select('id');

  assertSupabaseOk(updateError, `Falha ao atualizar tenant ${tenantId}`);

  if (updated && updated.length > 0) return;

  const name = fallback?.name || 'Ateliê MIRADO';
  const slugBase = fallback?.slug || slugifyTenant(name);
  const slugSuffix = tenantId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toLowerCase() || 'tenant';
  const { error: insertError } = await supabaseAdmin.from('tenants').upsert(
    {
      id: tenantId,
      name,
      slug: `${slugifyTenant(slugBase)}-${slugSuffix}`,
      email: fallback?.email || null,
      status,
      updated_at: nowIso,
    },
    { onConflict: 'id' }
  );

  assertSupabaseOk(insertError, `Falha ao criar tenant ${tenantId} no Supabase`);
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
  } catch (error) {
    console.error(
      '[stripe] Falha ao criar/reutilizar cliente Stripe:',
      error instanceof Error ? error.message : error
    );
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
      const db = getDb();
      const idx = db.subscriptions.findIndex((s) => s.organizationId === input.tenantId);
      if (idx !== -1 && customerId) {
        db.subscriptions[idx].providerCustomerId = customerId;
        db.subscriptions[idx].provider = 'stripe';
        saveDb(db);
      }
    } catch (error) {
      console.error(
        '[stripe] Falha ao vincular cliente Stripe no banco local:',
        error instanceof Error ? error.message : error
      );
    }

    const supabaseAdmin = createSupabaseAdminClient();
    if (supabaseAdmin && customerId) {
      try {
        await updateSubscriptionByTenant(supabaseAdmin, input.tenantId, {
          stripe_customer_id: customerId,
        });
      } catch (error) {
        // Webhook é a fonte de verdade; não bloqueia o checkout se o vínculo falhar aqui
        console.error(
          '[stripe] Falha ao vincular cliente Stripe no Supabase:',
          error instanceof Error ? error.message : error
        );
      }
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

export async function setStripeSubscriptionCancelAtPeriodEnd(
  stripeSubscriptionId: string,
  cancelAtPeriodEnd: boolean
): Promise<void> {
  const stripe = getStripeClient();
  if (!stripe || !stripeSubscriptionId) return;
  await stripe.subscriptions.update(stripeSubscriptionId, {
    cancel_at_period_end: cancelAtPeriodEnd,
  });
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
    throw new StripeWebhookError(
      'Stripe ou STRIPE_WEBHOOK_SECRET não configurados no ambiente.',
      500
    );
  }

  if (!signature) {
    throw new StripeWebhookError('Cabeçalho stripe-signature ausente.', 400);
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error) {
    throw new StripeWebhookError(
      `Assinatura do webhook Stripe inválida${error instanceof Error ? `: ${error.message}` : '.'}`,
      400
    );
  }

  const supabaseAdmin = createSupabaseAdminClient();
  const localDb = getDb();

  // STRICT IDEMPOTENCY CHECK (prevents duplicate processing across webhook retries)
  if (supabaseAdmin) {
    const { data: existing, error: idempotencyError } = await supabaseAdmin
      .from('stripe_webhook_events')
      .select('event_id')
      .eq('event_id', event.id)
      .maybeSingle();

    if (isMissingTableError(idempotencyError)) {
      console.warn(
        '[stripe/webhook] Tabela stripe_webhook_events ausente; usando idempotência local (aplique a migration 008).'
      );
    } else {
      assertSupabaseOk(idempotencyError, 'Falha ao consultar idempotência do webhook');
      if (existing) {
        return { received: true, eventType: event.type, handled: true, duplicate: true };
      }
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
      const { error: recordError } = await supabaseAdmin.from('stripe_webhook_events').upsert(
        {
          event_id: event.id,
          event_type: event.type,
          processed_at: processedAt,
        },
        { onConflict: 'event_id' }
      );
      if (isMissingTableError(recordError)) {
        console.warn(
          '[stripe/webhook] Tabela stripe_webhook_events ausente; idempotência registrada apenas localmente.'
        );
      } else {
        assertSupabaseOk(recordError, 'Falha ao registrar idempotência do webhook');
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
        const cycle = normalizeBillingCycle(session.metadata?.billingCycle);
        const period = BillingService.calculatePeriod(cycle);
        const pricing = BillingService.getCyclePrice(cycle);
        const customerId = getStripeCustomerId(session);
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id || null;

        const activationOptions = {
          provider: 'stripe' as const,
          providerCustomerId: customerId || undefined,
          providerSubscriptionId: subscriptionId || undefined,
          periodStart: period.start,
          periodEnd: period.end,
        };

        // Update local DB subscription (ends trial and reactivates workspace if expired)
        const idx = localDb.subscriptions.findIndex((s) => s.organizationId === tenantId);
        let localSub: Subscription;
        if (idx !== -1) {
          localSub = BillingService.activatePaidSubscription(
            localDb.subscriptions[idx],
            cycle,
            activationOptions
          );
          localDb.subscriptions[idx] = localSub;
        } else {
          const base: Subscription = {
            ...BillingService.createTrialSubscription(tenantId),
            trialStartedAt: undefined,
            trialEndsAt: undefined,
            trialUsed: true,
          };
          localSub = BillingService.activatePaidSubscription(base, cycle, activationOptions);
          localDb.subscriptions.push(localSub);
        }

        const tenantIdx = localDb.tenants.findIndex((t) => t.id === tenantId);
        const localTenant = tenantIdx !== -1 ? localDb.tenants[tenantIdx] : undefined;
        if (tenantIdx !== -1) localDb.tenants[tenantIdx].status = 'active';

        if (supabaseAdmin) {
          await ensureSupabaseTenant(supabaseAdmin, tenantId, 'active', {
            name: localTenant?.name || session.customer_details?.name,
            email: localTenant?.email || session.customer_details?.email || session.customer_email,
            slug: localTenant?.slug,
          });
          await upsertSubscriptionWithClient(supabaseAdmin, localSub);
        }

        writeAuditLog(
          localDb,
          'stripe@webhook',
          'Assinatura Ativada via Stripe',
          `Checkout confirmado (${session.id}) · ciclo ${pricing.label} · ambiente ${tenantId}`,
          tenantId
        );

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
        const { error: chargeError } = await supabaseAdmin
          .from('payment_charges')
          .update({ status: 'paid' })
          .eq('external_session_id', session.id);
        assertSupabaseOk(chargeError, `Falha ao marcar cobrança ${session.id} como paga`);
        handled = true;
      }
      break;
    }

    case 'invoice.paid': {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = getStripeCustomerId(invoice);
      const stripeSubscriptionId = getInvoiceSubscriptionId(invoice);

      if (customerId || stripeSubscriptionId) {
        const amountBrl = (invoice.amount_paid || 0) / 100;
        const invoiceNumber =
          invoice.number || `STRIPE-${invoice.id.slice(-8).toUpperCase()}`;
        const issuedAt =
          typeof invoice.created === 'number'
            ? new Date(invoice.created * 1000).toISOString()
            : new Date().toISOString();

        const localSub = localDb.subscriptions.find(
          (s) =>
            (stripeSubscriptionId && s.providerSubscriptionId === stripeSubscriptionId) ||
            (customerId && s.providerCustomerId === customerId)
        );
        if (localSub) {
          localSub.status = 'active';
          localSub.canonicalStatus = 'ACTIVE';
          if (stripeSubscriptionId) localSub.providerSubscriptionId = stripeSubscriptionId;
          if (customerId) localSub.providerCustomerId = customerId;
          localDb.billingInvoices = [
            {
              id: invoice.id,
              tenantId: localSub.organizationId,
              number: invoiceNumber,
              date: issuedAt.slice(0, 10),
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
          let subscriptionRow: {
            id: string;
            tenant_id: string;
            billing_cycle: string | null;
          } | null = null;

          if (stripeSubscriptionId) {
            const { data, error } = await supabaseAdmin
              .from('subscriptions')
              .select('id, tenant_id, billing_cycle')
              .eq('stripe_subscription_id', stripeSubscriptionId)
              .maybeSingle();
            assertSupabaseOk(
              error,
              `Falha ao buscar assinatura Stripe ${stripeSubscriptionId}`
            );
            subscriptionRow = data;
          }

          if (!subscriptionRow && customerId) {
            const { data, error } = await supabaseAdmin
              .from('subscriptions')
              .select('id, tenant_id, billing_cycle')
              .eq('stripe_customer_id', customerId)
              .maybeSingle();
            assertSupabaseOk(error, `Falha ao buscar assinatura do cliente ${customerId}`);
            subscriptionRow = data;
          }

          // Evento fora de ordem: cria a assinatura a partir dos metadados do Stripe
          if (!subscriptionRow && stripeSubscriptionId) {
            const tenantFromMetadata = getInvoiceMetadataTenantId(invoice);
            if (tenantFromMetadata) {
              let tenantSub = localDb.subscriptions.find(
                (s) => s.organizationId === tenantFromMetadata
              );
              if (!tenantSub) {
                const cycle = normalizeBillingCycle(invoice.metadata?.billingCycle);
                const period = BillingService.calculatePeriod(cycle);
                const base: Subscription = {
                  ...BillingService.createTrialSubscription(tenantFromMetadata),
                  trialStartedAt: undefined,
                  trialEndsAt: undefined,
                  trialUsed: true,
                };
                tenantSub = BillingService.activatePaidSubscription(base, cycle, {
                  provider: 'stripe',
                  providerCustomerId: customerId || undefined,
                  providerSubscriptionId: stripeSubscriptionId,
                  periodStart: period.start,
                  periodEnd: period.end,
                });
                localDb.subscriptions.push(tenantSub);
              } else {
                tenantSub.status = 'active';
                tenantSub.canonicalStatus = 'ACTIVE';
                tenantSub.providerSubscriptionId = stripeSubscriptionId;
                if (customerId) tenantSub.providerCustomerId = customerId;
              }

              const localTenant = localDb.tenants.find((t) => t.id === tenantFromMetadata);
              await ensureSupabaseTenant(supabaseAdmin, tenantFromMetadata, 'active', {
                name: localTenant?.name,
                email: localTenant?.email,
                slug: localTenant?.slug,
              });
              const savedRow = await upsertSubscriptionWithClient(supabaseAdmin, tenantSub);
              subscriptionRow = {
                id: String(savedRow.id),
                tenant_id: String(savedRow.tenant_id),
                billing_cycle: savedRow.billing_cycle || tenantSub.billingCycle,
              };
            }
          }

          if (subscriptionRow) {
            const { error: statusError } = await supabaseAdmin
              .from('subscriptions')
              .update({
                status: 'active',
                canonical_status: 'ACTIVE',
                updated_at: new Date().toISOString(),
              })
              .eq('id', subscriptionRow.id);
            assertSupabaseOk(
              statusError,
              `Falha ao ativar assinatura ${subscriptionRow.id}`
            );

            const { error: invoiceError } = await supabaseAdmin
              .from('billing_invoices')
              .upsert(
                {
                  tenant_id: subscriptionRow.tenant_id,
                  subscription_id: subscriptionRow.id,
                  invoice_number: invoiceNumber,
                  amount_brl: amountBrl,
                  status: 'paid',
                  billing_cycle:
                    subscriptionRow.billing_cycle || localSub?.billingCycle || 'monthly',
                  stripe_invoice_id: invoice.id,
                  hosted_invoice_url: invoice.hosted_invoice_url || null,
                  issued_at: issuedAt,
                },
                { onConflict: 'stripe_invoice_id' }
              );
            assertSupabaseOk(invoiceError, `Falha ao registrar fatura ${invoice.id}`);
          }
        }
        handled = true;
      }
      break;
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = getStripeCustomerId(invoice);
      const stripeSubscriptionId = getInvoiceSubscriptionId(invoice);
      if (customerId || stripeSubscriptionId) {
        const localSub = localDb.subscriptions.find(
          (s) =>
            (stripeSubscriptionId && s.providerSubscriptionId === stripeSubscriptionId) ||
            (customerId && s.providerCustomerId === customerId)
        );
        if (localSub) {
          localSub.status = 'past_due';
          localSub.canonicalStatus = 'PAST_DUE';
          writeAuditLog(
            localDb,
            'stripe@webhook',
            'Pagamento em Atraso',
            `Falha na cobrança da fatura ${invoice.id} para cliente ${customerId || stripeSubscriptionId}.`,
            localSub.organizationId
          );
        }

        if (supabaseAdmin) {
          const filterColumn = stripeSubscriptionId
            ? 'stripe_subscription_id'
            : 'stripe_customer_id';
          const filterValue = stripeSubscriptionId || customerId;
          const { error: pastDueError } = await supabaseAdmin
            .from('subscriptions')
            .update({
              status: 'past_due',
              canonical_status: 'PAST_DUE',
              updated_at: new Date().toISOString(),
            })
            .eq(filterColumn, filterValue);
          assertSupabaseOk(
            pastDueError,
            `Falha ao marcar assinatura como past_due (fatura ${invoice.id})`
          );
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
      const stripeTenantId = stripeSub.metadata?.tenantId;
      const period = getStripeSubscriptionPeriod(stripeSub);
      const customerId = getStripeCustomerId(stripeSub);
      const canceledAtIso = stripeSub.canceled_at
        ? new Date(stripeSub.canceled_at * 1000).toISOString()
        : undefined;

      const localSub = localDb.subscriptions.find(
        (s) =>
          s.providerSubscriptionId === stripeSub.id ||
          (stripeTenantId && s.organizationId === stripeTenantId)
      );
      if (localSub) {
        localSub.status = mapped.legacy;
        localSub.canonicalStatus = mapped.canonical;
        localSub.cancelAtPeriodEnd = Boolean(stripeSub.cancel_at_period_end);
        localSub.providerSubscriptionId = stripeSub.id;
        if (customerId) localSub.providerCustomerId = customerId;
        if (period.start) localSub.currentPeriodStart = period.start;
        if (period.end) localSub.currentPeriodEnd = period.end;
        if (canceledAtIso) localSub.canceledAt = canceledAtIso;
      }

      if (supabaseAdmin) {
        const patch: Record<string, unknown> = {
          status: mapped.legacy,
          canonical_status: mapped.canonical,
          cancel_at_period_end: Boolean(stripeSub.cancel_at_period_end),
          updated_at: new Date().toISOString(),
        };
        if (customerId) patch.stripe_customer_id = customerId;
        if (period.start) patch.current_period_start = period.start;
        if (period.end) patch.current_period_end = period.end;
        if (canceledAtIso) patch.canceled_at = canceledAtIso;

        const { data: updatedRows, error: updateError } = await supabaseAdmin
          .from('subscriptions')
          .update(patch)
          .eq('stripe_subscription_id', stripeSub.id)
          .select('id');
        assertSupabaseOk(
          updateError,
          `Falha ao atualizar assinatura Stripe ${stripeSub.id}`
        );

        const matched = Boolean(updatedRows && updatedRows.length > 0);
        if (!matched && localSub) {
          const localTenant = localDb.tenants.find(
            (t) => t.id === localSub.organizationId
          );
          const tenantStatus =
            mapped.canonical === 'ACTIVE'
              ? 'active'
              : localTenant?.status === 'trial'
                ? 'trial'
                : localTenant?.status === 'suspended'
                  ? 'suspended'
                  : localTenant?.status === 'cancelled'
                    ? 'cancelled'
                    : 'active';
          await ensureSupabaseTenant(supabaseAdmin, localSub.organizationId, tenantStatus, {
            name: localTenant?.name,
            email: localTenant?.email,
            slug: localTenant?.slug,
          });
          await upsertSubscriptionWithClient(supabaseAdmin, localSub);
        } else if (!matched && stripeTenantId) {
          const { error: fallbackError } = await supabaseAdmin
            .from('subscriptions')
            .update({ ...patch, stripe_subscription_id: stripeSub.id })
            .eq('tenant_id', stripeTenantId);
          assertSupabaseOk(
            fallbackError,
            `Falha ao atualizar assinatura do tenant ${stripeTenantId}`
          );
        }
      }
      handled = true;
      break;
    }

    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      const stripeTenantId = sub.metadata?.tenantId;
      const canceledAtIso = new Date().toISOString();
      const localSub = localDb.subscriptions.find(
        (s) =>
          s.providerSubscriptionId === sub.id ||
          (stripeTenantId && s.organizationId === stripeTenantId)
      );
      if (localSub) {
        localSub.status = 'canceled';
        localSub.canonicalStatus = 'CANCELED';
        localSub.canceledAt = canceledAtIso;
        localSub.cancelAtPeriodEnd = false;
        writeAuditLog(
          localDb,
          'stripe@webhook',
          'Assinatura Cancelada',
          `Assinatura ${sub.id} encerrada pelo Stripe. Dados permanecem preservados.`,
          localSub.organizationId
        );
      }

      if (supabaseAdmin) {
        const patch = {
          status: 'canceled',
          canonical_status: 'CANCELED',
          canceled_at: canceledAtIso,
          cancel_at_period_end: false,
          updated_at: canceledAtIso,
        };
        const { data: updatedRows, error: updateError } = await supabaseAdmin
          .from('subscriptions')
          .update(patch)
          .eq('stripe_subscription_id', sub.id)
          .select('id');
        assertSupabaseOk(
          updateError,
          `Falha ao cancelar assinatura Stripe ${sub.id}`
        );

        const matched = Boolean(updatedRows && updatedRows.length > 0);
        if (!matched && localSub) {
          await upsertSubscriptionWithClient(supabaseAdmin, localSub);
        } else if (!matched && stripeTenantId) {
          const { error: fallbackError } = await supabaseAdmin
            .from('subscriptions')
            .update({ ...patch, stripe_subscription_id: sub.id })
            .eq('tenant_id', stripeTenantId);
          assertSupabaseOk(
            fallbackError,
            `Falha ao cancelar assinatura do tenant ${stripeTenantId}`
          );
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
