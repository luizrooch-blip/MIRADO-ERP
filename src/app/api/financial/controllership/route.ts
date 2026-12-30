import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  isMissingTableOrColumnError,
  recordAuditLogAsync,
} from '../../../../lib/server/erp-supabase';
import { getDefaultFinancialSettings } from '../../../../utils/controllership';

export const dynamic = 'force-dynamic';

type ResourceKind = 'accounts' | 'categories' | 'draws' | 'losses' | 'settings';

const TABLE_MAP: Record<Exclude<ResourceKind, 'settings'>, string> = {
  accounts: 'financial_accounts',
  categories: 'financial_categories',
  draws: 'owner_draws',
  losses: 'financial_losses',
};

function mapAccountRow(r: any) {
  return {
    id: r.id,
    tenantId: r.tenant_id,
    name: r.name,
    type: r.type,
    institution: r.institution || undefined,
    initialBalance: Number(r.initial_balance || 0),
    initialBalanceDate: r.initial_balance_date,
    isDefault: Boolean(r.is_default),
    isActive: r.is_active !== false,
    color: r.color || undefined,
    notes: r.notes || undefined,
    isDeleted: Boolean(r.is_deleted),
    createdAt: r.created_at,
  };
}

function mapCategoryRow(r: any) {
  return {
    id: r.id,
    tenantId: r.tenant_id,
    name: r.name,
    group: r.category_group,
    behavior: r.cost_behavior,
    defaultRecurrence: r.default_recurrence || 'none',
    description: r.description || undefined,
    isSystem: Boolean(r.is_system),
    isActive: r.is_active !== false,
    createdAt: r.created_at,
  };
}

function mapDrawRow(r: any) {
  return {
    id: r.id,
    tenantId: r.tenant_id,
    kind: r.kind,
    month: r.month,
    plannedAmount: Number(r.planned_amount || 0),
    amount: Number(r.amount || 0),
    chargesAmount: Number(r.charges_amount || 0),
    date: r.draw_date,
    accountId: r.account_id || undefined,
    paymentMethod: r.payment_method || undefined,
    status: r.status || 'paid',
    transactionId: r.transaction_id || undefined,
    notes: r.notes || undefined,
    isDeleted: Boolean(r.is_deleted),
    createdAt: r.created_at,
  };
}

