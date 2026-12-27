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
  mapReceivableRow,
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

  const { receivedAmount, receiptDate, paymentMethod, notes } = await request.json().catch(() => ({}));
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: receivable, error: findErr } = await supabase
      .from('receivables')
      .select('*')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('receivables:settle:find', findErr);
    if (!receivable) return Response.json({ error: 'Não encontrado', message: 'Conta a receber não encontrada.' }, { status: 404 });
    if (receivable.status === 'received' || receivable.status === 'cancelled') {
      return Response.json({ error: 'Conflict', message: 'Esta cobrança já foi recebida ou cancelada.' }, { status: 409 });
    }

    const total = Number(receivable.amount) || 0;
    const alreadyReceived = Number(receivable.received_amount) || 0;
    const remaining = roundCurrency(Math.max(0, total - alreadyReceived));
    const requested =
      receivedAmount !== undefined && receivedAmount !== null && receivedAmount !== ''
        ? roundCurrency(Number(receivedAmount))
        : remaining;

    if (!requested || requested <= 0) {
      return Response.json({ error: 'Validation', message: 'Informe um valor de recebimento maior que zero.' }, { status: 400 });
    }
    const receiptValue = Math.min(requested, remaining || requested);
    const nextReceivedAmount = roundCurrency(alreadyReceived + receiptValue);
    const nextReceiptDate = receiptDate || getTodayLocalIso();
    const nextMethod = paymentMethod || 'pix';
    const nextStatus = nextReceivedAmount >= total ? 'received' : 'partially_received';

    const { data: updated, error: updErr } = await supabase
      .from('receivables')
      .update({
        received_amount: nextReceivedAmount,
        receipt_date: nextReceiptDate,
        payment_method: nextMethod,
        status: nextStatus,
      })
      .eq('id', receivable.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (updErr) return supabaseErrorResponse('receivables:settle:update', updErr);

    const transactionId = generateEntityId();
    const { error: txErr } = await supabase.from('financial_transactions').insert({
      id: transactionId,
      tenant_id: tenantId,
      type: 'income',
      category: receivable.category || 'Contas a Receber',
      contact_name: receivable.client_name,
      value: receiptValue,
      occurred_on: nextReceiptDate,
      payment_method: nextMethod,
      notes: `Recebimento #${receivable.description} - ${notes || 'Liquidação'}`.trim(),
      receivable_id: receivable.id,
      reconciled: true,
      reconciled_to_id: receivable.id,
      reconciled_to_type: 'receivable',
      reconciled_to_number: receivable.description,
    });
    if (txErr) return supabaseErrorResponse('receivables:settle:tx', txErr);

    await recordAuditLogAsync(
      db,
      user.email,
      'Baixa de Conta a Receber',
      `Recebido R$ ${receiptValue.toFixed(2)} de ${receivable.client_name}`,
      tenantId
    );
    return Response.json({ success: true, receivable: mapReceivableRow(updated), transactionId });
  }

  const idx = db.receivables.findIndex((r) => r.id === params.id && matchesTenant(r, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a receber não encontrada.' }, { status: 404 });

  const receivable = db.receivables[idx];
  if (receivable.status === 'received' || receivable.status === 'cancelled') {
    return Response.json({ error: 'Conflict', message: 'Esta cobrança já foi recebida ou cancelada.' }, { status: 409 });
  }

  const remaining = roundCurrency(Math.max(0, (Number(receivable.amount) || 0) - (Number(receivable.receivedAmount) || 0)));
  const requested =
    receivedAmount !== undefined && receivedAmount !== null && receivedAmount !== ''
      ? roundCurrency(Number(receivedAmount))
      : remaining;

  if (!requested || requested <= 0) {
    return Response.json({ error: 'Validation', message: 'Informe um valor de recebimento maior que zero.' }, { status: 400 });
  }
  const receiptValue = Math.min(requested, remaining || requested);

  receivable.receivedAmount = roundCurrency((Number(receivable.receivedAmount) || 0) + receiptValue);
  receivable.receiptDate = receiptDate || getTodayLocalIso();
  receivable.paymentMethod = paymentMethod || 'pix';
  receivable.status = receivable.receivedAmount >= (Number(receivable.amount) || 0) ? 'received' : 'partially_received';

  const transactionId = 'tr_rec_' + receivable.id + '_' + Date.now();
  db.transactions.unshift({
    id: transactionId,
    tenantId,
    type: 'income',
    category: receivable.category || 'Contas a Receber',
    contactName: receivable.clientName,
    value: receiptValue,
    date: receivable.receiptDate,
    paymentMethod: receivable.paymentMethod,
    notes: `Recebimento #${receivable.description} - ${notes || 'Liquidação'}`.trim(),
    receivableId: receivable.id,
    reconciled: true,
    reconciledToId: receivable.id,
    reconciledToType: 'receivable',
    reconciledToNumber: receivable.description,
    createdAt: new Date().toISOString(),
  });

  saveDb(db);
  writeAuditLog(db, user.email, 'Baixa de Conta a Receber', `Recebido R$ ${receiptValue.toFixed(2)} de ${receivable.clientName}`, tenantId);
  return Response.json({ success: true, receivable, transactionId });
}
