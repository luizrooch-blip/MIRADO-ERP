import type { SupabaseClient } from '@supabase/supabase-js';
import { BillingService } from '../../domain/billing/BillingService';
import type {
  BillingCycle,
  CanonicalSubscriptionStatus,
  PlanId,
  Subscription,
  SubscriptionStatus,
} from '../../domain/billing/types';
import { createSupabaseAdminClient } from '../supabase/admin';

export interface SupabaseErrorLike {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}

export type SupabaseSubscriptionRow = Record<string, any>;

export class SupabaseBillingError extends Error {
  readonly code?: string;

  constructor(context: string, error: SupabaseErrorLike) {
    const detail = [error.message, error.details, error.hint].filter(Boolean).join(' | ');
    super(`${context}: ${detail || 'erro desconhecido do Supabase'}`);
    this.name = 'SupabaseBillingError';
    this.code = error.code;
  }
}

/**
 * supabase-js não lança exceções: todo erro retornado precisa ser tratado aqui.
 */
export function assertSupabaseOk(error: SupabaseErrorLike | null | undefined, context: string): void {
  if (error) {
    throw new SupabaseBillingError(context, error);
  }
}

export function isMissingTableError(error: SupabaseErrorLike | null | undefined): boolean {
  if (!error) return false;
  const message = error.message || '';
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /Could not find the table/i.test(message) ||
    /relation .* does not exist/i.test(message)
  );
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function asUuidOrNull(value?: string | null): string | null {
  return value && UUID_PATTERN.test(value) ? value : null;
}

/**
 * Domínio -> linha de public.subscriptions.
 * Chave canônica: tenant_id. `plan` é espelho legado de plan_id.
 * Campos opcionais só são enviados quando definidos para não apagar dados existentes no upsert.
 */
export function subscriptionToRow(sub: Subscription): Record<string, unknown> {
  const row: Record<string, unknown> = {
    tenant_id: sub.organizationId,
    plan_id: sub.planId,
    plan: sub.planId,
    status: sub.status,
    canonical_status: sub.canonicalStatus ?? BillingService.resolveCanonicalState(sub),
    billing_cycle: sub.billingCycle,
    price_brl: sub.price,
    current_period_start: sub.currentPeriodStart,
    current_period_end: sub.currentPeriodEnd,
    cancel_at_period_end: Boolean(sub.cancelAtPeriodEnd),
    canceled_at: sub.canceledAt ?? null,
    trial_started_at: sub.trialStartedAt ?? null,
    trial_ends_at: sub.trialEndsAt ?? null,
    trial_used: Boolean(sub.trialUsed),
    reactivated_at: sub.reactivatedAt ?? null,
    updated_at: new Date().toISOString(),
  };

  const ownerUserId = asUuidOrNull(sub.ownerUserId);
  if (ownerUserId) row.owner_user_id = ownerUserId;
  if (sub.providerCustomerId) row.stripe_customer_id = sub.providerCustomerId;
  if (sub.providerSubscriptionId) row.stripe_subscription_id = sub.providerSubscriptionId;

  return row;
}

/**
 * Linha de public.subscriptions -> domínio.
 */
export function rowToSubscription(
  row: SupabaseSubscriptionRow,
  fallback?: Subscription
): Subscription {
  const status = (row.status as SubscriptionStatus) || 'incomplete';
  const canonicalStatus = (row.canonical_status as CanonicalSubscriptionStatus) || undefined;
  const billingCycle = (row.billing_cycle as BillingCycle) || 'monthly';
  const planId = (row.plan_id || row.plan || 'basic') as PlanId;
  const nowIso = new Date().toISOString();

  return {
    ...(fallback || ({} as Subscription)),
    id: String(row.id ?? fallback?.id ?? ''),
    organizationId: String(row.tenant_id ?? fallback?.organizationId ?? ''),
    ownerUserId: row.owner_user_id || fallback?.ownerUserId,
    planId,
    status,
    canonicalStatus,
    billingCycle,
    price: Number(row.price_brl ?? fallback?.price ?? 0),
    currency: fallback?.currency || 'BRL',
    startedAt: fallback?.startedAt || row.trial_started_at || row.current_period_start || nowIso,
    currentPeriodStart: row.current_period_start || fallback?.currentPeriodStart || nowIso,
    currentPeriodEnd: row.current_period_end || fallback?.currentPeriodEnd || nowIso,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
    canceledAt: row.canceled_at || undefined,
    trialStartedAt: row.trial_started_at || undefined,
    trialEndsAt: row.trial_ends_at || undefined,
    trialUsed: Boolean(row.trial_used),
    reactivatedAt: row.reactivated_at || undefined,
    provider:
      row.stripe_customer_id || row.stripe_subscription_id
        ? 'stripe'
        : fallback?.provider || 'internal',
    providerCustomerId: row.stripe_customer_id || undefined,
    providerSubscriptionId: row.stripe_subscription_id || undefined,
  };
}

export async function fetchSubscriptionByTenant(
  supabase: SupabaseClient,
  tenantId: string
): Promise<SupabaseSubscriptionRow | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('tenant_id', tenantId)
    .maybeSingle();

  assertSupabaseOk(error, `Falha ao carregar assinatura do tenant ${tenantId}`);
  return (data as SupabaseSubscriptionRow | null) ?? null;
}

export async function upsertSubscriptionWithClient(
  supabase: SupabaseClient,
  sub: Subscription
): Promise<SupabaseSubscriptionRow> {
  const { data, error } = await supabase
    .from('subscriptions')
    .upsert(subscriptionToRow(sub), { onConflict: 'tenant_id' })
    .select('*')
    .single();

  assertSupabaseOk(error, `Falha ao salvar assinatura do tenant ${sub.organizationId}`);
  return data as SupabaseSubscriptionRow;
}

export async function updateSubscriptionByTenant(
  supabase: SupabaseClient,
  tenantId: string,
  patch: Record<string, unknown>
): Promise<SupabaseSubscriptionRow[]> {
  const { data, error } = await supabase
    .from('subscriptions')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('tenant_id', tenantId)
    .select('*');

  assertSupabaseOk(error, `Falha ao atualizar assinatura do tenant ${tenantId}`);
  return (data as SupabaseSubscriptionRow[] | null) ?? [];
}

/**
 * Sincroniza a assinatura local com o Supabase usando o tenant_id canônico.
 * No-op quando o Supabase admin não está configurado (ex.: dev local sem banco).
 */
export async function syncSubscriptionToSupabase(sub: Subscription): Promise<void> {
  const supabase = createSupabaseAdminClient();
  if (!supabase) return;
  await upsertSubscriptionWithClient(supabase, sub);
}
