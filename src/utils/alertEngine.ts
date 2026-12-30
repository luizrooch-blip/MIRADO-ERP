import type {
  InventoryItem,
  Order,
  Quote,
  AccountPayable,
  AccountReceivable,
  SystemNotification,
} from '../types/erp';
import { addDaysLocal, getTodayLocalIso, isDateOverdue, toDateIsoPrefix } from './date';

export type SmartAlertSeverity = 'critical' | 'warning' | 'info';

export interface SmartAlertItem {
  id: string;
  dedupeKey: string;
  category:
    | 'critical_stock'
    | 'low_stock'
    | 'near_empty_stock'
    | 'reserved_exhausted'
    | 'restock'
    | 'delayed_order'
    | 'due_soon'
    | 'stalled_order'
    | 'ready_not_delivered'
    | 'paused_production'
    | 'quote_pending'
    | 'quote_expiring'
    | 'overdue_financial';
  severity: SmartAlertSeverity;
  title: string;
  message: string;
  count: number;
  targetView: string;
  targetParams?: Record<string, any>;
  requiredModule: string;
  actionLabel: string;
  notificationType: SystemNotification['type'];
}

export interface AlertEvaluationOptions {
  todayIso?: string;
  dueSoonDays?: number;
  stalledDays?: number;
  nearEmptyMarginPct?: number; // e.g., 0.25 = up to 25% above minQuantity
  quoteExpiringDays?: number;
  pausedOrderIds?: string[];
  pausedTaskIds?: string[];
  payables?: AccountPayable[];
  receivables?: AccountReceivable[];
}

function diffDays(fromIso: string, toIso: string): number {
  const f = new Date(`${fromIso.slice(0, 10)}T00:00:00`).getTime();
  const t = new Date(`${toIso.slice(0, 10)}T00:00:00`).getTime();
  if (!Number.isFinite(f) || !Number.isFinite(t)) return 0;
  return Math.round((t - f) / (1000 * 60 * 60 * 24));
}

export function isQuoteActiveForReservation(status: string): boolean {
  return status === 'pending' || status === 'analysis' || status === 'approved' || status === 'sent';
}

