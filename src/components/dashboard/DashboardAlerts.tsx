import React, { useMemo } from 'react';
import { motion } from 'motion/react';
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
    <Card padding="md" hoverable className="space-y-4 no-print">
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {alertsList.map((alert, idx) => {
            const borderClass =
              alert.severity === 'critical'
                ? 'border-l-rose-500'
                : alert.severity === 'warning'
                ? 'border-l-amber-500'
                : 'border-l-[var(--primary)]';
            const pillClass =
              alert.severity === 'critical'
                ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25'
                : alert.severity === 'warning'
                ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
                : 'bg-[var(--primary-soft)] text-[var(--primary-ink)] border-[var(--primary-soft-border)]';
            const severityText =
              alert.severity === 'critical'
                ? 'Crítico'
                : alert.severity === 'warning'
                ? 'Atenção'
                : 'Info';

            return (
              <motion.div
                key={alert.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: Math.min(idx * 0.045, 0.25),
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={{ y: -2 }}
                className={`flashlight-card group p-4 sm:p-4.5 rounded-2xl border border-l-4 ${borderClass} border-[var(--border)] bg-[var(--surface-subtle)] flex flex-col justify-between gap-3.5 text-xs transition-shadow hover:shadow-[var(--shadow-card)]`}
              >
                <div className="flashlight-border" />
                <div className="space-y-2 relative z-10">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                        {renderIcon(alert)}
                      </span>
                      <span className="font-bold text-[var(--fg)] leading-snug line-clamp-2">
                        {alert.title}
                      </span>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-bold shrink-0 ${pillClass}`}>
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
                  className="relative z-10 inline-flex items-center gap-1.5 min-h-[34px] text-xs font-bold text-[var(--fg-secondary)] hover:text-[var(--primary)] transition-colors cursor-pointer self-start group/btn"
                >
                  <span>{alert.actionLabel}</span>
                  <ArrowRight size={13} className="transition-transform duration-200 group-hover/btn:translate-x-1" />
                </button>
              </motion.div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
