import { authenticateRequest, checkRole, matchesTenant, saveDb, writeAuditLog } from '../../../../../../lib/server/erp-backend';
import { roundCurrency } from '../../../../../../utils/finance';
import { getTodayLocalIso } from '../../../../../../utils/date';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const idx = db.receivables.findIndex((r) => r.id === params.id && matchesTenant(r, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Conta a receber não encontrada.' }, { status: 404 });

  const receivable = db.receivables[idx];
  if (receivable.status === 'received' || receivable.status === 'cancelled') {
    return Response.json(
      { error: 'Conflict', message: 'Esta cobrança já foi recebida ou cancelada.' },
      { status: 409 }
    );
  }

  const { receivedAmount, receiptDate, paymentMethod, notes } = await request.json().catch(() => ({}));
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

  await saveDb(db);
  await writeAuditLog(
    db,
    user.email,
    'Baixa de Conta a Receber',
    `Recebido R$ ${receiptValue.toFixed(2)} de ${receivable.clientName}`,
    tenantId
  );
  return Response.json({ success: true, receivable, transactionId });
}
