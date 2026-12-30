import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  mapOrderRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

const ORDER_TO_TASK_STATUS: Record<string, string> = {
  received: 'todo',
  approved: 'todo',
  production: 'producing',
  in_production: 'producing',
  finishing: 'finishing',
  quality_check: 'finishing',
  packing: 'finishing',
  ready: 'done',
  completed: 'done',
  shipped: 'done',
  delivered: 'done',
};

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'orders', 'edit', ['ADMIN', 'VENDEDOR', 'PRODUÇÃO']);
  if (permError) return permError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const { status, timelineDescription, ...rest } = body;
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: orderRow, error: findErr } = await supabase
      .from('orders')
      .select('*')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('orders:PUT:find', findErr);
    if (!orderRow) return Response.json({ error: 'Não encontrado', message: 'Pedido não encontrado nesta organização.' }, { status: 404 });

    if (orderRow.is_cancelled || orderRow.status === 'cancelled') {
      if (status && status !== 'cancelled') {
        return Response.json(
          { error: 'Conflito', message: 'Não é possível reativar um pedido cancelado. Crie um novo pedido.' },
          { status: 409 }
        );
      }
    }

    if (status && status === 'cancelled' && !orderRow.is_cancelled) {
      return Response.json(
        { error: 'Bad Request', message: 'Use o endpoint de cancelamento para estornar estoque e financeiro corretamente.' },
        { status: 400 }
      );
    }

    const patch: Record<string, any> = {};
    const nowIso = new Date().toISOString();

    if (status) {
      patch.status = status;
      const mappedTaskStatus = ORDER_TO_TASK_STATUS[String(status)];
      if (mappedTaskStatus) {
        const taskPatch: Record<string, any> = { status: mappedTaskStatus };
        if (mappedTaskStatus === 'done') taskPatch.end_date = nowIso;
        if (mappedTaskStatus === 'producing') taskPatch.start_date = nowIso;
        await supabase
          .from('production_tasks')
          .update(taskPatch)
          .eq('tenant_id', tenantId)
          .eq('order_id', orderRow.id)
          .eq('is_cancelled', false);
        if (mappedTaskStatus === 'done' || status === 'completed') patch.production_progress = 100;
      }
      if (status === 'completed' && !orderRow.archived_at) {
        patch.archived_at = nowIso;
      }
    }

    if (timelineDescription) {
      patch.timeline = [
        ...(Array.isArray(orderRow.timeline) ? orderRow.timeline : []),
        {
          id: 'timeline_' + generateEntityId().slice(0, 8),
          date: nowIso,
          description: String(timelineDescription),
          user: user.email,
        },
      ];
    }

    if (rest.priority !== undefined) patch.priority = rest.priority;
    if (rest.responsible !== undefined) patch.responsible = rest.responsible;
    if (rest.dueDate !== undefined) patch.due_date = rest.dueDate;
    if (rest.isArchived !== undefined) patch.is_archived = Boolean(rest.isArchived);
    if (rest.archivedAt !== undefined) patch.archived_at = rest.archivedAt;
    if (rest.productionProgress !== undefined) patch.production_progress = Number(rest.productionProgress) || 0;
    if (Array.isArray(rest.items)) patch.items = rest.items;
    if (rest.totalValue !== undefined) patch.total_value = Number(rest.totalValue) || 0;
    if (rest.clientName !== undefined) patch.client_name = rest.clientName;

    const { data: updated, error: updErr } = await supabase
      .from('orders')
      .update(patch)
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (updErr) return supabaseErrorResponse('orders:PUT', updErr);

    await recordAuditLogAsync(
      db,
      user.email,
      'Pedido atualizado',
      `Ajustado status do pedido #${updated.order_number} para ${updated.status}`,
      tenantId
    );
    return Response.json(mapOrderRow(updated));
  }

  const idx = db.orders.findIndex((o) => o.id === params.id && matchesTenant(o, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Pedido não encontrado nesta organização.' }, { status: 404 });

  const order = db.orders[idx];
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
  saveDb(db);
  writeAuditLog(db, user.email, 'Pedido atualizado', `Ajustado status do pedido #${db.orders[idx].orderNumber} para ${db.orders[idx].status}`, tenantId);
  return Response.json(db.orders[idx]);
}
