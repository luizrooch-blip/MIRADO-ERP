'use client';

import { useMemo } from 'react';
import { useDb } from '../context/DbContext';
import { addDaysLocal, getTodayLocalIso, isDateOverdue, toDateIsoPrefix } from '../utils/date';
import { evaluateSmartAlerts } from '../utils/alertEngine';

export interface OperationalCounters {
  criticalInventory: number;
  lowInventory: number;
  inventoryBadge: number;
  purchasesBadge: number;
  delayedOrders: number;
  dueSoonOrders: number;
  ordersBadge: number;
  productionBadge: number;
  quotesBadge: number;
  financialBadge: number;
  totalCriticalAlerts: number;
  totalAlerts: number;
}

export function useOperationalCounters(): OperationalCounters {
  const { inventory, orders, quotes, payables, receivables } = useDb();

  return useMemo(() => {
    const todayIso = getTodayLocalIso();
    const dueSoonLimit = addDaysLocal(todayIso, 3);

    const activeInventory = inventory.filter((i) => !i.isDeleted && i.status !== 'inactive');
    const criticalInventory = activeInventory.filter((i) => i.quantity <= 0).length;
    const lowInventory = activeInventory.filter((i) => i.quantity > 0 && i.quantity <= i.minQuantity).length;
    const inventoryBadge = criticalInventory + lowInventory;

    const openOrders = orders.filter(
      (o) =>
        !o.isDeleted &&
        !o.isCancelled &&
        !['completed', 'shipped', 'delivered', 'cancelled'].includes(o.status)
    );
    const delayedOrders = openOrders.filter((o) => o.dueDate && isDateOverdue(o.dueDate, todayIso)).length;
    const dueSoonOrders = openOrders.filter((o) => {
      const due = toDateIsoPrefix(o.dueDate);
      return Boolean(due) && !isDateOverdue(due, todayIso) && due <= dueSoonLimit;
    }).length;
    const awaitingMat = openOrders.filter((o) => o.awaitingMaterial).length;

    const activeQuotes = quotes.filter((q) => !q.isDeleted && !q.isArchived);
    const quotesBadge = activeQuotes.filter((q) => {
      if (['converted', 'rejected', 'archived'].includes(q.status)) return false;
      const vu = toDateIsoPrefix(q.validUntil);
      return q.status === 'pending' || q.status === 'awaiting_send' || (Boolean(vu) && vu <= dueSoonLimit);
    }).length;

    const overdueFinancial =
      payables.filter(
        (p) => !p.isDeleted && ['pending', 'partially_paid', 'overdue'].includes(p.status) && isDateOverdue(p.dueDate, todayIso)
      ).length +
      receivables.filter(
        (r) => !r.isDeleted && ['pending', 'partially_received', 'overdue'].includes(r.status) && isDateOverdue(r.dueDate, todayIso)
      ).length;

    const alerts = evaluateSmartAlerts(inventory, orders, quotes, {
      todayIso,
      payables,
      receivables,
    });

    return {
      criticalInventory,
      lowInventory,
      inventoryBadge,
      purchasesBadge: criticalInventory + lowInventory,
      delayedOrders,
      dueSoonOrders,
      ordersBadge: delayedOrders,
      productionBadge: delayedOrders + awaitingMat,
      quotesBadge,
      financialBadge: overdueFinancial,
      totalCriticalAlerts: alerts.filter((a) => a.severity === 'critical').length,
      totalAlerts: alerts.length,
    };
  }, [inventory, orders, quotes, payables, receivables]);
}
