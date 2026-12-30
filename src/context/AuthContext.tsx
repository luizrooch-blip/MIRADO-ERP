'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { 
  UserAccount, 
  AuthSession, 
  UserSubscription, 
  Plan, 
  ResourcePermission, 
  UserRole, 
  PlanId, 
  BillingCycle, 
  AuthCredentials, 
  RegisterData, 
  SubscriptionUsage,
  BillingInvoice,
  PaymentMethod
} from '../domain/types/auth';
import { createAuthRepository } from '../infrastructure/repositories';
import { LocalUserRepository } from '../infrastructure/repositories/LocalUserRepository';
import { LocalSessionRepository } from '../infrastructure/repositories/LocalSessionRepository';
import { LocalSubscriptionRepository } from '../infrastructure/repositories/LocalSubscriptionRepository';
import { LocalPermissionRepository } from '../infrastructure/repositories/LocalPermissionRepository';
import { LocalBillingRepository } from '../infrastructure/repositories/LocalBillingRepository';
import { LocalNotificationRepository } from '../infrastructure/repositories/LocalNotificationRepository';
import { LocalFeatureFlagRepository } from '../infrastructure/repositories/LocalFeatureFlagRepository';
import { PLANS_SEED } from '../infrastructure/repositories/MockPlans';
import { AppNotificationItem } from '../domain/repositories/INotificationRepository';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '../lib/supabase/client';
import { safeStorage } from '../utils/storage';

interface AuthContextType {
  user: UserAccount | null;
  session: AuthSession | null;
  subscription: UserSubscription | null;
  currentPlan: Plan | null;
  availablePlans: Plan[];
  permissions: Record<ResourcePermission, boolean>;
  notifications: AppNotificationItem[];
  activeSessions: AuthSession[];
  invoices: BillingInvoice[];
  paymentMethods: PaymentMethod[];
  loading: boolean;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
  
  // Auth Operations
  login: (credentials: AuthCredentials) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: (intent?: 'login' | 'register') => Promise<{ success: boolean; error?: string }>;
  register: (data: RegisterData) => Promise<{
    success: boolean;
    error?: string;
    checkoutUrl?: string | null;
    checkoutProvider?: 'stripe' | 'sandbox';
    stripeClaimed?: boolean;
    trialStarted?: boolean;
    trialAlreadyUsed?: boolean;
  }>;
  logout: () => Promise<void>;
  recoverPassword: (email: string) => Promise<{ success: boolean; message: string }>;
  resetPassword: (token: string, newPass: string) => Promise<{ success: boolean; message: string }>;
  changePassword: (currentPass: string, newPass: string) => Promise<{ success: boolean; message: string }>;
  confirmEmail: (code: string) => Promise<{ success: boolean; message: string }>;
  resendVerificationEmail: (email: string) => Promise<{ success: boolean; message: string }>;
  
  // User Management
  updateProfile: (data: Partial<UserAccount>) => Promise<UserAccount>;
  
  // Subscription Operations
  upgradePlan: (planId: PlanId, cycle: BillingCycle) => Promise<UserSubscription>;
  downgradePlan: (planId: PlanId, cycle: BillingCycle) => Promise<UserSubscription>;
  cancelSubscription: () => Promise<UserSubscription>;
  reactivateSubscription: () => Promise<UserSubscription>;
  renewSubscription: (cycle?: BillingCycle) => Promise<UserSubscription>;
  simulateStatus: (status: 'active' | 'expired') => Promise<UserSubscription>;
  checkLimit: (resourceKey: keyof SubscriptionUsage, amountToAdd?: number) => Promise<{ allowed: boolean; current: number; max: number; message?: string }>;
  recordUsageDelta: (delta: Partial<SubscriptionUsage>) => Promise<void>;
  addPaymentMethod: (method: Omit<PaymentMethod, 'id'>) => Promise<PaymentMethod>;
  removePaymentMethod: (methodId: string) => Promise<void>;
  setDefaultPaymentMethod: (methodId: string) => Promise<void>;

  // Session Management
  revokeSession: (sessionId: string) => Promise<void>;
  revokeAllOtherSessions: () => Promise<void>;

  // Permissions & Features
  hasPermission: (permission: ResourcePermission) => boolean;
  hasRole: (roles: UserRole | UserRole[]) => boolean;
  canAccessModule: (moduleId: string) => boolean;
  isFeatureEnabled: (key: string) => Promise<boolean>;

