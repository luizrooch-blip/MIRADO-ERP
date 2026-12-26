import { authenticateRequest, checkRole, matchesTenant, saveDb, writeAuditLog } from '../../../../../../lib/server/erp-backend';
import { roundCurrency } from '../../../../../../utils/finance';
import { getTodayLocalIso } from '../../../../../../utils/date';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const idx = db.payables.findIndex((p) => p.id === params.id && matchesTenant(p, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a pagar não encontrada.' }, { status: 404 });

  const payable = db.payables[idx];
  if (payable.status === 'paid' || payable.status === 'cancelled') {
    return Response.json(
      { error: 'Conflict', message: 'Este título já está quitado ou cancelado.' },
      { status: 409 }
    );
  }

  const { paidAmount, paymentDate, paymentMethod, notes } = await request.json().catch(() => ({}));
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

  await saveDb(db);
  await writeAuditLog(
    db,
    user.email,
    'Baixa de Conta a Pagar',
    `Liquidado R$ ${paymentValue.toFixed(2)} referente a ${payable.description}`,
    tenantId
  );
  return Response.json({ success: true, payable, transactionId });
}
