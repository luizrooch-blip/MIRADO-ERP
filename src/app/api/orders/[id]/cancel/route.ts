import { authenticateRequest, matchesTenant, saveDb, writeAuditLog } from '../../../../../lib/server/erp-backend';
import { roundCurrency } from '../../../../../utils/finance';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;

  const idx = db.orders.findIndex((o) => o.id === params.id && matchesTenant(o, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Pedido não encontrado.' }, { status: 404 });

  const order = db.orders[idx];
  if (order.isCancelled || order.status === 'cancelled') {
    return Response.json({ error: 'Bad Request', message: 'Este pedido já está cancelado.' }, { status: 400 });
  }

  (order.items || []).forEach((item: any) => {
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
      const mat = db.inventory.find((i) => i.id === comp.materialId && matchesTenant(i, tenantId));
      if (!mat) return;
      const restored = Number(((Number(comp.quantity) || 0) * qty).toFixed(2));
      if (restored <= 0) return;
      const prev = Number(mat.quantity) || 0;
      mat.quantity = Number((prev + restored).toFixed(2));
      mat.movements = mat.movements || [];
      mat.movements.unshift({
        id: 'mov_' + Date.now() + Math.random().toString(36).substring(2, 6),
        date: new Date().toISOString(),
        type: 'entrada',
        amount: restored,
        balanceBefore: prev,
        balanceAfter: mat.quantity,
        unitValue: Number(mat.unitValue) || 0,
        cost: roundCurrency(restored * (Number(mat.unitValue) || 0)),
        reason: `Estorno automático: Cancelamento do Pedido #${order.orderNumber}`,
        sourceType: 'estorno',
        sourceId: order.id,
        user: user.email,
      });
    });
  });

  db.receivables.forEach((r) => {
    if (!matchesTenant(r, tenantId)) return;
    if (r.orderId === order.id || (r.orderNumber && r.orderNumber === order.orderNumber)) {
      if (r.status !== 'received') {
        r.status = 'cancelled';
      } else {
        r.notes = `${r.notes ? r.notes + ' | ' : ''}Pedido #${order.orderNumber} cancelado após recebimento (requer estorno financeiro manual).`;
      }
    }
  });

  db.productionTasks.forEach((t) => {
    if (!matchesTenant(t, tenantId)) return;
    if (t.orderId === order.id) {
      t.status = 'todo';
      t.isCancelled = true;
    }
  });

  order.status = 'cancelled';
  order.isCancelled = true;
  order.cancelledAt = new Date().toISOString();
  order.timeline = order.timeline || [];
  order.timeline.push({
    id: 'timeline_' + Date.now(),
    date: new Date().toISOString(),
    description: 'Pedido cancelado. Insumos estornados ao estoque com rastreabilidade e contas a receber pendentes canceladas.',
    user: user.email,
  });

  await saveDb(db);
  await writeAuditLog(db, user.email, 'Pedido cancelado', `Cancelado pedido #${order.orderNumber}. Insumos e financeiro estornados.`, tenantId);
  return Response.json({ success: true, order });
}