  // Notifications
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;

  // Refresh
  refreshData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Instantiate Repositories (Automatically switches to SupabaseAuthRepository when configured)
const authRepo = createAuthRepository();
const userRepo = new LocalUserRepository();
const sessionRepo = new LocalSessionRepository();
const subRepo = new LocalSubscriptionRepository();
const permRepo = new LocalPermissionRepository();
const billingRepo = new LocalBillingRepository();
const notifRepo = new LocalNotificationRepository();
const featureRepo = new LocalFeatureFlagRepository();

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [currentPlan, setCurrentPlan] = useState<Plan | null>(PLANS_SEED[0]);
  const [availablePlans, setAvailablePlans] = useState<Plan[]>(PLANS_SEED);
  const [permissions, setPermissions] = useState<Record<ResourcePermission, boolean>>({} as Record<ResourcePermission, boolean>);
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [activeSessions, setActiveSessions] = useState<AuthSession[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);
  const hasInitializedRef = useRef<boolean>(false);
  const currentUserIdRef = useRef<string | null>(null);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);
  const lastDataLoadAtRef = useRef<number>(0);

  useEffect(() => {
    currentUserIdRef.current = user?.id ?? null;
  }, [user?.id]);

  const getAuthHeaders = useCallback((currUser?: UserAccount | null, currSession?: AuthSession | null): Record<string, string> => {
    const token =
      currSession?.accessToken ||
      safeStorage.getItem('as_jwt') ||
      safeStorage.getItem('as_access_token');
    const tenantId =
      currUser?.activeTenantId ||
      currUser?.tenantId ||
      safeStorage.getItem('as_active_tenant_id') ||
      '';
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (tenantId) headers['x-tenant-id'] = tenantId;
    return headers;
  }, []);

  const loadUserData = useCallback(async (currUser: UserAccount, currSession?: AuthSession | null) => {
    try {
      const [sub, perms, plans, notifs, sessList, invs, pms] = await Promise.all([
        subRepo.getUserSubscription(currUser.id),
        permRepo.getUserPermissions(currUser),
        subRepo.getAvailablePlans(),
        notifRepo.getNotifications(currUser.id),
        sessionRepo.getActiveSessions(currUser.id),
        billingRepo.getInvoices(currUser.id),
        billingRepo.getPaymentMethods(currUser.id)
      ]);

      let effectiveSub: UserSubscription = sub;
      let effectiveInvoices: BillingInvoice[] = invs;

      // Hydrate authoritative subscription & invoices from backend (Supabase-backed)
      try {
        const res = await fetch('/api/billing/subscription', {
          headers: getAuthHeaders(currUser, currSession),
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.subscription) {
            const s = data.subscription;
            effectiveSub = {
              ...sub,
              id: s.id || sub.id,
              userId: currUser.id,
              organizationId: s.organizationId || currUser.tenantId,
              planId: s.planId || sub.planId,
              status: s.status || sub.status,
              canonicalStatus: data.canonicalStatus || s.canonicalStatus || sub.canonicalStatus,
              billingCycle: s.billingCycle || sub.billingCycle,
              price: typeof s.price === 'number' ? s.price : sub.price,
              currency: 'BRL',
              currentPeriodStart: s.currentPeriodStart || sub.currentPeriodStart,
              currentPeriodEnd: s.currentPeriodEnd || sub.currentPeriodEnd,
              trialStartedAt: data.trialStartedAt || s.trialStartedAt || sub.trialStartedAt,
              trialEndsAt: data.trialEndsAt || s.trialEndsAt || sub.trialEndsAt,
              trialUsed: Boolean(data.trialUsed ?? s.trialUsed ?? sub.trialUsed),
              reactivatedAt: data.reactivatedAt || s.reactivatedAt || sub.reactivatedAt,
              cancelAtPeriodEnd: Boolean(s.cancelAtPeriodEnd),
              canceledAt: s.canceledAt || undefined,
              provider: s.provider || (s.providerSubscriptionId ? 'stripe' : sub.provider),
              providerCustomerId: s.providerCustomerId || sub.providerCustomerId,
              providerSubscriptionId: s.providerSubscriptionId || sub.providerSubscriptionId,
            };
          }
          if (Array.isArray(data?.invoices) && data.invoices.length > 0) {
            effectiveInvoices = data.invoices;
          }
        }
      } catch {
        // Keep local fallback when API is offline
      }

      const plan = plans.find(p => p.id === effectiveSub.planId) || plans[0];

      setSubscription(effectiveSub);
      setPermissions(perms);
      setAvailablePlans(plans);
      setCurrentPlan(plan);
      setNotifications(notifs);
      setActiveSessions(sessList);
      setInvoices(effectiveInvoices);
      setPaymentMethods(pms);
      lastDataLoadAtRef.current = Date.now();
    } catch (err) {
      console.error('Erro ao carregar dados do usuário:', err);
    }
  }, [getAuthHeaders]);

  const refreshData = useCallback(async (options?: { silent?: boolean }) => {
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }
    const shouldShowLoader = !options?.silent && !hasInitializedRef.current;
    if (shouldShowLoader) {
      setLoading(true);
    }
    const run = (async () => {
      try {
        const currSession = await authRepo.getCurrentSession();
        if (currSession) {
          const currUser = await authRepo.getCurrentUser();
          if (currUser) {
            currentUserIdRef.current = currUser.id;
            setUser((prev) =>
              prev && prev.id === currUser.id && prev.email === currUser.email && prev.name === currUser.name && prev.photoUrl === currUser.photoUrl && prev.companyName === currUser.companyName && prev.phone === currUser.phone && prev.activeTenantId === currUser.activeTenantId
                ? prev
                : currUser
            );
            setSession((prev) =>
              prev && prev.accessToken === currSession.accessToken && prev.refreshToken === currSession.refreshToken
                ? prev
                : currSession
            );
            await loadUserData(currUser, currSession);
            return;
          }
        }

        // Only attempt local storage auto-recovery when Supabase Auth is NOT active
        if (!isSupabaseConfigured()) {
          const storedUser = localStorage.getItem('as_user');
          if (storedUser) {
            try {
              const parsed = JSON.parse(storedUser);
              if (parsed && (parsed.email || parsed.id)) {
                const allUsers = await userRepo.getAll();
                const userAccount = allUsers.find(
                  u => (parsed.id && u.id === parsed.id) || (parsed.email && u.email.toLowerCase() === parsed.email.toLowerCase())
                );
                if (userAccount) {
                  const newSess = await sessionRepo.createSession(userAccount.id);
                  currentUserIdRef.current = userAccount.id;
                  setUser(userAccount);
                  setSession(newSess);
                  await loadUserData(userAccount, newSess);
                  return;
                }
              }
            } catch {
              // fallback to null
            }
          }
        }

        currentUserIdRef.current = null;
        setUser(null);
        setSession(null);
      } catch (err) {
        console.error('Erro ao inicializar sessão:', err);
      } finally {
        hasInitializedRef.current = true;
        inFlightRefreshRef.current = null;
        if (shouldShowLoader) {
          setLoading(false);
        }
      }
    })();

    inFlightRefreshRef.current = run;
    return run;
  }, [loadUserData]);

  useEffect(() => {
    refreshData();

    // Keep React state + localStorage synced with Supabase Auth token refreshes / OAuth callbacks
    // WITHOUT unmounting the app or re-showing the full-screen loader on browser tab focus changes.
    if (isSupabaseConfigured()) {
      const client = createSupabaseBrowserClient();
      if (client) {
        const { data } = client.auth.onAuthStateChange((event, supaSession) => {
          if (event === 'INITIAL_SESSION') {
            if (supaSession) {
              safeStorage.setItem('as_jwt', supaSession.access_token);
              safeStorage.setItem('as_access_token', supaSession.access_token);
              if (supaSession.refresh_token) {
                safeStorage.setItem('as_refresh_token', supaSession.refresh_token);
              }
            }
            return;
          }

          if (event === 'PASSWORD_RECOVERY') {
            setIsPasswordRecovery(true);
            if (supaSession) {
              safeStorage.setItem('as_jwt', supaSession.access_token);
              safeStorage.setItem('as_access_token', supaSession.access_token);
              if (supaSession.refresh_token) {
                safeStorage.setItem('as_refresh_token', supaSession.refresh_token);
              }
            }
          } else if (event === 'SIGNED_OUT') {
            hasInitializedRef.current = true;
            currentUserIdRef.current = null;
            setIsPasswordRecovery(false);
            setUser(null);
            setSession(null);
            setSubscription(null);
            setCurrentPlan(null);
            safeStorage.removeItem('as_jwt');
            safeStorage.removeItem('as_access_token');
            safeStorage.removeItem('as_refresh_token');
            safeStorage.removeItem('as_user');
            safeStorage.removeItem('as_active_tenant_id');
          } else if (supaSession && (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN' || event === 'USER_UPDATED')) {
            safeStorage.setItem('as_jwt', supaSession.access_token);
            safeStorage.setItem('as_access_token', supaSession.access_token);
            if (supaSession.refresh_token) {
              safeStorage.setItem('as_refresh_token', supaSession.refresh_token);
            }

            // Update in-memory session token silently without touching loading state or unmounting views
            setSession((prev) =>
              prev && prev.accessToken === supaSession.access_token
                ? prev
                : prev
                ? {
                    ...prev,
                    accessToken: supaSession.access_token,
                    refreshToken: supaSession.refresh_token || prev.refreshToken,
                  }
                : prev
            );

            const incomingUserId = supaSession.user?.id || null;
            const isSameActiveUser =
              Boolean(incomingUserId) && currentUserIdRef.current === incomingUserId;

            if (event === 'TOKEN_REFRESHED') {
              return;
            }

            if (event === 'USER_UPDATED') {
              refreshData({ silent: true });
              return;
            }

            // Supabase re-emits SIGNED_IN on tab visibility/focus recovery even for the same user.
            // Only reload silently if the user actually changed or data is stale (> 5 min).
            if (isSameActiveUser) {
              if (Date.now() - lastDataLoadAtRef.current > 5 * 60 * 1000) {
                refreshData({ silent: true });
              }
              return;
            }

            refreshData({ silent: hasInitializedRef.current });
          }
        });
        return () => {
          data.subscription.unsubscribe();
        };
      }
    }
  }, [refreshData]);

  const login = useCallback(async (credentials: AuthCredentials) => {
    setLoading(true);
    try {
      const res = await authRepo.login(credentials);
      if (res.success && res.user && res.session) {
        setUser(res.user);
        setSession(res.session);
        await loadUserData(res.user, res.session);
        return {
          success: true,
          checkoutUrl: res.checkoutUrl,
          checkoutProvider: res.checkoutProvider,
          stripeClaimed: res.stripeClaimed,
          trialStarted: res.trialStarted,
          trialAlreadyUsed: res.trialAlreadyUsed,
        };
      }
      return { success: false, error: res.error || 'Erro ao realizar login' };
    } finally {
      setLoading(false);
    }
  }, [loadUserData]);

  const loginWithGoogle = useCallback(async (intent: 'login' | 'register' = 'login') => {
    setLoading(true);
    try {
      const res = await authRepo.loginWithGoogle(intent);
      if (res.success && res.user && res.session) {
        setUser(res.user);
        setSession(res.session);
        await loadUserData(res.user, res.session);
        return {
          success: true,
          checkoutUrl: res.checkoutUrl,
          checkoutProvider: res.checkoutProvider,
          stripeClaimed: res.stripeClaimed,
          trialStarted: res.trialStarted,
          trialAlreadyUsed: res.trialAlreadyUsed,
        };
      }
      return { success: false, error: res.error || 'Erro no login com Google' };
    } finally {
      setLoading(false);
    }
  }, [loadUserData]);

  const register = useCallback(async (data: RegisterData) => {
    setLoading(true);
    try {
      const res = await authRepo.register(data);
      if (res.success && res.user && res.session) {
        setUser(res.user);
        setSession(res.session);
        await loadUserData(res.user, res.session);
        return {
          success: true,
          checkoutUrl: res.checkoutUrl,
          checkoutProvider: res.checkoutProvider,
          stripeClaimed: res.stripeClaimed,
          trialStarted: res.trialStarted,
          trialAlreadyUsed: res.trialAlreadyUsed,
        };
      }
      return { success: false, error: res.error || 'Erro ao criar conta' };
    } finally {
      setLoading(false);
    }
  }, [loadUserData]);

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await authRepo.logout(session?.id);
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem('mirado_nav_state_v1');
          window.sessionStorage.removeItem('mirado_view_scroll_v1');
          window.sessionStorage.removeItem('mirado_settings_tab_v1');
        } catch {}
      }
      setUser(null);
      setSession(null);
      setSubscription(null);
      setCurrentPlan(null);
    } finally {
      setLoading(false);
    }
  }, [session?.id]);

  const recoverPassword = useCallback(async (email: string) => {
    return authRepo.recoverPassword(email);
  }, []);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const resetPassword = useCallback(async (token: string, newPass: string) => {
    const res = await authRepo.resetPassword(token, newPass);
    if (res.success) {
      setIsPasswordRecovery(false);
    }
    return res;
  }, []);

  const changePassword = useCallback(async (currentPass: string, newPass: string) => {
    if (!user) return { success: false, message: 'Usuário não autenticado' };
    return authRepo.changePassword(user.id, currentPass, newPass);
  }, [user]);

  const confirmEmail = useCallback(async (code: string) => {
    return authRepo.confirmEmail(code);
  }, []);

  const resendVerificationEmail = useCallback(async (email: string) => {
    return authRepo.resendVerificationEmail(email);
  }, []);

  const updateProfile = useCallback(async (data: Partial<UserAccount>) => {
    if (!user) throw new Error('Usuário não autenticado');

    const mergedPayload: Partial<UserAccount> = {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.email !== undefined ? { email: data.email.trim().toLowerCase() } : {}),
      ...(data.phone !== undefined ? { phone: data.phone.trim() } : {}),
      ...(data.companyName !== undefined ? { companyName: data.companyName.trim() } : {}),
      ...(data.photoUrl !== undefined ? { photoUrl: data.photoUrl } : {}),
    };

    let updated: UserAccount = { ...user, ...mergedPayload };

    if (isSupabaseConfigured()) {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: getAuthHeaders(user, session),
        credentials: 'include',
        body: JSON.stringify(mergedPayload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || json?.error || 'Não foi possível salvar seu perfil no servidor.');
      }
      if (json?.user && typeof json.user === 'object') {
        updated = {
          ...user,
          ...mergedPayload,
          name: json.user.name ?? updated.name,
          email: json.user.email ?? updated.email,
          phone: json.user.phone ?? updated.phone,
          companyName: json.user.companyName ?? updated.companyName,
          photoUrl: json.user.photoUrl !== undefined ? json.user.photoUrl : updated.photoUrl,
        };
      }
    } else {
      try {
        const res = await fetch('/api/auth/profile', {
          method: 'PUT',
          headers: getAuthHeaders(user, session),
          credentials: 'include',
          body: JSON.stringify(mergedPayload),
        });
        if (!res.ok && res.status !== 401) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json?.message || json?.error || 'Erro ao salvar perfil.');
        }
      } catch (err) {
        if (err instanceof Error && !err.message.includes('fetch')) {
          throw err;
        }
      }

      const existingLocal = await userRepo.getById(user.id);
      if (existingLocal) {
        updated = await userRepo.updateProfile(user.id, mergedPayload);
      }
    }

    // Keep storage snapshot & Sidebar/Header synchronized immediately
    try {
      const rawStored = safeStorage.getItem('as_user');
      const parsedStored = rawStored ? JSON.parse(rawStored) : {};
      safeStorage.setItem(
        'as_user',
        JSON.stringify({
          ...parsedStored,
          id: updated.id,
          name: updated.name,
          email: updated.email,
          phone: updated.phone,
          companyName: updated.companyName,
          photoUrl: updated.photoUrl,
        })
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('as_auth_changed'));
      }
    } catch {
      // ignore storage sync failure
    }

    setUser(updated);
    return updated;
  }, [user, session, getAuthHeaders]);

  const upgradePlan = useCallback(async (planId: PlanId, cycle: BillingCycle) => {
    if (!user) throw new Error('Usuário não autenticado');
    const res = await fetch('/api/billing/upgrade', {
      method: 'POST',
      headers: getAuthHeaders(user, session),
      body: JSON.stringify({ planId, billingCycle: cycle }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || data?.error || 'Não foi possível alterar o plano.');
    }
    if (data?.subscription) {
      const plans = await subRepo.getAvailablePlans();
      const plan = plans.find(p => p.id === planId) || null;
      setSubscription(data.subscription);
      setCurrentPlan(plan);
      return data.subscription;
    }
    throw new Error('Resposta inesperada do servidor de assinatura.');
  }, [user, session, getAuthHeaders]);

  const downgradePlan = useCallback(async (planId: PlanId, cycle: BillingCycle) => {
    if (!user) throw new Error('Usuário não autenticado');
    const res = await fetch('/api/billing/downgrade', {
      method: 'POST',
      headers: getAuthHeaders(user, session),
      body: JSON.stringify({ planId, billingCycle: cycle }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || data?.error || 'Não foi possível alterar o plano.');
    }
    if (data?.subscription) {
      const plans = await subRepo.getAvailablePlans();
      const plan = plans.find(p => p.id === planId) || null;
      setSubscription(data.subscription);
      setCurrentPlan(plan);
      return data.subscription;
    }
    throw new Error('Resposta inesperada do servidor de assinatura.');
  }, [user, session, getAuthHeaders]);

  const cancelSubscription = useCallback(async () => {
    if (!user) throw new Error('Usuário não autenticado');
    const res = await fetch('/api/billing/cancel', {
      method: 'POST',
      headers: getAuthHeaders(user, session),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || data?.error || 'Não foi possível agendar o cancelamento.');
    }
    if (data?.subscription) {
      setSubscription(data.subscription);
      return data.subscription;
    }
    throw new Error('Resposta inesperada do servidor de assinatura.');
  }, [user, session, getAuthHeaders]);

  const reactivateSubscription = useCallback(async () => {
    if (!user) throw new Error('Usuário não autenticado');
    const res = await fetch('/api/billing/reactivate', {
      method: 'POST',
      headers: getAuthHeaders(user, session),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || data?.error || 'Não foi possível reativar a assinatura.');
    }
    if (data?.subscription) {
      setSubscription(data.subscription);
      return data.subscription;
    }
    throw new Error('Resposta inesperada do servidor de assinatura.');
  }, [user, session, getAuthHeaders]);

  const renewSubscription = useCallback(async (cycle?: BillingCycle) => {
    if (!user) throw new Error('Usuário não autenticado');
    const res = await fetch('/api/billing/renew', {
      method: 'POST',
      headers: getAuthHeaders(user, session),
      body: JSON.stringify({ cycle }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || data?.error || 'Não foi possível renovar a assinatura.');
    }
    if (data?.subscription) {
      setSubscription(data.subscription);
      return data.subscription;
    }
    throw new Error('Resposta inesperada do servidor de assinatura.');
  }, [user, session, getAuthHeaders]);

  const simulateStatus = useCallback(async (status: 'active' | 'expired') => {
    if (!user) throw new Error('Usuário não autenticado');
    const updated = await subRepo.simulateStatus(user.id, status);
    setSubscription(updated);
    return updated;
  }, [user]);

  const checkLimit = useCallback(async (_resourceKey: keyof SubscriptionUsage, _amountToAdd = 1) => {
    return { allowed: true, current: 0, max: 999999 };
  }, []);

  const recordUsageDelta = useCallback(async (delta: Partial<SubscriptionUsage>) => {
    if (!user) return;
    const newUsage = await subRepo.recordUsage(user.id, delta);
    setSubscription(prev => prev ? { ...prev, usage: newUsage } : null);
  }, [user]);

  const addPaymentMethod = useCallback(async (method: Omit<PaymentMethod, 'id'>) => {
    if (!user) throw new Error('Usuário não autenticado');
    const newPm = await billingRepo.addPaymentMethod(user.id, method);
    const updated = await billingRepo.getPaymentMethods(user.id);
    setPaymentMethods(updated);
    return newPm;
  }, [user]);

  const removePaymentMethod = useCallback(async (methodId: string) => {
    if (!user) return;
    await billingRepo.removePaymentMethod(user.id, methodId);
    const updated = await billingRepo.getPaymentMethods(user.id);
    setPaymentMethods(updated);
  }, [user]);

  const setDefaultPaymentMethod = useCallback(async (methodId: string) => {
    if (!user) return;
    await billingRepo.setDefaultPaymentMethod(user.id, methodId);
    const updated = await billingRepo.getPaymentMethods(user.id);
    setPaymentMethods(updated);
  }, [user]);

  const revokeSession = useCallback(async (sessionId: string) => {
    await sessionRepo.revokeSession(sessionId);
    if (user) {
      const sessList = await sessionRepo.getActiveSessions(user.id);
      setActiveSessions(sessList);
    }
  }, [user]);

  const revokeAllOtherSessions = useCallback(async () => {
    if (user && session) {
      await sessionRepo.revokeAllOtherSessions(user.id, session.id);
      const sessList = await sessionRepo.getActiveSessions(user.id);
      setActiveSessions(sessList);
    }
  }, [user, session]);

  const hasPermission = useCallback((permission: ResourcePermission): boolean => {
    if (!user) return permission === 'products:read';
    if (permission === 'subscription:manage') {
      return user.isOwner === true || (user.isOwner === undefined && user.role === 'admin');
    }
    if (user.isOwner === true) return true;
    if (user.rbacMatrix && permissions[permission] !== undefined) {
      return Boolean(permissions[permission]);
    }
    const roleLabelLower = (user.roleLabel || '').toLowerCase();
    if (user.role === 'admin' || roleLabelLower.includes('admin')) return true;
    return Boolean(permissions[permission]);
  }, [user, permissions]);

  const hasRole = useCallback((roles: UserRole | UserRole[]): boolean => {
    if (!user) return false;
    if (user.isOwner === true || user.role === 'admin') return true;
    const roleList = Array.isArray(roles) ? roles : [roles];
    return roleList.includes(user.role);
  }, [user]);

  const canAccessModule = useCallback((moduleId: string): boolean => {
    if (!user) return moduleId === 'products';
    if (moduleId === 'subscription') {
      return user.isOwner === true || (user.isOwner === undefined && user.role === 'admin');
    }
    if (user.isOwner === true) return true;

    const modulePermMap: Record<string, ResourcePermission> = {
      dashboard: 'dashboard:read',
      inventory: 'inventory:read',
      purchases: 'purchases:read',
      products: 'products:read',
      pricing: 'pricing:read',
      clients: 'clients:read',
      quotes: 'quotes:read',
      orders: 'orders:read',
      production: 'production:read',
      financial: 'financial:read',
      users: 'users:manage',
      settings: 'settings:manage',
      subscription: 'subscription:manage',
    };
    const requiredPerm = modulePermMap[moduleId];
    if (!requiredPerm) return true;
    if (user.rbacMatrix && permissions[requiredPerm] !== undefined) {
      return Boolean(permissions[requiredPerm]);
    }
    const label = (user.roleLabel || '').toLowerCase();
    if (user.role === 'admin' || label.includes('admin')) return true;
    return Boolean(permissions[requiredPerm]);
  }, [user, permissions]);

  const isFeatureEnabled = useCallback(async (key: string): Promise<boolean> => {
    return featureRepo.isFeatureEnabled(key, user?.role, subscription?.planId);
  }, [user?.role, subscription?.planId]);

  const markNotificationAsRead = useCallback(async (id: string) => {
    if (!user) return;
    await notifRepo.markAsRead(user.id, id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }, [user]);

  const markAllNotificationsAsRead = useCallback(async () => {
    if (!user) return;
    await notifRepo.markAllAsRead(user.id);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  }, [user]);

  const authContextValue = useMemo<AuthContextType>(() => ({
    user,
    session,
    subscription,
    currentPlan,
    availablePlans,
    permissions,
    notifications,
    activeSessions,
    invoices,
    paymentMethods,
    loading,
    isPasswordRecovery,
    clearPasswordRecovery,
    login,
    loginWithGoogle,
    register,
    logout,
    recoverPassword,
    resetPassword,
    changePassword,
    confirmEmail,
    resendVerificationEmail,
    updateProfile,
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
    revokeSession,
    revokeAllOtherSessions,
    hasPermission,
    hasRole,
    canAccessModule,
    isFeatureEnabled,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    refreshData
  }), [
    user,
    session,
    subscription,
    currentPlan,
    availablePlans,
    permissions,
    notifications,
    activeSessions,
    invoices,
    paymentMethods,
    loading,
    isPasswordRecovery,
    clearPasswordRecovery,
    login,
    loginWithGoogle,
    register,
    logout,
    recoverPassword,
    resetPassword,
    changePassword,
    confirmEmail,
    resendVerificationEmail,
    updateProfile,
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
    revokeSession,
    revokeAllOtherSessions,
    hasPermission,
    hasRole,
    canAccessModule,
    isFeatureEnabled,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    refreshData
  ]);

  return (
    <AuthContext.Provider value={authContextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext deve ser usado dentro de um AuthProvider');
  }
  return context;
};
