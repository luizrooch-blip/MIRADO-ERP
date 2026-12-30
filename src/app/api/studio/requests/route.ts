import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  computeTenantInventoryAvailability,
  getDb,
  getTenantSettings,
  getTenantStudioConfig,
  matchesTenant,
  resolvePublicTenantId,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  computeInventoryAvailabilityAsync,
  generateEntityId,
  getSupabaseDb,
  getTenantSettingsAsync,
  getTenantStudioConfigAsync,
  mapInventoryRow,
  mapStudioRequestRow,
  recordAuditLogAsync,
  resolvePublicTenantIdAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';
import {
  calculateCreationBom,
  DEFAULT_ROSARY_TEMPLATES,
} from '../../../../lib/studio/catalogHelpers';
import { normalizeBrWhatsapp } from '../../../../lib/studio/whatsapp';
import { validatePublicImageField } from '../../../../lib/security/fileValidation';
import {
  VALID_STUDIO_STATUSES,
  validateStudioStatusTransition,
} from '../../../../lib/studio/workflow';
import type { StudioRequest, StudioRequestStatus } from '../../../../types/studio';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'studio', 'view', ['ADMIN', 'VENDEDOR', 'ESTOQUISTA', 'PRODUÇÃO']);
  if (roleError) return roleError;

  const { searchParams } = new URL(request.url);
  const statusFilter = (searchParams.get('status') || 'all').trim();
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const supabase = getSupabaseDb();

  let tenantRequests: StudioRequest[];
  if (supabase) {
    const { data, error } = await supabase
      .from('studio_requests')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('updated_at', { ascending: false });
    if (error) return supabaseErrorResponse('studio:requests:GET', error);
    tenantRequests = (data || []).map(mapStudioRequestRow);
  } else {
    tenantRequests = db.studioRequests
      .filter((r) => r.tenantId === tenantId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  const counts: Record<string, number> = {
    total: tenantRequests.length,
    pendente_avaliacao: 0,
    em_analise: 0,
    aguardando_informacoes: 0,
    aguardando_precificacao: 0,
    em_precificacao: 0,
    precificacao_concluida: 0,
    orcamento_em_preparacao: 0,
    aprovado_internamente: 0,
    convertido_orcamento: 0,
    orcamento_enviado: 0,
    aguardando_resposta_cliente: 0,
    orcamento_aprovado: 0,
    orcamento_recusado: 0,
    convertida_pedido: 0,
    concluido: 0,
    recusado: 0,
    cancelado: 0,
  };
  tenantRequests.forEach((r) => {
    counts[r.status] = (counts[r.status] || 0) + 1;
  });

  if (searchParams.get('summary') === '1') {
    return Response.json({ counts, pendingBadge: counts.pendente_avaliacao });
  }

  const filtered = tenantRequests.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (!q) return true;
    return (
      r.code.toLowerCase().includes(q) ||
      r.clientName.toLowerCase().includes(q) ||
      r.clientWhatsapp.toLowerCase().includes(q) ||
      r.templateName.toLowerCase().includes(q)
    );
  });

  return Response.json({ requests: filtered, counts, pendingBadge: counts.pendente_avaliacao });
}

