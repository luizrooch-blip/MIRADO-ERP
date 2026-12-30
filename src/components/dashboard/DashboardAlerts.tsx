import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Hammer,
  Package,
  FileText,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
} from 'lucide-react';
import { Order, InventoryItem, Quote, ProductionTask } from '../../types/erp';
import { useDb } from '../../context/DbContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useAuth } from '../../hooks/useAuth';
import { evaluateSmartAlerts, SmartAlertItem } from '../../utils/alertEngine';
import { Card, LiveStatusDot } from '../ui';

interface DashboardAlertsProps {
  onViewChange: (view: string, params?: Record<string, any>) => void;
  activeOrders: Order[];
  inventory: InventoryItem[];
  quotes: Quote[];
  productionTasks: ProductionTask[];
  pausedTaskIds: string[];
}

export const DashboardAlerts: React.FC<DashboardAlertsProps> = ({
  onViewChange,
  activeOrders,
  inventory,
  quotes,
  pausedTaskIds,
}) => {
  const { payables, receivables } = useDb();
  const { canAccessModule } = usePermissions();
  const { user: authUser } = useAuth();

  const alertsList = useMemo(() => {
    const raw = evaluateSmartAlerts(inventory, activeOrders, quotes, {
      pausedOrderIds: pausedTaskIds,
      payables,
      receivables,
    });
    if (!authUser) return raw;
    return raw.filter((a) => canAccessModule(a.requiredModule));
  }, [inventory, activeOrders, quotes, pausedTaskIds, payables, receivables, authUser, canAccessModule]);

  const criticalCount = alertsList.filter((a) => a.severity === 'critical').length;

  const renderIcon = (alert: SmartAlertItem) => {
    if (alert.category === 'delayed_order' || alert.category === 'paused_production') {
      return <Hammer className="text-rose-600 dark:text-rose-400" size={14} />;
    }
    if (alert.category === 'due_soon' || alert.category === 'stalled_order' || alert.category === 'ready_not_delivered') {
      return <Clock className="text-amber-600 dark:text-amber-400" size={14} />;
    }
    if (alert.category === 'quote_pending' || alert.category === 'quote_expiring') {
      return <FileText className="text-[var(--primary-ink)]" size={14} />;
    }
    if (alert.category === 'overdue_financial') {
      return <DollarSign className="text-amber-600 dark:text-amber-400" size={14} />;
    }
    if (alert.severity === 'critical') {
      return <Package className="text-rose-600 dark:text-rose-400" size={14} />;
    }
    if (alert.category === 'restock' || alert.category === 'near_empty_stock') {
      return <Package className="text-sky-600 dark:text-sky-400" size={14} />;
    }
    return <AlertTriangle className="text-amber-600 dark:text-amber-400" size={14} />;
  };

  return (
    <Card padding="md" hoverable className="space-y-3.5 no-print">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div>
          <h3 className="font-bold text-sm sm:text-[15px] tracking-[-0.015em] text-[var(--fg)]">
            Central de Alertas Inteligentes
          </h3>
          <p className="text-[11.5px] text-[var(--fg-muted)] mt-0.5">
            Situações que exigem atenção imediata em estoque, prazos, orçamentos e produção
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {criticalCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11px] font-bold">
              <LiveStatusDot tone="danger" size="sm" />
              {criticalCount} crítico{criticalCount === 1 ? '' : 's'}
            </span>
          )}
          <span className="font-mono tabular-nums text-xs font-semibold text-[var(--fg-muted)]">
            {alertsList.length} aviso{alertsList.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {alertsList.length === 0 ? (
        <div className="py-5 flex items-center justify-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium text-center">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>Operação em conformidade — nenhum alerta crítico no momento.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {alertsList.map((alert) => {
            const borderClass =
              alert.severity === 'critical'
                ? 'border-l-rose-500'
                : alert.severity === 'warning'
                ? 'border-l-amber-500'
                : 'border-l-[var(--primary)]';
            const severityText =
              alert.severity === 'critical'
                ? 'Crítico'
                : alert.severity === 'warning'
                ? 'Atenção'
                : 'Info';
            const severityColor =
              alert.severity === 'critical'
                ? 'text-rose-600 dark:text-rose-400'
                : alert.severity === 'warning'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-[var(--primary-ink)]';

            return (
              <div
                key={alert.id}
                className={`flashlight-card group p-4 rounded-xl border border-l-4 ${borderClass} border-[var(--border)] bg-[var(--surface-subtle)] flex flex-col justify-between gap-3 text-xs erp-card-hover`}
              >
                <div className="flashlight-border" />
                <div className="space-y-1.5 relative z-10">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {renderIcon(alert)}
                      <span className="font-semibold text-[var(--fg)] truncate">
                        {alert.title}
                      </span>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold shrink-0 ${severityColor}`}>
                      {alert.severity === 'critical' && <LiveStatusDot tone="danger" size="sm" />}
                      {severityText}
                    </span>
                  </div>
                  <p className="text-[var(--fg-muted)] text-xs leading-relaxed">
                    {alert.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onViewChange(alert.targetView, alert.targetParams)}
                  className="relative z-10 inline-flex items-center gap-1 min-h-[34px] text-xs font-semibold text-[var(--fg-secondary)] hover:text-[var(--primary)] transition-colors cursor-pointer self-start group/btn"
                >
                  <span>{alert.actionLabel}</span>
                  <ArrowRight size={12} className="kinetic-arrow-shift" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
