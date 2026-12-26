import {
  authenticateRequest,
  checkPermission,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../../../lib/server/erp-backend';
import { addDaysLocal, getTodayLocalIso } from '../../../../../../utils/date';
import { roundCurrency } from '../../../../../../utils/finance';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'quotes', 'create', ['ADMIN', 'VENDEDOR']);
  if (roleError) return roleError;

  const idx = db.studioRequests.findIndex((r) => r.id === id && r.tenantId === tenantId);
  if (idx === -1) {
    return Response.json(
      { error: 'Não encontrada', message: 'Solicitação não encontrada nesta organização.' },
      { status: 404 }
    );
  }

  const reqObj = db.studioRequests[idx];
  const body = await request.json().catch(() => ({}));

  // Duplicate conversion protection
  if (reqObj.quoteId && !body.allowRevision) {
    return Response.json(
      {
        error: 'Já convertida',
        message: `Esta solicitação já foi convertida no orçamento ${reqObj.quoteNumber || reqObj.quoteId}.`,
      },
      { status: 409 }
    );
  }

  // Must pass administrative pricing / approval validation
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

  // Find or create ERP client using WhatsApp/name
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
    ? {
        ...snapshot,
        capturedAt: now,
        finalPrice,
        discountAmount,
      }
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
  await saveDb(db);
  await writeAuditLog(
    db,
    user.email,
    'Solicitação convertida em orçamento',
    `${reqObj.code} -> ${quoteNumber} (R$ ${finalPrice.toFixed(2)})`,
    tenantId
  );

  return Response.json({ quote: newQuote, request: reqObj }, { status: 201 });
}
