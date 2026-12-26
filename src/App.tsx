'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { DbProvider, useDb } from './context/DbContext';
import { AuthProvider } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { ModernAuthView } from './components/auth/ModernAuthView';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { ToastContainer, toast } from './components/Toast';
import { KineticLoader, MorphingBlob, KpiGridSkeleton, TableSkeleton } from './components/ui';

import { useAuth } from './hooks/useAuth';
import { useSubscription } from './hooks/useSubscription';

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

export const AppContent: React.FC = () => {
  const { user: dbUser, settings } = useDb();
  const { user: authUser, loading: authLoading } = useAuth();
  const [currentView, setCurrentView] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [viewParams, setViewParams] = useState<Record<string, any>>({});

  // Public Landing Page URL detection (?page=landing, #landing, /landing)
  const initialWantsLanding =
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('page') === 'landing' ||
      window.location.hash === '#landing' ||
      window.location.pathname === '/landing');

  const [publicLandingActive, setPublicLandingActive] = useState<boolean>(initialWantsLanding);
  const [unauthScreen, setUnauthScreen] = useState<'landing' | 'auth'>(
    initialWantsLanding ? 'landing' : 'auth'
  );
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');

  const user = authUser || dbUser;

  const isFirstSetup = settings?.firstSetup;
  const activeView = isFirstSetup ? 'settings' : currentView;

  // Handle Navigation with optional filter parameters and consolidated Settings sub-tab redirects
  const handleNavigate = (view: string, params?: Record<string, any>) => {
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

  useSubscription(handleNavigate, effectiveSubscriptionView);

  // Show loading indicator during initial authentication check
  if (authLoading) {
    const brandName = settings?.nomeFantasia || settings?.companyName || 'Ateliê Sagrado';
    return (
      <div className="relative overflow-hidden flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--fg)]">
        <MorphingBlob tone="primary" className="w-80 h-80 -top-16 -left-16" />
        <MorphingBlob tone="accent" className="w-72 h-72 -bottom-16 -right-16" />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <KineticLoader variant="radar" size={52} />
          <p className="text-sm font-semibold tracking-tight text-[var(--fg)]">Carregando {brandName}...</p>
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
        />
        <ToastContainer />
      </>
    );
  }

  if (!user) {
    if (unauthScreen === 'landing') {
      return (
        <>
          <LandingPageView
            onLogin={() => {
              setAuthInitialMode('login');
              setUnauthScreen('auth');
            }}
            onRegister={() => {
              setAuthInitialMode('register');
              setUnauthScreen('auth');
            }}
            onOpenApp={() => {
              setAuthInitialMode('login');
              setUnauthScreen('auth');
            }}
            isAuthenticated={false}
          />
          <ToastContainer />
        </>
      );
    }

    return (
      <>
        <ModernAuthView
          initialMode={authInitialMode}
          onBackToLanding={() => setUnauthScreen('landing')}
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

  // Render active ERP view
  const renderMainContent = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardView onViewChange={handleNavigate} onQuickAction={handleQuickAction} />;
      case 'inventory':
        return <InventoryView initialFilter={viewParams.inventory} />;
      case 'purchases':
        return <PurchasesView initialFilter={viewParams.purchases} />;
      case 'products':
        return <ProductsView initialScreen={viewParams.products?.screen} onNavigate={handleNavigate} />;
      case 'pricing':
        return <PricingView onNavigate={handleNavigate} />;
      case 'clients':
        return <ClientsView />;
      case 'quotes':
        return <QuotesView />;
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
        return <StudioAdminView onNavigate={handleNavigate} />;
      case 'reports':
        return <ReportsView />;
      default:
        return <DashboardView onViewChange={handleNavigate} onQuickAction={handleQuickAction} />;
    }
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
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={activeView}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          {renderMainContent()}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
};

export default function App({ children }: { children?: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <DbProvider>
          {children || <AppContent />}
        </DbProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
