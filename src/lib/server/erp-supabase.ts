import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseAdminClient } from '../supabase/admin';
import { DEFAULT_ROSARY_TEMPLATES, DEFAULT_STUDIO_RULES } from '../studio/catalogHelpers';
import {
  decryptField,
  encryptField,
  getTenantPaymentConfig,
  getTenantSettings,
  getTenantStudioConfig,
  saveDb,
  writeAuditLog,
  type ErpDatabaseSchema,
} from './erp-backend';
import type { StudioRequest, StudioTenantConfig } from '../../types/studio';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

/**
 * Deterministically converts an ERP string ID (e.g. "inv_1798586236181") into a
 * valid RFC-4122 UUID scoped to the tenant so Postgres UUID primary keys never
 * fail with 22P02 while preserving idempotent upserts across repeated syncs.
 */
export function resolveSupabaseUuid(tenantId: string, rawId: string): string {
  const trimmed = String(rawId || '').trim();
  if (isUuid(trimmed)) return trimmed;
  const hash = crypto
    .createHash('sha256')
    .update(`mirado:${tenantId}:${trimmed}`)
    .digest();
  // Set version 5 (0101) and RFC-4122 variant (10xx)
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function getSupabaseDb(): SupabaseClient | null {
  return createSupabaseAdminClient();
}

/**
 * Generates an RFC-4122 UUID string, compatible with both TEXT and UUID primary keys in Postgres.
 */
export function generateEntityId(): string {
  return crypto.randomUUID();
}

export function isMissingTableOrColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

export function supabaseErrorResponse(context: string, err: { code?: string; message?: string }): Response {
  console.error(`[supabase:${context}]`, err.code || '', err.message || err);
  if (isMissingTableOrColumnError(err)) {
    return Response.json(
      {
        error: 'MIGRATION_REQUIRED',
        message: `Schema do Supabase desatualizado em "${context}". Execute supabase/migrations/011_erp_core_tables_and_rls.sql (ou MIRADO_SETUP_COMPLETO.sql) no SQL Editor do Supabase.`,
        details: err.message,
      },
      { status: 503 }
    );
  }
  return Response.json(
    { error: 'DatabaseError', message: `Erro no banco de dados (${context}): ${err.message}` },
    { status: 500 }
  );
}

const DEFAULT_SETTINGS = {
  companyName: '',
  logo: '',
  cnpj: '',
  phone: '',
  address: '',
  defaultMarginPercent: 50,
  indirectCosts: 0,
  laborHourlyRate: 0,
  theme: 'light',
  language: 'pt-BR',
  notificationsEnabled: true,
};

const DEFAULT_PAYMENT_CONFIG = {
  enabled: false,
  gateway: 'pix_bacen',
  pixKey: '',
  autoReconcile: true,
  sandbox: false,
};

// =============================================================================
// ROW MAPPERS (snake_case Postgres <-> camelCase ERP API Contract)
// =============================================================================

export function mapTenantRow(row: any) {
  const settings = row.settings && typeof row.settings === 'object' ? row.settings : {};
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    document: row.document || '',
    razaoSocial: row.razao_social || '',
    nomeFantasia: row.nome_fantasia || row.name,
    email: row.email || '',
    phone: row.phone || '',
    address: row.address || '',
    primaryColor: row.primary_color || '#B88E4A',
    planId: row.plan_id || 'basic',
    status: row.status || 'trial',
    ownerId: row.owner_id || '',
    settings,
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
  };
}

export function mapAtelierRow(row: any) {
  return {
    id: row.id,
    organizationId: row.tenant_id,
    tenantId: row.tenant_id,
    name: row.name,
    code: row.code,
    slug: row.slug || undefined,
    address: row.address || '',
    phone: row.phone || '',
    managerId: row.manager_id || undefined,
    operatorIds: Array.isArray(row.operator_ids) ? row.operator_ids : [],
    isActive: row.is_active !== false,
    notes: row.notes || '',
    createdAt: row.created_at,
  };
}