function mapLossRow(r: any) {
  return {
    id: r.id,
    tenantId: r.tenant_id,
    date: r.loss_date,
    lossType: r.loss_type,
    sourceModule: r.source_module,
    sourceId: r.source_id || undefined,
    productId: r.product_id || undefined,
    productName: r.product_name || undefined,
    inventoryItemId: r.inventory_item_id || undefined,
    inventoryItemName: r.inventory_item_name || undefined,
    orderId: r.order_id || undefined,
    orderNumber: r.order_number || undefined,
    quantity: Number(r.quantity || 0),
    unitCost: Number(r.unit_cost || 0),
    totalCost: Number(r.total_cost || 0),
    reason: r.reason || '',
    isDeleted: Boolean(r.is_deleted),
    createdAt: r.created_at,
  };
}

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'view', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const supabase = getSupabaseDb();
  if (supabase) {
    try {
      const [accRes, catRes, drawRes, lossRes, setRes] = await Promise.all([
        supabase.from('financial_accounts').select('*').eq('tenant_id', tenantId).eq('is_deleted', false),
        supabase.from('financial_categories').select('*').eq('tenant_id', tenantId).eq('is_active', true),
        supabase.from('owner_draws').select('*').eq('tenant_id', tenantId).eq('is_deleted', false),
        supabase.from('financial_losses').select('*').eq('tenant_id', tenantId).eq('is_deleted', false),
        supabase.from('tenant_settings').select('settings').eq('tenant_id', tenantId).maybeSingle(),
      ]);

      const migrationPending =
        isMissingTableOrColumnError(accRes.error) ||
        isMissingTableOrColumnError(catRes.error) ||
        isMissingTableOrColumnError(drawRes.error) ||
        isMissingTableOrColumnError(lossRes.error);

      if (!migrationPending) {
        const storedFinSettings = (setRes.data?.settings as any)?.financialSettings;
        return Response.json({
          source: 'supabase',
          accounts: (accRes.data || []).map(mapAccountRow),
          categories: (catRes.data || []).map(mapCategoryRow),
          draws: (drawRes.data || []).map(mapDrawRow),
          losses: (lossRes.data || []).map(mapLossRow),
          financialSettings: { ...getDefaultFinancialSettings(), ...(storedFinSettings || {}) },
        });
      }
    } catch {
      // Fallback transparently to local store if migration 016 is not yet applied
    }
  }

  const localDb = db as any;
  const byTenant = (arr: any[]) =>
    (Array.isArray(arr) ? arr : []).filter((it) => it.tenantId === tenantId && !it.isDeleted);

  return Response.json({
    source: 'local',
    migrationPending: Boolean(supabase),
    accounts: byTenant(localDb.financialAccounts),
    categories: byTenant(localDb.financialCategories),
    draws: byTenant(localDb.ownerDraws),
    losses: byTenant(localDb.financialLosses),
    financialSettings: {
      ...getDefaultFinancialSettings(),
      ...(localDb.tenantFinancialSettings?.[tenantId] || {}),
    },
  });
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'create', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const resource = body.resource as ResourceKind;
  const payload = body.data || {};
  const id = payload.id || generateEntityId();
  const nowIso = new Date().toISOString();

  if (!resource) {
    return Response.json({ error: 'Validation', message: 'Recurso financeiro obrigatório.' }, { status: 400 });
  }

  const supabase = getSupabaseDb();
  if (supabase && resource !== 'settings') {
    const table = TABLE_MAP[resource];
    let row: Record<string, any> | null = null;
    if (resource === 'accounts') {
      row = {
        id,
        tenant_id: tenantId,
        name: String(payload.name || '').trim(),
        type: payload.type || 'cash',
        institution: payload.institution || null,
        initial_balance: Number(payload.initialBalance || 0),
        initial_balance_date: payload.initialBalanceDate || nowIso.slice(0, 10),
        is_default: Boolean(payload.isDefault),
        is_active: payload.isActive !== false,
        color: payload.color || null,
        notes: payload.notes || null,
      };
    } else if (resource === 'categories') {
      row = {
        id,
        tenant_id: tenantId,
        name: String(payload.name || '').trim(),
        category_group: payload.group,
        cost_behavior: payload.behavior || 'variable',
        default_recurrence: payload.defaultRecurrence || 'none',
        description: payload.description || null,
        is_system: Boolean(payload.isSystem),
        is_active: true,
      };
    } else if (resource === 'draws') {
      row = {
        id,
        tenant_id: tenantId,
        kind: payload.kind,
        month: payload.month || nowIso.slice(0, 7),
        planned_amount: Number(payload.plannedAmount || 0),
        amount: Number(payload.amount || 0),
        charges_amount: Number(payload.chargesAmount || 0),
        draw_date: payload.date || nowIso.slice(0, 10),
        account_id: payload.accountId || null,
        payment_method: payload.paymentMethod || null,
        status: payload.status || 'paid',
        transaction_id: payload.transactionId || null,
        notes: payload.notes || null,
      };
    } else if (resource === 'losses') {
      row = {
        id,
        tenant_id: tenantId,
        loss_date: payload.date || nowIso.slice(0, 10),
        loss_type: payload.lossType || 'waste',
        source_module: payload.sourceModule || 'manual',
        source_id: payload.sourceId || null,
        product_id: payload.productId || null,
        product_name: payload.productName || null,
        inventory_item_id: payload.inventoryItemId || null,
        inventory_item_name: payload.inventoryItemName || null,
        order_id: payload.orderId || null,
        order_number: payload.orderNumber || null,
        quantity: Number(payload.quantity || 0),
        unit_cost: Number(payload.unitCost || 0),
        total_cost: Number(payload.totalCost || 0),
        reason: String(payload.reason || 'Perda registrada'),
      };
    }

    if (row) {
      const { data, error } = await supabase.from(table).upsert(row, { onConflict: 'id' }).select('*').single();
      if (!error && data) {
        await recordAuditLogAsync(db, user.email, `Controladoria (${resource})`, `Registro salvo: ${id}`, tenantId);
        const mapped =
          resource === 'accounts'
            ? mapAccountRow(data)
            : resource === 'categories'
              ? mapCategoryRow(data)
              : resource === 'draws'
                ? mapDrawRow(data)
                : mapLossRow(data);
        return Response.json({ source: 'supabase', item: mapped }, { status: 201 });
      }
      if (error && !isMissingTableOrColumnError(error)) {
        return Response.json({ error: error.message }, { status: 500 });
      }
    }
  }

  const localDb = db as any;
  if (resource === 'settings') {
    localDb.tenantFinancialSettings = localDb.tenantFinancialSettings || {};
    localDb.tenantFinancialSettings[tenantId] = {
      ...getDefaultFinancialSettings(),
      ...(localDb.tenantFinancialSettings[tenantId] || {}),
      ...payload,
    };
    saveDb(db);
    writeAuditLog(db, user.email, 'Configurações de Controladoria', 'Parâmetros financeiros atualizados.', tenantId);
    return Response.json({ source: 'local', financialSettings: localDb.tenantFinancialSettings[tenantId] });
  }

  const listKey =
    resource === 'accounts'
      ? 'financialAccounts'
      : resource === 'categories'
        ? 'financialCategories'
        : resource === 'draws'
          ? 'ownerDraws'
          : 'financialLosses';
  localDb[listKey] = Array.isArray(localDb[listKey]) ? localDb[listKey] : [];
  const item = { ...payload, id, tenantId, createdAt: payload.createdAt || nowIso };
  const idx = localDb[listKey].findIndex((x: any) => x.id === id && x.tenantId === tenantId);
  if (idx >= 0) localDb[listKey][idx] = { ...localDb[listKey][idx], ...item };
  else localDb[listKey].unshift(item);
  saveDb(db);
  return Response.json({ source: 'local', item }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'delete', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const url = new URL(request.url);
  const resource = url.searchParams.get('resource') as Exclude<ResourceKind, 'settings'>;
  const id = url.searchParams.get('id');
  if (!resource || !id || !TABLE_MAP[resource]) {
    return Response.json({ error: 'Validation', message: 'Parâmetros resource e id são obrigatórios.' }, { status: 400 });
  }

  const supabase = getSupabaseDb();
  if (supabase) {
    const table = TABLE_MAP[resource];
    const patch = resource === 'categories' ? { is_active: false } : { is_deleted: true };
    const { error } = await supabase.from(table).update(patch).eq('id', id).eq('tenant_id', tenantId);
    if (!error) return Response.json({ success: true, source: 'supabase' });
    if (!isMissingTableOrColumnError(error)) return Response.json({ error: error.message }, { status: 500 });
  }

  const localDb = db as any;
  const listKey =
    resource === 'accounts'
      ? 'financialAccounts'
      : resource === 'categories'
        ? 'financialCategories'
        : resource === 'draws'
          ? 'ownerDraws'
          : 'financialLosses';
  if (Array.isArray(localDb[listKey])) {
    localDb[listKey] = localDb[listKey].map((x: any) =>
      x.id === id && x.tenantId === tenantId ? { ...x, isDeleted: true, isActive: false } : x
    );
    saveDb(db);
  }
  return Response.json({ success: true, source: 'local' });
}
