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
  mapPayableRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';
import { addMonthsClamped, getTodayLocalIso, toDateIsoPrefix } from '../../../../utils/date';
import { roundCurrency } from '../../../../utils/finance';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'view', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('payables')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .order('due_date', { ascending: true });
    if (error) return supabaseErrorResponse('payables:GET', error);
    return Response.json((data || []).map(mapPayableRow));
  }

  return Response.json(db.payables.filter((p) => matchesTenant(p, tenantId)));
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'create', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const { description, supplierName, category, issueDate, dueDate, amount, totalInstallments, notes, barcode, pixKey } =
    await request.json().catch(() => ({}));
  if (!description || !supplierName || !amount) {
    return Response.json({ error: 'Validation', message: 'Descrição, fornecedor e valor são obrigatórios.' }, { status: 400 });
  }

  const installmentsCount = Math.max(1, Number(totalInstallments) || 1);
  const totalAmount = roundCurrency(Math.max(0, Number(amount) || 0));
  const totalCents = Math.round(totalAmount * 100);
  const baseCents = Math.floor(totalCents / installmentsCount);
  const remainderCents = totalCents % installmentsCount;

  const todayIso = getTodayLocalIso();
  const baseIssueIso = toDateIsoPrefix(issueDate) || todayIso;
  const baseDueIso = toDateIsoPrefix(dueDate) || baseIssueIso;

  const supabase = getSupabaseDb();
  if (supabase) {
    const rows = Array.from({ length: installmentsCount }, (_, idx) => {
      const i = idx + 1;
      const instCents = baseCents + (i <= remainderCents ? 1 : 0);
      return {
        id: generateEntityId(),
        tenant_id: tenantId,
        description: installmentsCount > 1 ? `${description} (${i}/${installmentsCount})` : description,
        supplier_name: supplierName,
        category: category || 'Compra de Materiais',
        issue_date: baseIssueIso,
        due_date: addMonthsClamped(baseDueIso, i - 1),
        amount: instCents / 100,
        paid_amount: 0,
        installment_number: i,
        total_installments: installmentsCount,
        status: 'pending',
        barcode: barcode || '',
        pix_key: pixKey || '',
        notes: notes || '',
      };
    });

    const { data, error } = await supabase.from('payables').insert(rows).select('*');
    if (error) return supabaseErrorResponse('payables:POST', error);

    await recordAuditLogAsync(db, user.email, 'Conta a Pagar criada', `${description} - ${installmentsCount} parcelas na unidade ${tenantId}`, tenantId);
    return Response.json((data || []).map(mapPayableRow), { status: 201 });
  }

  const created: any[] = [];
  for (let i = 1; i <= installmentsCount; i++) {
    const instCents = baseCents + (i <= remainderCents ? 1 : 0);
    const inst = {
      id: 'pay_' + Date.now() + '_' + i,
      tenantId,
      description: installmentsCount > 1 ? `${description} (${i}/${installmentsCount})` : description,
      supplierName,
      category: category || 'Compra de Materiais',
      issueDate: baseIssueIso,
      dueDate: addMonthsClamped(baseDueIso, i - 1),
      amount: instCents / 100,
      paidAmount: 0,
      installmentNumber: i,
      totalInstallments: installmentsCount,
      status: 'pending',
      barcode: barcode || '',
      pixKey: pixKey || '',
      notes: notes || '',
      createdAt: new Date().toISOString(),
    };
    db.payables.push(inst);
    created.push(inst);
  }

  saveDb(db);
  writeAuditLog(db, user.email, 'Conta a Pagar criada', `${description} - ${installmentsCount} parcelas na unidade ${tenantId}`, tenantId);
  return Response.json(created, { status: 201 });
}