export function mapClientRow(row: any) {
  const addr = row.address && typeof row.address === 'object' ? row.address : {};
  const decryptedPhone = row.phone ? decryptField(row.phone) : '';
  const decryptedCpf = row.cpf ? decryptField(row.cpf) : '';
  const decryptedCnpj = row.cnpj ? decryptField(row.cnpj) : '';
  const fallbackDoc = row.document ? decryptField(row.document) : '';
  return {
    id: row.id,
    tenantId: row.tenant_id,
    type: row.type || 'PF',
    name: row.name,
    cpf: decryptedCpf || (row.type === 'PF' ? fallbackDoc : ''),
    cnpj: decryptedCnpj || (row.type === 'PJ' ? fallbackDoc : ''),
    email: row.email || '',
    phone: decryptedPhone,
    whatsapp: row.whatsapp || '',
    cep: row.cep || addr.cep || '',
    street: row.street || addr.street || '',
    number: row.number || addr.number || '',
    complement: row.complement || addr.complement || '',
    neighborhood: row.neighborhood || addr.neighborhood || '',
    city: row.city || addr.city || '',
    state: row.state || addr.state || '',
    responsavel: row.responsavel || '',
    nomeFantasia: row.nome_fantasia || '',
    notes: row.notes || '',
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
  };
}

export function toClientRow(input: Record<string, any>, tenantId: string, id?: string) {
  const type = input.type || 'PF';
  const encCpf = input.cpf ? encryptField(String(input.cpf)) : null;
  const encCnpj = input.cnpj ? encryptField(String(input.cnpj)) : null;
  const encPhone = input.phone ? encryptField(String(input.phone)) : null;
  return {
    ...(id ? { id } : {}),
    tenant_id: tenantId,
    type,
    name: String(input.name || ''),
    document: type === 'PJ' ? encCnpj : encCpf,
    cpf: encCpf,
    cnpj: encCnpj,
    email: String(input.email || ''),
    phone: encPhone,
    whatsapp: input.whatsapp || '',
    address: {
      cep: input.cep || '',
      street: input.street || '',
      number: input.number || '',
      complement: input.complement || '',
      neighborhood: input.neighborhood || '',
      city: input.city || '',
      state: input.state || '',
    },
    cep: input.cep || '',
    street: input.street || '',
    number: input.number || '',
    complement: input.complement || '',
    neighborhood: input.neighborhood || '',
    city: input.city || '',
    state: input.state || '',
    responsavel: input.responsavel || '',
    nome_fantasia: input.nomeFantasia || '',
    notes: input.notes || '',
  };
}

