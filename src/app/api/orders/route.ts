import {
  authenticateRequest,
  checkPermission,
  computeTenantInventoryAvailability,
  matchesTenant,
  nextOrderNumber,
  saveDb,
  writeAuditLog,
} from '../../../lib/server/erp-backend';
import { getPlanById } from '../../../domain/billing/plans';
import { BillingService } from '../../../domain/billing/BillingService';
import { getCurrentMonthLocalIso, getTodayLocalIso } from '../../../utils/date';
import { roundCurrency } from '../../../utils/finance';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'orders', 'view', ['ADMIN', 'VENDEDOR', 'PRODUÇÃO', 'ESTOQUISTA']);
  if (permError) return permError;
  return Response.json(db.orders.filter((o) => matchesTenant(o, tenantId)));
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'orders', 'create', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const orgSub = db.subscriptions.find((s) => s.organizationId === tenantId);
  const plan = getPlanById(orgSub?.planId || 'free_trial');

  if (BillingService.isSubscriptionExpired(orgSub)) {
    return Response.json(
      {
        error: 'Assinatura Expirada',
        message: 'Assinatura expirada. Seus dados continuam preservados. Algumas operações estão temporariamente limitadas. Renove sua assinatura para continuar operando.',
      },
      { status: 403 }
    );
  }

  const maxOrders = plan.limits.maxOrdersPerMonth;
  if (maxOrders !== -1 && maxOrders < 9999) {
    const currentMonth = getCurrentMonthLocalIso();
    const countThisMonth = db.orders.filter(
      (o) => matchesTenant(o, tenantId) && !o.isCancelled && (o.date || o.createdAt || '').startsWith(currentMonth)
    ).length;
    if (countThisMonth >= maxOrders) {
      return Response.json(
        {
          error: 'Limite Mensal Atingido',
          message: `Limite mensal de pedidos atingido (${countThisMonth}/${maxOrders}). Para continuar operando sem interrupções, consulte os planos disponíveis.`,
        },
        { status: 429 }
      );
    }
  }

  const body = await request.json().catch(() => ({}));
  const { clientId, clientName, items = [], totalValue, date, dueDate, paymentMethod } = body;
  if (!Array.isArray(items) || items.length === 0) {
    return Response.json(
      { error: 'Validation', message: 'Informe ao menos um item para criar o pedido.' },
      { status: 400 }
    );
  }

  // Aggregate required materials across all items (supports both product BOM and Studio customComposition)
  const requiredByMaterial = new Map<string, number>();
  items.forEach((item: any) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    if (qty <= 0) return;
    const prod = db.products.find((p) => p.id === item.productId && matchesTenant(p, tenantId));
    const composition = Array.isArray(item.customComposition)
      ? item.customComposition
      : Array.isArray(prod?.composition)
        ? prod.composition
        : [];
    composition.forEach((comp: any) => {
      if (!comp.materialId) return;
      const reqQty = (Number(comp.quantity) || 0) * qty;
      if (reqQty <= 0) return;
      requiredByMaterial.set(comp.materialId, (requiredByMaterial.get(comp.materialId) || 0) + reqQty);
    });
  });

  const availableMap = computeTenantInventoryAvailability(db, tenantId);
  const missingMaterials: any[] = [];
  requiredByMaterial.forEach((reqQty, materialId) => {
    const mat = db.inventory.find((i) => i.id === materialId && matchesTenant(i, tenantId));
    if (mat) {
      const avail = availableMap.get(materialId) ?? (Number(mat.quantity) || 0);
      if (avail < reqQty) {
        missingMaterials.push({
          name: mat.name,
          required: Number(reqQty.toFixed(2)),
          available: Number(avail.toFixed(2)),
          unit: mat.unit,
        });
      }
    }
  });

  if (missingMaterials.length > 0) {
    return Response.json(
      { error: 'MaterialShortage', message: 'Insumos disponíveis insuficientes (considerando reservas) para produzir este pedido.', missingMaterials },
      { status: 409 }
    );
  }

  const todayIso = getTodayLocalIso();
  const orderNumber = nextOrderNumber(db, tenantId, (date || todayIso).slice(0, 4));
  const orderId = 'o' + Date.now();
  const computedTotal = items.reduce((acc: number, item: any) => {
    const lineTotal = Number(item.total);
    if (Number.isFinite(lineTotal) && lineTotal >= 0) return acc + lineTotal;
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.price ?? item.unitPrice) || 0);
    return acc + qty * price;
  }, 0);
  const finalTotal = Number.isFinite(Number(totalValue)) && Number(totalValue) >= 0
    ? roundCurrency(Number(totalValue))
    : roundCurrency(computedTotal);

  requiredByMaterial.forEach((reqQty, materialId) => {
    const mat = db.inventory.find((i) => i.id === materialId && matchesTenant(i, tenantId));
    if (!mat) return;
    const prev = Number(mat.quantity) || 0;
    const deducted = Number(reqQty.toFixed(2));
    mat.quantity = Math.max(0, Number((prev - deducted).toFixed(2)));
    mat.movements = mat.movements || [];
    mat.movements.unshift({
      id: 'mov_' + Date.now() + Math.random().toString(36).substring(2, 6),
      date: new Date().toISOString(),
      type: 'saida',
      amount: deducted,
      balanceBefore: prev,
      balanceAfter: mat.quantity,
      unitValue: Number(mat.unitValue) || 0,
      cost: roundCurrency(deducted * (Number(mat.unitValue) || 0)),
      reason: `Baixa automática: Pedido de Venda #${orderNumber}`,
      sourceType: 'pedido',
      sourceId: orderId,
      user: user.email,
    });
  });

  const newOrder = {
    id: orderId,
    tenantId,
    orderNumber,
    clientId,
    clientName: clientName || 'Cliente',
    items,
    totalValue: finalTotal,
    date: date || todayIso,
    dueDate: dueDate || todayIso,
    status: 'received',
    productionProgress: 0,
    timeline: [
      { id: 'timeline_' + Date.now(), date: new Date().toISOString(), description: 'Pedido registrado e gerado no sistema.', user: user.email },
    ],
    createdAt: new Date().toISOString(),
  };

  items.forEach((item: any, idx: number) => {
    const qty = Math.max(1, Number(item.quantity) || 1);
    db.productionTasks.push({
      id: `t${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 5)}`,
      tenantId,
      orderId: newOrder.id,
      orderNumber,
      productId: item.productId,
      productName: item.productName,
      status: 'todo',
      responsible: 'Equipe de Produção',
      startDate: null,
      endDate: null,
      timeSpentMinutes: 0,
      totalEstimatedMinutes: 60 * qty,
      createdAt: new Date().toISOString(),
    });
  });

  const newReceivable = {
    id: 'rec_' + Date.now(),
    tenantId,
    description: `Pedido de Venda #${orderNumber} - ${newOrder.clientName}`,
    clientName: newOrder.clientName,
    clientId,
    orderId: newOrder.id,
    orderNumber,
    category: 'Venda de Produtos',
    issueDate: newOrder.date,
    dueDate: newOrder.dueDate,
    amount: newOrder.totalValue,
    receivedAmount: 0,
    installmentNumber: 1,
    totalInstallments: 1,
    status: 'pending',
    paymentMethod: paymentMethod || 'pix',
    notes: `Título gerado automaticamente pelo Pedido #${orderNumber}`,
    createdAt: new Date().toISOString(),
  };

  db.receivables.push(newReceivable);
  db.orders.push(newOrder);
  saveDb(db);
  writeAuditLog(db, user.email, 'Pedido de venda criado', `Gerado pedido #${orderNumber} para ${newOrder.clientName} na unidade ${tenantId}`, tenantId);
  return Response.json({ success: true, order: newOrder, receivable: newReceivable }, { status: 201 });
}
