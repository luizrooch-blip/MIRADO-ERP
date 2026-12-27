import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  mapPaymentChargeRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../lib/server/erp-supabase';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'approve', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const { chargeId, reason } = await request.json().catch(() => ({}));
  const refundReason = reason || 'Solicitação do cliente';
  const nowIso = new Date().toISOString();
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: charge, error: findErr } = await supabase
      .from('payment_charges')
      .select('*')
      .eq('id', chargeId)
      .eq('tenant_id', tenantId)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('gateway:refund:find', findErr);
    if (!charge) return Response.json({ error: 'Cobrança não encontrada.' }, { status: 404 });
    if (charge.status !== 'paid') {
      return Response.json({ error: 'Bad Request', message: 'Somente cobranças pagas podem ser reembolsadas.' }, { status: 400 });
    }

    const { data: updated, error: updErr } = await supabase
      .from('payment_charges')
      .update({
        status: 'refunded',
        refunded_at: nowIso,
        refund_reason: refundReason,
      })
      .eq('id', charge.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (updErr) return supabaseErrorResponse('gateway:refund:update', updErr);

    const { data: existingTx } = await supabase
      .from('financial_transactions')
      .select('id')
      .eq('tenant_id', tenantId)
      .eq('charge_id', charge.id)
      .eq('type', 'expense')
      .maybeSingle();

    if (!existingTx) {
      await supabase.from('financial_transactions').insert({
        id: generateEntityId(),
        tenant_id: tenantId,
        type: 'expense',
        category: 'Estorno de Pagamento',
        contact_name: charge.customer_name,
        value: Number(charge.amount) || 0,
        occurred_on: nowIso.split('T')[0],
        payment_method: charge.method,
        notes: `Estorno contábil da cobrança #${charge.id}. Motivo: ${refundReason}`,
        charge_id: charge.id,
        reconciled: true,
      });
    }

    await recordAuditLogAsync(
      db,
      user.email,
      'Estorno Realizado',
      `Cobrança ${charge.id} estornada no valor de R$ ${charge.amount}`,
      tenantId
    );
    return Response.json({ success: true, charge: mapPaymentChargeRow(updated) });
  }

  const chargeIdx = db.paymentCharges.findIndex((c) => c.id === chargeId && matchesTenant(c, tenantId));
  if (chargeIdx === -1) return Response.json({ error: 'Cobrança não encontrada.' }, { status: 404 });

  const charge = db.paymentCharges[chargeIdx];
  if (charge.status !== 'paid') {
    return Response.json({ error: 'Bad Request', message: 'Somente cobranças pagas podem ser reembolsadas.' }, { status: 400 });
  }

  charge.status = 'refunded';
  charge.refundedAt = nowIso;
  charge.refundReason = refundReason;

  const refundTxId = 'tr_ref_' + charge.id;
  if (!db.transactions.some((t) => t.id === refundTxId)) {
    db.transactions.unshift({
      id: refundTxId,
      tenantId: charge.tenantId,
      type: 'expense',
      category: 'Estorno de Pagamento',
      contactName: charge.customerName,
      value: charge.amount,
      date: nowIso.split('T')[0],
      paymentMethod: charge.method,
      notes: `Estorno contábil da cobrança #${charge.id}. Motivo: ${charge.refundReason}`,
      chargeId: charge.id,
      reconciled: true,
      createdAt: nowIso,
    });
  }

  saveDb(db);
  writeAuditLog(db, user.email, 'Estorno Realizado', `Cobrança ${charge.id} estornada no valor de R$ ${charge.amount}`, tenantId);
  return Response.json({ success: true, charge });
}