export function mapInventoryRow(row: any) {
  return {
    id: row.erp_id || row.id,
    tenantId: row.tenant_id,
    code: row.code || '',
    name: row.name,
    category: row.category || 'Outros',
    description: row.description || '',
    supplier: row.supplier || '',
    unit: row.unit || row.stock_unit || 'unidade',
    purchaseUnit: row.purchase_unit || row.unit || 'unidade',
    stockUnit: row.stock_unit || row.unit || 'unidade',
    consumptionUnit: row.consumption_unit || row.unit || 'unidade',
    packageQty: Number(row.package_qty ?? 1),
    packageWeightG: Number(row.package_weight_g ?? 0),
    conversionFactor: Number(row.conversion_factor ?? 1),
    weightG: Number(row.weight_g ?? 0),
    quantity: Number(row.quantity ?? 0),
    reserved: Number(row.reserved ?? 0),
    available: row.available !== null && row.available !== undefined ? Number(row.available) : undefined,
    minQuantity: Number(row.min_quantity ?? 0),
    reorderPoint: row.reorder_point !== null && row.reorder_point !== undefined ? Number(row.reorder_point) : undefined,
    unitValue: Number(row.unit_value ?? 0),
    averageCost: row.average_cost !== null && row.average_cost !== undefined ? Number(row.average_cost) : undefined,
    quantityOrigin: row.quantity_origin || undefined,
    conversionFactorOrigin: row.conversion_factor_origin || undefined,
    purchasePrice: row.purchase_price !== null && row.purchase_price !== undefined ? Number(row.purchase_price) : undefined,
    freightCost: row.freight_cost !== null && row.freight_cost !== undefined ? Number(row.freight_cost) : undefined,
    discountCost: row.discount_cost !== null && row.discount_cost !== undefined ? Number(row.discount_cost) : undefined,
    taxCost: row.tax_cost !== null && row.tax_cost !== undefined ? Number(row.tax_cost) : undefined,
    additionalExpenses: row.additional_expenses !== null && row.additional_expenses !== undefined ? Number(row.additional_expenses) : undefined,
    totalAcquisitionCost: row.total_acquisition_cost !== null && row.total_acquisition_cost !== undefined ? Number(row.total_acquisition_cost) : undefined,
    calcMethod: row.calc_method || 'fixed',
    materialType: row.material_type || '',
    dimensions: row.dimensions || '',
    imageUrl: row.image_url || '',
    purchaseUrl: row.purchase_url || '',
    notes: row.notes || '',
    movements: Array.isArray(row.movements) ? row.movements : [],
    status: row.status || 'active',
    isDeleted: Boolean(row.is_deleted),
    deletedAt: row.deleted_at || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProductRow(row: any) {
  return {
    id: row.erp_id || row.id,
    tenantId: row.tenant_id,
    sku: row.sku || '',
    name: row.name,
    category: row.category || 'Outros',
    description: row.description || '',
    image: row.image || '',
    productionTimeMin: Number(row.production_time_min ?? 0),
    finalWeightG: Number(row.final_weight_g ?? 0),
    sellingPrice: Number(row.selling_price ?? 0),
    composition: Array.isArray(row.composition) ? row.composition : [],
    lossPercent: row.loss_percent !== null && row.loss_percent !== undefined ? Number(row.loss_percent) : undefined,
    laborHourlyRate: row.labor_hourly_rate !== null && row.labor_hourly_rate !== undefined ? Number(row.labor_hourly_rate) : undefined,
    costEmbalagem: row.cost_embalagem !== null && row.cost_embalagem !== undefined ? Number(row.cost_embalagem) : undefined,
    costEnergia: row.cost_energia !== null && row.cost_energia !== undefined ? Number(row.cost_energia) : undefined,
    costFerramentas: row.cost_ferramentas !== null && row.cost_ferramentas !== undefined ? Number(row.cost_ferramentas) : undefined,
    costOperacional: row.cost_operacional !== null && row.cost_operacional !== undefined ? Number(row.cost_operacional) : undefined,
    targetMarginPercent: row.target_margin_percent !== null && row.target_margin_percent !== undefined ? Number(row.target_margin_percent) : undefined,
    paymentVariations: Array.isArray(row.payment_variations) ? row.payment_variations : undefined,
    status: row.status || 'active',
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapQuoteRow(row: any) {
  return {
    id: row.erp_id || row.id,
    tenantId: row.tenant_id,
    quoteNumber: row.quote_number || undefined,
    clientId: row.client_id || undefined,
    clientName: row.client_name,
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal ?? 0),
    discount: Number(row.discount ?? 0),
    shipping: Number(row.shipping ?? 0),
    total: Number(row.total ?? 0),
    status: row.status || 'pending',
    date: row.date || (row.created_at ? String(row.created_at).slice(0, 10) : ''),
    validUntil: row.valid_until || undefined,
    notes: row.notes || undefined,
    source: row.source || undefined,
    studioCreationId: row.studio_creation_id || undefined,
    studioShareSlug: row.studio_share_slug || undefined,
    studioRequestId: row.studio_request_id || undefined,
    studioRequestCode: row.studio_request_code || undefined,
    costSnapshot: row.cost_snapshot || undefined,
    productionDays: row.production_days !== null && row.production_days !== undefined ? Number(row.production_days) : undefined,
    snapshot: row.snapshot || undefined,
    convertedOrderId: row.converted_order_id || undefined,
    convertedOrderNumber: row.converted_order_number || undefined,
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapOrderRow(row: any) {
  const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  return {
    ...meta,
    id: row.id,
    tenantId: row.tenant_id,
    orderNumber: row.order_number,
    originQuoteId: row.origin_quote_id || undefined,
    originQuoteCode: row.origin_quote_code || undefined,
    clientId: row.client_id || undefined,
    clientName: row.client_name,
    items: Array.isArray(row.items) ? row.items : [],
    totalValue: Number(row.total_value ?? 0),
    status: row.status || 'received',
    priority: row.priority || 'Média',
    responsible: row.responsible || undefined,
    date: row.date || (row.created_at ? String(row.created_at).slice(0, 10) : ''),
    dueDate: row.due_date || undefined,
    productionProgress: Number(row.production_progress ?? 0),
    timeline: Array.isArray(row.timeline) ? row.timeline : [],
    isArchived: Boolean(row.is_archived),
    archivedAt: row.archived_at || undefined,
    isCancelled: Boolean(row.is_cancelled),
    cancelledAt: row.cancelled_at || undefined,
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProductionTaskRow(row: any) {
  const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  return {
    ...meta,
    id: row.id,
    tenantId: row.tenant_id,
    orderId: row.order_id || undefined,
    orderNumber: row.order_number || undefined,
    productId: row.product_id || undefined,
    productName: row.product_name,
    status: row.status || 'todo',
    responsible: row.responsible || 'Equipe de Produção',
    startDate: row.start_date || null,
    endDate: row.end_date || null,
    timeSpentMinutes: Number(row.time_spent_minutes ?? 0),
    totalEstimatedMinutes: Number(row.total_estimated_minutes ?? 60),
    isCancelled: Boolean(row.is_cancelled),
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTransactionRow(row: any) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    type: row.type || 'expense',
    category: row.category,
    contactName: row.contact_name || '',
    value: Number(row.value ?? 0),
    date: row.occurred_on || (row.created_at ? String(row.created_at).slice(0, 10) : ''),
    paymentMethod: row.payment_method || 'pix',
    notes: row.notes || '',
    reconciled: Boolean(row.reconciled),
    reconciledToId: row.reconciled_to_id || undefined,
    reconciledToType: row.reconciled_to_type || undefined,
    reconciledToNumber: row.reconciled_to_number || undefined,
    payableId: row.payable_id || undefined,
    receivableId: row.receivable_id || undefined,
    chargeId: row.charge_id || undefined,
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
  };
}

export function mapPayableRow(row: any) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    description: row.description,
    supplierName: row.supplier_name,
    category: row.category || 'Compra de Materiais',
    issueDate: row.issue_date,
    dueDate: row.due_date,
    amount: Number(row.amount ?? 0),
    paidAmount: Number(row.paid_amount ?? 0),
    installmentNumber: Number(row.installment_number ?? 1),
    totalInstallments: Number(row.total_installments ?? 1),
    status: row.status || 'pending',
    paymentDate: row.payment_date || undefined,
    paymentMethod: row.payment_method || undefined,
    barcode: row.barcode || '',
    pixKey: row.pix_key || '',
    notes: row.notes || '',
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
  };
}

export function mapReceivableRow(row: any) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    description: row.description,
    clientName: row.client_name,
    clientId: row.client_id || undefined,
    orderId: row.order_id || undefined,
    orderNumber: row.order_number || undefined,
    category: row.category || 'Venda de Produtos',
    issueDate: row.issue_date,
    dueDate: row.due_date,
    amount: Number(row.amount ?? 0),
    receivedAmount: Number(row.received_amount ?? 0),
    installmentNumber: Number(row.installment_number ?? 1),
    totalInstallments: Number(row.total_installments ?? 1),
    status: row.status || 'pending',
    receiptDate: row.receipt_date || undefined,
    paymentMethod: row.payment_method || undefined,
    paymentLink: row.payment_link || undefined,
    gatewayChargeId: row.gateway_charge_id || undefined,
    pixCopyPaste: row.pix_copy_paste || undefined,
    notes: row.notes || '',
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
  };
}

export function mapPaymentChargeRow(row: any) {
  const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  return {
    ...meta,
    id: row.id,
    tenantId: row.tenant_id,
    orderId: row.order_id || undefined,
    receivableId: row.receivable_id || undefined,
    customerName: row.customer_name,
    customerDocument: row.customer_document || '',
    amount: Number(row.amount ?? 0),
    method: row.method || 'pix',
    status: row.status || 'pending',
    provider: row.provider || 'pix_bacen',
    gatewayName: row.gateway_name || row.provider || 'pix_bacen',
    pixCopyPaste: row.pix_copy_paste || undefined,
    installments: Number(row.installments ?? 1),
    externalSessionId: row.external_session_id || undefined,
    idempotencyKey: row.idempotency_key || undefined,
    paidAt: row.paid_at || undefined,
    refundedAt: row.refunded_at || undefined,
    refundReason: row.refund_reason || undefined,
    webhookReceivedAt: row.webhook_received_at || undefined,
    createdAt: row.created_at,
  };
}

export function mapNotificationRow(row: any) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    title: row.title,
    message: row.message,
    type: row.type || 'info',
    read: Boolean(row.is_read),
    link: row.link || undefined,
    entityType: row.entity_type || undefined,
    entityId: row.entity_id || undefined,
    requiredModule: row.required_module || undefined,
    dedupeKey: row.dedupe_key || undefined,
    date: row.created_at,
    createdAt: row.created_at,
  };
}

export function mapAuditLogRow(row: any) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    user: row.actor_email,
    action: row.action,
    module: row.module || 'system',
    details: row.details || '',
    timestamp: row.created_at,
  };
}