export function evaluateSmartAlerts(
  inventory: InventoryItem[],
  orders: Order[],
  quotes: Quote[],
  options: AlertEvaluationOptions = {}
): SmartAlertItem[] {
  const todayIso = options.todayIso || getTodayLocalIso();
  const dueSoonDays = options.dueSoonDays ?? 3;
  const stalledDays = options.stalledDays ?? 3;
  const nearEmptyMarginPct = options.nearEmptyMarginPct ?? 0.25;
  const quoteExpiringDays = options.quoteExpiringDays ?? 3;
  const dueSoonLimit = addDaysLocal(todayIso, dueSoonDays);
  const quoteExpiringLimit = addDaysLocal(todayIso, quoteExpiringDays);
  const pausedOrderIds = new Set(options.pausedOrderIds || []);

  const activeInventory = inventory.filter((i) => !i.isDeleted && i.status !== 'inactive');
  const activeOrders = orders.filter((o) => !o.isDeleted && !o.isCancelled && o.status !== 'cancelled');
  const openOrders = activeOrders.filter(
    (o) => !['completed', 'shipped', 'delivered', 'cancelled'].includes(o.status)
  );
  const activeQuotes = quotes.filter((q) => !q.isDeleted && !q.isArchived);

  const alerts: SmartAlertItem[] = [];

  // 1. Estoque crítico (zerado)
  const criticalStock = activeInventory.filter((i) => i.quantity <= 0);
  if (criticalStock.length > 0) {
    alerts.push({
      id: 'critical_stock',
      dedupeKey: `critical_stock:${todayIso}`,
      category: 'critical_stock',
      severity: 'critical',
      title: 'Insumos Zerados',
      message: `Atenção! ${criticalStock.length} material(is) em situação crítica sem saldo: ${criticalStock
        .slice(0, 3)
        .map((m) => m.name)
        .join(', ')}.`,
      count: criticalStock.length,
      targetView: 'purchases',
      requiredModule: 'purchases',
      actionLabel: 'Comprar Insumos',
      notificationType: 'critical_stock',
    });
  }

  // 2. Pedidos atrasados
  const delayedOrders = openOrders.filter((o) => o.dueDate && isDateOverdue(o.dueDate, todayIso));
  if (delayedOrders.length > 0) {
    alerts.push({
      id: 'delayed_orders',
      dedupeKey: `delayed_orders:${todayIso}`,
      category: 'delayed_order',
      severity: 'critical',
      title: 'Pedidos em Atraso',
      message: `${delayedOrders.length} pedido(s) ultrapassaram o prazo (${delayedOrders
        .slice(0, 3)
        .map((o) => o.orderNumber)
        .join(', ')}).`,
      count: delayedOrders.length,
      targetView: 'orders',
      targetParams: { status: 'delayed' },
      requiredModule: 'orders',
      actionLabel: 'Ver Pedidos',
      notificationType: 'delayed_order',
    });
  }

  // 3. Saldo livre comprometido por reservas
  const reservedExhausted = activeInventory.filter((i) => {
    const avail = i.available ?? Math.max(0, i.quantity - (i.reserved || 0));
    return i.quantity > 0 && avail <= 0 && (i.reserved || 0) > 0;
  });
  if (reservedExhausted.length > 0) {
    alerts.push({
      id: 'reserved_exhausted',
      dedupeKey: `reserved_exhausted:${todayIso}`,
      category: 'reserved_exhausted',
      severity: 'critical',
      title: 'Saldo Livre Comprometido',
      message: `${reservedExhausted.length} insumo(s) estão 100% comprometidos por reservas de orçamentos.`,
      count: reservedExhausted.length,
      targetView: 'inventory',
      targetParams: { status: 'low_stock' },
      requiredModule: 'inventory',
      actionLabel: 'Ver Reservas',
      notificationType: 'critical_stock',
    });
  }

  // 4. Produções pausadas
  const pausedOrders = openOrders.filter((o) => pausedOrderIds.has(o.id));
  if (pausedOrders.length > 0) {
    alerts.push({
      id: 'paused_productions',
      dedupeKey: `paused_productions:${todayIso}`,
      category: 'paused_production',
      severity: 'critical',
      title: 'Produções Pausadas',
      message: `${pausedOrders.length} pedido(s) pausados no chão de fábrica aguardando retomada.`,
      count: pausedOrders.length,
      targetView: 'production',
      requiredModule: 'production',
      actionLabel: 'Retomar',
      notificationType: 'warning',
    });
  }

  // 5. Abaixo do estoque mínimo
  const lowStock = activeInventory.filter((i) => i.quantity > 0 && i.quantity <= i.minQuantity);
  if (lowStock.length > 0) {
    alerts.push({
      id: 'low_stock',
      dedupeKey: `low_stock:${todayIso}`,
      category: 'low_stock',
      severity: 'warning',
      title: 'Estoque Abaixo do Mínimo',
      message: `${lowStock.length} insumo(s) abaixo da segurança: ${lowStock
        .slice(0, 3)
        .map((m) => m.name)
        .join(', ')}.`,
      count: lowStock.length,
      targetView: 'inventory',
      targetParams: { status: 'low_stock' },
      requiredModule: 'inventory',
      actionLabel: 'Ver Estoque',
      notificationType: 'low_stock',
    });
  }

  // 6. Próximos de acabar (acima do mínimo, dentro da faixa preventiva)
  const nearEmpty = activeInventory.filter((i) => {
    if (i.quantity <= i.minQuantity || i.minQuantity <= 0) return false;
    const avail = i.available ?? Math.max(0, i.quantity - (i.reserved || 0));
    const threshold = i.minQuantity * (1 + nearEmptyMarginPct);
    return avail > i.minQuantity && avail <= threshold;
  });
  if (nearEmpty.length > 0) {
    alerts.push({
      id: 'near_empty_stock',
      dedupeKey: `near_empty_stock:${todayIso}`,
      category: 'near_empty_stock',
      severity: 'warning',
      title: 'Materiais Próximos de Acabar',
      message: `${nearEmpty.length} insumo(s) estão se aproximando do mínimo: ${nearEmpty
        .slice(0, 2)
        .map((m) => m.name)
        .join(', ')}.`,
      count: nearEmpty.length,
      targetView: 'inventory',
      requiredModule: 'inventory',
      actionLabel: 'Planejar Compra',
      notificationType: 'restock',
    });
  }

  // 7. Ponto de reposição
  const reorderItems = activeInventory.filter((i) => {
    const avail = i.available ?? Math.max(0, i.quantity - (i.reserved || 0));
    const point = i.reorderPoint || 0;
    return point > i.minQuantity && avail > 0 && avail <= point && i.quantity > i.minQuantity;
  });
  if (reorderItems.length > 0) {
    alerts.push({
      id: 'reorder_point',
      dedupeKey: `reorder_point:${todayIso}`,
      category: 'restock',
      severity: 'warning',
      title: 'Ponto de Reposição Atingido',
      message: `${reorderItems.length} insumo(s) atingiram o ponto de reposição configurado.`,
      count: reorderItems.length,
      targetView: 'purchases',
      requiredModule: 'purchases',
      actionLabel: 'Repor',
      notificationType: 'restock',
    });
  }

  // 8. Pedidos com prazo de entrega próximo (hoje até +dueSoonDays)
  const dueSoonOrders = openOrders.filter((o) => {
    const due = toDateIsoPrefix(o.dueDate);
    return Boolean(due) && !isDateOverdue(due, todayIso) && due <= dueSoonLimit;
  });
  if (dueSoonOrders.length > 0) {
    alerts.push({
      id: 'due_soon_orders',
      dedupeKey: `due_soon_orders:${todayIso}`,
      category: 'due_soon',
      severity: 'warning',
      title: 'Prazos de Entrega Próximos',
      message: `${dueSoonOrders.length} pedido(s) vencem nos próximos ${dueSoonDays} dias (${dueSoonOrders
        .slice(0, 3)
        .map((o) => o.orderNumber)
        .join(', ')}).`,
      count: dueSoonOrders.length,
      targetView: 'production',
      requiredModule: 'production',
      actionLabel: 'Priorizar Fila',
      notificationType: 'due_soon',
    });
  }

  // 9. Pedidos parados há muito tempo na mesma etapa
  const stalledOrders = openOrders.filter((o) => {
    const refIso = toDateIsoPrefix(o.statusChangedAt || o.timeline?.[o.timeline.length - 1]?.date || o.date || o.createdAt);
    if (!refIso) return false;
    return diffDays(refIso, todayIso) >= stalledDays;
  });
  if (stalledOrders.length > 0) {
    alerts.push({
      id: 'stalled_orders',
      dedupeKey: `stalled_orders:${todayIso}`,
      category: 'stalled_order',
      severity: 'warning',
      title: 'Pedidos Parados na Etapa',
      message: `${stalledOrders.length} pedido(s) estão há ${stalledDays}+ dias sem avançar de etapa.`,
      count: stalledOrders.length,
      targetView: 'production',
      requiredModule: 'production',
      actionLabel: 'Verificar Fila',
      notificationType: 'stalled_order',
    });
  }

  // 10. Pedidos prontos aguardando entrega/retirada
  const readyOrders = activeOrders.filter((o) => o.status === 'ready');
  if (readyOrders.length > 0) {
    alerts.push({
      id: 'ready_not_delivered',
      dedupeKey: `ready_not_delivered:${todayIso}`,
      category: 'ready_not_delivered',
      severity: 'info',
      title: 'Prontos para Entrega',
      message: `${readyOrders.length} pedido(s) finalizados aguardando envio ou retirada pelo cliente.`,
      count: readyOrders.length,
      targetView: 'orders',
      targetParams: { status: 'ready' },
      requiredModule: 'orders',
      actionLabel: 'Ver Prontos',
      notificationType: 'info',
    });
  }

  // 11. Orçamentos vencidos ou próximos do vencimento
  const expiringQuotes = activeQuotes.filter((q) => {
    if (['converted', 'rejected', 'archived'].includes(q.status)) return false;
    const vu = toDateIsoPrefix(q.validUntil);
    return Boolean(vu) && vu <= quoteExpiringLimit;
  });
  if (expiringQuotes.length > 0) {
    const expiredCount = expiringQuotes.filter((q) => isDateOverdue(q.validUntil || '', todayIso)).length;
    alerts.push({
      id: 'expiring_quotes',
      dedupeKey: `expiring_quotes:${todayIso}`,
      category: 'quote_expiring',
      severity: expiredCount > 0 ? 'warning' : 'info',
      title: expiredCount > 0 ? 'Orçamentos Vencidos / Vencendo' : 'Validade de Orçamentos Próxima',
      message: `${expiringQuotes.length} orçamento(s) ${expiredCount > 0 ? `(${expiredCount} vencido(s)) ` : ''}precisam de acompanhamento.`,
      count: expiringQuotes.length,
      targetView: 'quotes',
      requiredModule: 'quotes',
      actionLabel: 'Acompanhar',
      notificationType: 'quote_expiring',
    });
  }

  // 12. Orçamentos aguardando aprovação / retendo materiais
  const quotesPendingApproval = activeQuotes.filter((q) => isQuoteActiveForReservation(q.status));
  if (quotesPendingApproval.length > 0) {
    alerts.push({
      id: 'pending_quotes_res',
      dedupeKey: `pending_quotes_res:${todayIso}`,
      category: 'quote_pending',
      severity: 'info',
      title: 'Orçamentos Retendo Materiais',
      message: `${quotesPendingApproval.length} orçamento(s) em aberto com reserva ativa de estoque.`,
      count: quotesPendingApproval.length,
      targetView: 'quotes',
      requiredModule: 'quotes',
      actionLabel: 'Orçamentos',
      notificationType: 'info',
    });
  }

  // 13. Contas financeiras vencidas (opcional)
  const overduePayables = (options.payables || []).filter(
    (p) => !p.isDeleted && ['pending', 'partially_paid', 'overdue'].includes(p.status) && isDateOverdue(p.dueDate, todayIso)
  );
  const overdueReceivables = (options.receivables || []).filter(
    (r) => !r.isDeleted && ['pending', 'partially_received', 'overdue'].includes(r.status) && isDateOverdue(r.dueDate, todayIso)
  );
  if (overduePayables.length > 0 || overdueReceivables.length > 0) {
    alerts.push({
      id: 'overdue_financial',
      dedupeKey: `overdue_financial:${todayIso}`,
      category: 'overdue_financial',
      severity: overduePayables.length > 0 ? 'warning' : 'info',
      title: 'Títulos Financeiros Vencidos',
      message: `${overduePayables.length} conta(s) a pagar e ${overdueReceivables.length} a receber em atraso.`,
      count: overduePayables.length + overdueReceivables.length,
      targetView: 'financial',
      requiredModule: 'financial',
      actionLabel: 'Abrir Financeiro',
      notificationType: 'warning',
    });
  }

  const orderWeight: Record<SmartAlertSeverity, number> = { critical: 3, warning: 2, info: 1 };
  return alerts.sort((a, b) => orderWeight[b.severity] - orderWeight[a.severity] || b.count - a.count);
}
