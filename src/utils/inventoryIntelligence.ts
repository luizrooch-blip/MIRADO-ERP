import type { InventoryItem, InventoryMovement } from '../types/erp';
import { addDaysLocal, getTodayLocalIso, toDateIsoPrefix } from './date';
import { roundCurrency, roundQty } from './finance';

export type ConsumptionPeriodPreset = '30d' | 'quarter' | 'semester' | 'year' | 'custom';

export interface MaterialConsumptionRow {
  itemId: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  currentStock: number;
  availableStock: number;
  minQuantity: number;
  unitValue: number;
  // Separated metrics (purchase ≠ consumption ≠ adjustment/loss)
  consumedQty: number;
  consumedCost: number;
  previousConsumedQty: number;
  consumptionDeltaPct: number | null; // null if no previous data
  purchasedQty: number;
  purchasedCost: number;
  purchaseCount: number;
  adjustmentNetQty: number;
  lossQty: number;
  // Intelligence metrics
  sharePercent: number;
  abcClass: 'A' | 'B' | 'C' | '-';
  avgMonthlyConsumption: number | null;
  avgDaysBetweenPurchases: number | null;
  estimatedDaysRemaining: number | null;
  estimatedStockoutDate: string | null;
  recommendedPurchaseQty: number;
  hasSufficientHistory: boolean;
}

export interface ConsumptionAnalyticsResult {
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  periodDays: number;
  totalConsumedQty: number;
  totalConsumedCost: number;
  totalPurchasedQty: number;
  totalPurchasedCost: number;
  totalLossQty: number;
  rows: MaterialConsumptionRow[];
  purchaseHistory: Array<InventoryMovement & { itemId: string; itemName: string; unit: string }>;
}

export function resolveConsumptionPeriod(
  preset: ConsumptionPeriodPreset,
  customStart?: string,
  customEnd?: string,
  todayIso = getTodayLocalIso()
): { startDate: string; endDate: string; previousStartDate: string; previousEndDate: string; periodDays: number } {
  let endDate = todayIso;
  let startDate = addDaysLocal(todayIso, -29);

  if (preset === 'quarter') startDate = addDaysLocal(todayIso, -89);
  else if (preset === 'semester') startDate = addDaysLocal(todayIso, -179);
  else if (preset === 'year') startDate = addDaysLocal(todayIso, -364);
  else if (preset === 'custom' && customStart && customEnd) {
    startDate = customStart <= customEnd ? customStart : customEnd;
    endDate = customEnd >= customStart ? customEnd : customStart;
  }

  const startMs = new Date(`${startDate}T00:00:00`).getTime();
  const endMs = new Date(`${endDate}T00:00:00`).getTime();
  const periodDays = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1);
  const previousEndDate = addDaysLocal(startDate, -1);
  const previousStartDate = addDaysLocal(previousEndDate, -(periodDays - 1));

  return { startDate, endDate, previousStartDate, previousEndDate, periodDays };
}

function isEffectiveProductionConsumption(m: InventoryMovement): boolean {
  if (m.type === 'saida' && (m.sourceType === 'pedido' || m.sourceType === 'producao')) return true;
  return false;
}

function isPurchaseEntry(m: InventoryMovement): boolean {
  return m.type === 'entrada' && m.sourceType === 'compra';
}

function isLoss(m: InventoryMovement): boolean {
  return m.type === 'perda';
}

/**
 * Computes material consumption ranking, ABC curve, replenishment indicators,
 * and stockout forecasts strictly from real recorded movements.
 * Never fabricates historical consumption or purchase frequency when data is absent.
 */
