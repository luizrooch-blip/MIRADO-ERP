import React, { useEffect, useState } from 'react';
import { safeStorage } from '../utils/storage';
import { motion } from 'motion/react';
import { useDb } from '../context/DbContext';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import { useOperationalCounters } from '../hooks/useOperationalCounters';
import { BrandMark } from './ui/BrandMark';
import {
  LayoutDashboard,
  Package,
  Layers,
  DollarSign,
  Users,
  FileText,
  ShoppingCart,
  Hammer,
  TrendingUp,
  Settings,
  X,
  ShoppingBag,
  Wand2,
  FileBarChart2,
  LifeBuoy,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from 'lucide-react';

interface SidebarProps {
  currentView: string;
  onViewChange: (view: string, params?: Record<string, any>) => void;
  isOpen: boolean;
  onClose: () => void;
  isPinned?: boolean;
  onTogglePin?: () => void;
}

interface SidebarNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

interface SidebarNavGroup {
  id: string;
  title: string;
  items: SidebarNavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onViewChange,
  isOpen,
  onClose,
  isPinned = false,
  onTogglePin,
}) => {
  const { settings, user: dbUser } = useDb();
  const { user: authUser } = useAuth();
  const { canAccessModule } = usePermissions();
  const counters = useOperationalCounters();
  const user = authUser || dbUser;
  const [isHovered, setIsHovered] = useState(false);
  const [pendingStudioRequests, setPendingStudioRequests] = useState(0);

  useEffect(() => {
    let active = true;
    const token = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token');
    if (!token) return;
    fetch('/api/studio/requests?summary=1', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.pendingBadge === 'number') {
          setPendingStudioRequests(data.pendingBadge);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentView]);

  const hasAuthContextUser = Boolean(authUser);
  const canViewModule = (moduleId: string): boolean => {
    if (moduleId === 'settings' || moduleId === 'support') return true;
    if (!hasAuthContextUser) return true;
    return canAccessModule(moduleId);
  };

  const getBadgeCount = (moduleId: string): { count: number; tone: string } => {
    switch (moduleId) {
      case 'orders':
        return { count: counters.ordersBadge, tone: 'bg-rose-500 text-white' };
      case 'production':
        return { count: counters.productionBadge, tone: 'bg-rose-500 text-white' };
      case 'quotes':
        return { count: counters.quotesBadge, tone: 'bg-amber-500 text-white' };
      case 'inventory':
        return {
          count: counters.inventoryBadge,
          tone: counters.criticalInventory > 0 ? 'bg-rose-500 text-white' : 'bg-amber-500 text-white',
        };
      case 'purchases':
        return { count: counters.purchasesBadge, tone: 'bg-amber-500 text-white' };
      case 'financial':
        return { count: counters.financialBadge, tone: 'bg-amber-500 text-white' };
      case 'studio-admin':
        return { count: pendingStudioRequests, tone: 'bg-amber-500 text-white' };
      default:
        return { count: 0, tone: '' };
    }
  };

  const navGroups: SidebarNavGroup[] = settings?.firstSetup
    ? [
        {
          id: 'setup',
          title: 'Configuração',
          items: [{ id: 'settings', label: 'Configuração Inicial', icon: Settings }],
        },
      ]
    : [
        {
          id: 'overview',
          title: 'Principal',
          items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
        },
        {
          id: 'operations',
          title: 'Operação & Vendas',
          items: [
            { id: 'orders', label: 'Pedidos', icon: ShoppingCart },
            { id: 'production', label: 'Produção', icon: Hammer },
            { id: 'quotes', label: 'Orçamentos', icon: FileText },
            { id: 'clients', label: 'Clientes', icon: Users },
          ],
        },
        {
          id: 'catalog',
          title: 'Produtos & Suprimentos',
          items: [
            { id: 'products', label: 'Produtos', icon: Layers },
            { id: 'pricing', label: 'Precificação', icon: DollarSign },
            { id: 'inventory', label: 'Estoque', icon: Package },
            { id: 'purchases', label: 'Compras', icon: ShoppingBag },
            { id: 'studio-admin', label: 'Studio 2D', icon: Wand2 },
          ],
        },
        {
          id: 'management',
          title: 'Gestão & Sistema',
          items: [
            { id: 'financial', label: 'Financeiro', icon: TrendingUp },
            { id: 'reports', label: 'Relatórios', icon: FileBarChart2 },
            { id: 'support', label: 'Suporte', icon: LifeBuoy },
            { id: 'settings', label: 'Configurações', icon: Settings },
          ],
        },
      ];

  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canViewModule(item.id)),
    }))
    .filter((group) => group.items.length > 0);

  const handleNav = (viewId: string) => {
    onViewChange(viewId);
    onClose();
  };

  const isExpanded = isOpen || isPinned || isHovered;
  const userName = user?.name || 'Administrador';
  const userRoleLabel =
    (authUser?.roleLabel && authUser.roleLabel.trim()) ||
    (dbUser?.role && dbUser.role.trim()) ||
    'Operador';

  const brandName = settings?.nomeFantasia || settings?.companyName || 'MIRADO';
  const brandTagline = settings?.systemTagline?.trim() || 'ERP & Ateliê Católico';

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-[var(--overlay)] backdrop-blur-xs z-40 lg:hidden transition-all duration-300"
        />
      )}

      <aside
        aria-label="Menu principal do ERP"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`fixed inset-y-0 left-0 bg-[var(--bg-canvas)]/90 lg:bg-[var(--surface)]/75 backdrop-blur-md border-r border-[var(--border)] z-40 transition-all duration-200 ease-out transform print:hidden flex flex-col h-dvh max-h-dvh overflow-hidden ${
          isOpen
            ? 'translate-x-0 w-64 z-50 bg-[var(--surface)] shadow-[var(--shadow-elevated)]'
            : '-translate-x-full lg:translate-x-0'
        } ${
          isExpanded
            ? 'lg:w-60 lg:bg-[var(--surface)]/95 lg:shadow-[var(--shadow-card)]'
            : 'lg:w-16'
        } ${!isPinned && isHovered ? 'lg:z-50' : ''}`}
      >
        <div className="shrink-0 h-14 flex items-center justify-between px-3 border-b border-[var(--border-subtle)] overflow-hidden gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark
              logo={settings?.logo}
              brandIcon={settings?.brandIcon}
              name={brandName}
              size="sm"
              variant="solid"
            />

            <div
              className={`transition-all duration-200 flex-1 min-w-0 ${
                isExpanded ? 'opacity-100' : 'lg:opacity-0 lg:w-0 lg:pointer-events-none'
              }`}
            >
              <h1 className="font-sans font-bold text-sm text-[var(--fg)] tracking-[-0.02em] truncate">
                {brandName}
              </h1>
              <span className="text-[11px] text-[var(--fg-muted)] font-medium block truncate">
                {brandTagline}
              </span>
            </div>
          </div>

          {isOpen && (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg hover:bg-[var(--surface-hover)] lg:hidden text-[var(--fg-muted)] hover:text-[var(--fg)] flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
              aria-label="Fechar menu"
            >
              <X size={16} />
            </button>
          )}

          {onTogglePin && (
            <button
              type="button"
              onClick={onTogglePin}
              className={`hidden lg:flex w-6 h-6 rounded-md hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] hover:text-[var(--fg)] items-center justify-center shrink-0 cursor-pointer transition-all ${
                isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none w-0 overflow-hidden'
              }`}
              title={isPinned ? 'Recolher menu lateral' : 'Fixar menu lateral aberto'}
              aria-label={isPinned ? 'Recolher menu lateral' : 'Fixar menu lateral aberto'}
            >
              {isPinned ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3 min-h-0 no-scrollbar">
          <div className="space-y-3">
            {visibleGroups.map((group, groupIndex) => (
              <div key={group.id} className="space-y-0.5">
                {groupIndex > 0 && !isExpanded && (
                  <div className="mx-2 my-2 border-t border-[var(--border-subtle)]" />
                )}
                {isExpanded && (
                  <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-subtle)] truncate select-none">
                    {group.title}
                  </p>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      id={`nav-item-${item.id}`}
                      onClick={() => handleNav(item.id)}
                      className={`group relative w-full flex items-center rounded-xl text-[12.5px] transition-all duration-150 cursor-pointer select-none overflow-hidden h-9 active:scale-[0.98] ${
                        isActive
                          ? 'bg-[var(--primary-soft)] text-[var(--primary-ink)] font-semibold shadow-2xs'
                          : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]/80 font-medium'
                      } ${isExpanded ? 'px-2.5 gap-2.5 justify-start' : 'lg:justify-center px-0'}`}
                      title={!isExpanded ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="sidebar-active-indicator"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--primary)] mirado-glow-primary"
                        />
                      )}
                      <Icon
                        size={17}
                        strokeWidth={isActive ? 2.15 : 1.8}
                        className={`shrink-0 transition-transform duration-150 ${isActive ? 'scale-105' : 'group-hover:scale-110'}`}
                      />
                      <span
                        className={`font-sans whitespace-nowrap truncate transition-all duration-200 flex-1 text-left ${
                          isExpanded ? 'opacity-100 block' : 'lg:opacity-0 lg:hidden lg:w-0'
                        }`}
                      >
                        {item.label}
                      </span>
                      {(() => {
                        const badge = getBadgeCount(item.id);
                        if (badge.count <= 0) return null;
                        if (isExpanded) {
                          return (
                            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none shrink-0 font-mono tabular-nums ${badge.tone}`}>
                              {badge.count > 99 ? '99+' : badge.count}
                            </span>
                          );
                        }
                        return (
                          <span
                            aria-hidden="true"
                            className={`hidden lg:block absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-[var(--surface)] ${badge.tone.split(' ')[0]}`}
                          />
                        );
                      })()}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>

        <div className="shrink-0 border-t border-[var(--border-subtle)] p-2.5 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              onViewChange('settings', { tab: 'profile' });
              onClose();
            }}
            title={!isExpanded ? `${userName} · Meu Perfil` : 'Abrir Meu Perfil'}
            className={`w-full flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-[var(--surface-hover)]/80 transition-colors cursor-pointer text-left ${
              isExpanded ? 'justify-start' : 'lg:justify-center'
            }`}
          >
            {user?.photoUrl ? (
              <img
                src={user.photoUrl}
                alt={userName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[var(--border)] shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  const parent = e.currentTarget.parentElement;
                  if (parent) {
                    const fallback = parent.querySelector('.photo-fallback') as HTMLElement;
                    if (fallback) fallback.style.display = 'flex';
                  }
                }}
              />
            ) : null}
            <div
              className={`photo-fallback w-8 h-8 rounded-full bg-[var(--primary-soft)] items-center justify-center font-bold text-[var(--primary)] text-[11px] shrink-0 ${
                user?.photoUrl ? 'hidden' : 'flex'
              }`}
            >
              {userName.substring(0, 2).toUpperCase()}
            </div>
            <div
              className={`min-w-0 flex-1 transition-all duration-200 ${
                isExpanded ? 'opacity-100 block' : 'lg:opacity-0 lg:hidden lg:w-0'
              }`}
            >
              <p className="text-[12px] font-semibold text-[var(--fg)] truncate leading-none">
                {userName}
              </p>
              <p className="text-[11px] text-[var(--fg-muted)] truncate mt-1 leading-none">
                {userRoleLabel}
              </p>
            </div>
          </button>
        </div>
      </aside>
    </>
  );
};
