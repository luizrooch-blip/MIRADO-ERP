'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { DbProvider, useDb } from './context/DbContext';
import { AuthProvider } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { ModernAuthView } from './components/auth/ModernAuthView';
import { MotionConfig } from 'motion/react';
import { ToastContainer, toast } from './components/Toast';
import { KineticLoader, MorphingBlob, KpiGridSkeleton, TableSkeleton } from './components/ui';

import { useAuth } from './hooks/useAuth';
import { useSubscription } from './hooks/useSubscription';
import { TrialStatusBanner } from './components/subscription/TrialStatusBanner';
import { TrialExpiredGate } from './components/subscription/TrialExpiredGate';
import type { BillingCycle } from './domain/types/auth';
import type { ServerStackCapabilities } from './components/ErpClientShell';

const ViewFallback = () => (
  <div className="space-y-5 py-2 animate-fade-in">
    <div className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
      <div className="space-y-2">
        <div className="h-6 w-48 rounded-lg skeleton-shimmer bg-[var(--surface-hover)]" />
        <div className="h-3 w-72 rounded skeleton-shimmer bg-[var(--surface-subtle)]" />
      </div>
      <div className="h-9 w-28 rounded-full skeleton-shimmer bg-[var(--surface-hover)]" />
    </div>
    <KpiGridSkeleton count={4} />
    <TableSkeleton rows={5} cols={5} />
  </div>
);

const LandingPageView = dynamic(
  () => import('./components/landing/LandingPageView').then((m) => m.LandingPageView),
  { ssr: false, loading: ViewFallback }
);
const DashboardView = dynamic(
  () => import('./components/DashboardView').then((m) => m.DashboardView),
  { ssr: false, loading: ViewFallback }
);
const InventoryView = dynamic(
  () => import('./components/InventoryView').then((m) => m.InventoryView),
  { ssr: false, loading: ViewFallback }
);
const ProductsView = dynamic(
  () => import('./components/ProductsView').then((m) => m.ProductsView),
  { ssr: false, loading: ViewFallback }
);
const PricingView = dynamic(
  () => import('./components/PricingView').then((m) => m.PricingView),
  { ssr: false, loading: ViewFallback }
);
const ClientsView = dynamic(
  () => import('./components/ClientsView').then((m) => m.ClientsView),
  { ssr: false, loading: ViewFallback }
);
const QuotesView = dynamic(
  () => import('./components/QuotesView').then((m) => m.QuotesView),
  { ssr: false, loading: ViewFallback }
);
const OrdersView = dynamic(
  () => import('./components/OrdersView').then((m) => m.OrdersView),
  { ssr: false, loading: ViewFallback }
);
const ProductionView = dynamic(
  () => import('./components/ProductionView').then((m) => m.ProductionView),
  { ssr: false, loading: ViewFallback }
);
const FinancialView = dynamic(
  () => import('./components/FinancialView').then((m) => m.FinancialView),
  { ssr: false, loading: ViewFallback }
);
const SettingsView = dynamic(
  () => import('./components/SettingsView').then((m) => m.SettingsView),
  { ssr: false, loading: ViewFallback }
);
const PurchasesView = dynamic(
  () => import('./components/PurchasesView').then((m) => m.PurchasesView),
  { ssr: false, loading: ViewFallback }
);
const StudioAdminView = dynamic(
  () => import('./components/StudioAdminView').then((m) => m.StudioAdminView),
  { ssr: false, loading: ViewFallback }
);
const ReportsView = dynamic(
  () => import('./components/ReportsView').then((m) => m.ReportsView),
  { ssr: false, loading: ViewFallback }
);
const SupportView = dynamic(
  () => import('./components/SupportView').then((m) => m.SupportView),
  { ssr: false, loading: ViewFallback }
);

const VALID_CYCLES = new Set<BillingCycle>(['monthly', 'quarterly', 'semiannual', 'annual']);
const VALID_VIEWS = new Set<string>([
  'dashboard',
  'inventory',
  'purchases',
  'products',
  'pricing',
  'clients',
  'quotes',
  'orders',
  'production',
  'financial',
  'settings',
  'studio-admin',
  'reports',
  'support',
]);
const NAV_STORAGE_KEY = 'mirado_nav_state_v1';
const SCROLL_STORAGE_KEY = 'mirado_view_scroll_v1';

