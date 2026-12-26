import {
  authenticateRequest,
  checkRole,
  computeTenantInventoryAvailability,
  matchesTenant,
  nextOrderNumber,
  saveDb,
  writeAuditLog,
} from '../../../../../lib/server/erp-backend';
import { addDaysLocal, getTodayLocalIso } from '../../../../../utils/date';
import { roundCurrency } from '../../../../../utils/finance';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const idx = db.quotes.findIndex((q) => q.id === params.id && matchesTenant(q, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Orçamento não encontrado nesta organização.' }, { status: 404 });

  const quote = db.quotes[idx];
  if (quote.status === 'converted') {
    return Response.json({ error: 'Bad Request', message: 'Este orçamento já foi convertido em pedido anteriormente.' }, { status: 400 });
  }

  const requiredByMaterial = new Map<string, number>();
  (quote.items || []).forEach((item: any) => {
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

  // Check availability excluding this quote's own reservation
  const availableMap = computeTenantInventoryAvailability(db, tenantId, quote.id);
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
      { error: 'Estoque Insuficiente', message: 'Insumos disponíveis insuficientes (considerando outras reservas) para realizar a conversão do orçamento.', missingMaterials },
      { status: 409 }
    );
  }

  const todayIso = getTodayLocalIso();
  const orderNumber = nextOrderNumber(db, tenantId, todayIso.slice(0, 4));
  const quoteRefCode = `Q-${quote.id.substring(6, 11).toUpperCase()}`;
  const orderId = 'order_' + Date.now();

  requiredByMaterial.forEach((reqQty, materialId) => {
    const mat = db.inventory.find((i) => i.id === materialId && matchesTenant(i, tenantId));
    if (!mat) return;
    const deducted = Number(reqQty.toFixed(2));
    const prev = Number(mat.quantity) || 0;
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
      reason: `Baixa automática: Conversão do Orçamento ${quoteRefCode} no Pedido #${orderNumber}`,
      sourceType: 'pedido',
      sourceId: orderId,
      user: user.email,
    });
  });

  quote.status = 'converted';
  quote.convertedOrderId = orderId;
  quote.convertedOrderNumber = orderNumber;

  const newOrder = {
    id: orderId,
    tenantId,
    orderNumber,
    originQuoteId: quote.id,
    originQuoteCode: quoteRefCode,
    clientId: quote.clientId,
    clientName: quote.clientName,
    items: (quote.items || []).map((i: any) => ({
      productId: i.productId,
      productName: i.productName,
      quantity: i.quantity,
      price: i.unitPrice || i.price || 0,
      total: i.total || (i.unitPrice || i.price || 0) * i.quantity,
      ...(Array.isArray(i.customComposition) ? { customComposition: i.customComposition } : {}),
      ...(i.notes ? { notes: i.notes } : {}),
      ...(i.studioCreationId ? { studioCreationId: i.studioCreationId } : {}),
      ...(i.previewImageUrl ? { previewImageUrl: i.previewImageUrl } : {}),
    })),
    totalValue: quote.total,
    date: todayIso,
    dueDate: addDaysLocal(todayIso, 10),
    status: 'received',
    productionProgress: 0,
    timeline: [
      {
        id: 'timeline_' + Date.now(),
        date: new Date().toISOString(),
        description: `Pedido gerado a partir da conversão do orçamento ${quoteRefCode}`,
        user: user.email,
      },
    ],
    createdAt: new Date().toISOString(),
  };

  db.orders.unshift(newOrder);
  (quote.items || []).forEach((item: any, taskIdx: number) => {
    db.productionTasks.push({
      id: `task_${Date.now()}_${taskIdx}`,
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
      totalEstimatedMinutes: 45 * Math.max(1, Number(item.quantity) || 1),
      createdAt: new Date().toISOString(),
    });
  });

  const newReceivable = {
    id: 'rec_' + Date.now(),
    tenantId,
    description: `Pedido de Venda #${orderNumber} (${quoteRefCode}) - ${quote.clientName}`,
    clientName: quote.clientName,
    clientId: quote.clientId,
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
    paymentMethod: 'pix',
    notes: `Título gerado pela conversão do orçamento ${quoteRefCode}`,
    createdAt: new Date().toISOString(),
  };
  db.receivables.push(newReceivable);

  await saveDb(db);
  await writeAuditLog(db, user.email, 'Orçamento convertido em pedido', `Orçamento ${quoteRefCode} convertido no Pedido #${orderNumber}`, tenantId);
  return Response.json({ success: true, order: newOrder, receivable: newReceivable }, { status: 201 });
}
