import {
  authenticateRequest,
  checkPermission,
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
  calculateCreationBom,
  DEFAULT_ROSARY_TEMPLATES,
} from '../../../../lib/studio/catalogHelpers';
import { normalizeBrWhatsapp } from '../../../../lib/studio/whatsapp';
import { validatePublicImageField } from '../../../../lib/security/fileValidation';
import type { StudioRequest, StudioRequestStatus } from '../../../../types/studio';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set<StudioRequestStatus>([
  'pendente_avaliacao',
  'em_analise',
  'aguardando_informacoes',
  'em_precificacao',
  'aprovado_internamente',
  'convertido_orcamento',
  'orcamento_enviado',
  'concluido',
  'recusado',
  'cancelado',
]);

function nextRequestCode(db: Awaited<ReturnType<typeof getDb>>, tenantId: string): string {
  const year = new Date().getFullYear();
  const count = db.studioRequests.filter((r) => r.tenantId === tenantId).length + 1;
  return `SOL-${year}-${String(count).padStart(4, '0')}`;
}

/**
 * GET — Admin central listing (authenticated, tenant-isolated).
 * Supports ?status=, ?q=, ?summary=1 for sidebar pending badge.
 */
export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'studio', 'view', ['ADMIN', 'VENDEDOR', 'ESTOQUISTA', 'PRODUÇÃO']);
  if (roleError) return roleError;

  const { searchParams } = new URL(request.url);
  const statusFilter = (searchParams.get('status') || 'all').trim();
  const q = (searchParams.get('q') || '').trim().toLowerCase();

  const tenantRequests = db.studioRequests
    .filter((r) => r.tenantId === tenantId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const counts = {
    total: tenantRequests.length,
    pendente_avaliacao: 0,
    em_analise: 0,
    aguardando_informacoes: 0,
    em_precificacao: 0,
    aprovado_internamente: 0,
    convertido_orcamento: 0,
    orcamento_enviado: 0,
    concluido: 0,
    recusado: 0,
    cancelado: 0,
  };
  tenantRequests.forEach((r) => {
    counts[r.status] = (counts[r.status] || 0) + 1;
  });

  if (searchParams.get('summary') === '1') {
    return Response.json({
      counts,
      pendingBadge: counts.pendente_avaliacao,
    });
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

  return Response.json({
    requests: filtered,
    counts,
    pendingBadge: counts.pendente_avaliacao,
  });
}

/**
 * POST — Public client proposal submission (NO login required, ONLY Name + WhatsApp).
 * Does NOT expose prices, costs, suppliers or stock quantities back to the client.
 */
export async function POST(request: Request) {
  const db = await getDb();
  const body = await request.json().catch(() => ({}));
  const tenantId = resolvePublicTenantId(db, body.tenantId || body.atelier);
  const studioConfig = getTenantStudioConfig(db, tenantId);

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
    studioConfig.templates.find((t) => t.id === templateId && t.enabled !== false) ||
    studioConfig.templates.find((t) => t.enabled !== false) ||
    DEFAULT_ROSARY_TEMPLATES[0];

  const slots = body.slots && typeof body.slots === 'object' ? body.slots : {};
  const personalization =
    body.personalization && typeof body.personalization === 'object' ? body.personalization : {};

  const availableMap = computeTenantInventoryAvailability(db, tenantId);
  const inventoryMap = new Map<string, any>();
  db.inventory.filter((i) => matchesTenant(i, tenantId)).forEach((i) => inventoryMap.set(i.id, i));
  const settings = getTenantSettings(db, tenantId);

  // Compute BOM internally for admin traceability (stripped of prices in public response!)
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
    return Response.json(
      { error: 'Imagem inválida', message: originalPhotoCheck.message },
      { status: 400 }
    );
  }
  const processedPhotoCheck = validatePublicImageField(body.clientPhotoProcessedUrl);
  if (!processedPhotoCheck.ok) {
    return Response.json(
      { error: 'Imagem inválida', message: processedPhotoCheck.message },
      { status: 400 }
    );
  }
  const previewCheck = validatePublicImageField(body.previewImageUrl);
  if (!previewCheck.ok) {
    return Response.json(
      { error: 'Prévia inválida', message: previewCheck.message },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const code = nextRequestCode(db, tenantId);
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
    compositionDescription: bomCalc.compositionDescription || `Modelo ${template.name}`,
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

  // Single persistent notification for the administrator (never duplicated on updates)
  db.notifications.unshift({
    id: 'notif_sol_' + Date.now(),
    tenantId,
    title: `Nova Solicitação ${code}`,
    message: `${clientName} (${wa.formatted}) enviou uma proposta do modelo "${template.name}" para avaliação.`,
    type: 'info',
    date: now,
    read: false,
  });

  await saveDb(db);
  await writeAuditLog(
    db,
    wa.formatted,
    'Solicitação Studio 2D recebida',
    `Solicitação ${code} criada por ${clientName} (${template.name})`,
    tenantId
  );

  // Public confirmation only — NO price, NO internal stock, NO supplier cost!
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

/**
 * PATCH — Administrative evaluation (status change, notes, assignment, adjusted composition).
 * Preserves originalSlots/originalBom untouched for full traceability.
 */
export async function PATCH(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'studio', 'edit', ['ADMIN', 'VENDEDOR']);
  if (roleError) return roleError;

  const body = await request.json().catch(() => ({}));
  const id = String(body.id || '').trim();
  const idx = db.studioRequests.findIndex((r) => r.id === id && r.tenantId === tenantId);
  if (idx === -1) {
    return Response.json({ error: 'Não encontrada', message: 'Solicitação não encontrada.' }, { status: 404 });
  }

  const reqObj = db.studioRequests[idx];
  const now = new Date().toISOString();

  if (body.status && VALID_STATUSES.has(body.status) && body.status !== reqObj.status) {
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

  if (typeof body.assignedTo === 'string') reqObj.assignedTo = body.assignedTo.trim();
  if (typeof body.internalNotes === 'string') reqObj.internalNotes = body.internalNotes;
  if (body.adjustedSlots && typeof body.adjustedSlots === 'object') {
    reqObj.adjustedSlots = body.adjustedSlots;
  }
  if (Array.isArray(body.adjustedBom)) {
    reqObj.adjustedBom = body.adjustedBom;
  }
  if (body.costSnapshot && typeof body.costSnapshot === 'object') {
    reqObj.costSnapshot = {
      ...body.costSnapshot,
      capturedAt: now,
    };
  }
  reqObj.updatedAt = now;

  db.studioRequests[idx] = reqObj;
  await saveDb(db);
  await writeAuditLog(
    db,
    user.email,
    'Solicitação Studio atualizada',
    `${reqObj.code} atualizada (status: ${reqObj.status})`,
    tenantId
  );

  return Response.json({ request: reqObj });
}
