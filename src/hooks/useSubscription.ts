import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthContext } from '../context/AuthContext';
import { safeStorage } from '../utils/storage';
import { BillingService } from '../domain/billing/BillingService';
import type {
  CanonicalSubscriptionStatus,
  TrialCommunicationStage,
} from '../domain/billing/types';

export interface UseSubscriptionOptions {
  onNavigate?: (view: string) => void;
  currentView?: string;
  redirectTo?: string;
}

interface ServerBillingSnapshot {
  canonicalStatus: CanonicalSubscriptionStatus;
  statusLabel: string;
  writeAllowed: boolean;
  isTrial: boolean;
  isTrialExpired: boolean;
  isExpired: boolean;
  daysUntilRenewal: number;
  trialDaysRemaining: number;
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  trialUsed?: boolean;
  reactivatedAt?: string | null;
  trialStage: TrialCommunicationStage;
  canManageSubscription: boolean;
}

export const useSubscription = (
  onNavigateOrOptions?: ((view: string) => void) | UseSubscriptionOptions,
  currentViewProp?: string
) => {
  const {
    user,
    subscription,
    currentPlan,
    availablePlans,
    invoices,
    paymentMethods,
    upgradePlan,
    downgradePlan,
    cancelSubscription,
    reactivateSubscription,
    renewSubscription,
    simulateStatus,
    checkLimit,
    recordUsageDelta,
    addPaymentMethod,
    removePaymentMethod,
    setDefaultPaymentMethod,
  } = useAuthContext();

  const [serverSnapshot, setServerSnapshot] = useState<ServerBillingSnapshot | null>(null);

  const fetchServerSnapshot = useCallback(async () => {
    const jwt = safeStorage.getItem('as_jwt');
    if (!jwt) return;
    try {
      const res = await fetch('/api/billing/subscription', {
        headers: { Authorization: `Bearer ${jwt}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      setServerSnapshot({
        canonicalStatus: data.canonicalStatus,
        statusLabel: data.statusLabel,
        writeAllowed: Boolean(data.writeAllowed),
        isTrial: Boolean(data.isTrial),
        isTrialExpired: Boolean(data.isTrialExpired),
        isExpired: Boolean(data.isExpired),
        daysUntilRenewal: Number(data.daysUntilRenewal ?? 0),
        trialDaysRemaining: Number(data.trialDaysRemaining ?? 0),
        trialStartedAt: data.trialStartedAt ?? null,
        trialEndsAt: data.trialEndsAt ?? null,
        trialUsed: Boolean(data.trialUsed),
        reactivatedAt: data.reactivatedAt ?? null,
        trialStage: data.trialStage || 'ongoing',
        canManageSubscription: Boolean(data.canManageSubscription),
      });
    } catch {
      // Fall back gracefully to persisted local repository state when API is offline
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setServerSnapshot(null);
      return;
    }
    fetchServerSnapshot();
  }, [user?.id, fetchServerSnapshot]);

  const options: UseSubscriptionOptions = useMemo(() => {
    if (typeof onNavigateOrOptions === 'function') {
      return {
        onNavigate: onNavigateOrOptions,
        currentView: currentViewProp,
        redirectTo: 'subscription',
      };
    } else if (onNavigateOrOptions && typeof onNavigateOrOptions === 'object') {
      return { redirectTo: 'subscription', ...onNavigateOrOptions };
    }
    return { redirectTo: 'subscription' };
  }, [onNavigateOrOptions, currentViewProp]);

  const accountCreatedAt = useMemo(() => {
    if (serverSnapshot?.trialStartedAt) return new Date(serverSnapshot.trialStartedAt);
    if (subscription?.trialStartedAt) return new Date(subscription.trialStartedAt);
    if (user?.createdAt) return new Date(user.createdAt);
    if (subscription?.startDate) return new Date(subscription.startDate);
    return new Date();
  }, [
    serverSnapshot?.trialStartedAt,
    subscription?.trialStartedAt,
    user?.createdAt,
    subscription?.startDate,
  ]);

  const expiryDate = useMemo(() => {
    if (serverSnapshot?.isTrial && serverSnapshot?.trialEndsAt) {
      return new Date(serverSnapshot.trialEndsAt);
    }
    if (subscription?.status === 'trialing' && subscription?.trialEndsAt) {
      return new Date(subscription.trialEndsAt);
    }
    if (subscription?.currentPeriodEnd) {
      return new Date(subscription.currentPeriodEnd);
    }
    return new Date(accountCreatedAt.getTime() + BillingService.TRIAL_DAYS * 24 * 60 * 60 * 1000);
  }, [
    serverSnapshot?.isTrial,
    serverSnapshot?.trialEndsAt,
    subscription?.status,
    subscription?.trialEndsAt,
    subscription?.currentPeriodEnd,
    accountCreatedAt,
  ]);

  // Prefer backend state as source of truth when available
  const localCanonical: CanonicalSubscriptionStatus = useMemo(
    () => BillingService.resolveCanonicalState(subscription as any),
    [subscription]
  );

  const canonicalStatus: CanonicalSubscriptionStatus =
    serverSnapshot?.canonicalStatus ?? localCanonical;

  const isTrial = canonicalStatus === 'TRIAL';
  const isTrialExpired = canonicalStatus === 'TRIAL_EXPIRED';
  const writeAllowed =
    serverSnapshot?.writeAllowed ?? (canonicalStatus === 'TRIAL' || canonicalStatus === 'ACTIVE');
  const isExpired = !writeAllowed;

  const localDaysRemaining = useMemo(() => {
    const diffMs = expiryDate.getTime() - Date.now();
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }, [expiryDate]);

  const daysRemaining = isTrial
    ? serverSnapshot?.trialDaysRemaining ?? localDaysRemaining
    : isExpired
      ? 0
      : serverSnapshot?.daysUntilRenewal ?? localDaysRemaining;

  const trialDaysRemaining = isTrial ? daysRemaining : 0;
  const trialStage: TrialCommunicationStage =
    serverSnapshot?.trialStage ?? BillingService.getTrialStage(daysRemaining, isTrialExpired);

  const status: 'active' | 'expired' = isExpired ? 'expired' : 'active';
  const isUrgent = daysRemaining <= 3 || isExpired;

  const formattedRemainingTime = isExpired
    ? '0 dias restantes'
    : daysRemaining === 1
      ? '1 dia restante'
      : `${daysRemaining} dias restantes`;

  const statusLabel =
    serverSnapshot?.statusLabel || BillingService.getStatusLabel(canonicalStatus);

  const canManageSubscription =
    serverSnapshot?.canManageSubscription ??
    (user?.role === 'admin' ||
      (user?.roleLabel || '').toLowerCase().includes('admin'));

  const trialStartedAt = serverSnapshot?.trialStartedAt ?? subscription?.trialStartedAt ?? null;
  const trialEndsAt = serverSnapshot?.trialEndsAt ?? subscription?.trialEndsAt ?? null;
  const reactivatedAt = serverSnapshot?.reactivatedAt ?? subscription?.reactivatedAt ?? null;

  const hasDefaultPaymentMethod = (paymentMethods || []).some((pm) => Boolean(pm && pm.isDefault));
  const isAutoRenewActive = Boolean(
    subscription &&
      !subscription.cancelAtPeriodEnd &&
      canonicalStatus === 'ACTIVE' &&
      hasDefaultPaymentMethod
  );

  return {
    subscription,
    canonicalStatus,
    statusLabel,
    status,
    writeAllowed,
    isExpired,
    isTrial,
    isTrialExpired,
    trialStage,
    trialStartedAt,
    trialEndsAt,
    reactivatedAt,
    daysRemaining,
    daysUntilRenewal: daysRemaining,
    isUrgent,
    formattedRemainingTime,
    accountCreatedAt,
    expiryDate,
    currentPlan,
    availablePlans,
    invoices,
    paymentMethods,
    trialDaysRemaining,
    canManageSubscription,
    isAutoRenewActive,
    hasDefaultPaymentMethod,
    refreshSubscriptionState: fetchServerSnapshot,
    upgradePlan,
    downgradePlan,
    cancelSubscription,
    reactivateSubscription,
    renewSubscription,
    simulateStatus,
    checkLimit,
    recordUsageDelta,
    addPaymentMethod,
    removePaymentMethod,
    setDefaultPaymentMethod,
  };
};
