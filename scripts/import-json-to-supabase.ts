/**
 * Imports data/database.json into Supabase (source of truth) without overwriting
 * records that already exist remotely. Run with:
 *
 *   npm run db:import
 *
 * Env: NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (or .env.local / .env.development.local).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);

function loadEnvFile(filePath: string) {
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = value;
  }
}

for (const envFile of ['.env.local', '.env.development.local', '.env']) {
  const candidate = path.join(ROOT, envFile);
  if (fs.existsSync(candidate)) loadEnvFile(candidate);
}

const { resolvePersistenceKind, createDriver } = await import('../src/lib/server/persistence/index.ts');
const { ensureDbShape } = await import('../src/lib/server/persistence/schema.ts');

if (resolvePersistenceKind() !== 'supabase') {
  console.error(
    'Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente (ou use ERP_STORAGE_DRIVER=supabase).'
  );
  process.exit(1);
}

const localFile = process.env.ERP_DATA_FILE || path.join(ROOT, 'data', 'database.json');
const local = ensureDbShape(JSON.parse(fs.readFileSync(localFile, 'utf8')));

const driver = createDriver('supabase');
const remote = await driver.load();

const imported: Record<string, number> = {};

function mergeById(target: any[], incoming: any[], keyField = 'id') {
  const existing = new Set(target.map((item) => String(item?.[keyField] ?? '')));
  let added = 0;
  for (const item of incoming || []) {
    const key = String(item?.[keyField] ?? '');
    if (!key || existing.has(key)) continue;
    target.push(item);
    existing.add(key);
    added++;
  }
  return added;
}

if (!remote) {
  await driver.save(local);
  for (const [key, value] of Object.entries(local)) {
    imported[key] = Array.isArray(value) ? value.length : 1;
  }
} else {
  const db = remote;

  // Tenants: add missing ones; for existing ones fill only empty fields (never overwrite remote values)
  for (const localTenant of local.tenants) {
    const existing = db.tenants.find((t: any) => t.id === localTenant.id);
    if (!existing) {
      db.tenants.push(localTenant);
      imported.tenants = (imported.tenants || 0) + 1;
      continue;
    }
    let filled = 0;
    for (const [field, value] of Object.entries(localTenant)) {
      const current = existing[field];
      if ((current === undefined || current === null || current === '') && value !== undefined && value !== null && value !== '') {
        existing[field] = value;
        filled++;
      }
    }
    if (filled > 0) imported.tenants = (imported.tenants || 0) + 1;
  }

  // Users: dedupe by id and e-mail
  const remoteEmails = new Set(db.users.map((u: any) => String(u.email || '').toLowerCase()));
  for (const user of local.users) {
    const email = String(user.email || '').toLowerCase();
    if (db.users.some((u: any) => u.id === user.id) || (email && remoteEmails.has(email))) continue;
    db.users.push(user);
    if (email) remoteEmails.add(email);
    imported.users = (imported.users || 0) + 1;
  }

  const arrayCollections = [
    'subscriptions',
    'ateliers',
    'clients',
    'inventory',
    'products',
    'quotes',
    'orders',
    'productionTasks',
    'transactions',
    'payables',
    'receivables',
    'paymentCharges',
    'notifications',
    'auditLogs',
    'passwordResetTokens',
    'studioClients',
    'studioCreations',
    'studioRequests',
    'teamInvitations',
  ] as const;

  for (const key of arrayCollections) {
    let added = 0;
    if (key === 'subscriptions') {
      added = mergeById(db.subscriptions, local.subscriptions, 'organizationId');
    } else if (key === 'passwordResetTokens') {
      added = mergeById(db.passwordResetTokens, local.passwordResetTokens, 'email');
    } else {
      added = mergeById(db[key] as any[], local[key] as any[]);
    }
    if (added > 0) imported[key] = added;
  }

  // Registries keyed by their natural keys
  for (const entry of local.trialRegistry || []) {
    if ((db.trialRegistry || []).some((t) => t.identityKey === entry.identityKey)) continue;
    db.trialRegistry!.push(entry);
    imported.trialRegistry = (imported.trialRegistry || 0) + 1;
  }

  for (const entry of local.stripeWebhookEvents || []) {
    if ((db.stripeWebhookEvents || []).some((e) => e.eventId === entry.eventId)) continue;
    db.stripeWebhookEvents!.push(entry);
    imported.stripeWebhookEvents = (imported.stripeWebhookEvents || 0) + 1;
  }

  for (const invoice of local.billingInvoices || []) {
    if ((db.billingInvoices || []).some((i) => i.id === invoice.id)) continue;
    db.billingInvoices!.push(invoice);
    imported.billingInvoices = (imported.billingInvoices || 0) + 1;
  }

  // Per-tenant settings / gateway / preferences / studio config
  db.tenantSettings = db.tenantSettings || {};
  db.tenantPaymentConfigs = db.tenantPaymentConfigs || {};
  db.notificationPrefs = db.notificationPrefs || {};
  db.studioConfigs = db.studioConfigs || {};

  for (const [tenantId, settings] of Object.entries(local.tenantSettings || {})) {
    if (!db.tenantSettings[tenantId]) {
      db.tenantSettings[tenantId] = settings;
      imported.tenantSettings = (imported.tenantSettings || 0) + 1;
    }
  }
  const defaultTenantId = db.tenants.find((t: any) => t.id === 'tenant_atelie_sagrado')?.id || db.tenants[0]?.id;
  if (defaultTenantId && !db.tenantSettings[defaultTenantId] && local.settings) {
    db.tenantSettings[defaultTenantId] = local.settings;
    imported.settings = 1;
  }
  for (const [tenantId, config] of Object.entries(local.tenantPaymentConfigs || {})) {
    if (!db.tenantPaymentConfigs[tenantId]) {
      db.tenantPaymentConfigs[tenantId] = config;
      imported.tenantPaymentConfigs = (imported.tenantPaymentConfigs || 0) + 1;
    }
  }
  for (const [tenantId, prefs] of Object.entries(local.notificationPrefs || {})) {
    if (!db.notificationPrefs[tenantId]) {
      db.notificationPrefs[tenantId] = prefs;
      imported.notificationPrefs = (imported.notificationPrefs || 0) + 1;
    }
  }
  for (const [tenantId, config] of Object.entries(local.studioConfigs || {})) {
    if (!db.studioConfigs[tenantId]) {
      db.studioConfigs[tenantId] = config as any;
      imported.studioConfigs = (imported.studioConfigs || 0) + 1;
    }
  }

  const hasChanges = Object.values(imported).some((count) => count > 0);
  if (!hasChanges) {
    console.log('Nada a importar: todos os registros locais já existem no Supabase.');
    process.exit(0);
  }

  await driver.save(db);
}

const summary = Object.entries(imported)
  .filter(([, count]) => count > 0)
  .map(([key, count]) => `${key}: ${count}`)
  .join(', ');

console.log(`Importação concluída (${localFile} -> Supabase). ${summary || 'Nenhum registro novo.'}`);
