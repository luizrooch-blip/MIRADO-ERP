import { authenticateRequest, matchesTenant, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';

const ORDER_TO_TASK_STATUS: Record<string, string> = {
  received: 'todo',
  production: 'in_progress',
  in_production: 'in_progress',
  quality_check: 'in_progress',
  ready: 'done',
  shipped: 'done',
  delivered: 'done',
};

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;

  const idx = db.orders.findIndex((o) => o.id === params.id && matchesTenant(o, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Pedido não encontrado nesta organização.' }, { status: 404 });

  const order = db.orders[idx];
  const body = await request.json().catch(() => ({}));
  const { status, timelineDescription, ...rest } = body;

  if (order.isCancelled || order.status === 'cancelled') {
    if (status && status !== 'cancelled') {
      return Response.json(
        { error: 'Conflito', message: 'Não é possível reativar um pedido cancelado. Crie um novo pedido.' },
        { status: 409 }
      );
    }
  }

  if (status && status === 'cancelled' && !order.isCancelled) {
    return Response.json(
      { error: 'Bad Request', message: 'Use o endpoint de cancelamento para estornar estoque e financeiro corretamente.' },
      { status: 400 }
    );
  }

  if (status) {
    order.status = status;
    const mappedTaskStatus = ORDER_TO_TASK_STATUS[String(status)];
    if (mappedTaskStatus) {
      db.productionTasks.forEach((t) => {
        if (matchesTenant(t, tenantId) && t.orderId === order.id && !t.isCancelled) {
          t.status = mappedTaskStatus;
          if (mappedTaskStatus === 'done' && !t.endDate) t.endDate = new Date().toISOString();
          if (mappedTaskStatus === 'in_progress' && !t.startDate) t.startDate = new Date().toISOString();
        }
      });
    }
    if (mappedTaskStatus === 'done') order.productionProgress = 100;
  }

  if (timelineDescription) {
    order.timeline = order.timeline || [];
    order.timeline.push({
      id: 'timeline_' + Date.now(),
      date: new Date().toISOString(),
      description: String(timelineDescription),
      user: user.email,
    });
  }

  delete rest.tenantId;
  delete rest.organizationId;
  delete rest.id;
  delete rest.isCancelled;
  db.orders[idx] = { ...order, ...rest, updatedAt: new Date().toISOString() };
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Pedido atualizado', `Ajustado status do pedido #${db.orders[idx].orderNumber} para ${db.orders[idx].status}`, tenantId);
  return Response.json(db.orders[idx]);
}
