import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  computeTenantInventoryAvailability,
  matchesTenant,
  nextOrderNumber,
  saveDb,
  writeAuditLog,
} from '../../../../../lib/server/erp-backend';
import {
  computeInventoryAvailabilityAsync,
  generateEntityId,
  getSupabaseDb,
  mapOrderRow,
  mapReceivableRow,
  nextOrderNumberAsync,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../lib/server/erp-supabase';
import { addDaysLocal, getTodayLocalIso } from '../../../../../utils/date';
import { roundCurrency } from '../../../../../utils/finance';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'orders', 'create', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data: quoteRow, error: qErr } = await supabase
      .from('quotes')
      .select('*')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .maybeSingle();
    if (qErr) return supabaseErrorResponse('quotes:convert:find', qErr);
    if (!quoteRow) {
      return Response.json({ error: 'Não encontrado', message: 'Orçamento não encontrado nesta organização.' }, { status: 404 });
    }
    if (quoteRow.status === 'converted') {
      return Response.json({ error: 'Bad Request', message: 'Este orçamento já foi convertido em pedido anteriormente.' }, { status: 400 });
    }

    const { availableMap, inventoryRows, productMap } = await computeInventoryAvailabilityAsync(
      supabase,
      tenantId,
      quoteRow.id
    );
    const items = Array.isArray(quoteRow.items) ? quoteRow.items : [];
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
          error: 'Estoque Insuficiente',
          message: 'Insumos disponíveis insuficientes (considerando outras reservas) para realizar a conversão do orçamento.',
          missingMaterials,
        },
        { status: 409 }
      );
    }

    const todayIso = getTodayLocalIso();
    const orderNumber = await nextOrderNumberAsync(supabase, tenantId, todayIso.slice(0, 4));
    const quoteRefCode = quoteRow.quote_number || `Q-${String(quoteRow.id).slice(0, 8).toUpperCase()}`;
    const orderId = generateEntityId();
    const nowIso = new Date().toISOString();

    // Deduct materials with movement history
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
          reason: `Baixa automática: Conversão do Orçamento ${quoteRefCode} no Pedido #${orderNumber}`,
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

    const orderItems = items.map((i: any) => ({
      productId: i.productId,
      productName: i.productName,
      quantity: i.quantity,
      price: i.unitPrice || i.price || 0,
      total: i.total || (i.unitPrice || i.price || 0) * i.quantity,
      ...(Array.isArray(i.customComposition) ? { customComposition: i.customComposition } : {}),
      ...(i.notes ? { notes: i.notes } : {}),
      ...(i.studioCreationId ? { studioCreationId: i.studioCreationId } : {}),
      ...(i.previewImageUrl ? { previewImageUrl: i.previewImageUrl } : {}),
    }));
    const dueDate = addDaysLocal(todayIso, 10);
    const totalValue = roundCurrency(Number(quoteRow.total) || 0);

    const { data: orderRow, error: ordErr } = await supabase
      .from('orders')
      .insert({
        id: orderId,
        tenant_id: tenantId,
        order_number: orderNumber,
        origin_quote_id: quoteRow.id,
        origin_quote_code: quoteRefCode,
        client_id: quoteRow.client_id || null,
        client_name: quoteRow.client_name,
        items: orderItems,
        total_value: totalValue,
        date: todayIso,
        due_date: dueDate,
        status: 'received',
        priority: 'Média',
        production_progress: 0,
        timeline: [
          {
            id: 'timeline_' + generateEntityId().slice(0, 8),
            date: nowIso,
            description: `Pedido gerado a partir da conversão do orçamento ${quoteRefCode}`,
            user: user.email,
          },
        ],
      })
      .select('*')
      .single();
    if (ordErr) return supabaseErrorResponse('quotes:convert:order', ordErr);

    await supabase
      .from('quotes')
      .update({
        status: 'converted',
        converted_order_id: orderId,
        converted_order_number: orderNumber,
      })
      .eq('id', quoteRow.id)
      .eq('tenant_id', tenantId);

    // Synchronize linked Studio Request status and history when converting quote to order
    if (quoteRow.studio_request_id) {
      const { data: srRow } = await supabase
        .from('studio_requests')
        .select('status, history')
        .eq('id', quoteRow.studio_request_id)
        .eq('tenant_id', tenantId)
        .maybeSingle();
      if (srRow) {
        await supabase
          .from('studio_requests')
          .update({
            status: 'convertida_pedido',
            order_id: orderId,
            order_number: orderNumber,
            history: [
              {
                id: 'h_' + generateEntityId().slice(0, 8),
                date: nowIso,
                fromStatus: srRow.status,
                toStatus: 'convertida_pedido',
                user: user.email || user.name,
                note: `Orçamento ${quoteRefCode} aprovado e convertido no Pedido #${orderNumber}.`,
              },
              ...(Array.isArray(srRow.history) ? srRow.history : []),
            ],
          })
          .eq('id', quoteRow.studio_request_id)
          .eq('tenant_id', tenantId);
      }
    }

    if (items.length > 0) {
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
          total_estimated_minutes: 45 * Math.max(1, Number(item.quantity) || 1),
        }))
      );
    }

    const { data: recRow, error: recErr } = await supabase
      .from('receivables')
      .insert({
        id: generateEntityId(),
        tenant_id: tenantId,
        description: `Pedido de Venda #${orderNumber} (${quoteRefCode}) - ${quoteRow.client_name}`,
        client_name: quoteRow.client_name,
        client_id: quoteRow.client_id || null,
        order_id: orderId,
        order_number: orderNumber,
        category: 'Venda de Produtos',
        issue_date: todayIso,
        due_date: dueDate,
        amount: totalValue,
        received_amount: 0,
        installment_number: 1,
        total_installments: 1,
        status: 'pending',
        payment_method: 'pix',
        notes: `Título gerado pela conversão do orçamento ${quoteRefCode}`,
      })
      .select('*')
      .single();
    if (recErr) return supabaseErrorResponse('quotes:convert:receivable', recErr);

    await recordAuditLogAsync(
      db,
      user.email,
      'Orçamento convertido em pedido',
      `Orçamento ${quoteRefCode} convertido no Pedido #${orderNumber}`,
      tenantId
    );
    return Response.json(
      { success: true, order: mapOrderRow(orderRow), receivable: mapReceivableRow(recRow) },
      { status: 201 }
    );
  }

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

  if (quote.studioRequestId) {
    const srIdx = db.studioRequests.findIndex(
      (r) => r.id === quote.studioRequestId && r.tenantId === tenantId
    );
    if (srIdx !== -1) {
      const sr = db.studioRequests[srIdx];
      const prevStatus = sr.status;
      sr.status = 'convertida_pedido';
      sr.orderId = orderId;
      sr.orderNumber = orderNumber;
      sr.updatedAt = new Date().toISOString();
      sr.history = sr.history || [];
      sr.history.unshift({
        id: 'h_' + Date.now(),
        date: sr.updatedAt,
        fromStatus: prevStatus,
        toStatus: 'convertida_pedido',
        user: user.email || user.name,
        note: `Orçamento ${quoteRefCode} aprovado e convertido no Pedido #${orderNumber}.`,
      });
      db.studioRequests[srIdx] = sr;
    }
  }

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

  saveDb(db);
  writeAuditLog(db, user.email, 'Orçamento convertido em pedido', `Orçamento ${quoteRefCode} convertido no Pedido #${orderNumber}`, tenantId);
  return Response.json({ success: true, order: newOrder, receivable: newReceivable }, { status: 201 });
}
