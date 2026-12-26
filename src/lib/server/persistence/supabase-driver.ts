import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseAdminClient } from '../../supabase/admin';
import {
  isNonEmptyObject,
  isUuid,
  oneOf,
  requiredText,
  shortHash,
  slugify,
  textOrNull,
} from './helpers';
import {
  COLLECTION_SPECS,
  type CollectionSpec,
  type Row,
  type SaveContext,
} from './supabase-mappers';
import {
  DEFAULT_PAYMENT_CONFIG,
  DEFAULT_SETTINGS,
  DEFAULT_TENANT_ID,
  ensureDbShape,
  type ErpDatabaseSchema,
} from './schema';
import type { ErpPersistenceDriver } from './file-driver';

const PAGE_SIZE = 1000;
const UPSERT_CHUNK = 200;
const TENANT_STATUSES = ['active', 'trial', 'suspended', 'cancelled'] as const;

interface CollectionSnapshotEntry {
  json: string;
  rowKey: string;
}

interface SettingsSnapshotEntry {
  settings: string;
  payment: string;
  prefs: string;
}

interface PersistenceSnapshot {
  collections: Map<string, Map<string, CollectionSnapshotEntry>>;
  workspaceByTenant: Map<string, string>;
  tenantSettings: Map<string, SettingsSnapshotEntry>;
  studioConfigs: Map<string, string>;
}