export function mapStudioRequestRow(row: any): StudioRequest {
  return {
    id: row.id,
    code: row.code,
    tenantId: row.tenant_id,
    clientName: row.client_name,
    clientWhatsapp: row.client_whatsapp,
    templateId: row.template_id,
    templateName: row.template_name,
    originalSlots: row.original_slots || {},
    originalBom: Array.isArray(row.original_bom) ? row.original_bom : [],
    originalPersonalization: row.original_personalization || {},
    adjustedSlots: row.adjusted_slots || undefined,
    adjustedBom: Array.isArray(row.adjusted_bom) ? row.adjusted_bom : undefined,
    clientPhotoOriginalUrl: row.client_photo_original_path || undefined,
    clientPhotoProcessedUrl: row.client_photo_processed_path || undefined,
    previewImageUrl: row.preview_image_path || undefined,
    compositionDescription: row.composition_description || '',
    status: row.status,
    assignedTo: row.assigned_to || undefined,
    internalNotes: row.internal_notes || undefined,
    costSnapshot: row.cost_snapshot || undefined,
    quoteId: row.quote_id || undefined,
    quoteNumber: row.quote_number || undefined,
    orderId: row.order_id || undefined,
    orderNumber: row.order_number || undefined,
    history: Array.isArray(row.history) ? row.history : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapStudioCreationRow(row: any) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    shareSlug: row.share_slug,
    studioClientId: row.studio_client_id || undefined,
    erpClientId: row.erp_client_id || undefined,
    clientName: row.client_name || undefined,
    clientEmail: row.client_email || undefined,
    name: row.name,
    templateId: row.template_id,
    templateName: row.template_name,
    constructionMode: row.construction_mode,
    metalTier: row.metal_tier,
    slots: row.slots || {},
    personalization: row.personalization || {},
    bomSummary: Array.isArray(row.bom_summary) ? row.bom_summary : [],
    costBreakdown: row.cost_breakdown || undefined,
    estimatedPrice: row.estimated_price != null ? Number(row.estimated_price) : undefined,
    estimatedWeightG: Number(row.estimated_weight_g ?? 0),
    compositionDescription: row.composition_description || '',
    previewImageUrl: row.preview_image_path || undefined,
    version: Number(row.version ?? 1),
    status: row.status,
    quoteId: row.quote_id || undefined,
    orderId: row.order_id || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// =============================================================================
// SHARED ASYNC HELPERS (Audit, Settings, PaymentConfig, StudioConfig, BOM)
// =============================================================================

export async function recordAuditLogAsync(
  db: ErpDatabaseSchema,
  actorEmail: string,
  action: string,
  details: string,
  tenantId: string
): Promise<void> {
  const supabase = getSupabaseDb();
  if (supabase) {
    const { error } = await supabase.from('audit_logs').insert({
      id: generateEntityId(),
      tenant_id: tenantId,
      actor_email: actorEmail || 'sistema@mirado',
      action,
      details,
    });
    if (error) {
      console.error('[supabase:audit_logs] Falha ao registrar log:', error.message);
    }
    return;
  }
  writeAuditLog(db, actorEmail, action, details, tenantId);
}

export async function getTenantSettingsAsync(db: ErpDatabaseSchema, tenantId: string): Promise<any> {
  const supabase = getSupabaseDb();
  if (!supabase) return getTenantSettings(db, tenantId);

  const [{ data: ts }, { data: tenant }] = await Promise.all([
    supabase.from('tenant_settings').select('settings').eq('tenant_id', tenantId).maybeSingle(),
    supabase.from('tenants').select('name, nome_fantasia, document, phone, address, settings').eq('id', tenantId).maybeSingle(),
  ]);

  const stored = (ts?.settings && typeof ts.settings === 'object' ? ts.settings : null) ||
    (tenant?.settings && typeof tenant.settings === 'object' ? tenant.settings : {});

  return {
    ...DEFAULT_SETTINGS,
    companyName: tenant?.nome_fantasia || tenant?.name || DEFAULT_SETTINGS.companyName,
    cnpj: tenant?.document || '',
    phone: tenant?.phone || '',
    address: tenant?.address || '',
    ...stored,
  };
}

export async function updateTenantSettingsAsync(
  db: ErpDatabaseSchema,
  tenantId: string,
  patch: Record<string, any>
): Promise<any> {
  const supabase = getSupabaseDb();
  if (!supabase) {
    const updated = { ...getTenantSettings(db, tenantId), ...patch };
    db.tenantSettings = db.tenantSettings || {};
    db.tenantSettings[tenantId] = updated;
    saveDb(db);
    return updated;
  }

  const current = await getTenantSettingsAsync(db, tenantId);
  const updated = { ...current, ...patch };
  const { error } = await supabase.from('tenant_settings').upsert(
    {
      tenant_id: tenantId,
      settings: updated,
    },
    { onConflict: 'tenant_id' }
  );
  if (error) {
    throw error;
  }

  const tenantPatch: Record<string, any> = { settings: updated };
  if (patch.nomeFantasia || patch.companyName) {
    tenantPatch.name = patch.nomeFantasia || patch.companyName;
    if (patch.nomeFantasia !== undefined) tenantPatch.nome_fantasia = patch.nomeFantasia;
    if (patch.razaoSocial !== undefined || patch.companyName !== undefined) {
      tenantPatch.razao_social = patch.razaoSocial || patch.companyName;
    }
  }
  if (patch.cnpj !== undefined) tenantPatch.document = patch.cnpj;
  if (patch.address !== undefined) tenantPatch.address = patch.address;
  if (patch.phone !== undefined) tenantPatch.phone = patch.phone;
  if (patch.email !== undefined) tenantPatch.email = patch.email;
  if (patch.primaryColor !== undefined) tenantPatch.primary_color = patch.primaryColor;

  await supabase.from('tenants').update(tenantPatch).eq('id', tenantId);
  return updated;
}

export async function getTenantPaymentConfigAsync(db: ErpDatabaseSchema, tenantId: string) {
  const supabase = getSupabaseDb();
  if (!supabase) return getTenantPaymentConfig(db, tenantId);

  const { data } = await supabase
    .from('tenant_settings')
    .select('payment_config')
    .eq('tenant_id', tenantId)
    .maybeSingle();

  if (data?.payment_config && typeof data.payment_config === 'object') {
    return { ...DEFAULT_PAYMENT_CONFIG, ...data.payment_config };
  }
  return { ...DEFAULT_PAYMENT_CONFIG };
}

export async function updateTenantPaymentConfigAsync(
  db: ErpDatabaseSchema,
  tenantId: string,
  patch: Record<string, any>
) {
  const supabase = getSupabaseDb();
  if (!supabase) {
    const current = getTenantPaymentConfig(db, tenantId);
    const updated = { ...current, ...patch };
    db.tenantPaymentConfigs = db.tenantPaymentConfigs || {};
    db.tenantPaymentConfigs[tenantId] = updated;
    saveDb(db);
    return updated;
  }

  const current = await getTenantPaymentConfigAsync(db, tenantId);
  const updated = { ...current, ...patch };
  const { error } = await supabase.from('tenant_settings').upsert(
    {
      tenant_id: tenantId,
      payment_config: updated,
    },
    { onConflict: 'tenant_id' }
  );
  if (error) throw error;
  return updated;
}

export async function getTenantStudioConfigAsync(
  db: ErpDatabaseSchema,
  tenantId: string
): Promise<StudioTenantConfig> {
  const supabase = getSupabaseDb();
  if (!supabase) return getTenantStudioConfig(db, tenantId);

  const { data } = await supabase
    .from('studio_configs')
    .select('materials, templates, rules')
    .eq('tenant_id', tenantId)
    .maybeSingle();

  return {
    materials: data?.materials && typeof data.materials === 'object' ? { ...data.materials } : {},
    templates:
      Array.isArray(data?.templates) && data.templates.length > 0
        ? data.templates
        : DEFAULT_ROSARY_TEMPLATES.map((t) => ({ ...t })),
    rules: {
      ...DEFAULT_STUDIO_RULES,
      ...(data?.rules && typeof data.rules === 'object' ? data.rules : {}),
    },
  };
}

export async function updateTenantStudioConfigAsync(
  db: ErpDatabaseSchema,
  tenantId: string,
  patch: Partial<StudioTenantConfig>
): Promise<StudioTenantConfig> {
  const supabase = getSupabaseDb();
  if (!supabase) {
    const current = getTenantStudioConfig(db, tenantId);
    const updated: StudioTenantConfig = {
      materials: patch.materials ? { ...current.materials, ...patch.materials } : current.materials,
      templates: patch.templates ?? current.templates,
      rules: patch.rules ? { ...current.rules, ...patch.rules } : current.rules,
    };
    db.studioConfigs = db.studioConfigs || {};
    db.studioConfigs[tenantId] = updated;
    saveDb(db);
    return updated;
  }

  const current = await getTenantStudioConfigAsync(db, tenantId);
  const updated: StudioTenantConfig = {
    materials: patch.materials ? { ...current.materials, ...patch.materials } : current.materials,
    templates: patch.templates ?? current.templates,
    rules: patch.rules ? { ...current.rules, ...patch.rules } : current.rules,
  };
  const { error } = await supabase.from('studio_configs').upsert(
    {
      tenant_id: tenantId,
      materials: updated.materials,
      templates: updated.templates,
      rules: updated.rules,
    },
    { onConflict: 'tenant_id' }
  );
  if (error) throw error;
  return updated;
}

export async function computeInventoryAvailabilityAsync(
  supabase: SupabaseClient,
  tenantId: string,
  excludeQuoteId?: string
): Promise<{ availableMap: Map<string, number>; inventoryRows: any[]; productMap: Map<string, any> }> {
  const [{ data: invRows }, { data: prodRows }, { data: quoteRows }] = await Promise.all([
    supabase
      .from('inventory_items')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false),
    supabase
      .from('products')
      .select('id, erp_id, composition')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false),
    supabase
      .from('quotes')
      .select('id, erp_id, status, items')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .in('status', ['pending', 'analysis', 'approved']),
  ]);

  const inventoryRows = invRows || [];
  const productMap = new Map<string, any>();
  (prodRows || []).forEach((p: any) => {
    productMap.set(p.id, p);
    if (p.erp_id) productMap.set(p.erp_id, p);
  });

  const reservedMap = new Map<string, number>();
  (quoteRows || [])
    .filter((q: any) => q.id !== excludeQuoteId && q.erp_id !== excludeQuoteId)
    .forEach((q: any) => {
      (Array.isArray(q.items) ? q.items : []).forEach((qi: any) => {
        const comp = Array.isArray(qi.customComposition)
          ? qi.customComposition
          : productMap.get(qi.productId)?.composition || [];
        comp.forEach((c: any) => {
          if (!c.materialId) return;
          const prev = reservedMap.get(c.materialId) || 0;
          reservedMap.set(c.materialId, prev + (Number(c.quantity) || 0) * (Number(qi.quantity) || 1));
        });
      });
    });

  const availableMap = new Map<string, number>();
  inventoryRows.forEach((item: any) => {
    const erpKey = item.erp_id || item.id;
    const quoteReserved = Math.max(
      reservedMap.get(item.id) || 0,
      reservedMap.get(erpKey) || 0
    );
    const storedReserved = excludeQuoteId ? 0 : Number(item.reserved || 0);
    const effectiveReserved = Math.max(quoteReserved, storedReserved);
    const qty = Number(item.quantity || 0);
    const avail = Math.max(0, Number((qty - effectiveReserved).toFixed(2)));
    availableMap.set(item.id, avail);
    if (item.erp_id) availableMap.set(item.erp_id, avail);
  });

  return { availableMap, inventoryRows, productMap };
}

