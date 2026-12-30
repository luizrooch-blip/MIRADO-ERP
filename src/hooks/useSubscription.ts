import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthContext } from '../context/AuthContext';
import { safeStorage } from '../utils/storage';
import { BillingService } from '../domain/billing/BillingService';
import type { BillingInvoice, UserSubscription } from '../domain/types/auth';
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
  subscription?: Partial<UserSubscription> | null;
  invoices?: BillingInvoice[];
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
    session,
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
  const inFlightRef = useRef<Promise<void> | null>(null);
  const lastFetchedAtRef = useRef<number>(0);
  const lastFetchedUserIdRef = useRef<string | null>(null);

  const fetchServerSnapshot = useCallback(async (force = false) => {
    const currUserId = user?.id || null;
    if (!currUserId) return;
    if (inFlightRef.current) return inFlightRef.current;
    if (
      !force &&
      lastFetchedUserIdRef.current === currUserId &&
      Date.now() - lastFetchedAtRef.current < 60_000
    ) {
      return;
    }

    const jwt =
      session?.accessToken ||
      safeStorage.getItem('as_jwt') ||
      safeStorage.getItem('as_access_token');
    if (!jwt) return;
    const tenantId =
      user?.activeTenantId ||
      user?.tenantId ||
      subscription?.organizationId ||
      safeStorage.getItem('as_active_tenant_id') ||
      '';

    const req = (async () => {
      try {
        const headers: Record<string, string> = {
          Authorization: `Bearer ${jwt}`,
        };
        if (tenantId) headers['x-tenant-id'] = tenantId;
        const res = await fetch('/api/billing/subscription', {
          headers,
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        lastFetchedAtRef.current = Date.now();
        lastFetchedUserIdRef.current = currUserId;
        setServerSnapshot({
          subscription: data.subscription || null,
          invoices: Array.isArray(data.invoices) ? data.invoices : undefined,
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
      } finally {
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = req;
    return req;
  }, [session?.accessToken, user?.id, user?.activeTenantId, user?.tenantId, subscription?.organizationId]);

  useEffect(() => {
    if (!user?.id) {
      setServerSnapshot(null);
      lastFetchedUserIdRef.current = null;
      lastFetchedAtRef.current = 0;
      return;
    }
    fetchServerSnapshot(false);
    // Re-fetch only when the authenticated user changes, not on silent token refreshes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const refreshSubscriptionState = useCallback(() => fetchServerSnapshot(true), [fetchServerSnapshot]);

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
    Boolean(user?.isOwner === true);

  const trialStartedAt = serverSnapshot?.trialStartedAt ?? subscription?.trialStartedAt ?? null;
  const trialEndsAt = serverSnapshot?.trialEndsAt ?? subscription?.trialEndsAt ?? null;
  const reactivatedAt = serverSnapshot?.reactivatedAt ?? subscription?.reactivatedAt ?? null;

  const effectiveSubscription = useMemo(() => {
    if (!serverSnapshot?.subscription) return subscription;
    if (!subscription) return serverSnapshot.subscription as UserSubscription;
    return {
      ...subscription,
      ...serverSnapshot.subscription,
    } as UserSubscription;
  }, [subscription, serverSnapshot?.subscription]);

  const effectiveInvoices = useMemo(() => {
    if (serverSnapshot?.invoices && serverSnapshot.invoices.length > 0) {
      return serverSnapshot.invoices;
    }
    return invoices;
  }, [serverSnapshot?.invoices, invoices]);

  const hasDefaultPaymentMethod = (paymentMethods || []).some((pm) => Boolean(pm && pm.isDefault));
  const isAutoRenewActive = Boolean(
    effectiveSubscription &&
      !effectiveSubscription.cancelAtPeriodEnd &&
      canonicalStatus === 'ACTIVE' &&
      hasDefaultPaymentMethod
  );

  return {
    subscription: effectiveSubscription,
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
    invoices: effectiveInvoices,
    paymentMethods,
    trialDaysRemaining,
    canManageSubscription,
    isAutoRenewActive,
    hasDefaultPaymentMethod,
    refreshSubscriptionState,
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