function emptySnapshot(): PersistenceSnapshot {
  return {
    collections: new Map(),
    workspaceByTenant: new Map(),
    tenantSettings: new Map(),
    studioConfigs: new Map(),
  };
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

interface FetchOptions {
  orderColumn: string;
  ascending?: boolean;
  limit?: number;
}

async function fetchAllRows(
  supabase: SupabaseClient,
  table: string,
  options: FetchOptions
): Promise<Row[]> {
  const limitTotal = options.limit ?? Infinity;
  const rows: Row[] = [];

  for (let from = 0; rows.length < limitTotal; from += PAGE_SIZE) {
    const to = Math.min(from + PAGE_SIZE - 1, limitTotal - 1);
    let query = supabase
      .from(table)
      .select('*')
      .order(options.orderColumn, { ascending: options.ascending !== false });
    if (Number.isFinite(limitTotal)) {
      query = query.range(from, to);
    } else {
      query = query.range(from, from + PAGE_SIZE - 1);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(`[persistence] falha ao ler ${table}: ${error.message}`);
    }
    const page = (data || []) as Row[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }

  return rows;
}

function tenantFromRow(row: Row): any {
  const data = isNonEmptyObject(row.data) ? row.data : {};
  return {
    ...data,
    id: row.id,
    name: row.name,
    slug: row.slug,
    document: row.document ?? data.document ?? '',
    razaoSocial: row.razao_social ?? data.razaoSocial ?? '',
    nomeFantasia: row.nome_fantasia ?? data.nomeFantasia ?? '',
    email: row.email ?? data.email ?? '',
    phone: row.phone ?? data.phone ?? '',
    address: row.address ?? data.address ?? '',
    primaryColor: row.primary_color || data.primaryColor || '#D4A039',
    planId: row.plan_id || data.planId || 'basic',
    status: row.status || data.status || 'active',
    ownerId: data.ownerId ?? (row.owner_id || ''),
    createdAt: data.createdAt || row.created_at,
  };
}

/**
 * Supabase (PostgREST, service role) driver — source of truth in production.
 * Loads every table into the ERP snapshot shape and persists only changed records
 * (diff against the last loaded snapshot), keeping multi-tenant data isolated by tenant_id.
 */
export class SupabasePersistenceDriver implements ErpPersistenceDriver {
  readonly kind = 'supabase' as const;

  private snapshots = new WeakMap<ErpDatabaseSchema, PersistenceSnapshot>();

  private requireClient(): SupabaseClient {
    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      throw new Error(
        '[persistence] Supabase não configurado (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).'
      );
    }
    return supabase;
  }

  async load(): Promise<ErpDatabaseSchema | null> {
    const supabase = this.requireClient();

    const [tenantRows, settingsRows, studioConfigRows, ...collectionRows] = await Promise.all([
      fetchAllRows(supabase, 'tenants', { orderColumn: 'id' }),
      fetchAllRows(supabase, 'erp_tenant_settings', { orderColumn: 'tenant_id' }),
      fetchAllRows(supabase, 'studio_configs', { orderColumn: 'tenant_id' }),
      ...COLLECTION_SPECS.map((spec) =>
        spec.table === 'audit_logs'
          ? fetchAllRows(supabase, spec.table, { orderColumn: 'created_at', ascending: false, limit: 1000 })
          : spec.table === 'stripe_webhook_events'
            ? fetchAllRows(supabase, spec.table, { orderColumn: 'processed_at', ascending: false, limit: 500 })
            : fetchAllRows(supabase, spec.table, { orderColumn: spec.conflict || 'id' })
      ),
    ]);

    const totalRows =
      tenantRows.length +
      settingsRows.length +
      studioConfigRows.length +
      collectionRows.reduce((sum, rows) => sum + rows.length, 0);
    if (totalRows === 0) return null;

    const snapshot = emptySnapshot();

    const db: ErpDatabaseSchema = {
      tenants: [],
      subscriptions: [],
      ateliers: [],
      users: [],
      clients: [],
      inventory: [],
      products: [],
      quotes: [],
      orders: [],
      productionTasks: [],
      transactions: [],
      settings: { ...DEFAULT_SETTINGS },
      tenantSettings: {},
      notifications: [],
      auditLogs: [],
      passwordResetTokens: [],
      payables: [],
      receivables: [],
      paymentCharges: [],
      paymentConfig: { ...DEFAULT_PAYMENT_CONFIG },
      tenantPaymentConfigs: {},
      studioClients: [],
      studioCreations: [],
      studioRequests: [],
      studioConfigs: {},
      teamInvitations: [],
      notificationPrefs: {},
      trialRegistry: [],
      stripeWebhookEvents: [],
      billingInvoices: [],
    };

    const tenantSnapshot = new Map<string, CollectionSnapshotEntry>();
    db.tenants = tenantRows.map((row) => {
      if (row.workspace_id) snapshot.workspaceByTenant.set(String(row.id), String(row.workspace_id));
      const record = tenantFromRow(row);
      if (isNonEmptyObject(row.settings)) {
        db.tenantSettings![record.id] = row.settings;
      }
      tenantSnapshot.set(String(record.id), { json: JSON.stringify(record), rowKey: String(row.id) });
      return record;
    });
    snapshot.collections.set('tenants', tenantSnapshot);

    COLLECTION_SPECS.forEach((spec, index) => {
      const rows = collectionRows[index] || [];
      const byKey = new Map<string, CollectionSnapshotEntry>();
      const records: any[] = [];

      for (const row of rows) {
        let record: any;
        try {
          record = spec.fromRow(row);
        } catch (err) {
          console.error(`[persistence] registro inválido em ${spec.table}:`, err);
          continue;
        }
        if (!record) continue;
        const key = spec.keyOf ? spec.keyOf(record) : String(record.id ?? '');
        if (!key) continue;
        const rowKey = spec.conflict ? String(row[spec.conflict] ?? '') : String(row.id ?? '');
        if (rowKey) byKey.set(key, { json: JSON.stringify(record), rowKey });
        records.push(record);
      }

      (db as any)[spec.collection] = records;
      snapshot.collections.set(String(spec.collection), byKey);
    });

    for (const row of settingsRows) {
      const tenantId = String(row.tenant_id || '');
      if (!tenantId) continue;
      if (isNonEmptyObject(row.settings)) db.tenantSettings![tenantId] = row.settings;
      if (isNonEmptyObject(row.payment_config)) db.tenantPaymentConfigs![tenantId] = row.payment_config as any;
      if (isNonEmptyObject(row.notification_prefs)) db.notificationPrefs![tenantId] = row.notification_prefs as any;
      snapshot.tenantSettings.set(tenantId, {
        settings: JSON.stringify(row.settings ?? {}),
        payment: JSON.stringify(row.payment_config ?? {}),
        prefs: JSON.stringify(row.notification_prefs ?? {}),
      });
    }

    for (const row of studioConfigRows) {
      const tenantId = String(row.tenant_id || '');
      if (!tenantId) continue;
      const data = isNonEmptyObject(row.data) ? row.data : {};
      const config = {
        ...data,
        materials: isNonEmptyObject(row.materials) ? row.materials : (data.materials ?? {}),
        templates: Array.isArray(row.templates) ? row.templates : (data.templates ?? []),
        rules: isNonEmptyObject(row.rules) ? row.rules : (data.rules ?? {}),
      };
      db.studioConfigs![tenantId] = config;
      snapshot.studioConfigs.set(tenantId, JSON.stringify(config));
    }

    const defaultTenantId =
      db.tenants.find((t) => t.id === DEFAULT_TENANT_ID)?.id || db.tenants[0]?.id || DEFAULT_TENANT_ID;
    db.settings = db.tenantSettings?.[defaultTenantId] || { ...DEFAULT_SETTINGS };
    db.paymentConfig = db.tenantPaymentConfigs?.[defaultTenantId] || { ...DEFAULT_PAYMENT_CONFIG };

    const shaped = ensureDbShape(db);
    // ensureDbShape fills missing pieces from the seed defaults; keep the loaded snapshot aligned
    // with the shaped object so unchanged records are not re-written.
    this.snapshots.set(shaped, snapshot);
    return shaped;
  }

  async save(db: ErpDatabaseSchema): Promise<void> {
    const supabase = this.requireClient();
    const snapshot = this.snapshots.get(db) ?? emptySnapshot();
    const errors: string[] = [];

    const tenantIds = new Set<string>(
      (db.tenants || []).map((t: any) => String(t?.id || '')).filter(Boolean)
    );
    const ctx: SaveContext = {
      db,
      tenantIds,
      workspaceByTenant: snapshot.workspaceByTenant,
    };

    await this.saveTenants(supabase, db, snapshot, ctx, errors);

    for (const spec of COLLECTION_SPECS) {
      await this.syncCollection(supabase, spec, db, snapshot, ctx, errors);
    }

    await this.saveTenantSettings(supabase, db, snapshot, ctx, errors);
    await this.saveStudioConfigs(supabase, db, snapshot, ctx, errors);

    this.snapshots.set(db, snapshot);

    if (errors.length > 0) {
      const summary = errors.slice(0, 8).join(' | ');
      console.error(`[persistence] ${errors.length} falha(s) ao persistir no Supabase:`, errors);
      throw new Error(`Falha ao persistir dados no Supabase (${errors.length}): ${summary}`);
    }
  }

  private async saveTenants(
    supabase: SupabaseClient,
    db: ErpDatabaseSchema,
    snapshot: PersistenceSnapshot,
    ctx: SaveContext,
    errors: string[]
  ): Promise<void> {
    const prev = snapshot.collections.get('tenants') ?? new Map<string, CollectionSnapshotEntry>();
    const next = new Map<string, CollectionSnapshotEntry>();
    const records = Array.isArray(db.tenants) ? db.tenants : [];

    const usedSlugs = new Map<string, string>();
    for (const record of records) {
      if (!record?.id) continue;
      const baseSlug = slugify(record.slug || record.name || record.nomeFantasia, 'atelier');
      usedSlugs.set(baseSlug, usedSlugs.has(baseSlug) ? usedSlugs.get(baseSlug)! : String(record.id));
    }

    const upserts: Row[] = [];
    for (const record of records) {
      const id = String(record.id || '');
      if (!id) continue;
      const json = JSON.stringify(record);
      let slug = slugify(record.slug || record.name || record.nomeFantasia, 'atelier');
      if (usedSlugs.get(slug) && usedSlugs.get(slug) !== id) {
        slug = `${slug.slice(0, 32)}-${shortHash(id, 6)}`;
      }
      const rowKey = id;
      next.set(id, { json, rowKey });

      const before = prev.get(id);
      if (before && before.json === json) continue;

      upserts.push({
        id,
        name: requiredText(record.name ?? record.nomeFantasia ?? record.razaoSocial, 'Ateliê'),
        slug,
        document: textOrNull(record.document),
        razao_social: textOrNull(record.razaoSocial),
        nome_fantasia: textOrNull(record.nomeFantasia),
        email: textOrNull(record.email),
        phone: textOrNull(record.phone),
        address: textOrNull(record.address),
        primary_color: requiredText(record.primaryColor, '#D4A039'),
        plan_id: requiredText(record.planId, 'basic'),
        status: oneOf(record.status, TENANT_STATUSES, 'active'),
        owner_id: isUuid(record.ownerId) ? record.ownerId : null,
        settings: db.tenantSettings?.[id] ?? {},
        workspace_id: snapshot.workspaceByTenant.get(id) ?? null,
        updated_at: new Date().toISOString(),
        data: record,
      });
    }

    for (const batch of chunk(upserts, UPSERT_CHUNK)) {
      const { error } = await supabase.from('tenants').upsert(batch, { onConflict: 'id' });
      if (!error) continue;
      for (const row of batch) {
        const single = await supabase.from('tenants').upsert(row, { onConflict: 'id' });
        if (single.error) {
          errors.push(`tenants[${row.id}]: ${single.error.message}`);
          next.delete(String(row.id));
        }
      }
    }

    const removed = [...prev.entries()].filter(([key]) => !next.has(key));
    if (removed.length > 0) {
      const ids = removed.map(([, entry]) => entry.rowKey).filter(Boolean);
      if (ids.length > 0) {
        const { error } = await supabase.from('tenants').delete().in('id', ids);
        if (error) errors.push(`tenants(delete): ${error.message}`);
      }
    }

    snapshot.collections.set('tenants', next);
    void ctx;
  }

  private async syncCollection(
    supabase: SupabaseClient,
    spec: CollectionSpec,
    db: ErpDatabaseSchema,
    snapshot: PersistenceSnapshot,
    ctx: SaveContext,
    errors: string[]
  ): Promise<void> {
    const collectionKey = String(spec.collection);
    const table = spec.table;
    const conflict = spec.conflict || 'id';
    const prev = snapshot.collections.get(collectionKey) ?? new Map<string, CollectionSnapshotEntry>();
    const next = new Map<string, CollectionSnapshotEntry>();

    const records: any[] = Array.isArray((db as any)[spec.collection]) ? ((db as any)[spec.collection] as any[]) : [];
    const pending: Array<{ key: string; row: Row }> = [];

    for (const record of records) {
      if (!record || typeof record !== 'object') continue;
      const key = spec.keyOf
        ? spec.keyOf(record)
        : record.id !== undefined && record.id !== null
          ? String(record.id)
          : '';
      if (!key) continue;

      const json = JSON.stringify(record);
      let row: Row | null;
      try {
        row = spec.toRow(record, ctx);
      } catch (err) {
        errors.push(`${table}[${key}]: ${err instanceof Error ? err.message : 'erro ao mapear registro'}`);
        const before = prev.get(key);
        if (before) next.set(key, before);
        continue;
      }

      if (!row) {
        const before = prev.get(key);
        if (before) next.set(key, before);
        continue;
      }

      const rowKey = String(row[conflict] ?? '');
      if (!rowKey) {
        errors.push(`${table}[${key}]: chave de conflito ausente (${conflict})`);
        continue;
      }

      next.set(key, { json, rowKey });
      const before = prev.get(key);
      if (!before || before.json !== json || before.rowKey !== rowKey) {
        pending.push({ key, row });
      }
    }

    for (const batch of chunk(pending, UPSERT_CHUNK)) {
      const { error } = await supabase
        .from(table)
        .upsert(batch.map((item) => item.row), { onConflict: conflict });
      if (!error) continue;
      for (const item of batch) {
        const single = await supabase.from(table).upsert(item.row, { onConflict: conflict });
        if (single.error) {
          errors.push(`${table}[${item.key}]: ${single.error.message}`);
          next.delete(item.key);
        }
      }
    }

    const removed = [...prev.entries()].filter(([key]) => !next.has(key));
    if (removed.length > 0) {
      const rowKeys = removed.map(([, entry]) => entry.rowKey).filter(Boolean);
      for (const keys of chunk(rowKeys, UPSERT_CHUNK)) {
        const { error } = await supabase.from(table).delete().in(conflict, keys);
        if (error) errors.push(`${table}(delete): ${error.message}`);
      }
    }

    snapshot.collections.set(collectionKey, next);
  }

  private async saveTenantSettings(
    supabase: SupabaseClient,
    db: ErpDatabaseSchema,
    snapshot: PersistenceSnapshot,
    ctx: SaveContext,
    errors: string[]
  ): Promise<void> {
    const defaultTenantId =
      db.tenants.find((t: any) => t.id === DEFAULT_TENANT_ID)?.id ||
      db.tenants[0]?.id ||
      DEFAULT_TENANT_ID;

    const tenantIds = new Set<string>();
    for (const t of db.tenants || []) if (t?.id) tenantIds.add(String(t.id));
    for (const id of Object.keys(db.tenantSettings || {})) tenantIds.add(id);
    for (const id of Object.keys(db.tenantPaymentConfigs || {})) tenantIds.add(id);
    for (const id of Object.keys(db.notificationPrefs || {})) tenantIds.add(id);

    const next = new Map<string, SettingsSnapshotEntry>();
    const upserts: Row[] = [];

    for (const tenantId of tenantIds) {
      const settings =
        db.tenantSettings?.[tenantId] ?? (tenantId === defaultTenantId ? db.settings : undefined);
      const payment =
        db.tenantPaymentConfigs?.[tenantId] ?? (tenantId === defaultTenantId ? db.paymentConfig : undefined);
      const prefs = db.notificationPrefs?.[tenantId];

      const entry: SettingsSnapshotEntry = {
        settings: JSON.stringify(isNonEmptyObject(settings) ? settings : {}),
        payment: JSON.stringify(isNonEmptyObject(payment) ? payment : {}),
        prefs: JSON.stringify(isNonEmptyObject(prefs) ? prefs : {}),
      };
      next.set(tenantId, entry);

      const before = snapshot.tenantSettings.get(tenantId);
      if (
        before &&
        before.settings === entry.settings &&
        before.payment === entry.payment &&
        before.prefs === entry.prefs
      ) {
        continue;
      }

      const hasContent = entry.settings !== '{}' || entry.payment !== '{}' || entry.prefs !== '{}';
      const existedBefore = Boolean(before);
      if (!hasContent && !existedBefore) continue;

      upserts.push({
        tenant_id: tenantId,
        settings: JSON.parse(entry.settings),
        payment_config: JSON.parse(entry.payment),
        notification_prefs: JSON.parse(entry.prefs),
        updated_at: new Date().toISOString(),
      });
    }

    for (const batch of chunk(upserts, UPSERT_CHUNK)) {
      const { error } = await supabase.from('erp_tenant_settings').upsert(batch, { onConflict: 'tenant_id' });
      if (error) {
        for (const row of batch) {
          const single = await supabase
            .from('erp_tenant_settings')
            .upsert(row, { onConflict: 'tenant_id' });
          if (single.error) {
            errors.push(`erp_tenant_settings[${row.tenant_id}]: ${single.error.message}`);
            next.delete(String(row.tenant_id));
          }
        }
      }
    }

    const removed = [...snapshot.tenantSettings.keys()].filter((tenantId) => !next.has(tenantId));
    if (removed.length > 0) {
      const { error } = await supabase.from('erp_tenant_settings').delete().in('tenant_id', removed);
      if (error) errors.push(`erp_tenant_settings(delete): ${error.message}`);
    }

    snapshot.tenantSettings = next;
    void ctx;
  }

  private async saveStudioConfigs(
    supabase: SupabaseClient,
    db: ErpDatabaseSchema,
    snapshot: PersistenceSnapshot,
    ctx: SaveContext,
    errors: string[]
  ): Promise<void> {
    const configs = db.studioConfigs || {};
    const next = new Map<string, string>();
    const upserts: Row[] = [];

    for (const [tenantId, rawConfig] of Object.entries(configs)) {
      if (!rawConfig || typeof rawConfig !== 'object') continue;
      const config = {
        materials: isNonEmptyObject((rawConfig as any).materials) ? (rawConfig as any).materials : {},
        templates: Array.isArray((rawConfig as any).templates) ? (rawConfig as any).templates : [],
        rules: isNonEmptyObject((rawConfig as any).rules) ? (rawConfig as any).rules : {},
      };
      const json = JSON.stringify(config);
      next.set(tenantId, json);

      const before = snapshot.studioConfigs.get(tenantId);
      if (before === json) continue;
      if (!ctx.tenantIds.has(tenantId)) continue;

      upserts.push({
        tenant_id: tenantId,
        materials: config.materials,
        templates: config.templates,
        rules: config.rules,
        updated_at: new Date().toISOString(),
        data: {},
      });
    }

    for (const batch of chunk(upserts, UPSERT_CHUNK)) {
      const { error } = await supabase.from('studio_configs').upsert(batch, { onConflict: 'tenant_id' });
      if (error) {
        for (const row of batch) {
          const single = await supabase.from('studio_configs').upsert(row, { onConflict: 'tenant_id' });
          if (single.error) {
            errors.push(`studio_configs[${row.tenant_id}]: ${single.error.message}`);
            next.delete(String(row.tenant_id));
          }
        }
      }
    }

    const removed = [...snapshot.studioConfigs.keys()].filter((tenantId) => !next.has(tenantId));
    if (removed.length > 0) {
      const { error } = await supabase.from('studio_configs').delete().in('tenant_id', removed);
      if (error) errors.push(`studio_configs(delete): ${error.message}`);
    }

    snapshot.studioConfigs = next;
  }
}
