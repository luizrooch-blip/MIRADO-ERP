import type {
  BillingPlan,
  Subscription,
  OrganizationUsage,
  LimitCheckResult,
  PlanFeatures,
  BillingCycle,
  PlanId,
  CanonicalSubscriptionStatus,
  SubscriptionStatus,
  TrialCommunicationStage,
} from './types.ts';
import { getPlanById, TRIAL_DURATION_DAYS, DEFAULT_CYCLE_PRICING } from './plans.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export class BillingService {
  static readonly TRIAL_DAYS = TRIAL_DURATION_DAYS;

  /**
   * Resolves the canonical SaaS subscription state using persisted timestamps as source of truth.
   */
  static resolveCanonicalState(
    subscription?: Partial<Subscription> | null,
    nowMs: number = Date.now()
  ): CanonicalSubscriptionStatus {
    if (!subscription) return 'PENDING';

    const rawCanonical = subscription.canonicalStatus;
    const status = String(subscription.status || '').toLowerCase();

    // Explicit terminal / billing problem states
    if (status === 'suspended' || rawCanonical === 'SUSPENDED') return 'SUSPENDED';
    if (status === 'past_due' || rawCanonical === 'PAST_DUE') return 'PAST_DUE';
    if (status === 'canceled' || status === 'cancelled' || rawCanonical === 'CANCELED') {
      return 'CANCELED';
    }
    if (status === 'incomplete' || rawCanonical === 'PENDING') return 'PENDING';

    // Trial states — strictly evaluated against persisted trialEndsAt
    if (status === 'trialing' || rawCanonical === 'TRIAL') {
      const trialEndRaw = subscription.trialEndsAt || subscription.currentPeriodEnd;
      if (!trialEndRaw) return 'TRIAL_EXPIRED';
      const trialEndMs = new Date(trialEndRaw).getTime();
      if (!Number.isFinite(trialEndMs) || nowMs >= trialEndMs) {
        return 'TRIAL_EXPIRED';
      }
      return 'TRIAL';
    }

    if (rawCanonical === 'TRIAL_EXPIRED') {
      return 'TRIAL_EXPIRED';
    }

    if (status === 'expired') {
      return subscription.trialEndsAt && !subscription.providerSubscriptionId
        ? 'TRIAL_EXPIRED'
        : 'SUSPENDED';
    }

    // Active paid subscription
    if (status === 'active' || rawCanonical === 'ACTIVE') {
      if (subscription.currentPeriodEnd) {
        const endMs = new Date(subscription.currentPeriodEnd).getTime();
        // 3-day grace period for paid renewals awaiting webhook confirmation
        const graceMs = 3 * DAY_MS;
        if (Number.isFinite(endMs) && nowMs > endMs + graceMs) {
          return subscription.trialEndsAt && !subscription.providerSubscriptionId
            ? 'TRIAL_EXPIRED'
            : 'PAST_DUE';
        }
      }
      return 'ACTIVE';
    }

    return 'PENDING';
  }

  /**
   * Maps a canonical state back to legacy SubscriptionStatus for DB compatibility.
   */
  static toLegacyStatus(canonical: CanonicalSubscriptionStatus): SubscriptionStatus {
    switch (canonical) {
      case 'TRIAL':
        return 'trialing';
      case 'TRIAL_EXPIRED':
        return 'expired';
      case 'ACTIVE':
        return 'active';
      case 'PAST_DUE':
        return 'past_due';
      case 'SUSPENDED':
        return 'suspended';
      case 'CANCELED':
        return 'canceled';
      case 'PENDING':
      default:
        return 'incomplete';
    }
  }

  /**
   * Operational read/write access rule: only TRIAL (within 20 days) and ACTIVE may write.
   */
  static isOperationalWriteAllowed(
    subscription?: Partial<Subscription> | null,
    nowMs: number = Date.now()
  ): boolean {
    const state = this.resolveCanonicalState(subscription, nowMs);
    return state === 'TRIAL' || state === 'ACTIVE';
  }

  /**
   * True when the subscription cannot perform operational mutations (trial expired, suspended, etc).
   */
  static isSubscriptionExpired(
    subscription?: Partial<Subscription> | null,
    nowMs: number = Date.now()
  ): boolean {
    if (!subscription) return true;
    const state = this.resolveCanonicalState(subscription, nowMs);
    return state !== 'TRIAL' && state !== 'ACTIVE';
  }

  static isTrialExpired(
    subscription?: Partial<Subscription> | null,
    nowMs: number = Date.now()
  ): boolean {
    return this.resolveCanonicalState(subscription, nowMs) === 'TRIAL_EXPIRED';
  }

  static isInTrial(
    subscription?: Partial<Subscription> | null,
    nowMs: number = Date.now()
  ): boolean {
    return this.resolveCanonicalState(subscription, nowMs) === 'TRIAL';
  }

  static getTrialStage(daysRemaining: number, expired: boolean): TrialCommunicationStage {
    if (expired || daysRemaining <= 0) return 'expired';
    if (daysRemaining <= 3) return 'urgent';
    if (daysRemaining <= 7) return 'approaching';
    if (daysRemaining >= 18) return 'welcome';
    return 'ongoing';
  }

  static hasFeature(plan: BillingPlan, featureKey: keyof PlanFeatures): boolean {
    return Boolean(plan.features[featureKey]);
  }

  private static formatDateBR(isoDateString?: string): string {
    if (!isoDateString) return 'próximo ciclo';
    try {
      const d = new Date(isoDateString);
      return d.toLocaleDateString('pt-BR');
    } catch {
      return isoDateString;
    }
  }

  /**
   * Centralized operational limit validation.
   */
  static checkOperationalLimit(
    subscription: Subscription | null,
    plan: BillingPlan,
    usage: OrganizationUsage,
    resourceKey:
      | 'ordersThisMonth'
      | 'quotesThisMonth'
      | 'productionThisMonth'
      | 'usersCount'
      | 'ateliersCount'
      | 'productsCount'
      | 'storageUsedMb',
    amountToAdd: number = 1
  ): LimitCheckResult {
    const canonical = this.resolveCanonicalState(subscription);

    if (canonical !== 'TRIAL' && canonical !== 'ACTIVE') {
      const message =
        canonical === 'TRIAL_EXPIRED'
          ? 'Seu período gratuito de 20 dias chegou ao fim. Seus dados continuam preservados. Escolha um plano para continuar operando.'
          : canonical === 'PAST_DUE'
            ? 'Pagamento pendente. Regularize sua assinatura para liberar novas operações.'
            : 'Assinatura inativa. Seus dados continuam preservados. Escolha um plano para reativar seu ambiente.';

      return {
        allowed: false,
        reason: 'subscription_expired',
        resourceKey,
        current: usage[resourceKey] || 0,
        max: 0,
        message,
        nextPeriodDate: this.formatDateBR(subscription?.currentPeriodEnd),
      };
    }

    let max = -1;
    let resourceLabel = 'operações';

    switch (resourceKey) {
      case 'ordersThisMonth':
        max = plan.limits.maxOrdersPerMonth;
        resourceLabel = 'pedidos de venda';
        break;
      case 'quotesThisMonth':
        max = plan.limits.maxQuotesPerMonth;
        resourceLabel = 'orçamentos';
        break;
      case 'productionThisMonth':
        max = plan.limits.maxOrdersPerMonth;
        resourceLabel = 'ordens de produção';
        break;
      case 'usersCount':
        max = plan.limits.maxUsers;
        resourceLabel = 'operadores';
        break;
      case 'ateliersCount':
        max = plan.limits.maxAteliers;
        resourceLabel = 'ateliês operacionais';
        break;
      case 'productsCount':
        max = plan.limits.maxProducts;
        resourceLabel = 'produtos no catálogo';
        break;
      case 'storageUsedMb':
        max = plan.limits.maxStorageMb;
        resourceLabel = 'MB de armazenamento';
        break;
    }

    if (max === -1 || max >= 9999) {
      return {
        allowed: true,
        reason: 'ok',
        resourceKey,
        current: usage[resourceKey] || 0,
        max: 9999,
      };
    }

    const current = usage[resourceKey] || 0;
    const projected = current + amountToAdd;

    if (projected > max) {
      const nextDate = this.formatDateBR(subscription?.currentPeriodEnd);
      return {
        allowed: false,
        reason: 'limit_reached',
        resourceKey,
        current,
        max,
        nextPeriodDate: nextDate,
        message: `Limite mensal atingido (${current} de ${max} ${resourceLabel}). Próximo período: ${nextDate}.`,
      };
    }

    return {
      allowed: true,
      reason: 'ok',
      resourceKey,
      current,
      max,
    };
  }

  /**
   * Generates billing periods: Mensal (30), Trimestral (90), Semestral (180), Anual (365).
   */
  static calculatePeriod(
    cycle: BillingCycle,
    fromDate: Date = new Date()
  ): { start: string; end: string } {
    const start = fromDate.toISOString();
    const end = new Date(fromDate);
    if (cycle === 'annual') {
      end.setDate(end.getDate() + 365);
    } else if (cycle === 'semiannual') {
      end.setDate(end.getDate() + 180);
    } else if (cycle === 'quarterly') {
      end.setDate(end.getDate() + 90);
    } else {
      end.setDate(end.getDate() + 30);
    }
    return { start, end: end.toISOString() };
  }

  /**
   * Generates exact 20-day free trial period.
   */
  static calculateTrialPeriod(
    fromDate: Date = new Date(),
    days: number = TRIAL_DURATION_DAYS
  ): { start: string; end: string } {
    const start = fromDate.toISOString();
    const end = new Date(fromDate.getTime() + days * DAY_MS);
    return { start, end: end.toISOString() };
  }

  static getCyclePrice(cycle: BillingCycle): {
    total: number;
    monthlyEquivalent: number;
    discountPercent: number;
    label: string;
    durationDays: number;
    savings: number;
  } {
    const match =
      DEFAULT_CYCLE_PRICING.find((c) => c.cycle === cycle) || DEFAULT_CYCLE_PRICING[0];
    const labelMap: Record<BillingCycle, string> = {
      monthly: 'Mensal (30 dias)',
      quarterly: 'Trimestral (3 meses)',
      semiannual: 'Semestral (6 meses)',
      annual: 'Anual (12 meses)',
    };
    return {
      total: match.total,
      monthlyEquivalent: match.monthlyEquivalent,
      discountPercent: match.discountPercent,
      durationDays: match.durationDays,
      savings: match.savings,
      label: labelMap[match.cycle],
    };
  }

  /**
   * Creates the automatic 20-day Free Trial subscription for newly registered accounts/workspaces.
   * No immediate payment required.
   */
  static createTrialSubscription(
    organizationId: string,
    ownerUserId?: string,
    fromDate: Date = new Date()
  ): Subscription {
    const { start, end } = this.calculateTrialPeriod(fromDate, TRIAL_DURATION_DAYS);

    return {
      id: `sub_${organizationId}_${Date.now()}`,
      organizationId,
      ownerUserId,
      planId: 'basic',
      status: 'trialing',
      canonicalStatus: 'TRIAL',
      billingCycle: 'monthly',
      price: 0,
      currency: 'BRL',
      startedAt: start,
      currentPeriodStart: start,
      currentPeriodEnd: end,
      trialStartedAt: start,
      trialEndsAt: end,
      trialUsed: true,
      cancelAtPeriodEnd: false,
      provider: 'internal',
    };
  }

  /**
   * Backward-compatible alias — new workspaces always start on the 20-day TRIAL.
   */
  static createInitialSubscription(
    organizationId: string,
    _initialPlanId: PlanId = 'basic',
    ownerUserId?: string
  ): Subscription {
    return this.createTrialSubscription(organizationId, ownerUserId);
  }

  /**
   * Converts a trial / expired / canceled subscription to ACTIVE after confirmed payment.
   * Preserves historical trial dates and records reactivation timestamp when applicable.
   */
  static activatePaidSubscription(
    currentSub: Subscription,
    cycle: BillingCycle,
    opts?: {
      planId?: PlanId;
      provider?: Subscription['provider'];
      providerCustomerId?: string;
      providerSubscriptionId?: string;
      periodStart?: string;
      periodEnd?: string;
    }
  ): Subscription {
    const prevState = this.resolveCanonicalState(currentSub);
    const nowIso = new Date().toISOString();
    const period =
      opts?.periodStart && opts?.periodEnd
        ? { start: opts.periodStart, end: opts.periodEnd }
        : this.calculatePeriod(cycle);
    const pricing = this.getCyclePrice(cycle);

    const wasInactive =
      prevState === 'TRIAL_EXPIRED' ||
      prevState === 'CANCELED' ||
      prevState === 'SUSPENDED' ||
      prevState === 'PAST_DUE';

    return {
      ...currentSub,
      planId: opts?.planId || currentSub.planId || 'basic',
      status: 'active',
      canonicalStatus: 'ACTIVE',
      billingCycle: cycle,
      price: pricing.total,
      currency: 'BRL',
      currentPeriodStart: period.start,
      currentPeriodEnd: period.end,
      cancelAtPeriodEnd: false,
      canceledAt: undefined,
      trialUsed: true,
      reactivatedAt: wasInactive ? nowIso : currentSub.reactivatedAt,
      provider: opts?.provider || currentSub.provider || 'stripe',
      providerCustomerId: opts?.providerCustomerId || currentSub.providerCustomerId,
      providerSubscriptionId:
        opts?.providerSubscriptionId || currentSub.providerSubscriptionId,
    };
  }

  static upgradeSubscription(
    currentSub: Subscription,
    newPlanId: PlanId,
    cycle: BillingCycle = currentSub.billingCycle
  ): Subscription {
    return this.activatePaidSubscription(currentSub, cycle, { planId: newPlanId });
  }

  static downgradeSubscription(
    currentSub: Subscription,
    newPlanId: PlanId,
    cycle: BillingCycle = currentSub.billingCycle
  ): Subscription {
    return this.activatePaidSubscription(currentSub, cycle, { planId: newPlanId });
  }

  static scheduleCancel(currentSub: Subscription): Subscription {
    return {
      ...currentSub,
      cancelAtPeriodEnd: true,
      canceledAt: new Date().toISOString(),
    };
  }

  static reactivate(currentSub: Subscription): Subscription {
    const nowIso = new Date().toISOString();
    const canonical = this.resolveCanonicalState(currentSub);
    const isValidTrial = canonical === 'TRIAL';
    return {
      ...currentSub,
      cancelAtPeriodEnd: false,
      canceledAt: undefined,
      status: isValidTrial ? 'trialing' : 'active',
      canonicalStatus: isValidTrial ? 'TRIAL' : 'ACTIVE',
      reactivatedAt: nowIso,
    };
  }

  static renew(currentSub: Subscription, newCycle?: BillingCycle): Subscription {
    const cycle = newCycle || currentSub.billingCycle || 'monthly';
    const canonical = this.resolveCanonicalState(currentSub);
    // Only stack onto currentPeriodEnd if already on an active PAID subscription
    const baseDate =
      canonical === 'ACTIVE' &&
      currentSub.currentPeriodEnd &&
      new Date(currentSub.currentPeriodEnd).getTime() > Date.now()
        ? new Date(currentSub.currentPeriodEnd)
        : new Date();

    const { end } = this.calculatePeriod(cycle, baseDate);
    return this.activatePaidSubscription(currentSub, cycle, {
      periodStart: new Date().toISOString(),
      periodEnd: end,
    });
  }

  static getTrialDaysRemaining(
    subscription?: Partial<Subscription> | null,
    nowMs: number = Date.now()
  ): number {
    if (!subscription) return 0;
    const canonical = this.resolveCanonicalState(subscription, nowMs);
    if (canonical !== 'TRIAL') return 0;
    const endRaw = subscription.trialEndsAt || subscription.currentPeriodEnd;
    if (!endRaw) return 0;
    const diff = new Date(endRaw).getTime() - nowMs;
    return Math.max(0, Math.ceil(diff / DAY_MS));
  }

  static getDaysUntilRenewal(
    subscription?: Partial<Subscription> | null,
    nowMs: number = Date.now()
  ): number {
    if (!subscription) return 0;
    const canonical = this.resolveCanonicalState(subscription, nowMs);
    if (canonical === 'TRIAL') {
      return this.getTrialDaysRemaining(subscription, nowMs);
    }
    if (!subscription.currentPeriodEnd) return 0;
    const diff = new Date(subscription.currentPeriodEnd).getTime() - nowMs;
    return Math.max(0, Math.ceil(diff / DAY_MS));
  }

  /**
   * Returns a human-friendly Portuguese label for each canonical state.
   */
  static getStatusLabel(canonical: CanonicalSubscriptionStatus): string {
    switch (canonical) {
      case 'TRIAL':
        return 'Período Gratuito (20 dias)';
      case 'TRIAL_EXPIRED':
        return 'Período Gratuito Encerrado';
      case 'ACTIVE':
        return 'Assinatura Ativa';
      case 'PAST_DUE':
        return 'Pagamento em Atraso';
      case 'SUSPENDED':
        return 'Acesso Suspenso';
      case 'CANCELED':
        return 'Assinatura Cancelada';
      case 'PENDING':
      default:
        return 'Aguardando Confirmação';
    }
  }
}