export async function nextOrderNumberAsync(
  supabase: SupabaseClient,
  tenantId: string,
  year?: string
): Promise<string> {
  const targetYear = year || new Date().toISOString().slice(0, 4);
  const prefix = `PED-${targetYear}-`;
  const { data } = await supabase
    .from('orders')
    .select('order_number')
    .eq('tenant_id', tenantId)
    .like('order_number', `${prefix}%`);

  let maxSeq = 0;
  (data || []).forEach((row: any) => {
    const num = String(row.order_number || '');
    if (num.startsWith(prefix)) {
      const parsed = parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
    }
  });
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export async function resolvePublicTenantIdAsync(
  requestedTenant?: string | null
): Promise<string | null> {
  const supabase = getSupabaseDb();
  if (!supabase) return null;

  const key = String(requestedTenant || '').trim();
  if (key) {
    const { data: byId } = await supabase
      .from('tenants')
      .select('id')
      .eq('id', key)
      .maybeSingle();
    if (byId?.id) return byId.id;

    const { data: bySlug } = await supabase
      .from('tenants')
      .select('id')
      .eq('slug', key)
      .maybeSingle();
    if (bySlug?.id) return bySlug.id;
  }

  const { data: first } = await supabase
    .from('tenants')
    .select('id')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  return first?.id || null;
}

export async function hydrateDatabaseSnapshotAsync(
  db: ErpDatabaseSchema,
  tenantId: string
) {
  const supabase = getSupabaseDb();
  if (!supabase) return null;

  const [
    tenantsRes,
    clientsRes,
    inventoryRes,
    productsRes,
    quotesRes,
    ordersRes,
    productionRes,
    transactionsRes,
    payablesRes,
    receivablesRes,
    chargesRes,
    notificationsRes,
    ateliersRes,
    settings,
    paymentConfig,
  ] = await Promise.all([
    supabase.from('tenants').select('*').eq('id', tenantId).eq('is_deleted', false),
    supabase.from('clients').select('*').eq('tenant_id', tenantId).eq('is_deleted', false),
    supabase.from('inventory_items').select('*').eq('tenant_id', tenantId).eq('is_deleted', false),
    supabase.from('products').select('*').eq('tenant_id', tenantId).eq('is_deleted', false),
    supabase.from('quotes').select('*').eq('tenant_id', tenantId).eq('is_deleted', false),
    supabase.from('orders').select('*').eq('tenant_id', tenantId).eq('is_deleted', false).order('created_at', { ascending: false }),
    supabase.from('production_tasks').select('*').eq('tenant_id', tenantId).eq('is_deleted', false),
    supabase.from('financial_transactions').select('*').eq('tenant_id', tenantId).eq('is_deleted', false).order('occurred_on', { ascending: false }),
    supabase.from('payables').select('*').eq('tenant_id', tenantId).eq('is_deleted', false).order('due_date', { ascending: true }),
    supabase.from('receivables').select('*').eq('tenant_id', tenantId).eq('is_deleted', false).order('due_date', { ascending: true }),
    supabase.from('payment_charges').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }),
    supabase.from('notifications').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(200),
    supabase.from('ateliers').select('*').eq('tenant_id', tenantId),
    getTenantSettingsAsync(db, tenantId),
    getTenantPaymentConfigAsync(db, tenantId),
  ]);

  return {
    source: 'supabase',
    tenants: (tenantsRes.data || []).map(mapTenantRow),
    clients: (clientsRes.data || []).map(mapClientRow),
    inventory: (inventoryRes.data || []).map(mapInventoryRow),
    products: (productsRes.data || []).map(mapProductRow),
    quotes: (quotesRes.data || []).map(mapQuoteRow),
    orders: (ordersRes.data || []).map(mapOrderRow),
    productionTasks: (productionRes.data || []).map(mapProductionTaskRow),
    transactions: (transactionsRes.data || []).map(mapTransactionRow),
    payables: (payablesRes.data || []).map(mapPayableRow),
    receivables: (receivablesRes.data || []).map(mapReceivableRow),
    paymentCharges: (chargesRes.data || []).map(mapPaymentChargeRow),
    notifications: (notificationsRes.data || []).map(mapNotificationRow),
    ateliers: (ateliersRes.data || []).map(mapAtelierRow),
    settings,
    paymentConfig,
  };
}