export function computeInventoryIntelligence(
  inventory: InventoryItem[],
  preset: ConsumptionPeriodPreset,
  customStart?: string,
  customEnd?: string,
  todayIso = getTodayLocalIso()
): ConsumptionAnalyticsResult {
  const { startDate, endDate, previousStartDate, previousEndDate, periodDays } =
    resolveConsumptionPeriod(preset, customStart, customEnd, todayIso);

  const activeItems = inventory.filter((i) => !i.isDeleted);
  const purchaseHistory: Array<InventoryMovement & { itemId: string; itemName: string; unit: string }> = [];

  const rawRows = activeItems.map((item) => {
    const movements = Array.isArray(item.movements) ? item.movements : [];
    const currentStock = roundQty(item.quantity || 0);
    const availableStock = roundQty(
      item.available !== undefined ? item.available : Math.max(0, currentStock - (item.reserved || 0))
    );

    let consumedQty = 0;
    let consumedCost = 0;
    let previousConsumedQty = 0;
    let purchasedQty = 0;
    let purchasedCost = 0;
    let purchaseCount = 0;
    let adjustmentNetQty = 0;
    let lossQty = 0;
    const allPurchaseDates: string[] = [];

    for (const m of movements) {
      const d = toDateIsoPrefix(m.date);
      if (!d) continue;

      if (isPurchaseEntry(m)) {
        allPurchaseDates.push(d);
      }

      const inCurrent = d >= startDate && d <= endDate;
      const inPrev = d >= previousStartDate && d <= previousEndDate;

      if (isEffectiveProductionConsumption(m)) {
        if (inCurrent) {
          consumedQty += m.amount || 0;
          consumedCost += m.cost ?? (m.amount || 0) * (m.unitValue || item.unitValue || 0);
        } else if (inPrev) {
          previousConsumedQty += m.amount || 0;
        }
      } else if (m.type === 'entrada' && m.sourceType === 'estorno') {
        // Reversals offset consumption in the corresponding period
        if (inCurrent) {
          consumedQty = Math.max(0, consumedQty - (m.amount || 0));
          consumedCost = Math.max(0, consumedCost - (m.cost ?? (m.amount || 0) * (m.unitValue || item.unitValue || 0)));
        } else if (inPrev) {
          previousConsumedQty = Math.max(0, previousConsumedQty - (m.amount || 0));
        }
      } else if (isPurchaseEntry(m) && inCurrent) {
        purchasedQty += m.amount || 0;
        purchasedCost += m.cost ?? (m.amount || 0) * (m.unitValue || item.unitValue || 0);
        purchaseCount += 1;
        purchaseHistory.push({ ...m, itemId: item.id, itemName: item.name, unit: item.unit });
      } else if (isLoss(m) && inCurrent) {
        lossQty += m.amount || 0;
      } else if ((m.type === 'ajuste' || m.type === 'conferencia' || m.sourceType === 'inventario') && inCurrent) {
        adjustmentNetQty += m.type === 'entrada' ? m.amount || 0 : -(m.amount || 0);
      }
    }

    // Average days between purchases requires at least 2 distinct purchase dates
    const uniquePurchaseDates = Array.from(new Set(allPurchaseDates)).sort();
    let avgDaysBetweenPurchases: number | null = null;
    if (uniquePurchaseDates.length >= 2) {
      let totalGap = 0;
      for (let i = 1; i < uniquePurchaseDates.length; i++) {
        const a = new Date(`${uniquePurchaseDates[i - 1]}T00:00:00`).getTime();
        const b = new Date(`${uniquePurchaseDates[i]}T00:00:00`).getTime();
        totalGap += Math.max(0, Math.round((b - a) / (1000 * 60 * 60 * 24)));
      }
      avgDaysBetweenPurchases = Math.round(totalGap / (uniquePurchaseDates.length - 1));
    }

    const dailyConsumption = consumedQty > 0 ? consumedQty / periodDays : 0;
    const avgMonthlyConsumption = consumedQty > 0 ? roundQty(dailyConsumption * 30) : null;
    const estimatedDaysRemaining =
      dailyConsumption > 0 ? Math.max(0, Math.floor(availableStock / dailyConsumption)) : null;
    const estimatedStockoutDate =
      estimatedDaysRemaining !== null ? addDaysLocal(todayIso, estimatedDaysRemaining) : null;

    const target30d = avgMonthlyConsumption || 0;
    const safety = item.reorderPoint && item.reorderPoint > item.minQuantity ? item.reorderPoint : item.minQuantity;
    const recommendedPurchaseQty = roundQty(Math.max(0, target30d + safety - availableStock));

    const consumptionDeltaPct =
      previousConsumedQty > 0
        ? Number((((consumedQty - previousConsumedQty) / previousConsumedQty) * 100).toFixed(1))
        : null;

    return {
      itemId: item.id,
      code: item.code,
      name: item.name,
      category: item.category || 'Outros',
      unit: item.unit,
      currentStock,
      availableStock,
      minQuantity: item.minQuantity || 0,
      unitValue: item.unitValue || 0,
      consumedQty: roundQty(consumedQty),
      consumedCost: roundCurrency(consumedCost),
      previousConsumedQty: roundQty(previousConsumedQty),
      consumptionDeltaPct,
      purchasedQty: roundQty(purchasedQty),
      purchasedCost: roundCurrency(purchasedCost),
      purchaseCount,
      adjustmentNetQty: roundQty(adjustmentNetQty),
      lossQty: roundQty(lossQty),
      sharePercent: 0,
      abcClass: '-' as 'A' | 'B' | 'C' | '-',
      avgMonthlyConsumption,
      avgDaysBetweenPurchases,
      estimatedDaysRemaining,
      estimatedStockoutDate,
      recommendedPurchaseQty,
      hasSufficientHistory: consumedQty > 0 || uniquePurchaseDates.length >= 2,
    };
  });

  const totalConsumedQty = roundQty(rawRows.reduce((s, r) => s + r.consumedQty, 0));
  const totalConsumedCost = roundCurrency(rawRows.reduce((s, r) => s + r.consumedCost, 0));
  const totalPurchasedQty = roundQty(rawRows.reduce((s, r) => s + r.purchasedQty, 0));
  const totalPurchasedCost = roundCurrency(rawRows.reduce((s, r) => s + r.purchasedCost, 0));
  const totalLossQty = roundQty(rawRows.reduce((s, r) => s + r.lossQty, 0));

  // Sort by consumedCost (fallback to consumedQty) descending and assign ABC curve
  const sorted = [...rawRows].sort((a, b) => b.consumedCost - a.consumedCost || b.consumedQty - a.consumedQty);
  let cumulativeShare = 0;
  for (const row of sorted) {
    if (totalConsumedCost > 0) {
      row.sharePercent = Number(((row.consumedCost / totalConsumedCost) * 100).toFixed(1));
    } else if (totalConsumedQty > 0) {
      row.sharePercent = Number(((row.consumedQty / totalConsumedQty) * 100).toFixed(1));
    } else {
      row.sharePercent = 0;
    }

    if (row.sharePercent > 0) {
      if (cumulativeShare < 80) row.abcClass = 'A';
      else if (cumulativeShare < 95) row.abcClass = 'B';
      else row.abcClass = 'C';
      cumulativeShare += row.sharePercent;
    }
  }

  purchaseHistory.sort((a, b) => b.date.localeCompare(a.date));

  return {
    startDate,
    endDate,
    previousStartDate,
    previousEndDate,
    periodDays,
    totalConsumedQty,
    totalConsumedCost,
    totalPurchasedQty,
    totalPurchasedCost,
    totalLossQty,
    rows: sorted,
    purchaseHistory,
  };
}