function readStoredNavState(): { view: string; params: Record<string, any> } {
  if (typeof window === 'undefined') return { view: 'dashboard', params: {} };
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const urlView = urlParams.get('view');
    const urlTab = urlParams.get('tab');
    const raw = window.sessionStorage.getItem(NAV_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const baseView =
      urlView === 'subscription' || urlView === 'profile' || urlView === 'account_security'
        ? 'settings'
        : urlView && VALID_VIEWS.has(urlView)
        ? urlView
        : parsed?.view && VALID_VIEWS.has(parsed.view)
        ? parsed.view
        : 'dashboard';
    const baseParams: Record<string, any> =
      parsed?.params && typeof parsed.params === 'object' ? { ...parsed.params } : {};
    if (urlView === 'subscription') {
      baseParams.settings = { ...(baseParams.settings || {}), tab: 'subscription' };
    } else if (urlView === 'profile') {
      baseParams.settings = { ...(baseParams.settings || {}), tab: 'profile' };
    } else if (urlView === 'account_security') {
      baseParams.settings = { ...(baseParams.settings || {}), tab: 'security' };
    } else if (urlTab && baseView === 'settings') {
      baseParams.settings = { ...(baseParams.settings || {}), tab: urlTab };
    } else if (urlTab && baseView === 'studio-admin') {
      baseParams['studio-admin'] = { ...(baseParams['studio-admin'] || {}), tab: urlTab };
    }
    return { view: baseView, params: baseParams };
  } catch {
    return { view: 'dashboard', params: {} };
  }
}

function readScrollMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(SCROLL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

interface AppRouteProps {
  stackCapabilities?: ServerStackCapabilities;
  initialScreen?: 'app' | 'landing' | 'auth';
  initialAuthMode?: 'login' | 'register' | 'recover' | 'verify' | 'reset';
  initialBillingCycle?: BillingCycle;
}

export const AppContent: React.FC<AppRouteProps> = ({
  stackCapabilities,
  initialScreen = 'app',
  initialAuthMode: propAuthMode = 'login',
  initialBillingCycle: propBillingCycle = 'semiannual',
}) => {
  const { user: dbUser, settings } = useDb();
  const {
    user: authUser,
    session: authSession,
    loading: authLoading,
    isPasswordRecovery,
    clearPasswordRecovery,
  } = useAuth();
  const [currentView, setCurrentView] = useState<string>(() => readStoredNavState().view);
  const [visitedViews, setVisitedViews] = useState<string[]>(() => [readStoredNavState().view]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [viewParams, setViewParams] = useState<Record<string, any>>(() => readStoredNavState().params);
  const scrollMapRef = React.useRef<Record<string, number>>(readScrollMap());
  const prevViewRef = React.useRef<string>(currentView);
  const [pendingCheckoutSessionId, setPendingCheckoutSessionId] = useState<string | null>(null);
  const [checkoutHandled, setCheckoutHandled] = useState(false);

  // Public Landing / Auth URL detection (?page=landing, #landing, /landing, /auth)
  const initialWantsLanding =
    initialScreen === 'landing' ||
    (typeof window !== 'undefined' &&
      (new URLSearchParams(window.location.search).get('page') === 'landing' ||
        window.location.hash === '#landing' ||
        window.location.pathname === '/landing'));

  const initialWantsAuth =
    initialScreen === 'auth' ||
    (typeof window !== 'undefined' &&
      (new URLSearchParams(window.location.search).get('page') === 'auth' ||
        window.location.hash === '#auth' ||
        window.location.pathname === '/auth'));

  const initialWantsReset =
    propAuthMode === 'reset' ||
    (typeof window !== 'undefined' &&
      (new URLSearchParams(window.location.search).get('mode') === 'reset' ||
        new URLSearchParams(window.location.search).get('type') === 'recovery' ||
        window.location.hash.includes('type=recovery') ||
        window.location.pathname === '/reset-password'));

  const [publicLandingActive, setPublicLandingActive] = useState<boolean>(initialWantsLanding);
  const [recoveryScreenActive, setRecoveryScreenActive] = useState<boolean>(initialWantsReset);
  const [unauthScreen, setUnauthScreen] = useState<'landing' | 'auth'>(
    initialWantsLanding ? 'landing' : initialWantsAuth ? 'auth' : 'auth'
  );
  const [authInitialMode, setAuthInitialMode] = useState<
    'login' | 'register' | 'recover' | 'verify' | 'reset'
  >(propAuthMode);
  const [selectedBillingCycle, setSelectedBillingCycle] = useState<BillingCycle>(propBillingCycle);
  const [prefillEmail, setPrefillEmail] = useState<string>('');
  const [prefillAtelier, setPrefillAtelier] = useState<string>('');

  const user = authUser || dbUser;

  // Handle Stripe Checkout return feedback (?checkout=success|cancelled)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    const cycleParam = params.get('cycle') as BillingCycle | null;

    if (cycleParam && VALID_CYCLES.has(cycleParam)) {
      setSelectedBillingCycle(cycleParam);
    }

    if (checkoutState === 'success') {
      const sessionIdParam = params.get('session_id');
      if (sessionIdParam && sessionIdParam.startsWith('cs_')) {
        setPendingCheckoutSessionId(sessionIdParam);
      }
      toast.info(
        'Confirmando pagamento com a Stripe...',
        'Validando sua assinatura e sincronizando com o banco de dados.'
      );
      params.delete('checkout');
      params.delete('session_id');
      params.delete('cycle');
      const nextQuery = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`);
    } else if (checkoutState === 'cancelled') {
      toast.info(
        'Checkout cancelado',
        'Nenhuma cobrança foi realizada. Você pode retomar a contratação quando quiser.'
      );
      params.delete('checkout');
      params.delete('cycle');
      const nextQuery = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`);
    }

    if (params.get('view') === 'subscription') {
      setViewParams((prev) => ({
        ...prev,
        settings: { ...(prev.settings || {}), tab: 'subscription' },
      }));
      setCurrentView('settings');
      setVisitedViews((prev) => (prev.includes('settings') ? prev : [...prev, 'settings']));
    }
  }, []);

  // Persist current view & safe navigation params (excluding large object payloads like base64 previews)
  useEffect(() => {
    if (typeof window === 'undefined' || !user) return;
    setVisitedViews((prev) => (prev.includes(currentView) ? prev : [...prev, currentView]));
    try {
      const serializableParams: Record<string, any> = {};
      Object.entries(viewParams).forEach(([key, val]) => {
        if (!val || typeof val !== 'object') return;
        const { studioRequest: _sr, ...safeVal } = val as Record<string, any>;
        serializableParams[key] = safeVal;
      });
      window.sessionStorage.setItem(
        NAV_STORAGE_KEY,
        JSON.stringify({ view: currentView, params: serializableParams })
      );
      const url = new URL(window.location.href);
      if (url.pathname === '/' || url.pathname === '') {
        if (currentView !== 'dashboard') url.searchParams.set('view', currentView);
        else url.searchParams.delete('view');
        window.history.replaceState({ view: currentView }, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // ignore storage errors
    }
  }, [currentView, viewParams, user]);

  // Restore scroll position per view without hard reloads
  useEffect(() => {
    if (typeof window === 'undefined' || !user) return;
    const prevView = prevViewRef.current;
    if (prevView !== currentView) {
      prevViewRef.current = currentView;
      const savedY = scrollMapRef.current[currentView] ?? 0;
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, behavior: 'auto' });
      });
    }
  }, [currentView, user]);

  // Continuously save scroll position for the active view
  useEffect(() => {
    if (typeof window === 'undefined' || !user) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        scrollMapRef.current[currentView] = window.scrollY;
        try {
          window.sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(scrollMapRef.current));
        } catch {
          // ignore
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [currentView, user]);

  // Browser back/forward navigation sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const nextView = new URLSearchParams(window.location.search).get('view') || 'dashboard';
      if (VALID_VIEWS.has(nextView)) {
        setCurrentView(nextView);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const isFirstSetup = settings?.firstSetup;
  const activeView = isFirstSetup ? 'settings' : currentView;

  const openAuthScreen = (
    mode: 'login' | 'register' | 'recover' | 'verify' | 'reset',
    options?: { billingCycle?: BillingCycle; email?: string; atelierName?: string }
  ) => {
    setAuthInitialMode(mode);
    if (options?.billingCycle && VALID_CYCLES.has(options.billingCycle)) {
      setSelectedBillingCycle(options.billingCycle);
    }
    if (options?.email) setPrefillEmail(options.email);
    if (options?.atelierName) setPrefillAtelier(options.atelierName);
    setPublicLandingActive(false);
    setUnauthScreen('auth');
  };

  // Handle Navigation with optional filter parameters and consolidated Settings sub-tab redirects
  const handleNavigate = (view: string, params?: Record<string, any>) => {
    if (typeof window !== 'undefined') {
      scrollMapRef.current[currentView] = window.scrollY;
      try {
        window.sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(scrollMapRef.current));
      } catch {}
    }

    if (view === 'subscription') {
      setViewParams((prev) => ({
        ...prev,
        settings: { ...(prev.settings || {}), ...(params || {}), tab: 'subscription' },
      }));
      setCurrentView('settings');
      return;
    }

    if (view === 'profile') {
      setViewParams((prev) => ({
        ...prev,
        settings: { ...(prev.settings || {}), ...(params || {}), tab: 'profile' },
      }));
      setCurrentView('settings');
      return;
    }

    if (view === 'account_security') {
      setViewParams((prev) => ({
        ...prev,
        settings: { ...(prev.settings || {}), ...(params || {}), tab: 'security' },
      }));
      setCurrentView('settings');
      return;
    }

    if (params) {
      setViewParams((prev) => ({ ...prev, [view]: params }));
    }
    setCurrentView(view);
  };

  // Track effective subscription view so expiry redirects straight to Settings -> Assinatura without looping
  const effectiveSubscriptionView =
    activeView === 'settings' && viewParams.settings?.tab === 'subscription'
      ? 'subscription'
      : activeView;

  const subState = useSubscription(handleNavigate, effectiveSubscriptionView);
  const {
    canonicalStatus,
    daysRemaining,
    trialStage,
    isExpired: isSubExpired,
    canManageSubscription,
    refreshSubscriptionState,
  } = subState;

  // Verify Stripe Checkout Session server-side on return (?checkout=success&session_id=...)
  useEffect(() => {
    if (!pendingCheckoutSessionId || checkoutHandled || authLoading || !user) return;
    const token =
      authSession?.accessToken ||
      (typeof window !== 'undefined'
        ? window.localStorage.getItem('as_jwt') || window.localStorage.getItem('as_access_token')
        : null);
    if (!token) return;

    setCheckoutHandled(true);
    const tenantId =
      authUser?.activeTenantId ||
      authUser?.tenantId ||
      dbUser?.tenantId ||
      (typeof window !== 'undefined' ? window.localStorage.getItem('as_active_tenant_id') : '') ||
      '';

    fetch('/api/stripe/verify-session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
      },
      body: JSON.stringify({ sessionId: pendingCheckoutSessionId }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.activated) {
          toast.success(
            'Assinatura Confirmada!',
            data.message || 'Seu plano foi ativado e sincronizado com o banco de dados.'
          );
        } else if (!res.ok) {
          toast.error(
            'Falha ao confirmar checkout',
            data?.error || 'Não foi possível confirmar a sessão na Stripe.'
          );
        } else {
          toast.info(
            'Aguardando confirmação',
            data?.message || 'O pagamento ainda está sendo processado pela Stripe.'
          );
        }
        await refreshSubscriptionState();
      })
      .catch(() => {
        toast.error(
          'Erro de comunicação',
          'Não foi possível validar sua assinatura agora. Verifique em Configurações → Assinatura.'
        );
      })
      .finally(() => {
        setPendingCheckoutSessionId(null);
      });
  }, [
    pendingCheckoutSessionId,
    checkoutHandled,
    authLoading,
    user,
    authSession?.accessToken,
    authUser?.activeTenantId,
    authUser?.tenantId,
    dbUser?.tenantId,
    refreshSubscriptionState,
  ]);

  useEffect(() => {
    if (isPasswordRecovery) {
      setRecoveryScreenActive(true);
    }
  }, [isPasswordRecovery]);

  // Show full-screen loading indicator ONLY during initial cold-boot check (never unmount active app)
  if (authLoading && !user) {
    const brandName = settings?.nomeFantasia || settings?.companyName || 'MIRADO';
    return (
      <div className="relative overflow-hidden flex min-h-screen items-center justify-center bg-[#FAF7F2] dark:bg-[#0D0B09] text-[var(--fg)]">
        <MorphingBlob tone="primary" className="w-80 h-80 -top-16 -left-16" />
        <MorphingBlob tone="accent" className="w-72 h-72 -bottom-16 -right-16" />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <KineticLoader variant="radar" size={52} />
          <p className="text-sm font-semibold tracking-tight text-[#1F1C18] dark:text-[#F5EFE6]">
            Carregando {brandName}...
          </p>
          <KineticLoader variant="dots" size={28} />
        </div>
      </div>
    );
  }

  // Public institutional Landing Page remains accessible exclusively via its public URL
  if (user && publicLandingActive) {
    return (
      <>
        <LandingPageView
          onLogin={() => setPublicLandingActive(false)}
          onRegister={() => setPublicLandingActive(false)}
          onOpenApp={() => {
            setPublicLandingActive(false);
            setCurrentView('dashboard');
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.searchParams.delete('page');
              url.hash = '';
              if (url.pathname === '/landing') url.pathname = '/';
              window.history.replaceState({}, '', url.toString());
            }
          }}
          isAuthenticated={true}
          userName={user?.name}
          stripeConfigured={Boolean(stackCapabilities?.stripe)}
          hasDemoVideo={Boolean(stackCapabilities?.hasDemoVideo)}
          demoVideoMp4={Boolean(stackCapabilities?.demoVideoMp4)}
          demoVideoWebm={Boolean(stackCapabilities?.demoVideoWebm)}
          demoVideoChapters={stackCapabilities?.demoVideoChapters}
          availableModuleScreenshots={stackCapabilities?.availableModuleScreenshots}
        />
        <ToastContainer />
      </>
    );
  }

  if (!user || isPasswordRecovery || recoveryScreenActive) {
    if (!user && !isPasswordRecovery && !recoveryScreenActive && unauthScreen === 'landing') {
      return (
        <>
          <LandingPageView
            onLogin={() => openAuthScreen('login')}
            onRegister={(_planId, billingCycle, leadData) =>
              openAuthScreen('register', {
                billingCycle,
                email: leadData?.email,
                atelierName: leadData?.atelierName,
              })
            }
            onOpenApp={() => openAuthScreen('login')}
            isAuthenticated={false}
            stripeConfigured={Boolean(stackCapabilities?.stripe)}
            hasDemoVideo={Boolean(stackCapabilities?.hasDemoVideo)}
            demoVideoMp4={Boolean(stackCapabilities?.demoVideoMp4)}
            demoVideoWebm={Boolean(stackCapabilities?.demoVideoWebm)}
            demoVideoChapters={stackCapabilities?.demoVideoChapters}
            availableModuleScreenshots={stackCapabilities?.availableModuleScreenshots}
          />
          <ToastContainer />
        </>
      );
    }

    const effectiveAuthMode =
      isPasswordRecovery || recoveryScreenActive ? 'reset' : authInitialMode;

    return (
      <>
        <ModernAuthView
          initialMode={effectiveAuthMode}
          initialBillingCycle={selectedBillingCycle}
          initialEmail={prefillEmail}
          initialAtelierName={prefillAtelier}
          stripeConfigured={Boolean(stackCapabilities?.stripe)}
          supabaseConfigured={Boolean(stackCapabilities?.supabase)}
          resendConfigured={Boolean(stackCapabilities?.resend)}
          onBackToLanding={() => {
            clearPasswordRecovery();
            setRecoveryScreenActive(false);
            setUnauthScreen('landing');
          }}
          onSuccess={() => {
            clearPasswordRecovery();
            setRecoveryScreenActive(false);
            setAuthInitialMode('login');
            if (typeof window !== 'undefined' && window.location.pathname === '/reset-password') {
              window.history.replaceState({}, '', '/auth?mode=login');
            }
          }}
        />
        <ToastContainer />
      </>
    );
  }

  // Handle Quick Action Trigger with direct navigation
  const handleQuickAction = (actionType: 'order' | 'client' | 'product' | 'quote') => {
    switch (actionType) {
      case 'order':
        handleNavigate('orders');
        toast.info('Ações Rápidas', "Redirecionado para Pedidos. Clique em 'Novo Pedido' para iniciar.");
        break;
      case 'client':
        handleNavigate('clients');
        toast.info('Ações Rápidas', "Redirecionado para Clientes. Clique em 'Novo Cliente' para registrar.");
        break;
      case 'product':
        handleNavigate('products', { screen: 'create' });
        toast.info('Ações Rápidas', 'Redirecionado para Cadastro de Novo Produto.');
        break;
      case 'quote':
        handleNavigate('quotes');
        toast.info('Ações Rápidas', "Redirecionado para Orçamentos. Clique em 'Novo Orçamento' para simular.");
        break;
    }
  };

  // Render active ERP view (enforces transition screen when trial expired / subscription inactive)
  const isSubscriptionSettingsView =
    activeView === 'settings' && viewParams.settings?.tab === 'subscription';

  const renderSingleView = (viewKey: string) => {
    switch (viewKey) {
      case 'dashboard':
        return <DashboardView onViewChange={handleNavigate} onQuickAction={handleQuickAction} />;
      case 'inventory':
        return <InventoryView initialFilter={viewParams.inventory} />;
      case 'purchases':
        return <PurchasesView initialFilter={viewParams.purchases} />;
      case 'products':
        return <ProductsView initialScreen={viewParams.products?.screen} onNavigate={handleNavigate} />;
      case 'pricing':
        return (
          <PricingView
            onNavigate={handleNavigate}
            initialStudioRequest={viewParams.pricing?.studioRequest}
            onClearStudioRequest={() =>
              setViewParams((prev) => ({
                ...prev,
                pricing: { ...(prev.pricing || {}), studioRequest: undefined },
              }))
            }
          />
        );
      case 'clients':
        return <ClientsView />;
      case 'quotes':
        return (
          <QuotesView
            onNavigate={handleNavigate}
            initialStudioRequest={viewParams.quotes?.studioRequest}
            onClearStudioRequest={() =>
              setViewParams((prev) => ({
                ...prev,
                quotes: { ...(prev.quotes || {}), studioRequest: undefined },
              }))
            }
          />
        );
      case 'orders':
        return <OrdersView initialFilter={viewParams.orders} />;
      case 'production':
        return <ProductionView />;
      case 'financial':
        return <FinancialView initialFilter={viewParams.financial} />;
      case 'settings':
        return (
          <SettingsView
            onViewChange={handleNavigate}
            initialTab={viewParams.settings?.tab}
          />
        );
      case 'studio-admin':
        return (
          <StudioAdminView
            onNavigate={handleNavigate}
            initialTab={viewParams['studio-admin']?.tab}
            initialSelectedRequestId={viewParams['studio-admin']?.selectedRequestId}
            initialRefreshToken={viewParams['studio-admin']?.refreshToken}
          />
        );
      case 'reports':
        return <ReportsView />;
      case 'support':
        return <SupportView />;
      default:
        return <DashboardView onViewChange={handleNavigate} onQuickAction={handleQuickAction} />;
    }
  };

  // Keep visited views mounted in the DOM so forms, filters, tabs, and state persist across switches
  const renderMainContent = () => {
    if (isSubExpired && !isSubscriptionSettingsView) {
      return (
        <TrialExpiredGate
          canonicalStatus={canonicalStatus}
          canManageSubscription={canManageSubscription}
          onGoToSubscription={() => handleNavigate('subscription')}
          onGoToPlans={() => {
            if (typeof window !== 'undefined') window.location.assign('/planos');
          }}
        />
      );
    }

    const viewsToKeepAlive = Array.from(new Set([...visitedViews, activeView]));
    return (
      <>
        {viewsToKeepAlive.map((viewKey) => {
          const isActive = viewKey === activeView;
          return (
            <div
              key={viewKey}
              hidden={!isActive}
              aria-hidden={!isActive}
              className={isActive ? 'animate-fade-in' : 'hidden'}
            >
              {renderSingleView(viewKey)}
            </div>
          );
        })}
      </>
    );
  };

  return (
    <AppShell
      currentView={activeView}
      onViewChange={handleNavigate}
      onQuickAction={handleQuickAction}
      sidebarOpen={sidebarOpen}
      onSidebarToggle={() => setSidebarOpen(!sidebarOpen)}
      onSidebarClose={() => setSidebarOpen(false)}
      isFirstSetup={Boolean(isFirstSetup)}
      topBanner={
        <TrialStatusBanner
          canonicalStatus={canonicalStatus}
          daysRemaining={daysRemaining}
          trialStage={trialStage}
          onOpenPlans={() => {
            if (typeof window !== 'undefined') window.location.assign('/planos');
          }}
          onOpenSubscription={() => handleNavigate('subscription')}
        />
      }
    >
      {renderMainContent()}
    </AppShell>
  );
};

export default function App({
  children,
  stackCapabilities,
  initialScreen,
  initialAuthMode,
  initialBillingCycle,
}: AppRouteProps & { children?: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <DbProvider>
          {children || (
            <AppContent
              stackCapabilities={stackCapabilities}
              initialScreen={initialScreen}
              initialAuthMode={initialAuthMode}
              initialBillingCycle={initialBillingCycle}
            />
          )}
        </DbProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