export async function POST(request: Request) {
  const db = getDb();
  const body = await request.json().catch(() => ({}));
  const supabase = getSupabaseDb();

  let tenantId: string;
  let studioConfig: any;
  let availableMap: Map<string, number>;
  let inventoryMap = new Map<string, any>();
  let settings: any;

  if (supabase) {
    tenantId = (await resolvePublicTenantIdAsync(body.tenantId || body.atelier)) || 'tenant_atelie_sagrado';
    const [cfg, sett, availRes] = await Promise.all([
      getTenantStudioConfigAsync(db, tenantId),
      getTenantSettingsAsync(db, tenantId),
      computeInventoryAvailabilityAsync(supabase, tenantId),
    ]);
    studioConfig = cfg;
    settings = sett;
    availableMap = availRes.availableMap;
    availRes.inventoryRows.map(mapInventoryRow).forEach((i: any) => inventoryMap.set(i.id, i));
  } else {
    tenantId = resolvePublicTenantId(db, body.tenantId || body.atelier);
    studioConfig = getTenantStudioConfig(db, tenantId);
    settings = getTenantSettings(db, tenantId);
    availableMap = computeTenantInventoryAvailability(db, tenantId);
    db.inventory.filter((i) => matchesTenant(i, tenantId)).forEach((i) => inventoryMap.set(i.id, i));
  }

  if (studioConfig.rules.enabled === false) {
    return Response.json(
      { error: 'Studio Indisponível', message: 'O Studio está temporariamente indisponível.' },
      { status: 403 }
    );
  }

  const clientName = String(body.clientName || '').trim();
  const wa = normalizeBrWhatsapp(String(body.clientWhatsapp || ''));
  if (clientName.length < 2) {
    return Response.json(
      { error: 'Nome obrigatório', message: 'Informe seu nome completo para enviar a proposta.' },
      { status: 400 }
    );
  }
  if (!wa.valid) {
    return Response.json(
      {
        error: 'WhatsApp inválido',
        message: 'Informe um número de WhatsApp válido com DDD (ex.: (11) 99999-9999).',
      },
      { status: 400 }
    );
  }

  const templateId = String(body.templateId || DEFAULT_ROSARY_TEMPLATES[0].id);
  const template =
    studioConfig.templates.find((t: any) => t.id === templateId && t.enabled !== false) ||
    studioConfig.templates.find((t: any) => t.enabled !== false) ||
    DEFAULT_ROSARY_TEMPLATES[0];

  const slots = body.slots && typeof body.slots === 'object' ? body.slots : {};
  const personalization =
    body.personalization && typeof body.personalization === 'object' ? body.personalization : {};

  const bomCalc = calculateCreationBom(
    template,
    slots,
    inventoryMap,
    availableMap,
    studioConfig.materials,
    { ...studioConfig.rules, showPrices: false },
    settings
  );

  const sanitizedOriginalBom = bomCalc.bom.map((item) => ({
    materialId: item.materialId,
    name: item.name,
    code: item.code,
    role: item.role,
    quantity: item.quantity,
    unit: item.unit,
    imageUrl: item.imageUrl,
    cutoutUrl: item.cutoutUrl,
  }));

  const originalPhotoCheck = validatePublicImageField(body.clientPhotoOriginalUrl);
  if (!originalPhotoCheck.ok) {
    return Response.json({ error: 'Imagem inválida', message: originalPhotoCheck.message }, { status: 400 });
  }
  const processedPhotoCheck = validatePublicImageField(body.clientPhotoProcessedUrl);
  if (!processedPhotoCheck.ok) {
    return Response.json({ error: 'Imagem inválida', message: processedPhotoCheck.message }, { status: 400 });
  }
  const previewCheck = validatePublicImageField(body.previewImageUrl);
  if (!previewCheck.ok) {
    return Response.json({ error: 'Prévia inválida', message: previewCheck.message }, { status: 400 });
  }

  const now = new Date().toISOString();
  const year = new Date().getFullYear();
  const rawCreationName =
    typeof body.creationName === 'string' ? body.creationName.trim().slice(0, 60) : '';
  const baseDescription = bomCalc.compositionDescription || `Modelo ${template.name}`;
  const fullDescription =
    rawCreationName && rawCreationName !== 'Minha Personalização'
      ? `${rawCreationName} — ${baseDescription}`
      : baseDescription;

  if (supabase) {
    const { count } = await supabase
      .from('studio_requests')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId);
    const code = `SOL-${year}-${String((count || 0) + 1).padStart(4, '0')}`;
    const reqId = generateEntityId();

    const { error } = await supabase.from('studio_requests').insert({
      id: reqId,
      code,
      tenant_id: tenantId,
      client_name: clientName,
      client_whatsapp: wa.formatted,
      template_id: template.id,
      template_name: template.name,
      original_slots: slots,
      original_bom: sanitizedOriginalBom,
      original_personalization: personalization,
      client_photo_original_path: originalPhotoCheck.value || null,
      client_photo_processed_path: processedPhotoCheck.value || null,
      preview_image_path: previewCheck.value || null,
      composition_description: fullDescription,
      status: 'pendente_avaliacao',
      history: [
        {
          id: 'h_' + generateEntityId().slice(0, 8),
          date: now,
          fromStatus: null,
          toStatus: 'pendente_avaliacao',
          user: clientName,
          note: 'Proposta enviada pelo cliente através do Studio 2D.',
        },
      ],
    });
    if (error) return supabaseErrorResponse('studio:requests:POST', error);

    await supabase.from('notifications').insert({
      id: generateEntityId(),
      tenant_id: tenantId,
      title: `Nova Solicitação ${code}`,
      message: `${clientName} (${wa.formatted}) enviou uma proposta do modelo "${template.name}" para avaliação.`,
      type: 'info',
      is_read: false,
    });

    await recordAuditLogAsync(
      db,
      wa.formatted,
      'Solicitação Studio 2D recebida',
      `Solicitação ${code} criada por ${clientName} (${template.name})`,
      tenantId
    );

    return Response.json(
      {
        code,
        status: 'pendente_avaliacao',
        message:
          'Sua proposta foi enviada com sucesso! Nossa equipe analisará sua personalização e entrará em contato pelo WhatsApp com o orçamento.',
      },
      { status: 201 }
    );
  }

  const count = db.studioRequests.filter((r) => r.tenantId === tenantId).length + 1;
  const code = `SOL-${year}-${String(count).padStart(4, '0')}`;
  const newReq: StudioRequest = {
    id: 'sol_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    code,
    tenantId,
    clientName,
    clientWhatsapp: wa.formatted,
    templateId: template.id,
    templateName: template.name,
    originalSlots: slots,
    originalBom: sanitizedOriginalBom,
    originalPersonalization: personalization,
    clientPhotoOriginalUrl: originalPhotoCheck.value,
    clientPhotoProcessedUrl: processedPhotoCheck.value,
    previewImageUrl: previewCheck.value,
    compositionDescription: fullDescription,
    status: 'pendente_avaliacao',
    history: [
      {
        id: 'h_' + Date.now(),
        date: now,
        fromStatus: null,
        toStatus: 'pendente_avaliacao',
        user: clientName,
        note: 'Proposta enviada pelo cliente através do Studio 2D.',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  db.studioRequests.unshift(newReq);
  db.notifications.unshift({
    id: 'notif_sol_' + Date.now(),
    tenantId,
    title: `Nova Solicitação ${code}`,
    message: `${clientName} (${wa.formatted}) enviou uma proposta do modelo "${template.name}" para avaliação.`,
    type: 'info',
    date: now,
    read: false,
  });
  saveDb(db);
  writeAuditLog(db, wa.formatted, 'Solicitação Studio 2D recebida', `Solicitação ${code} criada por ${clientName} (${template.name})`, tenantId);

  return Response.json(
    {
      code: newReq.code,
      status: newReq.status,
      message:
        'Sua proposta foi enviada com sucesso! Nossa equipe analisará sua personalização e entrará em contato pelo WhatsApp com o orçamento.',
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'studio', 'edit', ['ADMIN', 'VENDEDOR']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const id = String(body.id || '').trim();
  const now = new Date().toISOString();
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: current, error: findErr } = await supabase
      .from('studio_requests')
      .select('*')
      .eq('id', id)
      .eq('tenant_id', tenantId)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('studio:requests:PATCH:find', findErr);
    if (!current) return Response.json({ error: 'Não encontrada', message: 'Solicitação não encontrada.' }, { status: 404 });

    const patch: Record<string, any> = {};
    const hasIncomingSnapshot = Boolean(body.costSnapshot && typeof body.costSnapshot === 'object');
    const hasIncomingQuote = Boolean(typeof body.quoteId === 'string' && body.quoteId.trim());
    const hasIncomingOrder = Boolean(typeof body.orderId === 'string' && body.orderId.trim());

    if (body.status && VALID_STUDIO_STATUSES.has(body.status as StudioRequestStatus)) {
      const check = validateStudioStatusTransition(
        mapStudioRequestRow(current),
        body.status as StudioRequestStatus,
        {
          hasCostSnapshot: hasIncomingSnapshot,
          hasQuoteId: hasIncomingQuote,
          hasOrderId: hasIncomingOrder,
        }
      );
      if (!check.ok) {
        return Response.json(
          { error: 'Transição bloqueada', message: check.reason },
          { status: 400 }
        );
      }
      if (body.status !== current.status) {
        patch.status = body.status;
        patch.history = [
          {
            id: 'h_' + generateEntityId().slice(0, 8),
            date: now,
            fromStatus: current.status,
            toStatus: body.status,
            user: user.email || user.name,
            note: typeof body.statusNote === 'string' ? body.statusNote.trim() : undefined,
          },
          ...(Array.isArray(current.history) ? current.history : []),
        ];
      }
    }
    if (typeof body.assignedTo === 'string') patch.assigned_to = body.assignedTo.trim();
    if (typeof body.internalNotes === 'string') patch.internal_notes = body.internalNotes;
    if (body.adjustedSlots && typeof body.adjustedSlots === 'object') patch.adjusted_slots = body.adjustedSlots;
    if (Array.isArray(body.adjustedBom)) patch.adjusted_bom = body.adjustedBom;
    if (hasIncomingSnapshot) {
      patch.cost_snapshot = { ...body.costSnapshot, capturedAt: now };
    }
    if (hasIncomingQuote) patch.quote_id = body.quoteId.trim();
    if (typeof body.quoteNumber === 'string' && body.quoteNumber.trim()) {
      patch.quote_number = body.quoteNumber.trim();
    }
    if (hasIncomingOrder) patch.order_id = body.orderId.trim();
    if (typeof body.orderNumber === 'string' && body.orderNumber.trim()) {
      patch.order_number = body.orderNumber.trim();
    }

    const { data: updated, error: updErr } = await supabase
      .from('studio_requests')
      .update(patch)
      .eq('id', id)
      .eq('tenant_id', tenantId)
      .select('*')
      .single();
    if (updErr) {
      if (String(updErr.code) === '23514' || String(updErr.message || '').includes('studio_requests_status_check')) {
        return Response.json(
          {
            error: 'MIGRATION_REQUIRED',
            message: 'Execute supabase/migrations/012_studio_request_workflow_statuses.sql no Supabase para habilitar os novos status da Central do Ateliê.',
          },
          { status: 503 }
        );
      }
      return supabaseErrorResponse('studio:requests:PATCH', updErr);
    }

    await recordAuditLogAsync(db, user.email, 'Solicitação Studio atualizada', `${updated.code} atualizada (status: ${updated.status})`, tenantId);
    return Response.json({ request: mapStudioRequestRow(updated) });
  }

  const idx = db.studioRequests.findIndex((r) => r.id === id && r.tenantId === tenantId);
  if (idx === -1) return Response.json({ error: 'Não encontrada', message: 'Solicitação não encontrada.' }, { status: 404 });

  const reqObj = db.studioRequests[idx];
  const hasIncomingSnapshot = Boolean(body.costSnapshot && typeof body.costSnapshot === 'object');
  const hasIncomingQuote = Boolean(typeof body.quoteId === 'string' && body.quoteId.trim());
  const hasIncomingOrder = Boolean(typeof body.orderId === 'string' && body.orderId.trim());

  if (body.status && VALID_STUDIO_STATUSES.has(body.status as StudioRequestStatus)) {
    const check = validateStudioStatusTransition(reqObj, body.status as StudioRequestStatus, {
      hasCostSnapshot: hasIncomingSnapshot,
      hasQuoteId: hasIncomingQuote,
      hasOrderId: hasIncomingOrder,
    });
    if (!check.ok) {
      return Response.json(
        { error: 'Transição bloqueada', message: check.reason },
        { status: 400 }
      );
    }
    if (body.status !== reqObj.status) {
      const prev = reqObj.status;
      reqObj.status = body.status;
      reqObj.history = reqObj.history || [];
      reqObj.history.unshift({
        id: 'h_' + Date.now() + Math.random().toString(36).slice(2, 5),
        date: now,
        fromStatus: prev,
        toStatus: body.status,
        user: user.email || user.name,
        note: typeof body.statusNote === 'string' ? body.statusNote.trim() : undefined,
      });
    }
  }

  if (typeof body.assignedTo === 'string') reqObj.assignedTo = body.assignedTo.trim();
  if (typeof body.internalNotes === 'string') reqObj.internalNotes = body.internalNotes;
  if (body.adjustedSlots && typeof body.adjustedSlots === 'object') reqObj.adjustedSlots = body.adjustedSlots;
  if (Array.isArray(body.adjustedBom)) reqObj.adjustedBom = body.adjustedBom;
  if (hasIncomingSnapshot) {
    reqObj.costSnapshot = { ...body.costSnapshot, capturedAt: now };
  }
  if (hasIncomingQuote) reqObj.quoteId = body.quoteId.trim();
  if (typeof body.quoteNumber === 'string' && body.quoteNumber.trim()) {
    reqObj.quoteNumber = body.quoteNumber.trim();
  }
  if (hasIncomingOrder) reqObj.orderId = body.orderId.trim();
  if (typeof body.orderNumber === 'string' && body.orderNumber.trim()) {
    reqObj.orderNumber = body.orderNumber.trim();
  }
  reqObj.updatedAt = now;

  db.studioRequests[idx] = reqObj;
  saveDb(db);
  writeAuditLog(db, user.email, 'Solicitação Studio atualizada', `${reqObj.code} atualizada (status: ${reqObj.status})`, tenantId);
  return Response.json({ request: reqObj });
}
