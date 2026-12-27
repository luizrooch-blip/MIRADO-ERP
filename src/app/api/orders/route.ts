import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  computeTenantInventoryAvailability,
  matchesTenant,
  nextOrderNumber,
  saveDb,
  writeAuditLog,
} from '../../../lib/server/erp-backend';
import {
  computeInventoryAvailabilityAsync,
  generateEntityId,
  getSupabaseDb,
  mapOrderRow,
  mapReceivableRow,
  nextOrderNumberAsync,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../lib/server/erp-supabase';
import { getPlanById } from '../../../domain/billing/plans';
import { getCurrentMonthLocalIso, getTodayLocalIso } from '../../../utils/date';
import { roundCurrency } from '../../../utils/finance';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'orders', 'view', ['ADMIN', 'VENDEDOR', 'PRODUÇÃO', 'ESTOQUISTA']);
  if (permError) return permError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false });
    if (error) return supabaseErrorResponse('orders:GET', error);
    return Response.json((data || []).map(mapOrderRow));
  }

  return Response.json(db.orders.filter((o) => matchesTenant(o, tenantId)));
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'orders', 'create', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const { clientId, clientName, items = [], totalValue, date, dueDate, paymentMethod, priority } = body;
  if (!Array.isArray(items) || items.length === 0) {
    return Response.json(
      { error: 'Validation', message: 'Informe ao menos um item para criar o pedido.' },
      { status: 400 }
    );
  }

  const orgSub = db.subscriptions.find((s) => s.organizationId === tenantId);
  const plan = getPlanById(orgSub?.planId || 'basic');
  const maxOrders = plan.limits.maxOrdersPerMonth;
  const currentMonth = getCurrentMonthLocalIso();
  const todayIso = getTodayLocalIso();
  const computedTotal = items.reduce((acc: number, item: any) => {
    const lineTotal = Number(item.total);
    if (Number.isFinite(lineTotal) && lineTotal >= 0) return acc + lineTotal;
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.price ?? item.unitPrice) || 0);
    return acc + qty * price;
  }, 0);
  const finalTotal =
    Number.isFinite(Number(totalValue)) && Number(totalValue) >= 0
      ? roundCurrency(Number(totalValue))
      : roundCurrency(computedTotal);

  const supabase = getSupabaseDb();
  if (supabase) {
    if (maxOrders !== -1 && maxOrders < 9999) {
      const { data: orderRows, error: cntErr } = await supabase
        .from('orders')
        .select('id, date, created_at, is_cancelled')
        .eq('tenant_id', tenantId)
        .eq('is_deleted', false);
      if (cntErr) return supabaseErrorResponse('orders:POST:count', cntErr);
      const countThisMonth = (orderRows || []).filter(
        (o: any) => !o.is_cancelled && String(o.date || o.created_at || '').startsWith(currentMonth)
      ).length;
      if (countThisMonth >= maxOrders) {
        return Response.json(
          {
            error: 'Limite Mensal Atingido',
            message: `Limite mensal de pedidos atingido (${countThisMonth}/${maxOrders}).`,
          },
          { status: 429 }
        );
      }
    }

    const { availableMap, inventoryRows, productMap } = await computeInventoryAvailabilityAsync(
      supabase,
      tenantId
    );
    const requiredByMaterial = new Map<string, number>();
    items.forEach((item: any) => {
      const qty = Math.max(0, Number(item.quantity) || 0);
      if (qty <= 0) return;
      const composition = Array.isArray(item.customComposition)
        ? item.customComposition
        : Array.isArray(productMap.get(item.productId)?.composition)
          ? productMap.get(item.productId).composition
          : [];
      composition.forEach((comp: any) => {
        if (!comp.materialId) return;
        const reqQty = (Number(comp.quantity) || 0) * qty;
        if (reqQty <= 0) return;
        requiredByMaterial.set(comp.materialId, (requiredByMaterial.get(comp.materialId) || 0) + reqQty);
      });
    });

    const invMap = new Map<string, any>();
    inventoryRows.forEach((row: any) => invMap.set(row.id, row));

    const missingMaterials: any[] = [];
    requiredByMaterial.forEach((reqQty, materialId) => {
      const mat = invMap.get(materialId);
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
        {
          error: 'MaterialShortage',
          message: 'Insumos disponíveis insuficientes (considerando reservas) para produzir este pedido.',
          missingMaterials,
        },
        { status: 409 }
      );
    }

    const orderDate = date || todayIso;
    const orderDueDate = dueDate || todayIso;
    const orderNumber = await nextOrderNumberAsync(supabase, tenantId, orderDate.slice(0, 4));
    const orderId = generateEntityId();
    const nowIso = new Date().toISOString();

    for (const [materialId, reqQty] of requiredByMaterial.entries()) {
      const mat = invMap.get(materialId);
      if (!mat) continue;
      const deducted = Number(reqQty.toFixed(2));
      const prev = Number(mat.quantity) || 0;
      const nextQty = Math.max(0, Number((prev - deducted).toFixed(2)));
      const nextMovements = [
        {
          id: 'mov_' + generateEntityId().slice(0, 8),
          date: nowIso,
          type: 'saida',
          amount: deducted,
          balanceBefore: prev,
          balanceAfter: nextQty,
          unitValue: Number(mat.unit_value) || 0,
          cost: roundCurrency(deducted * (Number(mat.unit_value) || 0)),
          reason: `Baixa automática: Pedido de Venda #${orderNumber}`,
          sourceType: 'pedido',
          sourceId: orderId,
          user: user.email,
        },
        ...(Array.isArray(mat.movements) ? mat.movements : []),
      ];
      await supabase
        .from('inventory_items')
        .update({ quantity: nextQty, movements: nextMovements })
        .eq('id', materialId)
        .eq('tenant_id', tenantId);
    }

    const { data: orderRow, error: ordErr } = await supabase
      .from('orders')
      .insert({
        id: orderId,
        tenant_id: tenantId,
        order_number: orderNumber,
        client_id: clientId || null,
        client_name: clientName || 'Cliente',
        items,
        total_value: finalTotal,
        date: orderDate,
        due_date: orderDueDate,
        status: 'received',
        priority: priority || 'Média',
        production_progress: 0,
        timeline: [
          {
            id: 'timeline_' + generateEntityId().slice(0, 8),
            date: nowIso,
            description: 'Pedido registrado e gerado no sistema.',
            user: user.email,
          },
        ],
      })
      .select('*')
      .single();
    if (ordErr) return supabaseErrorResponse('orders:POST', ordErr);

    await supabase.from('production_tasks').insert(
      items.map((item: any) => ({
        id: generateEntityId(),
        tenant_id: tenantId,
        order_id: orderId,
        order_number: orderNumber,
        product_id: item.productId || null,
        product_name: item.productName || 'Produto',
        status: 'todo',
        responsible: 'Equipe de Produção',
        time_spent_minutes: 0,
        total_estimated_minutes: 60 * Math.max(1, Number(item.quantity) || 1),
      }))
    );

    const { data: recRow, error: recErr } = await supabase
      .from('receivables')
      .insert({
        id: generateEntityId(),
        tenant_id: tenantId,
        description: `Pedido de Venda #${orderNumber} - ${clientName || 'Cliente'}`,
        client_name: clientName || 'Cliente',
        client_id: clientId || null,
        order_id: orderId,
        order_number: orderNumber,
        category: 'Venda de Produtos',
        issue_date: orderDate,
        due_date: orderDueDate,
        amount: finalTotal,
        received_amount: 0,
        installment_number: 1,
        total_installments: 1,
        status: 'pending',
        payment_method: paymentMethod || 'pix',
        notes: `Título gerado automaticamente pelo Pedido #${orderNumber}`,
      })
      .select('*')
      .single();
    if (recErr) return supabaseErrorResponse('orders:POST:receivable', recErr);

    await recordAuditLogAsync(
      db,
      user.email,
      'Pedido de venda criado',
      `Gerado pedido #${orderNumber} para ${clientName || 'Cliente'} na unidade ${tenantId}`,
      tenantId
    );
    return Response.json(
      { success: true, order: mapOrderRow(orderRow), receivable: mapReceivableRow(recRow) },
      { status: 201 }
    );
  }

  if (maxOrders !== -1 && maxOrders < 9999) {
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

  const orderNumber = nextOrderNumber(db, tenantId, (date || todayIso).slice(0, 4));
  const orderId = 'o' + Date.now();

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
