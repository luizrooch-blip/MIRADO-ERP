import crypto from 'crypto';
import {
  authenticateRequestAsync,
  checkPermission,
  getDb,
  saveDb,
  writeAuditLog,
} from '../../../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../lib/server/erp-supabase';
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

  const { user, tenantId, errorResponse } = await authenticateRequestAsync(request);
  if (!errorResponse) {
    const permError = checkPermission(user, 'financial', 'approve', ['ADMIN', 'VENDEDOR']);
    if (!permError) {
      return { authorized: true, actor: user.email, tenantLimit: tenantId };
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

  const db = getDb();
  const supabase = getSupabaseDb();
  const nowIso = new Date().toISOString();

  if (supabase) {
    const { data: charge, error: findErr } = await supabase
      .from('payment_charges')
      .select('*')
      .eq('id', chargeId)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('gateway:webhook:find', findErr);
    if (!charge) return Response.json({ error: 'Cobrança não localizada.' }, { status: 404 });

    if (auth.tenantLimit && charge.tenant_id !== auth.tenantLimit) {
      return Response.json({ error: 'Isolamento Multi-Tenant: cobrança pertence a outra organização.' }, { status: 403 });
    }
    if (payloadTenantId && charge.tenant_id !== payloadTenantId) {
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

    let nextStatus = charge.status;
    if (event === 'payment.confirmed' || status === 'paid') {
      const settledAmount = roundCurrency(Number(paidAmount) > 0 ? Number(paidAmount) : Number(charge.amount) || 0);
      const paidAt = paymentDate || nowIso;
      nextStatus = 'paid';

      const { error: updErr } = await supabase
        .from('payment_charges')
        .update({ status: 'paid', paid_at: paidAt, webhook_received_at: nowIso })
        .eq('id', charge.id)
        .eq('tenant_id', charge.tenant_id);
      if (updErr) return supabaseErrorResponse('gateway:webhook:update', updErr);

      if (charge.receivable_id) {
        const { data: rec } = await supabase
          .from('receivables')
          .select('id, amount')
          .eq('id', charge.receivable_id)
          .eq('tenant_id', charge.tenant_id)
          .maybeSingle();
        if (rec) {
          await supabase
            .from('receivables')
            .update({
              received_amount: settledAmount,
              receipt_date: String(paidAt).split('T')[0],
              payment_method: method || charge.method,
              status: settledAmount >= (Number(rec.amount) || 0) ? 'received' : 'partially_received',
            })
            .eq('id', rec.id)
            .eq('tenant_id', charge.tenant_id);
        }
      }

      const { data: existingTx } = await supabase
        .from('financial_transactions')
        .select('id')
        .eq('tenant_id', charge.tenant_id)
        .eq('charge_id', charge.id)
        .eq('type', 'income')
        .maybeSingle();

      if (!existingTx) {
        await supabase.from('financial_transactions').insert({
          id: generateEntityId(),
          tenant_id: charge.tenant_id,
          type: 'income',
          category: 'Recebimento Gateway Online',
          contact_name: charge.customer_name,
          value: settledAmount,
          occurred_on: String(paidAt).split('T')[0],
          payment_method: method || charge.method,
          notes: `Confirmação de recebimento (${charge.gateway_name || charge.provider}) - Cobrança #${charge.id}`,
          charge_id: charge.id,
          reconciled: true,
          reconciled_to_id: charge.id,
          reconciled_to_type: 'receivable',
          reconciled_to_number: charge.id,
        });
      }

      await recordAuditLogAsync(
        db,
        auth.actor,
        'Pagamento Confirmado',
        `Cobrança ${charge.id} de R$ ${settledAmount.toFixed(2)} liquidada`,
        charge.tenant_id
      );
    } else if (event === 'payment.failed' || status === 'failed') {
      nextStatus = 'failed';
      await supabase
        .from('payment_charges')
        .update({ status: 'failed', webhook_received_at: nowIso })
        .eq('id', charge.id)
        .eq('tenant_id', charge.tenant_id);
      await recordAuditLogAsync(
        db,
        auth.actor,
        'Pagamento Falhou',
        `Falha no pagamento da cobrança ${charge.id}`,
        charge.tenant_id
      );
    }

    return Response.json({ success: true, chargeId: charge.id, status: nextStatus });
  }

  const chargeIdx = db.paymentCharges.findIndex((c) => c.id === chargeId);
  if (chargeIdx === -1) return Response.json({ error: 'Cobrança não localizada.' }, { status: 404 });

  const charge = db.paymentCharges[chargeIdx];
  if (auth.tenantLimit && charge.tenantId && auth.tenantLimit !== charge.tenantId) {
    return Response.json({ error: 'Isolamento Multi-Tenant: cobrança pertence a outra organização.' }, { status: 403 });
  }
  if (payloadTenantId && charge.tenantId && payloadTenantId !== charge.tenantId) {
    return Response.json({ error: 'Isolamento Multi-Tenant: cobrança pertence a outra organização.' }, { status: 403 });
  }
  if (charge.status === 'paid' && (event === 'payment.confirmed' || status === 'paid')) {
    return Response.json({ status: 'already_processed', message: 'Evento já processado anteriormente (idempotência garantida).' });
  }
  if (charge.status === 'refunded') {
    return Response.json({ error: 'Conflict', message: 'Cobrança já estornada não pode ser confirmada novamente.' }, { status: 409 });
  }

  charge.webhookReceivedAt = nowIso;

  if (event === 'payment.confirmed' || status === 'paid') {
    const settledAmount = roundCurrency(Number(paidAmount) > 0 ? Number(paidAmount) : charge.amount);
    charge.status = 'paid';
    charge.paidAt = paymentDate || nowIso;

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
        createdAt: nowIso,
      });
    }

    writeAuditLog(db, auth.actor, 'Pagamento Confirmado', `Cobrança ${charge.id} de R$ ${settledAmount.toFixed(2)} liquidada`, charge.tenantId);
  } else if (event === 'payment.failed' || status === 'failed') {
    charge.status = 'failed';
    writeAuditLog(db, auth.actor, 'Pagamento Falhou', `Falha no pagamento da cobrança ${charge.id}`, charge.tenantId);
  }

  saveDb(db);
  return Response.json({ success: true, chargeId: charge.id, status: charge.status });
}
