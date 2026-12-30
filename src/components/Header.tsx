import React, { useState, useEffect } from 'react';
import { useDb } from '../context/DbContext';
import { useAuth } from '../hooks/useAuth';
import { useSubscription } from '../hooks/useSubscription';
import { BrandMark } from './ui/BrandMark';
import {
  Menu,
  Home,
  Bell,
  LogOut,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  Sparkles,
  Sun,
  Moon,
  Search,
  LifeBuoy,
} from 'lucide-react';
import { CommandPalette } from './CommandPalette';

interface HeaderProps {
  onMenuToggle: () => void;
  currentView: string;
  onViewChange: (view: string, params?: Record<string, any>) => void;
  onQuickAction?: (actionType: 'order' | 'client' | 'product' | 'quote') => void;
}

export const Header: React.FC<HeaderProps> = ({
  onMenuToggle,
  currentView,
  onViewChange,
}) => {
  const {
    notifications,
    toggleNotificationRead,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearNotification,
    clearAllNotifications,
    settings,
    updateSettings,
    logout: dbLogout,
  } = useDb();
  const { logout: authLogout } = useAuth();
  const { isExpired } = useSubscription();

  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [loggingOut, setLoggingOut] = useState(false);

  const isDark = settings?.theme === 'dark';
  const brandName = settings?.nomeFantasia || settings?.companyName || 'MIRADO';
  const brandTagline = settings?.systemTagline?.trim() || 'ERP & Ateliê Católico';

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleToggleTheme = () => {
    updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      if (authLogout) await authLogout();
    } catch (e) {
      console.error(e);
    } finally {
      if (dbLogout) dbLogout();
      setLoggingOut(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const filteredNotifications = notifications.filter((n) => {
    if (notifFilter === 'unread') return !n.read;
    if (notifFilter === 'read') return n.read;
    return true;
  });

  return (
    <>
      <header className="h-14 border-b border-[var(--border)] bg-[var(--bg-canvas)]/80 backdrop-blur-md px-3 sm:px-5 flex items-center justify-between gap-2.5 sticky top-0 z-30 print:hidden transition-colors">
        {/* Left Area: Mobile Drawer Toggle + Institutional Identification + Home */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onMenuToggle}
            className="w-10 h-10 -ml-1 rounded-xl hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] hover:text-[var(--fg)] flex items-center justify-center lg:hidden cursor-pointer shrink-0 active:scale-95 transition-colors"
            aria-label="Abrir menu lateral"
          >
            <Menu size={20} />
          </button>

          <button
            type="button"
            onClick={() => onViewChange('dashboard')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group shrink-0"
            title={`${brandName} · ${brandTagline}`}
          >
            <div className="lg:hidden">
              <BrandMark
                logo={settings?.logo}
                brandIcon={settings?.brandIcon}
                name={brandName}
                size="xs"
                variant="solid"
              />
            </div>
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <span className="text-sm font-bold tracking-tight text-[var(--fg)] truncate max-w-[190px] whitespace-nowrap">
                {brandName}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onViewChange('dashboard')}
            aria-label="Ir para o Início (Dashboard)"
            title="Ir para o Início (Dashboard)"
            className={`hidden md:inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl text-xs font-semibold transition-all cursor-pointer select-none whitespace-nowrap shrink-0 active:scale-[0.98] ${
              currentView === 'dashboard'
                ? 'bg-[var(--surface-hover)] text-[var(--fg)]'
                : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <Home
              size={14}
              className={currentView === 'dashboard' ? 'text-[var(--primary-ink)] shrink-0' : 'text-[var(--fg-muted)] shrink-0'}
            />
            <span>Início</span>
          </button>
        </div>

        {/* Right Area: Search Trigger, Theme Toggle, Notifications & Logout */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!settings?.firstSetup && (
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              className="group h-9 px-3 sm:min-w-[200px] lg:min-w-[240px] inline-flex items-center justify-between gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/90 hover:border-[var(--primary-soft-border)] hover:shadow-[var(--glow-primary-sm)] text-[var(--fg-muted)] hover:text-[var(--fg)] text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Busca rápida (Ctrl+K)"
              aria-label="Busca rápida"
            >
              <span className="inline-flex items-center gap-2">
                <Search size={14} className="text-[var(--primary-ink)] shrink-0 transition-transform duration-150 group-hover:scale-110" />
                <span className="hidden md:inline">Buscar...</span>
              </span>
              <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--fg-subtle)]">
                ⌘K
              </kbd>
            </button>
          )}

          <button
            type="button"
            onClick={() => onViewChange('support')}
            className={`h-9 w-9 inline-flex items-center justify-center rounded-full border transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95 ${
              currentView === 'support'
                ? 'bg-[var(--primary-soft)] border-[var(--primary-soft-border)] text-[var(--primary-ink)]'
                : 'border-[var(--border)] bg-[var(--surface)]/90 hover:bg-[var(--surface-hover)] text-[var(--fg-secondary)] hover:text-[var(--fg)]'
            }`}
            title="Central de Atendimento e Suporte Online"
            aria-label="Central de Atendimento e Suporte Online"
          >
            <LifeBuoy size={15} className="shrink-0" />
          </button>

          <button
            type="button"
            onClick={handleToggleTheme}
            className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]/90 hover:bg-[var(--surface-hover)] text-[var(--fg-secondary)] hover:text-[var(--fg)] transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
            title={isDark ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
            aria-label={isDark ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
          >
            {isDark ? (
              <Sun size={15} className="text-[var(--primary-ink)] shrink-0" />
            ) : (
              <Moon size={15} className="shrink-0" />
            )}
          </button>

          {!settings?.firstSetup && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications((prev) => !prev)}
                className={`kinetic-bell-trigger h-9 w-9 flex items-center justify-center rounded-full border transition-all cursor-pointer relative active:scale-95 whitespace-nowrap shrink-0 ${
                  showNotifications
                    ? 'bg-[var(--primary-soft)] border-[var(--primary-soft-border)] text-[var(--primary-ink)] shadow-[var(--glow-primary-sm)]'
                    : 'border-[var(--border)] bg-[var(--surface)]/90 hover:bg-[var(--surface-hover)] text-[var(--fg-secondary)] hover:text-[var(--fg)]'
                }`}
                aria-label="Central de notificações"
                title="Notificações e alertas do sistema"
              >
                <Bell size={15} className="shrink-0 kinetic-bell-icon" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-bold font-mono tabular-nums flex items-center justify-center leading-none kinetic-pulse-live">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowNotifications(false)} />
                  <div className="fixed sm:absolute top-14 sm:top-auto left-3 sm:left-auto right-3 sm:right-0 mt-2 sm:w-96 max-w-[calc(100vw-24px)] bg-[var(--popover)] text-[var(--popover-foreground)] border border-[var(--border)] rounded-2xl shadow-[var(--shadow-elevated)] p-4 z-50 animate-dropdown-enter backdrop-blur-md">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-bold text-xs text-[var(--fg)] uppercase tracking-wider">
                        Notificações
                      </h3>
                      <span className="text-[var(--primary-ink)] text-[11px] font-bold font-sans tabular-nums">
                        {unreadCount} não lidas
                      </span>
                    </div>

                    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5 mb-3 text-xs gap-2">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setNotifFilter('all')}
                          className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                            notifFilter === 'all'
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--fg-muted)] hover:bg-[var(--surface-hover)]'
                          }`}
                        >
                          Todas
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotifFilter('unread')}
                          className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                            notifFilter === 'unread'
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--fg-muted)] hover:bg-[var(--surface-hover)]'
                          }`}
                        >
                          Não Lidas
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotifFilter('read')}
                          className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                            notifFilter === 'read'
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--fg-muted)] hover:bg-[var(--surface-hover)]'
                          }`}
                        >
                          Lidas
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--fg-muted)] font-bold">
                        <button
                          type="button"
                          onClick={() => markAllNotificationsAsRead()}
                          className="hover:text-[var(--primary)] transition-colors cursor-pointer"
                        >
                          Marcar lidas
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => clearAllNotifications()}
                          className="hover:text-rose-500 transition-colors cursor-pointer"
                        >
                          Limpar tudo
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5 max-h-85 overflow-y-auto pr-1">
                      {filteredNotifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            if (!n.read) markNotificationAsRead(n.id);
                            if (n.link) {
                              if (n.link.startsWith('/')) {
                                const url = new URL(n.link, window.location.origin);
                                const view = url.searchParams.get('view') || n.entityType;
                                const tab = url.searchParams.get('tab') || undefined;
                                if (view) onViewChange(view, tab ? { tab } : undefined);
                              } else {
                                onViewChange(n.link, n.entityId ? { selectedId: n.entityId } : undefined);
                              }
                              setShowNotifications(false);
                            } else if (n.entityType) {
                              const viewMap: Record<string, string> = {
                                order: 'orders',
                                quote: 'quotes',
                                inventory: 'inventory',
                                product: 'products',
                                production: 'production',
                                studio_request: 'studio-admin',
                              };
                              const target = viewMap[n.entityType] || n.entityType;
                              onViewChange(target, n.entityId ? { selectedId: n.entityId } : undefined);
                              setShowNotifications(false);
                            }
                          }}
                          className={`p-2.5 rounded-xl border text-xs transition-all relative cursor-pointer group ${
                            n.read
                              ? 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--fg-muted)]'
                              : 'bg-[var(--primary-soft)] border-[var(--primary-soft-border)] text-[var(--fg)] font-medium shadow-xs'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 pr-8">
                            <span className="mt-0.5 leading-none shrink-0 select-none">
                              {n.type === 'success' ? (
                                <CheckCircle2 size={16} className="text-emerald-500 inline" />
                              ) : n.type === 'low_stock' || n.type === 'warning' || n.type === 'due_soon' || n.type === 'quote_expiring' || n.type === 'stalled_order' || n.type === 'restock' ? (
                                <AlertTriangle size={16} className="text-amber-500 inline" />
                              ) : n.type === 'critical_stock' || n.type === 'delayed_order' || n.type === 'error' ? (
                                <AlertCircle size={16} className="text-rose-500 inline" />
                              ) : (
                                <Info size={16} className="text-sky-500 inline" />
                              )}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className={`text-xs ${n.read ? 'text-[var(--fg-secondary)]' : 'text-[var(--fg)] font-bold'}`}>
                                {n.title}
                              </p>
                              <p className="text-[11px] text-[var(--fg-muted)] mt-0.5 leading-relaxed break-words">
                                {n.message}
                              </p>
                              <span className="text-[11px] text-[var(--fg-subtle)] font-mono tabular-nums mt-1 block">
                                {new Date(n.date).toLocaleDateString('pt-BR')}{' '}
                                {new Date(n.date).toLocaleTimeString('pt-BR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          </div>

                          <div className="absolute bottom-2.5 right-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleNotificationRead(n.id);
                              }}
                              title={n.read ? 'Marcar como não lida' : 'Marcar como lida'}
                              className="p-1.5 sm:p-1 rounded bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] hover:text-[var(--fg)] border border-[var(--border)] transition-colors cursor-pointer"
                            >
                              {n.read ? <EyeOff size={11} /> : <Eye size={11} />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                clearNotification(n.id);
                              }}
                              title="Excluir"
                              className="p-1.5 sm:p-1 rounded bg-[var(--surface)] hover:bg-rose-500/15 text-[var(--fg-muted)] hover:text-rose-500 border border-[var(--border)] transition-colors cursor-pointer"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                      ))}

                      {filteredNotifications.length === 0 && (
                        <div className="py-8 text-center text-[var(--fg-muted)]">
                          <p className="text-xs">
                            Nenhuma notificação por aqui!{' '}
                            <Sparkles size={12} className="text-[var(--primary)] inline ml-1" />
                          </p>
                          <p className="text-[11px] mt-1">Sua caixa de mensagens está limpa.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            aria-label="Encerrar sessão com segurança"
            title="Encerrar sessão com segurança"
            className="h-9 px-3 inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/90 hover:bg-rose-500/10 hover:border-rose-500/30 text-[var(--fg-secondary)] hover:text-rose-600 dark:hover:text-rose-400 text-xs font-medium transition-all cursor-pointer select-none whitespace-nowrap shrink-0 active:scale-[0.98] disabled:opacity-60"
          >
            <LogOut size={15} className="shrink-0" />
            <span className="hidden min-[420px]:inline">Sair</span>
          </button>
        </div>
      </header>

      <CommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        onNavigate={(view, params) => onViewChange(view, params)}
      />

      {isExpired && (
        <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-600/30 sticky top-14 z-20 shadow-xs print:hidden animate-fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-slate-950 shrink-0" />
            <span>
              <strong>Assinatura Vencida · Modo Limitado:</strong> Sua assinatura de 30 dias expirou. Seus dados estão 100% seguros e preservados, mas novas inserções estão pausadas até a renovação.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onViewChange('settings', { tab: 'subscription' })}
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 text-white rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer shadow-sm self-start sm:self-auto"
          >
            Renovar Assinatura
          </button>
        </div>
      )}
    </>
  );
};
