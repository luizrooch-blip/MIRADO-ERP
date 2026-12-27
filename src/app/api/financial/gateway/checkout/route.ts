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
  getTenantPaymentConfigAsync,
  getTenantSettingsAsync,
  mapPaymentChargeRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../lib/server/erp-supabase';
import { buildPixBrCode } from '../../../../../lib/payments/pix';
import { roundCurrency } from '../../../../../utils/finance';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'create', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const { receivableId, orderId, customerName, customerDocument, amount, method, installments } =
    await request.json().catch(() => ({}));

  const normalizedAmount = roundCurrency(Number(amount));
  const cleanCustomerName = typeof customerName === 'string' ? customerName.trim() : '';
  if (!normalizedAmount || normalizedAmount <= 0 || !cleanCustomerName) {
    return Response.json(
      { error: 'Validation', message: 'Valor positivo e nome do cliente são obrigatórios.' },
      { status: 400 }
    );
  }

  const normalizedMethod: 'pix' | 'credit_card' | 'bank_slip' =
    method === 'credit_card' || method === 'bank_slip' ? method : 'pix';

  const idempotencyKey = (request.headers.get('idempotency-key') || '').trim();
  const supabase = getSupabaseDb();

  if (supabase && idempotencyKey) {
    const { data: existing } = await supabase
      .from('payment_charges')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (existing) {
      return Response.json(mapPaymentChargeRow(existing), { status: 200 });
    }
  } else if (idempotencyKey) {
    const existingCharge = db.paymentCharges.find(
      (c) => matchesTenant(c, tenantId) && c.idempotencyKey === idempotencyKey
    );
    if (existingCharge) {
      return Response.json(existingCharge, { status: 200 });
    }
  }

  const paymentConfig = await getTenantPaymentConfigAsync(db, tenantId);
  const settings = await getTenantSettingsAsync(db, tenantId);

  if (normalizedMethod === 'pix') {
    const pixKey = String(paymentConfig?.pixKey || '').trim();
    if (!pixKey) {
      return Response.json(
        {
          error: 'PIX_NOT_CONFIGURED',
          message:
            'Configure a Chave PIX real do ateliê em "Configurar Gateway" antes de gerar cobranças PIX.',
        },
        { status: 400 }
      );
    }
  } else if (normalizedMethod === 'bank_slip' && paymentConfig?.gateway !== 'asaas' && paymentConfig?.gateway !== 'mercadopago') {
    return Response.json(
      {
        error: 'GATEWAY_NOT_CONFIGURED',
        message:
          'Emissão de boleto bancário exige integração com gateway externo configurado. Utilize PIX ou configure o provedor.',
      },
      { status: 503 }
    );
  }

  const chargeId = supabase ? generateEntityId() : 'chg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const effectiveIdempotency = idempotencyKey || 'idemp_' + chargeId;

  let pixCopyPaste: string | undefined;
  if (normalizedMethod === 'pix') {
    const cityMatch = String(settings?.address || '').split(/[-,/]/).pop()?.trim() || 'SAO PAULO';
    pixCopyPaste = buildPixBrCode({
      pixKey: String(paymentConfig.pixKey).trim(),
      merchantName: settings?.nomeFantasia || settings?.companyName || 'ATELIE',
      merchantCity: cityMatch.replace(/\b[A-Z]{2}\b$/, '').trim() || 'SAO PAULO',
      amount: normalizedAmount,
      txId: chargeId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 25),
    });
  }

  if (supabase) {
    const { data, error } = await supabase
      .from('payment_charges')
      .insert({
        id: chargeId,
        tenant_id: tenantId,
        receivable_id: receivableId || null,
        order_id: orderId || null,
        customer_name: cleanCustomerName,
        customer_document: typeof customerDocument === 'string' ? customerDocument.trim() : '',
        amount: normalizedAmount,
        method: normalizedMethod,
        status: 'pending',
        provider: paymentConfig?.gateway || 'pix_bacen',
        gateway_name: paymentConfig?.gateway || 'pix_bacen',
        pix_copy_paste: pixCopyPaste || null,
        installments: Math.max(1, Math.min(24, Number(installments) || 1)),
        idempotency_key: effectiveIdempotency,
      })
      .select('*')
      .single();
    if (error) return supabaseErrorResponse('gateway:checkout', error);

    if (receivableId) {
      await supabase
        .from('receivables')
        .update({
          gateway_charge_id: chargeId,
          ...(pixCopyPaste ? { pix_copy_paste: pixCopyPaste } : {}),
          payment_method: normalizedMethod,
        })
        .eq('id', receivableId)
        .eq('tenant_id', tenantId);
    }

    await recordAuditLogAsync(
      db,
      user.email,
      'Cobrança Gerada',
      `Cobrança ${chargeId} (${normalizedMethod.toUpperCase()}) de R$ ${normalizedAmount.toFixed(2)} para ${cleanCustomerName}`,
      tenantId
    );
    return Response.json(mapPaymentChargeRow(data), { status: 201 });
  }

  const newCharge = {
    id: chargeId,
    tenantId,
    receivableId: receivableId || undefined,
    orderId: orderId || undefined,
    customerName: cleanCustomerName,
    customerDocument: typeof customerDocument === 'string' ? customerDocument.trim() : '',
    amount: normalizedAmount,
    method: normalizedMethod,
    status: 'pending',
    pixCopyPaste,
    installments: Math.max(1, Math.min(24, Number(installments) || 1)),
    gatewayName: paymentConfig?.gateway || 'pix_bacen',
    idempotencyKey: effectiveIdempotency,
    createdAt: new Date().toISOString(),
  };

  db.paymentCharges.unshift(newCharge);
  if (receivableId) {
    const recIdx = db.receivables.findIndex((r) => r.id === receivableId && matchesTenant(r, tenantId));
    if (recIdx !== -1) {
      db.receivables[recIdx].gatewayChargeId = chargeId;
      if (pixCopyPaste) db.receivables[recIdx].pixCopyPaste = pixCopyPaste;
      db.receivables[recIdx].paymentMethod = normalizedMethod;
    }
  }

  saveDb(db);
  writeAuditLog(
    db,
    user.email,
    'Cobrança Gerada',
    `Cobrança ${chargeId} (${normalizedMethod.toUpperCase()}) de R$ ${normalizedAmount.toFixed(2)} para ${cleanCustomerName}`,
    tenantId
  );
  return Response.json(newCharge, { status: 201 });
}
