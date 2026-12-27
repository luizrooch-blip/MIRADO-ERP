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
  mapReceivableRow,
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
      .from('receivables')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .order('due_date', { ascending: true });
    if (error) return supabaseErrorResponse('receivables:GET', error);
    return Response.json((data || []).map(mapReceivableRow));
  }

  return Response.json(db.receivables.filter((r) => matchesTenant(r, tenantId)));
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'create', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const { description, clientName, clientId, orderId, orderNumber, category, issueDate, dueDate, amount, totalInstallments, notes } =
    await request.json().catch(() => ({}));
  if (!description || !clientName || !amount) {
    return Response.json({ error: 'Validation', message: 'Descrição, cliente e valor são obrigatórios.' }, { status: 400 });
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
      const instId = generateEntityId();
      return {
        id: instId,
        tenant_id: tenantId,
        description: installmentsCount > 1 ? `${description} (${i}/${installmentsCount})` : description,
        client_name: clientName,
        client_id: clientId || null,
        order_id: orderId || null,
        order_number: orderNumber || null,
        category: category || 'Venda',
        issue_date: baseIssueIso,
        due_date: addMonthsClamped(baseDueIso, i - 1),
        amount: instCents / 100,
        received_amount: 0,
        installment_number: i,
        total_installments: installmentsCount,
        status: 'pending',
        payment_link: `https://pay.mirado.com.br/c/${instId}`,
        notes: notes || '',
      };
    });

    const { data, error } = await supabase.from('receivables').insert(rows).select('*');
    if (error) return supabaseErrorResponse('receivables:POST', error);

    await recordAuditLogAsync(db, user.email, 'Conta a Receber criada', `${description} - ${installmentsCount} parcelas na unidade ${tenantId}`, tenantId);
    return Response.json((data || []).map(mapReceivableRow), { status: 201 });
  }

  const created: any[] = [];
  for (let i = 1; i <= installmentsCount; i++) {
    const instCents = baseCents + (i <= remainderCents ? 1 : 0);
    const instId = 'rec_' + Date.now() + '_' + i;
    const inst = {
      id: instId,
      tenantId,
      description: installmentsCount > 1 ? `${description} (${i}/${installmentsCount})` : description,
      clientName,
      clientId,
      orderId,
      orderNumber,
      category: category || 'Venda',
      issueDate: baseIssueIso,
      dueDate: addMonthsClamped(baseDueIso, i - 1),
      amount: instCents / 100,
      receivedAmount: 0,
      installmentNumber: i,
      totalInstallments: installmentsCount,
      status: 'pending',
      paymentLink: `https://pay.mirado.com.br/c/${instId}`,
      notes: notes || '',
      createdAt: new Date().toISOString(),
    };
    db.receivables.push(inst);
    created.push(inst);
  }

  saveDb(db);
  writeAuditLog(db, user.email, 'Conta a Receber criada', `${description} - ${installmentsCount} parcelas na unidade ${tenantId}`, tenantId);
  return Response.json(created, { status: 201 });
}
