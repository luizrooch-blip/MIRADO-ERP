import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  saveDb,
  writeAuditLog,
} from '../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../lib/server/erp-supabase';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'purchases', 'view', ['ADMIN', 'ESTOQUISTA']);
  if (roleError) return roleError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('purchases')
      .select('*, purchase_items(*)')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .order('purchase_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return supabaseErrorResponse('purchases:GET', error);
    return Response.json(
      (data || []).map((row: any) => ({
        id: row.id,
        tenantId: row.tenant_id,
        purchaseNumber: row.purchase_number,
        supplierName: row.supplier_name,
        invoiceNumber: row.invoice_number || undefined,
        purchaseDate: row.purchase_date,
        paymentMode: row.payment_mode,
        paymentMethod: row.payment_method,
        payableId: row.payable_id || undefined,
        subtotal: Number(row.subtotal || 0),
        freightCost: Number(row.freight_cost || 0),
        discountCost: Number(row.discount_cost || 0),
        taxCost: Number(row.tax_cost || 0),
        totalAmount: Number(row.total_amount || 0),
        status: row.status,
        notes: row.notes || undefined,
        createdBy: row.created_by || undefined,
        createdAt: row.created_at,
        items: Array.isArray(row.purchase_items)
          ? row.purchase_items.map((it: any) => ({
              id: it.id,
              inventoryItemId: it.inventory_item_id,
              itemName: it.item_name,
              quantity: Number(it.quantity || 0),
              unit: it.unit || 'unidade',
              unitCost: Number(it.unit_cost || 0),
              totalCost: Number(it.total_cost || 0),
            }))
          : [],
      }))
    );
  }

  const localList = Array.isArray((db as any).purchases)
    ? (db as any).purchases.filter((p: any) => p.tenantId === tenantId && !p.isDeleted)
    : [];
  return Response.json(localList);
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'purchases', 'create', ['ADMIN', 'ESTOQUISTA']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const items = Array.isArray(body.items) ? body.items : [];
  if (!body.supplierName || items.length === 0) {
    return Response.json(
      { error: 'Validation', message: 'Fornecedor e ao menos um item são obrigatórios.' },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const purchaseDate = String(body.purchaseDate || nowIso.slice(0, 10)).slice(0, 10);
  const subtotal = Number(
    items.reduce((s: number, it: any) => s + Math.max(0, Number(it.quantity) || 0) * Math.max(0, Number(it.unitCost) || 0), 0).toFixed(2)
  );
  const freightCost = Math.max(0, Number(body.freightCost) || 0);
  const discountCost = Math.max(0, Number(body.discountCost) || 0);
  const taxCost = Math.max(0, Number(body.taxCost) || 0);
  const totalAmount = Number(Math.max(0, subtotal + freightCost + taxCost - discountCost).toFixed(2));
  const purchaseId = generateEntityId();
  const purchaseNumber = `CMP-${purchaseDate.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`;
  const paymentMode = body.paymentMode === 'payable' ? 'payable' : 'paid';
  const paymentMethod = String(body.paymentMethod || 'Pix');

  const supabase = getSupabaseDb();
  if (supabase) {
    let payableId: string | null = null;
    if (paymentMode === 'payable' && totalAmount > 0) {
      payableId = generateEntityId();
      await supabase.from('payables').insert({
        id: payableId,
        tenant_id: tenantId,
        description: `Compra ${purchaseNumber} — ${body.supplierName}`,
        supplier_name: String(body.supplierName),
        category: 'Compra de Materiais',
        issue_date: purchaseDate,
        due_date: String(body.dueDate || purchaseDate).slice(0, 10),
        amount: totalAmount,
        paid_amount: 0,
        status: 'pending',
        payment_method: paymentMethod,
        notes: body.notes || `Registrado via Compras (${purchaseNumber})`,
      });
    }

    const { error: pErr } = await supabase.from('purchases').insert({
      id: purchaseId,
      tenant_id: tenantId,
      purchase_number: purchaseNumber,
      supplier_name: String(body.supplierName),
      invoice_number: body.invoiceNumber || null,
      purchase_date: purchaseDate,
      payment_mode: paymentMode,
      payment_method: paymentMethod,
      payable_id: payableId,
      subtotal,
      freight_cost: freightCost,
      discount_cost: discountCost,
      tax_cost: taxCost,
      total_amount: totalAmount,
      status: 'received',
      notes: body.notes || null,
      created_by: user.email,
    });
    if (pErr) return supabaseErrorResponse('purchases:POST', pErr);

    const itemRows = items.map((it: any) => ({
      id: generateEntityId(),
      tenant_id: tenantId,
      purchase_id: purchaseId,
      inventory_item_id: String(it.inventoryItemId),
      item_name: String(it.itemName || 'Insumo'),
      quantity: Math.max(0.0001, Number(it.quantity) || 1),
      unit: String(it.unit || 'unidade'),
      unit_cost: Math.max(0, Number(it.unitCost) || 0),
      total_cost: Number((Math.max(0, Number(it.quantity) || 0) * Math.max(0, Number(it.unitCost) || 0)).toFixed(2)),
    }));
    await supabase.from('purchase_items').insert(itemRows);

    await recordAuditLogAsync(
      db,
      user.email,
      'Compra registrada',
      `Compra ${purchaseNumber} de ${body.supplierName} no valor de R$ ${totalAmount.toFixed(2)}`,
      tenantId
    );
    return Response.json(
      {
        id: purchaseId,
        tenantId,
        purchaseNumber,
        supplierName: body.supplierName,
        purchaseDate,
        paymentMode,
        paymentMethod,
        payableId: payableId || undefined,
        subtotal,
        freightCost,
        discountCost,
        taxCost,
        totalAmount,
        status: 'received',
        notes: body.notes || undefined,
        items: itemRows.map((r: any) => ({
          id: r.id,
          inventoryItemId: r.inventory_item_id,
          itemName: r.item_name,
          quantity: r.quantity,
          unit: r.unit,
          unitCost: r.unit_cost,
          totalCost: r.total_cost,
        })),
        createdAt: nowIso,
      },
      { status: 201 }
    );
  }

  const record = {
    id: purchaseId,
    tenantId,
    purchaseNumber,
    supplierName: String(body.supplierName),
    invoiceNumber: body.invoiceNumber || undefined,
    purchaseDate,
    paymentMode,
    paymentMethod,
    subtotal,
    freightCost,
    discountCost,
    taxCost,
    totalAmount,
    status: 'received',
    notes: body.notes || undefined,
    items,
    createdBy: user.email,
    createdAt: nowIso,
  };
  if (!Array.isArray((db as any).purchases)) (db as any).purchases = [];
  (db as any).purchases.unshift(record);
  saveDb(db);
  writeAuditLog(db, user.email, 'Compra registrada', `Compra ${purchaseNumber} (${body.supplierName})`, tenantId);
  return Response.json(record, { status: 201 });
}
