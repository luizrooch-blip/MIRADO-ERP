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
  mapQuoteRow,
  mapStudioRequestRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../../../lib/server/erp-supabase';
import { addDaysLocal, getTodayLocalIso } from '../../../../../../utils/date';
import { roundCurrency } from '../../../../../../utils/finance';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'quotes', 'create', ['ADMIN', 'VENDEDOR']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: reqRow, error: findErr } = await supabase
      .from('studio_requests')
      .select('*')
      .eq('id', id)
      .eq('tenant_id', tenantId)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('studio:convert:find', findErr);
    if (!reqRow) {
      return Response.json(
        { error: 'Não encontrada', message: 'Solicitação não encontrada nesta organização.' },
        { status: 404 }
      );
    }
    if (reqRow.quote_id && !body.allowRevision) {
      return Response.json(
        {
          error: 'Já convertida',
          message: `Esta solicitação já foi convertida no orçamento ${reqRow.quote_number || reqRow.quote_id}.`,
        },
        { status: 409 }
      );
    }

    const reqObj = mapStudioRequestRow(reqRow);
    const snapshot = body.costSnapshot || reqObj.costSnapshot;
    const finalPrice = roundCurrency(Number(snapshot?.finalPrice || body.finalPrice || 0));
    if (finalPrice <= 0) {
      return Response.json(
        {
          error: 'Precificação obrigatória',
          message: 'Defina o preço final na avaliação financeira antes de converter em orçamento.',
        },
        { status: 400 }
      );
    }

    const digits = reqObj.clientWhatsapp.replace(/\D/g, '');
    const { data: clientRows } = await supabase
      .from('clients')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false);
    let clientId = (clientRows || []).find(
      (c: any) =>
        String(c.whatsapp || '').replace(/\D/g, '') === digits ||
        String(c.phone || '').replace(/\D/g, '') === digits
    )?.id;

    if (!clientId) {
      clientId = generateEntityId();
      await supabase.from('clients').insert({
        id: clientId,
        tenant_id: tenantId,
        type: 'PF',
        name: reqObj.clientName,
        email: '',
        whatsapp: reqObj.clientWhatsapp,
        phone: null,
      });
    }

    const bom = reqObj.adjustedBom?.length ? reqObj.adjustedBom : reqObj.originalBom;
    const todayIso = getTodayLocalIso();
    const quoteId = generateEntityId();
    const { count } = await supabase.from('quotes').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId);
    const quoteNumber = `ORC-${todayIso.slice(0, 4)}-${String((count || 0) + 1).padStart(4, '0')}`;
    const now = new Date().toISOString();
    const discountAmount = roundCurrency(Number(snapshot?.discountAmount || 0));
    const subtotal = roundCurrency(finalPrice + discountAmount);
    const frozenSnapshot = snapshot ? { ...snapshot, capturedAt: now, finalPrice, discountAmount } : null;

    const { data: quoteRow, error: qErr } = await supabase
      .from('quotes')
      .insert({
        id: quoteId,
        tenant_id: tenantId,
        quote_number: quoteNumber,
        source: 'studio_2d_request',
        studio_request_id: reqObj.id,
        studio_request_code: reqObj.code,
        client_id: clientId,
        client_name: reqObj.clientName,
        date: todayIso,
        valid_until: addDaysLocal(todayIso, 10),
        items: [
          {
            productId: 'studio_req_' + reqObj.id,
            productName: `${reqObj.templateName} (${reqObj.code})`,
            quantity: 1,
            unitPrice: subtotal,
            total: subtotal,
            notes: [
              reqObj.compositionDescription,
              reqObj.originalPersonalization?.engravingText
                ? `Gravação: "${reqObj.originalPersonalization.engravingText}"`
                : '',
              reqObj.originalPersonalization?.dedicationNote
                ? `Obs. cliente: ${reqObj.originalPersonalization.dedicationNote}`
                : '',
            ]
              .filter(Boolean)
              .join('\n'),
            previewImageUrl: reqObj.previewImageUrl,
            customComposition: bom.map((b) => ({
              materialId: b.materialId,
              quantity: b.quantity,
              cost: roundCurrency(Number(b.unitPrice || 0) * b.quantity),
            })),
          },
        ],
        subtotal,
        discount: discountAmount,
        shipping: 0,
        total: finalPrice,
        status: 'pending',
        notes: reqObj.internalNotes || reqObj.compositionDescription,
        cost_snapshot: frozenSnapshot,
      })
      .select('*')
      .single();
    if (qErr) return supabaseErrorResponse('studio:convert:quote', qErr);

    const { data: updatedReq, error: uErr } = await supabase
      .from('studio_requests')
      .update({
        status: 'convertido_orcamento',
        quote_id: quoteId,
        quote_number: quoteNumber,
        cost_snapshot: frozenSnapshot,
        history: [
          {
            id: 'h_' + generateEntityId().slice(0, 8),
            date: now,
            fromStatus: reqRow.status,
            toStatus: 'convertido_orcamento',
            user: user.email || user.name,
            note: `Convertida no orçamento ${quoteNumber} (R$ ${finalPrice.toFixed(2)}) com custos congelados.`,
          },
          ...(Array.isArray(reqRow.history) ? reqRow.history : []),
        ],
      })
      .eq('id', reqRow.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (uErr) return supabaseErrorResponse('studio:convert:update', uErr);

    await recordAuditLogAsync(
      db,
      user.email,
      'Solicitação convertida em orçamento',
      `${reqObj.code} -> ${quoteNumber} (R$ ${finalPrice.toFixed(2)})`,
      tenantId
    );
    return Response.json(
      { quote: mapQuoteRow(quoteRow), request: mapStudioRequestRow(updatedReq) },
      { status: 201 }
    );
  }

  const idx = db.studioRequests.findIndex((r) => r.id === id && r.tenantId === tenantId);
  if (idx === -1) {
    return Response.json(
      { error: 'Não encontrada', message: 'Solicitação não encontrada nesta organização.' },
      { status: 404 }
    );
  }

  const reqObj = db.studioRequests[idx];
  if (reqObj.quoteId && !body.allowRevision) {
    return Response.json(
      {
        error: 'Já convertida',
        message: `Esta solicitação já foi convertida no orçamento ${reqObj.quoteNumber || reqObj.quoteId}.`,
      },
      { status: 409 }
    );
  }

  const snapshot = body.costSnapshot || reqObj.costSnapshot;
  const finalPrice = roundCurrency(Number(snapshot?.finalPrice || body.finalPrice || 0));
  if (finalPrice <= 0) {
    return Response.json(
      {
        error: 'Precificação obrigatória',
        message: 'Defina o preço final na avaliação financeira antes de converter em orçamento.',
      },
      { status: 400 }
    );
  }

  const digits = reqObj.clientWhatsapp.replace(/\D/g, '');
  let client = db.clients.find(
    (c) =>
      matchesTenant(c, tenantId) &&
      (String(c.phone || '').replace(/\D/g, '') === digits ||
        String(c.whatsapp || '').replace(/\D/g, '') === digits)
  );
  if (!client) {
    client = {
      id: 'cli_st_' + Date.now() + Math.random().toString(36).slice(2, 5),
      tenantId,
      type: 'PF',
      name: reqObj.clientName,
      email: '',
      phone: reqObj.clientWhatsapp,
      whatsapp: reqObj.clientWhatsapp,
      createdAt: new Date().toISOString(),
    };
    db.clients.push(client);
  }

  const bom = reqObj.adjustedBom?.length ? reqObj.adjustedBom : reqObj.originalBom;
  const todayIso = getTodayLocalIso();
  const quoteId = 'q_sol_' + Date.now();
  const quoteNumber = `ORC-${todayIso.slice(0, 4)}-${String(db.quotes.length + 1).padStart(4, '0')}`;
  const now = new Date().toISOString();
  const discountAmount = roundCurrency(Number(snapshot?.discountAmount || 0));
  const subtotal = roundCurrency(finalPrice + discountAmount);

  const frozenSnapshot = snapshot
    ? { ...snapshot, capturedAt: now, finalPrice, discountAmount }
    : undefined;

  const newQuote = {
    id: quoteId,
    quoteNumber,
    tenantId,
    source: 'studio_2d_request',
    studioRequestId: reqObj.id,
    studioRequestCode: reqObj.code,
    clientId: client.id,
    clientName: client.name,
    date: todayIso,
    validUntil: addDaysLocal(todayIso, 10),
    items: [
      {
        productId: 'studio_req_' + reqObj.id,
        productName: `${reqObj.templateName} (${reqObj.code})`,
        quantity: 1,
        unitPrice: subtotal,
        total: subtotal,
        notes: [
          reqObj.compositionDescription,
          reqObj.originalPersonalization?.engravingText
            ? `Gravação: "${reqObj.originalPersonalization.engravingText}"`
            : '',
          reqObj.originalPersonalization?.dedicationNote
            ? `Obs. cliente: ${reqObj.originalPersonalization.dedicationNote}`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
        previewImageUrl: reqObj.previewImageUrl,
        customComposition: bom.map((b) => ({
          materialId: b.materialId,
          quantity: b.quantity,
          cost: roundCurrency(Number(b.unitPrice || 0) * b.quantity),
        })),
      },
    ],
    subtotal,
    discount: discountAmount,
    shipping: 0,
    total: finalPrice,
    status: 'pending',
    notes: reqObj.internalNotes || reqObj.compositionDescription,
    costSnapshot: frozenSnapshot,
    createdAt: now,
  };

  db.quotes.push(newQuote);

  const prevStatus = reqObj.status;
  reqObj.status = 'convertido_orcamento';
  reqObj.quoteId = quoteId;
  reqObj.quoteNumber = quoteNumber;
  reqObj.costSnapshot = frozenSnapshot;
  reqObj.updatedAt = now;
  reqObj.history = reqObj.history || [];
  reqObj.history.unshift({
    id: 'h_' + Date.now(),
    date: now,
    fromStatus: prevStatus,
    toStatus: 'convertido_orcamento',
    user: user.email || user.name,
    note: `Convertida no orçamento ${quoteNumber} (R$ ${finalPrice.toFixed(2)}) com custos congelados.`,
  });

  db.studioRequests[idx] = reqObj;
  saveDb(db);
  writeAuditLog(db, user.email, 'Solicitação convertida em orçamento', `${reqObj.code} -> ${quoteNumber} (R$ ${finalPrice.toFixed(2)})`, tenantId);
  return Response.json({ quote: newQuote, request: reqObj }, { status: 201 });
}
