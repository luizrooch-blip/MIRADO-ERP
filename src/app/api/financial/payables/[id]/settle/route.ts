import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  mapPayableRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../../lib/server/erp-supabase';
import { roundCurrency } from '../../../../../../utils/finance';
import { getTodayLocalIso } from '../../../../../../utils/date';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'approve', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const { paidAmount, paymentDate, paymentMethod, notes } = await request.json().catch(() => ({}));
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: payable, error: findErr } = await supabase
      .from('payables')
      .select('*')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('payables:settle:find', findErr);
    if (!payable) return Response.json({ error: 'Não encontrado', message: 'Conta a pagar não encontrada.' }, { status: 404 });
    if (payable.status === 'paid' || payable.status === 'cancelled') {
      return Response.json({ error: 'Conflict', message: 'Este título já está quitado ou cancelado.' }, { status: 409 });
    }

    const total = Number(payable.amount) || 0;
    const alreadyPaid = Number(payable.paid_amount) || 0;
    const remaining = roundCurrency(Math.max(0, total - alreadyPaid));
    const requested =
      paidAmount !== undefined && paidAmount !== null && paidAmount !== ''
        ? roundCurrency(Number(paidAmount))
        : remaining;

    if (!requested || requested <= 0) {
      return Response.json({ error: 'Validation', message: 'Informe um valor de baixa maior que zero.' }, { status: 400 });
    }
    const paymentValue = Math.min(requested, remaining || requested);
    const nextPaidAmount = roundCurrency(alreadyPaid + paymentValue);
    const nextPaymentDate = paymentDate || getTodayLocalIso();
    const nextMethod = paymentMethod || 'pix';
    const nextStatus = nextPaidAmount >= total ? 'paid' : 'partially_paid';

    const { data: updated, error: updErr } = await supabase
      .from('payables')
      .update({
        paid_amount: nextPaidAmount,
        payment_date: nextPaymentDate,
        payment_method: nextMethod,
        status: nextStatus,
      })
      .eq('id', payable.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (updErr) return supabaseErrorResponse('payables:settle:update', updErr);

    const transactionId = generateEntityId();
    const { error: txErr } = await supabase.from('financial_transactions').insert({
      id: transactionId,
      tenant_id: tenantId,
      type: 'expense',
      category: payable.category || 'Contas a Pagar',
      contact_name: payable.supplier_name,
      value: paymentValue,
      occurred_on: nextPaymentDate,
      payment_method: nextMethod,
      notes: `Baixa de título #${payable.description} - ${notes || 'Liquidação'}`.trim(),
      payable_id: payable.id,
      reconciled: true,
      reconciled_to_id: payable.id,
      reconciled_to_type: 'payable',
      reconciled_to_number: payable.description,
    });
    if (txErr) return supabaseErrorResponse('payables:settle:tx', txErr);

    await recordAuditLogAsync(
      db,
      user.email,
      'Baixa de Conta a Pagar',
      `Liquidado R$ ${paymentValue.toFixed(2)} referente a ${payable.description}`,
      tenantId
    );
    return Response.json({ success: true, payable: mapPayableRow(updated), transactionId });
  }

  const idx = db.payables.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a pagar não encontrada.' }, { status: 404 });

  const payable = db.payables[idx];
  if (payable.status === 'paid' || payable.status === 'cancelled') {
    return Response.json({ error: 'Conflict', message: 'Este título já está quitado ou cancelado.' }, { status: 409 });
  }

  const remaining = roundCurrency(Math.max(0, (Number(payable.amount) || 0) - (Number(payable.paidAmount) || 0)));
  const requested = paidAmount !== undefined && paidAmount !== null && paidAmount !== '' ? roundCurrency(Number(paidAmount)) : remaining;

  if (!requested || requested <= 0) {
    return Response.json({ error: 'Validation', message: 'Informe um valor de baixa maior que zero.' }, { status: 400 });
  }
  const paymentValue = Math.min(requested, remaining || requested);

  payable.paidAmount = roundCurrency((Number(payable.paidAmount) || 0) + paymentValue);
  payable.paymentDate = paymentDate || getTodayLocalIso();
  payable.paymentMethod = paymentMethod || 'pix';
  payable.status = payable.paidAmount >= (Number(payable.amount) || 0) ? 'paid' : 'partially_paid';

  const transactionId = 'tr_pay_' + payable.id + '_' + Date.now();
  db.transactions.unshift({
    id: transactionId,
    tenantId,
    type: 'expense',
    category: payable.category || 'Contas a Pagar',
    contactName: payable.supplierName,
    value: paymentValue,
    date: payable.paymentDate,
    paymentMethod: payable.paymentMethod,
    notes: `Baixa de título #${payable.description} - ${notes || 'Liquidação'}`.trim(),
    payableId: payable.id,
    reconciled: true,
    reconciledToId: payable.id,
    reconciledToType: 'payable',
    reconciledToNumber: payable.description,
    createdAt: new Date().toISOString(),
  });

  saveDb(db);
  writeAuditLog(db, user.email, 'Baixa de Conta a Pagar', `Liquidado R$ ${paymentValue.toFixed(2)} referente a ${payable.description}`, tenantId);
  return Response.json({ success: true, payable, transactionId });
}
