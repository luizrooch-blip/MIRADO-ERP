import crypto from 'crypto';
import {
  authenticateRequest,
  getDb,
  saveDb,
  writeAuditLog,
} from '../../../../../lib/server/erp-backend';
import { roundCurrency } from '../../../../../utils/finance';

export const dynamic = 'force-dynamic';

async function verifyWebhookOrSession(request: Request): Promise<{ authorized: boolean; actor: string; tenantLimit?: string }> {
  const configuredSecret = process.env.GATEWAY_WEBHOOK_SECRET;
  const providedSecret = request.headers.get('x-webhook-secret') || '';

  if (configuredSecret && providedSecret) {
    const a = Buffer.from(providedSecret);
    const b = Buffer.from(configuredSecret);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { authorized: true, actor: 'Webhook Gateway' };
    }
    return { authorized: false, actor: '' };
  }

  // Also allow an authenticated ERP user (ADMIN/VENDEDOR) to manually reconcile a real receipt
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const { user, tenantId, errorResponse } = await authenticateRequest(request);
    if (!errorResponse) {
      const role = (user.role || '').toUpperCase();
      if (role === 'ADMIN' || role === 'VENDEDOR' || role === 'ADMINISTRADOR' || role === 'SUPER_ADMIN') {
        return { authorized: true, actor: user.email, tenantLimit: tenantId };
      }
    }
  }

  return { authorized: false, actor: '' };
}

export async function POST(request: Request) {
  const auth = await verifyWebhookOrSession(request);
  if (!auth.authorized) {
    return Response.json(
      {
        error: 'Não autorizado',
        message: process.env.GATEWAY_WEBHOOK_SECRET
          ? 'Assinatura de webhook ou sessão autenticada inválida.'
          : 'Webhook externo exige GATEWAY_WEBHOOK_SECRET configurado. Para conciliação manual, utilize sua sessão autenticada.',
      },
      { status: 401 }
    );
  }

  const { event, chargeId, status, paidAmount, paymentDate, method, tenantId: payloadTenantId } =
    await request.json().catch(() => ({}));
  if (!chargeId || !event) {
    return Response.json({ error: 'Bad Request', message: 'Payload de webhook incompleto.' }, { status: 400 });
  }

  const db = await getDb();
  const chargeIdx = db.paymentCharges.findIndex((c) => c.id === chargeId);
  if (chargeIdx === -1) {
    return Response.json({ error: 'Cobrança não localizada.' }, { status: 404 });
  }

  const charge = db.paymentCharges[chargeIdx];
  if (auth.tenantLimit && charge.tenantId && auth.tenantLimit !== charge.tenantId) {
    return Response.json({ error: 'Isolamento Multi-Tenant: cobrança pertence a outra organização.' }, { status: 403 });
  }
  if (payloadTenantId && charge.tenantId && payloadTenantId !== charge.tenantId) {
    return Response.json({ error: 'Isolamento Multi-Tenant: cobrança pertence a outra organização.' }, { status: 403 });
  }

  if (charge.status === 'paid' && (event === 'payment.confirmed' || status === 'paid')) {
    return Response.json({
      status: 'already_processed',
      message: 'Evento já processado anteriormente (idempotência garantida).',
    });
  }

  if (charge.status === 'refunded') {
    return Response.json(
      { error: 'Conflict', message: 'Cobrança já estornada não pode ser confirmada novamente.' },
      { status: 409 }
    );
  }

  charge.webhookReceivedAt = new Date().toISOString();

  if (event === 'payment.confirmed' || status === 'paid') {
    const settledAmount = roundCurrency(Number(paidAmount) > 0 ? Number(paidAmount) : charge.amount);
    charge.status = 'paid';
    charge.paidAt = paymentDate || new Date().toISOString();

    if (charge.receivableId) {
      const recIdx = db.receivables.findIndex(
        (r) => r.id === charge.receivableId && (!r.tenantId || r.tenantId === charge.tenantId)
      );
      if (recIdx !== -1) {
        const rec = db.receivables[recIdx];
        rec.receivedAmount = settledAmount;
        rec.receiptDate = String(charge.paidAt).split('T')[0];
        rec.paymentMethod = method || charge.method;
        rec.status = settledAmount >= rec.amount ? 'received' : 'partially_received';
      }
    }

    const txId = 'tr_wh_' + charge.id;
    if (!db.transactions.some((t) => t.id === txId)) {
      db.transactions.unshift({
        id: txId,
        tenantId: charge.tenantId,
        type: 'income',
        category: 'Recebimento Gateway Online',
        contactName: charge.customerName,
        value: settledAmount,
        date: String(charge.paidAt).split('T')[0],
        paymentMethod: method || charge.method,
        notes: `Confirmação de recebimento (${charge.gatewayName}) - Cobrança #${charge.id}`,
        chargeId: charge.id,
        reconciled: true,
        reconciledToId: charge.id,
        reconciledToType: 'receivable',
        reconciledToNumber: charge.id,
        createdAt: new Date().toISOString(),
      });
    }

    await writeAuditLog(
      db,
      auth.actor,
      'Pagamento Confirmado',
      `Cobrança ${charge.id} de R$ ${settledAmount.toFixed(2)} liquidada`,
      charge.tenantId
    );
  } else if (event === 'payment.failed' || status === 'failed') {
    charge.status = 'failed';
    await writeAuditLog(
      db,
      auth.actor,
      'Pagamento Falhou',
      `Falha no pagamento da cobrança ${charge.id}`,
      charge.tenantId
    );
  }

  await saveDb(db);
  return Response.json({ success: true, chargeId: charge.id, status: charge.status });
}
