import type { Order } from '../types/erp';
import { addDaysLocal, getTodayLocalIso, isDateOverdue, toDateIsoPrefix } from './date';

export const PRIORITY_WEIGHT: Record<string, number> = {
  Urgente: 4,
  Alta: 3,
  Média: 2,
  Normal: 2,
  Baixa: 1,
};

export interface QueueScoreInput {
  order: Order;
  todayIso?: string;
  dueSoonDays?: number;
  hasMissingMaterial?: boolean;
  estimatedMinutes?: number;
  elapsedMinutes?: number;
}

/**
 * Computes a deterministic priority score for the production queue.
 * Higher score = should be produced earlier.
 * Never mutates the order's contracted dueDate.
 */
export function calculateProductionQueueScore(input: QueueScoreInput): number {
  const { order, dueSoonDays = 3, hasMissingMaterial = false } = input;
  const todayIso = input.todayIso || getTodayLocalIso();
  const dueSoonLimit = addDaysLocal(todayIso, dueSoonDays);
  const due = toDateIsoPrefix(order.dueDate);

  let score = (PRIORITY_WEIGHT[order.priority || 'Média'] || 2) * 100;

  // Overdue or due soon boosts urgency without altering dueDate
  if (due && isDateOverdue(due, todayIso)) {
    score += 1000;
  } else if (due && due <= dueSoonLimit) {
    score += 400;
  }

  // Slight tie-breaker toward earlier due dates
  if (due) {
    const daysOut = Math.round(
      (new Date(`${due}T00:00:00`).getTime() - new Date(`${todayIso}T00:00:00`).getTime()) /
        (1000 * 60 * 60 * 24)
    );
    score += Math.max(-50, Math.min(50, 30 - daysOut));
  }

  // Already in progress or near completion slightly prioritized
  if ((input.elapsedMinutes || 0) > 0) {
    score += Math.min(40, Math.round((input.elapsedMinutes || 0) / 10));
  }

  // Missing materials lower readiness (still visible with clear badge)
  if (hasMissingMaterial || order.awaitingMaterial) {
    score -= 250;
  }

  return score;
}

/**
 * Orders a list of production orders respecting manual queuePosition first (when set),
 * then intelligent score, then dueDate ascending.
 */
export function sortProductionQueue(
  orders: Order[],
  options?: {
    todayIso?: string;
    missingMaterialOrderIds?: Set<string>;
    estimatedByOrder?: Map<string, number>;
    elapsedByOrder?: Map<string, number>;
  }
): Order[] {
  const todayIso = options?.todayIso || getTodayLocalIso();
  return [...orders].sort((a, b) => {
    const posA = typeof a.queuePosition === 'number' ? a.queuePosition : Number.POSITIVE_INFINITY;
    const posB = typeof b.queuePosition === 'number' ? b.queuePosition : Number.POSITIVE_INFINITY;
    if (posA !== posB) return posA - posB;

    const scoreA = calculateProductionQueueScore({
      order: a,
      todayIso,
      hasMissingMaterial: options?.missingMaterialOrderIds?.has(a.id),
      estimatedMinutes: options?.estimatedByOrder?.get(a.id),
      elapsedMinutes: options?.elapsedByOrder?.get(a.id),
    });
    const scoreB = calculateProductionQueueScore({
      order: b,
      todayIso,
      hasMissingMaterial: options?.missingMaterialOrderIds?.has(b.id),
      estimatedMinutes: options?.estimatedByOrder?.get(b.id),
      elapsedMinutes: options?.elapsedByOrder?.get(b.id),
    });
    if (scoreB !== scoreA) return scoreB - scoreA;

    const dueA = toDateIsoPrefix(a.dueDate) || '9999-12-31';
    const dueB = toDateIsoPrefix(b.dueDate) || '9999-12-31';
    return dueA.localeCompare(dueB);
  });
}

export function getOrderUrgencyMeta(order: Order, todayIso = getTodayLocalIso(), stalledDays = 3) {
  const closed = ['completed', 'shipped', 'delivered', 'cancelled'].includes(order.status) || Boolean(order.isCancelled);
  const due = toDateIsoPrefix(order.dueDate);
  const isOverdue = !closed && Boolean(due) && isDateOverdue(due, todayIso);
  const isDueSoon = !closed && Boolean(due) && !isOverdue && due <= addDaysLocal(todayIso, 3);
  const refIso = toDateIsoPrefix(order.statusChangedAt || order.timeline?.[order.timeline.length - 1]?.date || order.date || order.createdAt);
  const daysInStage =
    !closed && refIso
      ? Math.max(
          0,
          Math.round(
            (new Date(`${todayIso}T00:00:00`).getTime() - new Date(`${refIso}T00:00:00`).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        )
      : 0;
  const isStalled = !closed && daysInStage >= stalledDays;
  return { isOverdue, isDueSoon, isStalled, daysInStage };
}
