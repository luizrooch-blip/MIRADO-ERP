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
  mapProductionTaskRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'production', 'edit', ['PRODUÇÃO', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const updateData = { ...(await request.json().catch(() => ({}))) };
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: current, error: findErr } = await supabase
      .from('production_tasks')
      .select('*')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('production:PUT:find', findErr);
    if (!current) {
      return Response.json({ error: 'Não encontrado', message: 'Tarefa de produção não encontrada nesta organização.' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const patch: Record<string, any> = {};
    if (updateData.status !== undefined) patch.status = updateData.status;
    if (updateData.responsible !== undefined) patch.responsible = updateData.responsible;
    if (updateData.timeSpentMinutes !== undefined) patch.time_spent_minutes = Math.max(0, Number(updateData.timeSpentMinutes) || 0);
    if (updateData.totalEstimatedMinutes !== undefined) patch.total_estimated_minutes = Math.max(0, Number(updateData.totalEstimatedMinutes) || 0);
    if (updateData.startDate !== undefined) patch.start_date = updateData.startDate;
    if (updateData.endDate !== undefined) patch.end_date = updateData.endDate;

    const nextStatus = patch.status ?? current.status;
    if ((nextStatus === 'producing' || nextStatus === 'in_progress') && current.status === 'todo' && !patch.start_date && !current.start_date) {
      patch.start_date = nowIso;
    }
    if (nextStatus === 'done' && current.status !== 'done') {
      patch.end_date = nowIso;
    }

    const { data: updated, error: updErr } = await supabase
      .from('production_tasks')
      .update(patch)
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (updErr) return supabaseErrorResponse('production:PUT', updErr);

    if (nextStatus === 'done' && current.status !== 'done' && updated.order_id) {
      const { data: siblingTasks } = await supabase
        .from('production_tasks')
        .select('id, status')
        .eq('tenant_id', tenantId)
        .eq('order_id', updated.order_id)
        .eq('is_cancelled', false)
        .eq('is_deleted', false);
      const list = siblingTasks || [];
      if (list.length > 0) {
        const doneCount = list.filter((t: any) => t.status === 'done').length;
        const progress = Math.round((doneCount / list.length) * 100);
        const orderPatch: Record<string, any> = { production_progress: progress };
        if (doneCount === list.length) {
          const { data: ord } = await supabase
            .from('orders')
            .select('timeline')
            .eq('id', updated.order_id)
            .eq('tenant_id', tenantId)
            .maybeSingle();
          orderPatch.status = 'completed';
          orderPatch.timeline = [
            ...(Array.isArray(ord?.timeline) ? ord.timeline : []),
            {
              id: 'tl_prod_comp_' + generateEntityId().slice(0, 8),
              date: nowIso,
              description: 'Todas as etapas de produção finalizadas com sucesso!',
              user: user.email,
            },
          ];
        }
        await supabase
          .from('orders')
          .update(orderPatch)
          .eq('id', updated.order_id)
          .eq('tenant_id', tenantId);
      }
    }

    await recordAuditLogAsync(
      db,
      user.email,
      'Tarefa de produção atualizada',
      `Tarefa do produto ${updated.product_name} para status ${updated.status}`,
      tenantId
    );
    return Response.json(mapProductionTaskRow(updated));
  }

  const idx = db.productionTasks.findIndex((t) => t.id === params.id && matchesTenant(t, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Tarefa de produção não encontrada nesta organização.' }, { status: 404 });

  const oldStatus = db.productionTasks[idx].status;
  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;

  db.productionTasks[idx] = { ...db.productionTasks[idx], ...updateData };
  const task = db.productionTasks[idx];

  if ((task.status === 'producing' || task.status === 'in_progress') && oldStatus === 'todo') {
    task.startDate = task.startDate || new Date().toISOString();
  }
  if (task.status === 'done' && oldStatus !== 'done') {
    task.endDate = new Date().toISOString();
    const allOrderTasks = db.productionTasks.filter((t) => t.orderId === task.orderId && matchesTenant(t, tenantId) && !t.isCancelled);
    const allCompleted = allOrderTasks.length > 0 && allOrderTasks.every((t) => t.status === 'done');
    const orderIdx = db.orders.findIndex((o) => o.id === task.orderId && matchesTenant(o, tenantId));
    if (orderIdx !== -1 && allOrderTasks.length > 0) {
      db.orders[orderIdx].productionProgress = Math.round(
        (allOrderTasks.filter((t) => t.status === 'done').length / allOrderTasks.length) * 100
      );
      if (allCompleted) {
        db.orders[orderIdx].status = 'completed';
        db.orders[orderIdx].timeline = db.orders[orderIdx].timeline || [];
        db.orders[orderIdx].timeline.push({
          id: 'tl_prod_comp_' + Date.now(),
          date: new Date().toISOString(),
          description: 'Todas as etapas de produção finalizadas com sucesso!',
          user: user.email,
        });
      }
    }
  }

  saveDb(db);
  writeAuditLog(db, user.email, 'Tarefa de produção atualizada', `Tarefa do produto ${task.productName} para status ${task.status}`, tenantId);
  return Response.json(task);
}
