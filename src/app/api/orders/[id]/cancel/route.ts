import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  mapOrderRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../lib/server/erp-supabase';
import { roundCurrency } from '../../../../../utils/finance';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'orders', 'delete', ['ADMIN', 'VENDEDOR']);
  if (permError) return permError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data: orderRow, error: findErr } = await supabase
      .from('orders')
      .select('*')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('orders:cancel:find', findErr);
    if (!orderRow) return Response.json({ error: 'Não encontrado', message: 'Pedido não encontrado.' }, { status: 404 });
    if (orderRow.is_cancelled || orderRow.status === 'cancelled') {
      return Response.json({ error: 'Bad Request', message: 'Este pedido já está cancelado.' }, { status: 400 });
    }

    const [{ data: invRows }, { data: prodRows }, { data: recByOrderId }, { data: recByOrderNum }] = await Promise.all([
      supabase.from('inventory_items').select('*').eq('tenant_id', tenantId),
      supabase.from('products').select('id, composition').eq('tenant_id', tenantId),
      supabase
        .from('receivables')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('is_deleted', false)
        .eq('order_id', orderRow.id),
      supabase
        .from('receivables')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('is_deleted', false)
        .eq('order_number', orderRow.order_number),
    ]);
    const recMap = new Map<string, any>();
    [...(recByOrderId || []), ...(recByOrderNum || [])].forEach((r: any) => recMap.set(r.id, r));
    const recRows = Array.from(recMap.values());

    const invMap = new Map<string, any>();
    (invRows || []).forEach((i: any) => invMap.set(i.id, i));
    const prodMap = new Map<string, any>();
    (prodRows || []).forEach((p: any) => prodMap.set(p.id, p));
    const nowIso = new Date().toISOString();

    for (const item of Array.isArray(orderRow.items) ? orderRow.items : []) {
      const qty = Math.max(0, Number(item.quantity) || 0);
      if (qty <= 0) continue;
      const composition = Array.isArray(item.customComposition)
        ? item.customComposition
        : Array.isArray(prodMap.get(item.productId)?.composition)
          ? prodMap.get(item.productId).composition
          : [];
      for (const comp of composition) {
        if (!comp.materialId) continue;
        const mat = invMap.get(comp.materialId);
        if (!mat) continue;
        const restored = Number(((Number(comp.quantity) || 0) * qty).toFixed(2));
        if (restored <= 0) continue;
        const prev = Number(mat.quantity) || 0;
        const nextQty = Number((prev + restored).toFixed(2));
        const nextMovements = [
          {
            id: 'mov_' + generateEntityId().slice(0, 8),
            date: nowIso,
            type: 'entrada',
            amount: restored,
            balanceBefore: prev,
            balanceAfter: nextQty,
            unitValue: Number(mat.unit_value) || 0,
            cost: roundCurrency(restored * (Number(mat.unit_value) || 0)),
            reason: `Estorno automático: Cancelamento do Pedido #${orderRow.order_number}`,
            sourceType: 'estorno',
            sourceId: orderRow.id,
            user: user.email,
          },
          ...(Array.isArray(mat.movements) ? mat.movements : []),
        ];
        mat.quantity = nextQty;
        mat.movements = nextMovements;
        await supabase
          .from('inventory_items')
          .update({ quantity: nextQty, movements: nextMovements })
          .eq('id', mat.id)
          .eq('tenant_id', tenantId);
      }
    }

    for (const r of recRows || []) {
      if (r.status !== 'received') {
        await supabase
          .from('receivables')
          .update({ status: 'cancelled' })
          .eq('id', r.id)
          .eq('tenant_id', tenantId);
      } else {
        const note = `${r.notes ? r.notes + ' | ' : ''}Pedido #${orderRow.order_number} cancelado após recebimento (requer estorno financeiro manual).`;
        await supabase
          .from('receivables')
          .update({ notes: note })
          .eq('id', r.id)
          .eq('tenant_id', tenantId);
      }
    }

    await supabase
      .from('production_tasks')
      .update({ status: 'todo', is_cancelled: true })
      .eq('tenant_id', tenantId)
      .eq('order_id', orderRow.id);

    const timeline = [
      ...(Array.isArray(orderRow.timeline) ? orderRow.timeline : []),
      {
        id: 'timeline_' + generateEntityId().slice(0, 8),
        date: nowIso,
        description: 'Pedido cancelado. Insumos estornados ao estoque com rastreabilidade e contas a receber pendentes canceladas.',
        user: user.email,
      },
    ];
    const { data: updated, error: updErr } = await supabase
      .from('orders')
      .update({
        status: 'cancelled',
        is_cancelled: true,
        cancelled_at: nowIso,
        timeline,
      })
      .eq('id', orderRow.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (updErr) return supabaseErrorResponse('orders:cancel:update', updErr);

    await recordAuditLogAsync(
      db,
      user.email,
      'Pedido cancelado',
      `Cancelado pedido #${orderRow.order_number}. Insumos e financeiro estornados.`,
      tenantId
    );
    return Response.json({ success: true, order: mapOrderRow(updated) });
  }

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

  saveDb(db);
  writeAuditLog(db, user.email, 'Pedido cancelado', `Cancelado pedido #${order.orderNumber}. Insumos e financeiro estornados.`, tenantId);
  return Response.json({ success: true, order });
}
