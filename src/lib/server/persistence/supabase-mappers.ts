import {
  arrayOr,
  dateOnlyOrNull,
  isNonEmptyObject,
  isUuid,
  isoOrNull,
  numberOr,
  objectOr,
  oneOf,
  requiredText,
  resolveRowId,
  shortHash,
  slugify,
  textOrNull,
} from './helpers';
import { DEFAULT_TENANT_ID, recordTenantId, type ErpDatabaseSchema } from './schema';

export type Row = Record<string, any>;

export interface SaveContext {
  db: ErpDatabaseSchema;
  tenantIds: Set<string>;
  workspaceByTenant: Map<string, string>;
}

export interface CollectionSpec {
  collection: keyof ErpDatabaseSchema;
  table: string;
  conflict?: string;
  keyOf?: (record: any) => string;
  fromRow: (row: Row) => any;
  /** Returning null skips the record (e.g. missing parent tenant required by a NOT NULL FK). */
  toRow: (record: any, ctx: SaveContext) => Row | null;
}

const TENANT_STATUSES = ['active', 'trial', 'suspended', 'cancelled'] as const;
const SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due', 'canceled', 'expired', 'suspended', 'incomplete'] as const;
const CANONICAL_STATUSES = ['TRIAL', 'TRIAL_EXPIRED', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELED', 'PENDING'] as const;
const BILLING_CYCLES = ['monthly', 'quarterly', 'semiannual', 'annual'] as const;
const SUBSCRIPTION_PLANS = ['free', 'basic', 'pro', 'enterprise'] as const;
const ORDER_PRIORITIES = ['Baixa', 'Média', 'Alta', 'Urgente'] as const;
const INVOICE_STATUSES = ['paid', 'open', 'void', 'uncollectible'] as const;
const STUDIO_CONSTRUCTION_MODES = ['wired', 'chain', 'cord'] as const;
const STUDIO_METAL_TIERS = ['standard', 'premium'] as const;
const STUDIO_CREATION_STATUSES = ['saved', 'quote_requested', 'quoted', 'converted'] as const;
const STUDIO_REQUEST_STATUSES = [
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
] as const;

function workspaceFor(ctx: SaveContext, tenantId: string): string | null {
  return ctx.workspaceByTenant.get(tenantId) || null;
}

function safeTenantId(ctx: SaveContext, record: any): string | null {
  const tenantId = recordTenantId(record);
  return ctx.tenantIds.has(tenantId) ? tenantId : null;
}

/** Studio tables require a tenant row (NOT NULL FK); fall back to the default tenant when needed. */
function studioTenantId(ctx: SaveContext, record: any): string | null {
  const tenantId = recordTenantId(record);
  if (ctx.tenantIds.has(tenantId)) return tenantId;
  return ctx.tenantIds.has(DEFAULT_TENANT_ID) ? DEFAULT_TENANT_ID : null;
}

/** Resolves the UUID row id of a referenced record (only when it exists in the current dataset). */
function referenceRowId(
  ctx: SaveContext,
  collection: 'clients' | 'orders' | 'quotes',
  table: string,
  referencedId: unknown,
  fallbackTenant: string
): string | null {
  if (!referencedId) return null;
  const id = String(referencedId);
  const target = (ctx.db[collection] as any[]).find((item) => item && String(item.id) === id);
  if (!target) return null;
  const tenant = recordTenantId(target, fallbackTenant);
  return resolveRowId(table, tenant, target.id);
}

function baseRow(table: string, record: any, ctx: SaveContext) {
  const tenantId = recordTenantId(record);
  const erpId = String(record.id);
  return {
    id: resolveRowId(table, tenantId, erpId),
    erp_id: erpId,
    tenant_id: safeTenantId(ctx, record),
    workspace_id: safeTenantId(ctx, record) ? workspaceFor(ctx, tenantId) : null,
  };
}

function recordFromRow(row: Row, fromColumns: (row: Row) => any) {
  if (isNonEmptyObject(row.data)) {
    return { ...row.data, id: row.data.id ?? row.erp_id ?? row.id };
  }
  return fromColumns(row);
}

function normalizePlan(planId: unknown): (typeof SUBSCRIPTION_PLANS)[number] {
  switch (String(planId || '').toLowerCase()) {
    case 'free':
    case 'free_trial':
      return 'free';
    case 'pro':
    case 'professional':
      return 'pro';
    case 'enterprise':
      return 'enterprise';
    default:
      return 'basic';
  }
}

function uniqueShareSlug(record: any, ctx: SaveContext): string {
  const base = `${slugify(record.name, 'criacao')}-${shortHash(String(record.id), 10)}`;
  const taken = new Set(
    (ctx.db.studioCreations || [])
      .filter((item: any) => item && String(item.id) !== String(record.id) && item.shareSlug)
      .map((item: any) => String(item.shareSlug))
  );
  let candidate = textOrNull(record.shareSlug) || base;
  if (taken.has(candidate)) {
    candidate = `${base}-${shortHash(String(record.id) + ':' + candidate, 4)}`;
  }
  return candidate.slice(0, 120);
}

function normalizeTransactionType(value: unknown): 'income' | 'expense' {
  const raw = String(value || '').toLowerCase();
  if (raw === 'income' || raw === 'receita' || raw === 'entrada') return 'income';
  return 'expense';
}

const nowIso = () => new Date().toISOString();

/**
 * Collection specs in persistence order. Parents (tenants, clients, quotes, orders)
 * are written before the records that reference them.
 */
export const COLLECTION_SPECS: CollectionSpec[] = [
  {
    collection: 'subscriptions',
    table: 'subscriptions',
    conflict: 'tenant_id',
    keyOf: (record) => String(record.organizationId || record.tenantId || DEFAULT_TENANT_ID),
    fromRow: (row) => {
      const data = isNonEmptyObject(row.data) ? row.data : {};
      return {
        ...data,
        id: data.id || row.erp_id || `sub_${row.tenant_id}`,
        organizationId: row.tenant_id || data.organizationId,
        ownerUserId: row.owner_user_id || data.ownerUserId || undefined,
        planId: row.plan_id || data.planId || 'basic',
        status: row.status || data.status || 'active',
        canonicalStatus: row.canonical_status || data.canonicalStatus,
        billingCycle: row.billing_cycle || data.billingCycle || 'monthly',
        price: row.price_brl != null ? numberOr(row.price_brl, 0) : numberOr(data.price, 0),
        currency: 'BRL',
        startedAt: data.startedAt || row.created_at,
        currentPeriodStart: row.current_period_start || data.currentPeriodStart,
        currentPeriodEnd: row.current_period_end || data.currentPeriodEnd,
        cancelAtPeriodEnd: row.cancel_at_period_end ?? data.cancelAtPeriodEnd ?? false,
        canceledAt: row.canceled_at || data.canceledAt || undefined,
        trialStartedAt: row.trial_started_at || data.trialStartedAt || undefined,
        trialEndsAt: row.trial_ends_at || data.trialEndsAt || undefined,
        trialUsed: row.trial_used ?? data.trialUsed ?? false,
        reactivatedAt: row.reactivated_at || data.reactivatedAt || undefined,
        providerCustomerId: row.stripe_customer_id || data.providerCustomerId || undefined,
        providerSubscriptionId: row.stripe_subscription_id || data.providerSubscriptionId || undefined,
      };
    },
    toRow: (record, ctx) => {
      const tenantId = String(record.organizationId || record.tenantId || DEFAULT_TENANT_ID);
      if (!ctx.tenantIds.has(tenantId)) return null;
      const now = nowIso();
      const periodStart = isoOrNull(record.currentPeriodStart || record.startedAt) || now;
      const periodEnd = isoOrNull(record.currentPeriodEnd) || new Date(Date.now() + 30 * 86400000).toISOString();
      return {
        tenant_id: tenantId,
        erp_id: record.id ? String(record.id) : null,
        plan: normalizePlan(record.planId),
        status: oneOf(record.status, SUBSCRIPTION_STATUSES, 'trialing'),
        billing_cycle: oneOf(record.billingCycle, BILLING_CYCLES, 'monthly'),
        price_brl: numberOr(record.price, 0),
        stripe_customer_id: textOrNull(record.providerCustomerId),
        stripe_subscription_id: textOrNull(record.providerSubscriptionId),
        current_period_start: periodStart,
        current_period_end: periodEnd,
        cancel_at_period_end: record.cancelAtPeriodEnd === true,
        canceled_at: isoOrNull(record.canceledAt),
        updated_at: now,
        plan_id: requiredText(record.planId, 'basic'),
        owner_user_id: isUuid(record.ownerUserId) ? record.ownerUserId : null,
        trial_started_at: isoOrNull(record.trialStartedAt),
        trial_ends_at: isoOrNull(record.trialEndsAt),
        trial_used: record.trialUsed === true,
        reactivated_at: isoOrNull(record.reactivatedAt),
        canonical_status: oneOf(record.canonicalStatus, CANONICAL_STATUSES, 'TRIAL'),
        data: record,
      };
    },
  },
  {
    collection: 'users',
    table: 'erp_users',
    fromRow: (row) => {
      if (isNonEmptyObject(row.data)) return { ...row.data, id: row.data.id ?? row.id };
      return {
        id: row.id,
        tenantId: row.tenant_id || undefined,
        email: row.email,
        username: row.username || undefined,
        name: row.name,
        role: row.role,
        password: row.password_hash || '',
        isOwner: Boolean(row.is_owner),
        isActive: row.is_active,
        createdAt: row.created_at,
      };
    },
    toRow: (record) => ({
      id: String(record.id),
      tenant_id: textOrNull(record.tenantId),
      email: requiredText(record.email, `${record.id}@erp.local`).toLowerCase(),
      username: textOrNull(record.username),
      name: requiredText(record.name, record.email || 'Usuário'),
      role: requiredText(record.role, 'VENDEDOR'),
      password_hash: textOrNull(record.password ?? record.passwordHash),
      is_owner: record.isOwner === true,
      is_active: record.isActive !== false && !record.removedAt,
      data: record,
      updated_at: nowIso(),
    }),
  },
  {
    collection: 'ateliers',
    table: 'ateliers',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        organizationId: r.tenant_id || undefined,
        name: r.name,
        code: r.code,
        address: r.address || '',
        phone: r.phone || '',
        operatorIds: [],
        isActive: r.is_active,
        notes: r.notes || '',
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => ({
      ...baseRow('ateliers', record, ctx),
      name: requiredText(record.name, 'Ateliê'),
      code: requiredText(record.code, 'ATL'),
      address: textOrNull(record.address),
      phone: textOrNull(record.phone),
      is_active: record.isActive !== false,
      notes: textOrNull(record.notes),
      created_at: isoOrNull(record.createdAt) || nowIso(),
      data: record,
    }),
  },
  {
    collection: 'clients',
    table: 'clients',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        type: r.type || 'PF',
        name: r.name,
        document: r.document || '',
        email: r.email || '',
        phone: r.phone || '',
        whatsapp: r.whatsapp || '',
        ...(isNonEmptyObject(r.address) ? r.address : {}),
        notes: r.notes || '',
        isDeleted: Boolean(r.is_deleted),
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => {
      const address = isNonEmptyObject(record.address)
        ? record.address
        : {
            cep: record.cep || '',
            street: record.street || '',
            number: record.number || '',
            complement: record.complement || '',
            neighborhood: record.neighborhood || '',
            city: record.city || '',
            state: record.state || '',
          };
      return {
        ...baseRow('clients', record, ctx),
        type: oneOf(record.type, ['PF', 'PJ'], 'PF'),
        name: requiredText(record.name, 'Cliente'),
        document: textOrNull(record.document ?? record.cpf ?? record.cnpj),
        email: textOrNull(record.email),
        phone: textOrNull(record.phone),
        whatsapp: textOrNull(record.whatsapp),
        address,
        notes: textOrNull(record.notes),
        is_deleted: record.isDeleted === true,
        created_at: isoOrNull(record.createdAt) || nowIso(),
        data: record,
      };
    },
  },
  {
    collection: 'inventory',
    table: 'inventory_items',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        code: r.code || '',
        name: r.name,
        category: r.category,
        supplier: r.supplier || '',
        unit: r.unit,
        quantity: numberOr(r.quantity, 0),
        minQuantity: numberOr(r.min_quantity, 0),
        unitValue: numberOr(r.unit_value, 0),
        calcMethod: r.calc_method || 'fixed',
        status: r.status || 'active',
        isDeleted: Boolean(r.is_deleted),
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => ({
      ...baseRow('inventory_items', record, ctx),
      code: textOrNull(record.code),
      name: requiredText(record.name, 'Insumo'),
      category: requiredText(record.category, 'Outros'),
      supplier: textOrNull(record.supplier),
      unit: requiredText(record.unit, 'unidade'),
      quantity: numberOr(record.quantity, 0),
      min_quantity: numberOr(record.minQuantity ?? record.minStock, 0),
      unit_value: numberOr(record.unitValue ?? record.unitCost, 0),
      calc_method: requiredText(record.calcMethod, 'fixed'),
      status: requiredText(record.status, 'active'),
      is_deleted: record.isDeleted === true,
      created_at: isoOrNull(record.createdAt) || nowIso(),
      data: record,
    }),
  },
  {
    collection: 'products',
    table: 'products',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        sku: r.sku || '',
        name: r.name,
        category: r.category,
        description: r.description || '',
        productionTimeMin: numberOr(r.production_time_min, 0),
        finalWeightG: numberOr(r.final_weight_g, 0),
        sellingPrice: numberOr(r.selling_price, 0),
        composition: arrayOr(r.composition),
        status: r.status || 'active',
        isDeleted: Boolean(r.is_deleted),
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => ({
      ...baseRow('products', record, ctx),
      sku: textOrNull(record.sku),
      name: requiredText(record.name, 'Produto'),
      category: requiredText(record.category, 'Geral'),
      description: textOrNull(record.description),
      production_time_min: Math.round(numberOr(record.productionTimeMin, 0)),
      final_weight_g: numberOr(record.finalWeightG, 0),
      selling_price: numberOr(record.sellingPrice, 0),
      composition: arrayOr(record.composition),
      status: requiredText(record.status, 'active'),
      is_deleted: record.isDeleted === true,
      created_at: isoOrNull(record.createdAt) || nowIso(),
      data: record,
    }),
  },
  {
    collection: 'studioClients',
    table: 'studio_clients',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        name: r.name,
        email: r.email,
        phone: r.phone || '',
        passwordHash: r.password_hash || '',
        createdAt: r.created_at,
        lastLoginAt: r.last_login_at || undefined,
      })),
    toRow: (record, ctx) => {
      const tenantId = studioTenantId(ctx, record);
      if (!tenantId) return null;
      return {
        id: String(record.id),
        tenant_id: tenantId,
        erp_client_id: referenceRowId(ctx, 'clients', 'clients', record.erpClientId ?? record.clientId, tenantId),
        name: requiredText(record.name, record.email || 'Cliente Studio'),
        email: requiredText(record.email, `${record.id}@studio.local`).toLowerCase(),
        phone: textOrNull(record.phone),
        password_hash: textOrNull(record.passwordHash ?? record.password),
        created_at: isoOrNull(record.createdAt) || nowIso(),
        last_login_at: isoOrNull(record.lastLoginAt),
        data: record,
      };
    },
  },
  {
    collection: 'studioCreations',
    table: 'studio_creations',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        shareSlug: r.share_slug,
        studioClientId: r.studio_client_id || undefined,
        clientName: r.client_name || '',
        clientEmail: r.client_email || '',
        name: r.name,
        templateId: r.template_id,
        templateName: r.template_name,
        constructionMode: r.construction_mode,
        metalTier: r.metal_tier,
        slots: r.slots || {},
        personalization: r.personalization || {},
        bomSummary: r.bom_summary || [],
        costBreakdown: r.cost_breakdown || undefined,
        estimatedPrice: r.estimated_price == null ? undefined : numberOr(r.estimated_price, 0),
        estimatedWeightG: numberOr(r.estimated_weight_g, 0),
        compositionDescription: r.composition_description || '',
        previewImagePath: r.preview_image_path || undefined,
        version: numberOr(r.version, 1),
        status: r.status,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    toRow: (record, ctx) => {
      const tenantId = studioTenantId(ctx, record);
      if (!tenantId) return null;
      return {
        id: String(record.id),
        tenant_id: tenantId,
        share_slug: uniqueShareSlug(record, ctx),
        studio_client_id: textOrNull(record.studioClientId),
        erp_client_id: referenceRowId(ctx, 'clients', 'clients', record.erpClientId ?? record.clientId, tenantId),
        client_name: textOrNull(record.clientName),
        client_email: textOrNull(record.clientEmail),
        name: requiredText(record.name, 'Criação'),
        template_id: requiredText(record.templateId, 'custom'),
        template_name: requiredText(record.templateName, record.templateId || 'Modelo'),
        construction_mode: oneOf(record.constructionMode, STUDIO_CONSTRUCTION_MODES, 'chain'),
        metal_tier: oneOf(record.metalTier, STUDIO_METAL_TIERS, 'standard'),
        slots: objectOr(record.slots),
        personalization: objectOr(record.personalization),
        bom_summary: arrayOr(record.bomSummary),
        cost_breakdown: record.costBreakdown ?? null,
        estimated_price: record.estimatedPrice == null ? null : numberOr(record.estimatedPrice, 0),
        estimated_weight_g: numberOr(record.estimatedWeightG, 0),
        composition_description: textOrNull(record.compositionDescription),
        preview_image_path: textOrNull(record.previewImagePath),
        version: Math.max(1, Math.round(numberOr(record.version, 1))),
        status: oneOf(record.status, STUDIO_CREATION_STATUSES, 'saved'),
        quote_id: null,
        order_id: null,
        created_at: isoOrNull(record.createdAt) || nowIso(),
        updated_at: isoOrNull(record.updatedAt) || isoOrNull(record.createdAt) || nowIso(),
        data: record,
      };
    },
  },
  {
    collection: 'studioRequests',
    table: 'studio_requests',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.id,
        code: r.code,
        tenantId: r.tenant_id,
        clientName: r.client_name,
        clientWhatsapp: r.client_whatsapp,
        templateId: r.template_id,
        templateName: r.template_name,
        originalSlots: r.original_slots || {},
        originalBom: r.original_bom || [],
        originalPersonalization: r.original_personalization || {},
        adjustedSlots: r.adjusted_slots || undefined,
        adjustedBom: r.adjusted_bom || undefined,
        clientPhotoOriginalUrl: r.client_photo_original_path || undefined,
        clientPhotoProcessedUrl: r.client_photo_processed_path || undefined,
        previewImageUrl: r.preview_image_path || undefined,
        compositionDescription: r.composition_description || '',
        status: r.status,
        assignedTo: r.assigned_to || undefined,
        internalNotes: r.internal_notes || undefined,
        costSnapshot: r.cost_snapshot || undefined,
        quoteNumber: r.quote_number || undefined,
        history: r.history || [],
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    toRow: (record, ctx) => {
      const tenantId = studioTenantId(ctx, record);
      if (!tenantId) return null;
      return {
        id: String(record.id),
        code: requiredText(record.code, String(record.id)),
        tenant_id: tenantId,
        client_name: requiredText(record.clientName, 'Cliente'),
        client_whatsapp: requiredText(record.clientWhatsapp, ''),
        template_id: requiredText(record.templateId, 'custom'),
        template_name: requiredText(record.templateName, record.templateId || 'Modelo'),
        original_slots: objectOr(record.originalSlots),
        original_bom: arrayOr(record.originalBom),
        original_personalization: objectOr(record.originalPersonalization),
        adjusted_slots: record.adjustedSlots ?? null,
        adjusted_bom: record.adjustedBom ?? null,
        client_photo_original_path: textOrNull(record.clientPhotoOriginalUrl ?? record.clientPhotoOriginalPath),
        client_photo_processed_path: textOrNull(record.clientPhotoProcessedUrl ?? record.clientPhotoProcessedPath),
        preview_image_path: textOrNull(record.previewImageUrl ?? record.previewImagePath),
        composition_description: textOrNull(record.compositionDescription),
        status: oneOf(record.status, STUDIO_REQUEST_STATUSES, 'pendente_avaliacao'),
        assigned_to: textOrNull(record.assignedTo),
        internal_notes: textOrNull(record.internalNotes),
        cost_snapshot: record.costSnapshot ?? null,
        quote_id: null,
        quote_number: textOrNull(record.quoteNumber),
        history: arrayOr(record.history),
        created_at: isoOrNull(record.createdAt) || nowIso(),
        updated_at: isoOrNull(record.updatedAt) || isoOrNull(record.createdAt) || nowIso(),
        data: record,
      };
    },
  },
  {
    collection: 'quotes',
    table: 'quotes',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        clientId: r.client_id || undefined,
        clientName: r.client_name,
        items: r.items || [],
        subtotal: numberOr(r.subtotal, 0),
        discount: numberOr(r.discount, 0),
        shipping: numberOr(r.shipping, 0),
        total: numberOr(r.total, 0),
        status: r.status || 'pending',
        date: r.created_at ? String(r.created_at).slice(0, 10) : undefined,
        source: r.source || undefined,
        studioCreationId: r.studio_creation_id || undefined,
        studioRequestId: r.studio_request_id || undefined,
        studioRequestCode: r.studio_request_code || undefined,
        isDeleted: Boolean(r.is_deleted),
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => {
      const tenantId = recordTenantId(record);
      const studioCreationId = record.studioCreationId
        ? (ctx.db.studioCreations || []).find((c: any) => c.id === record.studioCreationId)?.id ?? null
        : null;
      const studioRequestId = record.studioRequestId
        ? (ctx.db.studioRequests || []).find((s: any) => s.id === record.studioRequestId)?.id ?? null
        : null;
      const shareToken = typeof record.shareToken === 'string' && record.shareToken.length >= 32 ? record.shareToken : null;
      return {
        ...baseRow('quotes', record, ctx),
        client_id: referenceRowId(ctx, 'clients', 'clients', record.clientId, tenantId),
        client_name: requiredText(record.clientName, 'Cliente'),
        items: arrayOr(record.items),
        subtotal: numberOr(record.subtotal, 0),
        discount: numberOr(record.discount, 0),
        shipping: numberOr(record.shipping, 0),
        total: numberOr(record.total, 0),
        status: requiredText(record.status, 'pending'),
        is_deleted: record.isDeleted === true,
        created_at: isoOrNull(record.createdAt || record.date) || nowIso(),
        share_token: shareToken,
        source: textOrNull(record.source),
        studio_creation_id: studioCreationId,
        studio_share_slug: textOrNull(record.studioShareSlug),
        studio_request_id: studioRequestId,
        studio_request_code: textOrNull(record.studioRequestCode),
        cost_snapshot: record.costSnapshot ?? null,
        data: record,
      };
    },
  },
  {
    collection: 'orders',
    table: 'orders',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        orderNumber: r.order_number,
        clientId: r.client_id || undefined,
        clientName: r.client_name,
        items: r.items || [],
        totalValue: numberOr(r.total_value, 0),
        status: r.status || 'received',
        priority: r.priority || 'Média',
        responsible: r.responsible || undefined,
        dueDate: r.due_date || undefined,
        timeline: r.timeline || [],
        isArchived: Boolean(r.is_archived),
        archivedAt: r.archived_at || undefined,
        isCancelled: Boolean(r.is_cancelled),
        isDeleted: Boolean(r.is_deleted),
        originQuoteId: r.origin_quote_id || undefined,
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => {
      const tenantId = recordTenantId(record);
      const created = isoOrNull(record.createdAt) || nowIso();
      const year = created.slice(0, 4);
      return {
        ...baseRow('orders', record, ctx),
        order_number: requiredText(record.orderNumber, `PED-${year}-${String(record.id).slice(-4)}`),
        client_id: referenceRowId(ctx, 'clients', 'clients', record.clientId, tenantId),
        client_name: requiredText(record.clientName, 'Cliente'),
        items: arrayOr(record.items),
        total_value: numberOr(record.totalValue ?? record.total, 0),
        status: requiredText(record.status, 'received'),
        priority: oneOf(record.priority, ORDER_PRIORITIES, 'Média'),
        responsible: textOrNull(record.responsible),
        due_date: dateOnlyOrNull(record.dueDate),
        timeline: arrayOr(record.timeline),
        is_archived: record.isArchived === true,
        archived_at: isoOrNull(record.archivedAt),
        is_cancelled: record.isCancelled === true,
        is_deleted: record.isDeleted === true,
        created_at: created,
        origin_quote_id: referenceRowId(ctx, 'quotes', 'quotes', record.originQuoteId, tenantId),
        data: record,
      };
    },
  },
  {
    collection: 'productionTasks',
    table: 'production_tasks',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        orderId: r.order_erp_id || undefined,
        orderNumber: r.order_number || undefined,
        productId: r.product_id || undefined,
        productName: r.product_name || undefined,
        status: r.status,
        responsible: r.responsible || undefined,
        startDate: r.start_date || null,
        endDate: r.end_date || null,
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => {
      const tenantId = recordTenantId(record);
      return {
        ...baseRow('production_tasks', record, ctx),
        order_id: referenceRowId(ctx, 'orders', 'orders', record.orderId, tenantId),
        order_erp_id: textOrNull(record.orderId),
        order_number: textOrNull(record.orderNumber),
        product_id: textOrNull(record.productId),
        product_name: textOrNull(record.productName),
        status: requiredText(record.status, 'todo'),
        responsible: textOrNull(record.responsible),
        start_date: isoOrNull(record.startDate),
        end_date: isoOrNull(record.endDate),
        created_at: isoOrNull(record.createdAt) || nowIso(),
        updated_at: nowIso(),
        data: record,
      };
    },
  },
  {
    collection: 'transactions',
    table: 'financial_transactions',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        type: r.type,
        category: r.category,
        contactName: r.contact_name || '',
        value: numberOr(r.value, 0),
        date: r.occurred_on,
        paymentMethod: r.payment_method || undefined,
        notes: r.notes || undefined,
        isDeleted: Boolean(r.is_deleted),
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => {
      const created = isoOrNull(record.createdAt) || nowIso();
      return {
        ...baseRow('financial_transactions', record, ctx),
        type: normalizeTransactionType(record.type),
        category: requiredText(record.category, 'Outros'),
        contact_name: textOrNull(record.contactName),
        value: numberOr(record.value ?? record.amount, 0),
        occurred_on: dateOnlyOrNull(record.date || record.occurredOn) || created.slice(0, 10),
        payment_method: textOrNull(record.paymentMethod),
        notes: textOrNull(record.notes),
        is_deleted: record.isDeleted === true,
        created_at: created,
        data: record,
      };
    },
  },
  {
    collection: 'payables',
    table: 'payables',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        description: r.description,
        supplierName: r.supplier_name || '',
        category: r.category || undefined,
        issueDate: r.issue_date || undefined,
        dueDate: r.due_date || undefined,
        amount: numberOr(r.amount, 0),
        paidAmount: numberOr(r.paid_amount, 0),
        status: r.status,
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => ({
      ...baseRow('payables', record, ctx),
      description: requiredText(record.description, 'Conta a pagar'),
      supplier_name: textOrNull(record.supplierName),
      category: textOrNull(record.category),
      issue_date: dateOnlyOrNull(record.issueDate),
      due_date: dateOnlyOrNull(record.dueDate),
      amount: numberOr(record.amount, 0),
      paid_amount: numberOr(record.paidAmount, 0),
      status: requiredText(record.status, 'pending'),
      created_at: isoOrNull(record.createdAt) || nowIso(),
      updated_at: nowIso(),
      data: record,
    }),
  },
  {
    collection: 'receivables',
    table: 'receivables',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        description: r.description,
        clientName: r.client_name || '',
        orderNumber: r.order_number || undefined,
        category: r.category || undefined,
        issueDate: r.issue_date || undefined,
        dueDate: r.due_date || undefined,
        amount: numberOr(r.amount, 0),
        receivedAmount: numberOr(r.received_amount, 0),
        status: r.status,
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => ({
      ...baseRow('receivables', record, ctx),
      description: requiredText(record.description, 'Conta a receber'),
      client_name: textOrNull(record.clientName),
      order_number: textOrNull(record.orderNumber),
      category: textOrNull(record.category),
      issue_date: dateOnlyOrNull(record.issueDate),
      due_date: dateOnlyOrNull(record.dueDate),
      amount: numberOr(record.amount, 0),
      received_amount: numberOr(record.receivedAmount, 0),
      status: requiredText(record.status, 'pending'),
      created_at: isoOrNull(record.createdAt) || nowIso(),
      updated_at: nowIso(),
      data: record,
    }),
  },
  {
    collection: 'paymentCharges',
    table: 'payment_charges',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        orderId: r.order_id || undefined,
        customerName: r.customer_name,
        customerDocument: r.customer_document || '',
        amount: numberOr(r.amount, 0),
        method: r.method,
        status: r.status,
        provider: r.provider,
        externalSessionId: r.external_session_id || undefined,
        idempotencyKey: r.idempotency_key || undefined,
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => {
      const tenantId = recordTenantId(record);
      return {
        ...baseRow('payment_charges', record, ctx),
        order_id: referenceRowId(ctx, 'orders', 'orders', record.orderId, tenantId),
        customer_name: requiredText(record.customerName, 'Cliente'),
        customer_document: textOrNull(record.customerDocument),
        amount: numberOr(record.amount, 0),
        method: requiredText(record.method, 'pix'),
        status: requiredText(record.status, 'pending'),
        provider: requiredText(record.provider ?? record.gatewayName, 'stripe'),
        external_session_id: textOrNull(record.externalSessionId),
        idempotency_key: textOrNull(record.idempotencyKey),
        created_at: isoOrNull(record.createdAt) || nowIso(),
        data: record,
      };
    },
  },
  {
    collection: 'notifications',
    table: 'notifications',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        title: r.title,
        message: r.message || '',
        type: r.type || 'info',
        read: Boolean(r.is_read),
        date: r.occurred_at,
        createdAt: r.created_at,
      })),
    toRow: (record, ctx) => ({
      ...baseRow('notifications', record, ctx),
      title: requiredText(record.title, 'Notificação'),
      message: textOrNull(record.message),
      type: requiredText(record.type, 'info'),
      is_read: record.read === true,
      occurred_at: isoOrNull(record.date || record.createdAt) || nowIso(),
      created_at: isoOrNull(record.createdAt || record.date) || nowIso(),
      data: record,
    }),
  },
  {
    collection: 'auditLogs',
    table: 'audit_logs',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        user: r.actor_email,
        action: r.action,
        details: r.details || '',
        timestamp: r.created_at,
      })),
    toRow: (record, ctx) => ({
      ...baseRow('audit_logs', record, ctx),
      actor_email: requiredText(record.user ?? record.actorEmail, 'sistema@mirado'),
      action: requiredText(record.action, 'Evento'),
      details: textOrNull(record.details),
      created_at: isoOrNull(record.timestamp ?? record.createdAt) || nowIso(),
      data: record,
    }),
  },
  {
    collection: 'billingInvoices',
    table: 'billing_invoices',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.erp_id || r.id,
        tenantId: r.tenant_id || undefined,
        number: r.invoice_number,
        amount: numberOr(r.amount_brl, 0),
        status: r.status === 'paid' ? 'paid' : 'pending',
        billingCycle: r.billing_cycle || 'monthly',
        pdfUrl: r.hosted_invoice_url || undefined,
        stripeInvoiceId: r.stripe_invoice_id || undefined,
        date: r.issued_at ? String(r.issued_at).slice(0, 10) : undefined,
        createdAt: r.issued_at,
      })),
    toRow: (record, ctx) => {
      const issued = isoOrNull(record.issuedAt || record.date || record.createdAt) || nowIso();
      return {
        ...baseRow('billing_invoices', record, ctx),
        invoice_number: requiredText(record.number ?? record.invoiceNumber, String(record.id)),
        amount_brl: numberOr(record.amount, 0),
        status: oneOf(record.status, INVOICE_STATUSES, record.status === 'paid' ? 'paid' : 'open'),
        billing_cycle: oneOf(record.billingCycle, BILLING_CYCLES, 'monthly'),
        stripe_invoice_id: textOrNull(record.stripeInvoiceId),
        hosted_invoice_url: textOrNull(record.pdfUrl ?? record.hostedInvoiceUrl),
        issued_at: issued,
        data: record,
      };
    },
  },
  {
    collection: 'passwordResetTokens',
    table: 'password_reset_tokens',
    keyOf: (record) => String(record.email || record.userId || record.token || '').toLowerCase(),
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        email: r.email,
        userId: r.user_id || '',
        token: r.token,
        expiresAt: r.expires_at ? new Date(r.expires_at).getTime() : 0,
        used: Boolean(r.used),
      })),
    toRow: (record) => {
      const email = requiredText(record.email, '').toLowerCase();
      const expiresMs = Number(record.expiresAt);
      return {
        id: email || String(record.token || 'reset'),
        email,
        user_id: textOrNull(record.userId),
        token: requiredText(record.token, ''),
        expires_at: Number.isFinite(expiresMs) && expiresMs > 0 ? new Date(expiresMs).toISOString() : null,
        used: record.used === true,
        data: record,
      };
    },
  },
  {
    collection: 'teamInvitations',
    table: 'erp_team_invitations',
    fromRow: (row) =>
      recordFromRow(row, (r) => ({
        id: r.id,
        tenant_id: r.tenant_id,
        atelier_id: r.atelier_id || undefined,
        email: r.email,
        role: r.role,
        company_name: r.company_name || undefined,
        token_hash: r.token_hash || undefined,
        expires_at: r.expires_at,
        accepted_at: r.accepted_at || null,
        created_at: r.created_at,
      })),
    toRow: (record) => ({
      id: String(record.id),
      tenant_id: requiredText(record.tenant_id ?? record.tenantId, DEFAULT_TENANT_ID),
      atelier_id: textOrNull(record.atelier_id ?? record.atelierId),
      email: requiredText(record.email, '').toLowerCase(),
      role: requiredText(record.role, 'VENDEDOR'),
      company_name: textOrNull(record.company_name ?? record.companyName),
      token_hash: textOrNull(record.token_hash ?? record.tokenHash),
      expires_at: isoOrNull(record.expires_at ?? record.expiresAt),
      accepted_at: isoOrNull(record.accepted_at ?? record.acceptedAt),
      created_at: isoOrNull(record.created_at ?? record.createdAt) || nowIso(),
      data: record,
    }),
  },
  {
    collection: 'trialRegistry',
    table: 'trial_eligibility',
    conflict: 'identity_key',
    keyOf: (record) => String(record.identityKey || record.email || '').toLowerCase(),
    fromRow: (row) => {
      if (isNonEmptyObject(row.data)) return { ...row.data, identityKey: row.identity_key };
      return {
        identityKey: row.identity_key,
        email: row.email,
        userId: row.user_id || '',
        tenantId: row.tenant_id || '',
        startedAt: row.started_at,
      };
    },
    toRow: (record) => ({
      identity_key: requiredText(record.identityKey ?? record.email, '').toLowerCase(),
      email: requiredText(record.email, '').toLowerCase(),
      user_id: isUuid(record.userId) ? record.userId : null,
      tenant_id: textOrNull(record.tenantId),
      started_at: isoOrNull(record.startedAt) || nowIso(),
      data: record,
    }),
  },
  {
    collection: 'stripeWebhookEvents',
    table: 'stripe_webhook_events',
    conflict: 'event_id',
    keyOf: (record) => String(record.eventId || ''),
    fromRow: (row) => {
      const data = isNonEmptyObject(row.metadata) && isNonEmptyObject(row.metadata.data) ? row.metadata.data : null;
      return {
        ...(data || {}),
        eventId: row.event_id,
        eventType: row.event_type,
        processedAt: row.processed_at,
      };
    },
    toRow: (record) => ({
      event_id: requiredText(record.eventId, ''),
      event_type: requiredText(record.eventType, 'unknown'),
      processed_at: isoOrNull(record.processedAt) || nowIso(),
      metadata: { data: record },
    }),
  },
];

export const COLLECTION_SPEC_BY_KEY: Record<string, CollectionSpec> = Object.fromEntries(
  COLLECTION_SPECS.map((spec) => [String(spec.collection), spec])
);
