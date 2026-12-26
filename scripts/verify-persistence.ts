/**
 * Integration check for the Supabase persistence driver.
 * Creates an isolated test tenant, writes one record per collection, reloads with a
 * fresh driver instance, verifies round-trip fidelity, then removes everything.
 *
 *   npm run db:verify
 */
import assert from 'node:assert/strict';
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

if (resolvePersistenceKind() !== 'supabase') {
  console.error('Supabase não configurado — verificação ignorada.');
  process.exit(1);
}

const TEST_TENANT = `tenant_verify_${Date.now().toString(36)}`;
const ARRAY_COLLECTIONS = [
  'subscriptions',
  'ateliers',
  'users',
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
  'trialRegistry',
  'stripeWebhookEvents',
  'billingInvoices',
] as const;

const now = new Date().toISOString();
const today = now.slice(0, 10);

const clientId = `cli_verify_${Date.now()}`;
const studioClientId = `stc_verify_${Date.now()}`;
const studioCreationId = `stc_cr_verify_${Date.now()}`;
const studioRequestId = `sol_verify_${Date.now()}`;
const quoteId = `q_verify_${Date.now()}`;
const orderId = `ord_verify_${Date.now()}`;

const testRecords: Record<string, any> = {
  tenants: [
    {
      id: TEST_TENANT,
      name: 'Tenant Verify',
      slug: `verify-${Date.now().toString(36)}`,
      document: '000',
      razaoSocial: 'Verify LTDA',
      nomeFantasia: 'Verify',
      email: 'verify@example.com',
      phone: '000',
      address: 'Rua Verify',
      primaryColor: '#123456',
      planId: 'professional',
      status: 'trial',
      ownerId: 'u_verify',
      createdAt: now,
    },
  ],
  users: [
    {
      id: 'u_verify_owner',
      tenantId: TEST_TENANT,
      name: 'Verify User',
      email: `verify-${Date.now()}@example.com`,
      password: 'scrypt:fake:hash',
      role: 'ADMIN',
      isOwner: true,
      createdAt: now,
    },
  ],
  subscriptions: [
    {
      id: `sub_${TEST_TENANT}`,
      organizationId: TEST_TENANT,
      ownerUserId: 'u_verify_owner',
      planId: 'professional',
      status: 'trialing',
      canonicalStatus: 'TRIAL',
      billingCycle: 'monthly',
      price: 0,
      currency: 'BRL',
      startedAt: now,
      currentPeriodStart: now,
      currentPeriodEnd: new Date(Date.now() + 20 * 86400000).toISOString(),
      trialStartedAt: now,
      trialEndsAt: new Date(Date.now() + 20 * 86400000).toISOString(),
      trialUsed: true,
      cancelAtPeriodEnd: false,
    },
  ],
  ateliers: [
    { id: 'atl_verify', tenantId: TEST_TENANT, name: 'Ateliê Verify', code: 'ATL-V', operatorIds: ['u_verify_owner'], isActive: true, notes: '', createdAt: now },
  ],
  clients: [
    {
      id: clientId,
      tenantId: TEST_TENANT,
      type: 'PF',
      name: 'Cliente Verify',
      document: '123',
      email: 'cliente.verify@example.com',
      phone: '999',
      whatsapp: '999',
      cep: '01000-000',
      street: 'Rua A',
      number: '10',
      complement: '',
      neighborhood: 'Centro',
      city: 'São Paulo',
      state: 'SP',
      notes: '',
      createdAt: now,
    },
  ],
  inventory: [
    { id: 'mat_verify', tenantId: TEST_TENANT, code: 'MAT-V', name: 'Conta Verify', category: 'Contas', supplier: 'Forn', unit: 'unidade', quantity: 12, minQuantity: 2, unitValue: 1.5, calcMethod: 'fixed', status: 'active', createdAt: now },
  ],
  products: [
    { id: 'prd_verify', tenantId: TEST_TENANT, sku: 'SKU-V', name: 'Terço Verify', category: 'Terços', description: 'Teste', productionTimeMin: 45, finalWeightG: 30, sellingPrice: 99.9, composition: [], status: 'active', createdAt: now },
  ],
  studioClients: [
    { id: studioClientId, tenantId: TEST_TENANT, name: 'Studio Verify', email: `studio-${Date.now()}@example.com`, phone: '888', passwordHash: 'x', createdAt: now },
  ],
  studioCreations: [
    {
      id: studioCreationId,
      tenantId: TEST_TENANT,
      shareSlug: `verify-${Date.now().toString(36)}`,
      studioClientId,
      clientName: 'Studio Verify',
      clientEmail: 'studio.verify@example.com',
      name: 'Criação Verify',
      templateId: 'tpl_verify',
      templateName: 'Modelo Verify',
      constructionMode: 'chain',
      metalTier: 'standard',
      slots: { a: 1 },
      personalization: {},
      bomSummary: [],
      estimatedPrice: 120,
      estimatedWeightG: 25,
      compositionDescription: 'desc',
      version: 1,
      status: 'saved',
      createdAt: now,
      updatedAt: now,
    },
  ],
  studioRequests: [
    {
      id: studioRequestId,
      code: `SOL-VERIFY-${Date.now()}`,
      tenantId: TEST_TENANT,
      clientName: 'Cliente Verify',
      clientWhatsapp: '+5511999999999',
      templateId: 'tpl_verify',
      templateName: 'Modelo Verify',
      originalSlots: {},
      originalBom: [],
      originalPersonalization: {},
      compositionDescription: 'desc',
      status: 'pendente_avaliacao',
      history: [],
      createdAt: now,
      updatedAt: now,
    },
  ],
  quotes: [
    {
      id: quoteId,
      tenantId: TEST_TENANT,
      clientId,
      clientName: 'Cliente Verify',
      items: [{ productId: 'prd_verify', productName: 'Terço Verify', quantity: 1, unitPrice: 99.9 }],
      subtotal: 99.9,
      discount: 0,
      shipping: 0,
      total: 99.9,
      status: 'approved',
      date: today,
      studioCreationId,
      studioRequestId,
      createdAt: now,
    },
  ],
  orders: [
    {
      id: orderId,
      tenantId: TEST_TENANT,
      orderNumber: `PED-VERIFY-${Date.now()}`,
      clientId,
      clientName: 'Cliente Verify',
      items: [{ productId: 'prd_verify', quantity: 1 }],
      totalValue: 99.9,
      status: 'received',
      priority: 'Alta',
      dueDate: today,
      timeline: [],
      originQuoteId: quoteId,
      createdAt: now,
    },
  ],
  productionTasks: [
    { id: 't_verify', tenantId: TEST_TENANT, orderId, orderNumber: 'PED-VERIFY', productId: 'prd_verify', productName: 'Terço Verify', status: 'todo', responsible: 'Equipe', startDate: null, endDate: null, createdAt: now },
  ],
  transactions: [
    { id: 'tr_verify', tenantId: TEST_TENANT, type: 'income', category: 'Venda', contactName: 'Cliente Verify', value: 99.9, date: today, paymentMethod: 'pix', notes: '', createdAt: now },
  ],
  payables: [
    { id: 'pay_verify', tenantId: TEST_TENANT, description: 'Conta verify', supplierName: 'Forn', category: 'Compra', issueDate: today, dueDate: today, amount: 50, paidAmount: 0, installmentNumber: 1, totalInstallments: 1, status: 'pending', createdAt: now },
  ],
  receivables: [
    { id: 'rec_verify', tenantId: TEST_TENANT, description: 'Receber verify', clientName: 'Cliente Verify', clientId, orderId, orderNumber: 'PED-VERIFY', category: 'Venda', issueDate: today, dueDate: today, amount: 99.9, receivedAmount: 0, installmentNumber: 1, totalInstallments: 1, status: 'pending', createdAt: now },
  ],
  paymentCharges: [
    { id: 'chg_verify', tenantId: TEST_TENANT, orderId, customerName: 'Cliente Verify', customerDocument: '123', amount: 99.9, method: 'pix', status: 'pending', gatewayName: 'pix_bacen', idempotencyKey: `idemp_verify_${Date.now()}`, createdAt: now },
  ],
  notifications: [
    { id: 'notif_verify', tenantId: TEST_TENANT, title: 'Verify', message: 'Notificação verify', type: 'info', date: now, read: false, createdAt: now },
  ],
  auditLogs: [
    { id: 'l_verify', tenantId: TEST_TENANT, user: 'verify@example.com', action: 'Verify', timestamp: now, details: 'Audit verify' },
  ],
  billingInvoices: [
    { id: 'inv_verify', tenantId: TEST_TENANT, number: 'INV-VERIFY', date: today, amount: 49.9, status: 'paid', billingCycle: 'monthly', createdAt: now },
  ],
  passwordResetTokens: [
    { email: `verify-${Date.now()}@example.com`, userId: 'u_verify_owner', token: 'REC-VERIFY', expiresAt: Date.now() + 900000, used: false },
  ],
  teamInvitations: [
    { id: 'invteam_verify', tenant_id: TEST_TENANT, email: 'convidado.verify@example.com', role: 'VENDEDOR', token_hash: `hash_verify_${Date.now()}`, expires_at: now, accepted_at: null, created_at: now },
  ],
  trialRegistry: [
    { identityKey: `verify-${Date.now()}@example.com`, email: `verify-${Date.now()}@example.com`, userId: 'u_verify_owner', tenantId: TEST_TENANT, startedAt: now },
  ],
  stripeWebhookEvents: [
    { eventId: `evt_verify_${Date.now()}`, eventType: 'verify.event', processedAt: now },
  ],
};

testRecords.settings = { companyName: 'Tenant Verify', theme: 'light' };
testRecords.paymentConfig = { enabled: true, gateway: 'pix_bacen', pixKey: 'verify@pix', autoReconcile: true, sandbox: true };
testRecords.notificationPrefs = { newStudioRequest: true, pendingDigest: false, quoteFollowup: true };
testRecords.studioConfig = { materials: { mat_verify: { inventoryId: 'mat_verify', enabled: true } }, templates: [{ id: 'tpl_verify', name: 'Modelo Verify' }], rules: { enabled: true } };

function matchesTest(record: any): boolean {
  if (!record || typeof record !== 'object') return false;
  const tenant = record.tenantId || record.organizationId || record.tenant_id || record.tenantId;
  if (tenant === TEST_TENANT) return true;
  if (record.email && String(record.email).includes('verify-')) return true;
  if (record.identityKey && String(record.identityKey).includes('verify-')) return true;
  if (record.eventId && String(record.eventId).startsWith('evt_verify_')) return true;
  if (record.token_hash && String(record.token_hash).startsWith('hash_verify_')) return true;
  return false;
}

function stripTestRecords(db: any) {
  for (const key of ARRAY_COLLECTIONS) {
    db[key] = (db[key] || []).filter((record: any) => !matchesTest(record));
  }
  db.tenants = (db.tenants || []).filter((tenant: any) => tenant.id !== TEST_TENANT);
  if (db.tenantSettings) delete db.tenantSettings[TEST_TENANT];
  if (db.tenantPaymentConfigs) delete db.tenantPaymentConfigs[TEST_TENANT];
  if (db.notificationPrefs) delete db.notificationPrefs[TEST_TENANT];
  if (db.studioConfigs) delete db.studioConfigs[TEST_TENANT];
}

async function cleanup() {
  const driver = createDriver('supabase');
  const db = await driver.load();
  if (!db) return;
  stripTestRecords(db);
  await driver.save(db);
}

let failed = false;
try {
  // 1. Create test records
  {
    const driver = createDriver('supabase');
    const db = await driver.load();
    assert.ok(db, 'Banco remoto vazio — rode o seed/import antes da verificação.');
    db.tenants.push(testRecords.tenants[0]);
    for (const key of ARRAY_COLLECTIONS) {
      if (key === 'tenants') continue;
      db[key].push(...(testRecords[key] || []));
    }
    db.tenantSettings[TEST_TENANT] = testRecords.settings;
    db.tenantPaymentConfigs[TEST_TENANT] = testRecords.paymentConfig;
    db.notificationPrefs[TEST_TENANT] = testRecords.notificationPrefs;
    db.studioConfigs[TEST_TENANT] = testRecords.studioConfig;
    if (TEST_TENANT === (db.tenants[0]?.id || '')) db.settings = testRecords.settings;
    await driver.save(db);
    console.log('1. escrita inicial: ok');
  }

  // 2. Reload with a fresh driver instance and verify fidelity
  {
    const driver = createDriver('supabase');
    const db = await driver.load();
    assert.ok(db);
    assert.ok(db.tenants.some((t: any) => t.id === TEST_TENANT), 'tenant não persistiu');

    const find = (collection: string, id: string) => (db[collection] || []).find((r: any) => r.id === id);

    assert.equal(find('clients', clientId)?.name, 'Cliente Verify');
    assert.equal(find('clients', clientId)?.city, 'São Paulo');
    assert.equal(find('inventory', 'mat_verify')?.quantity, 12);
    assert.equal(find('products', 'prd_verify')?.sellingPrice, 99.9);
    assert.equal(find('quotes', quoteId)?.total, 99.9);
    assert.equal(find('quotes', quoteId)?.studioCreationId, studioCreationId);
    assert.equal(find('quotes', quoteId)?.studioRequestId, studioRequestId);
    assert.equal(find('orders', orderId)?.originQuoteId, quoteId);
    assert.equal(find('orders', orderId)?.priority, 'Alta');
    assert.equal(find('productionTasks', 't_verify')?.orderId, orderId);
    assert.equal(find('transactions', 'tr_verify')?.type, 'income');
    assert.equal(find('payables', 'pay_verify')?.amount, 50);
    assert.equal(find('receivables', 'rec_verify')?.orderId, orderId);
    assert.equal(find('paymentCharges', 'chg_verify')?.amount, 99.9);
    assert.equal(find('notifications', 'notif_verify')?.read, false);
    assert.equal(find('auditLogs', 'l_verify')?.action, 'Verify');
    assert.equal(find('billingInvoices', 'inv_verify')?.status, 'paid');
    assert.equal(find('studioClients', studioClientId)?.name, 'Studio Verify');
    assert.equal(find('studioCreations', studioCreationId)?.name, 'Criação Verify');
    assert.equal(find('studioRequests', studioRequestId)?.code.startsWith('SOL-VERIFY-'), true);
    assert.equal(find('users', 'u_verify_owner')?.email.startsWith('verify-'), true);
    assert.equal(db.users.find((u: any) => u.id === 'u_verify_owner')?.password, 'scrypt:fake:hash');
    assert.equal(db.teamInvitations.find((i: any) => i.id === 'invteam_verify')?.email, 'convidado.verify@example.com');
    assert.ok(db.trialRegistry!.some((t) => t.tenantId === TEST_TENANT));
    assert.ok(db.stripeWebhookEvents!.some((e) => e.eventType === 'verify.event'));
    assert.ok(db.passwordResetTokens.some((t: any) => t.token === 'REC-VERIFY' && t.expiresAt > Date.now()));
    const sub = db.subscriptions.find((s: any) => s.organizationId === TEST_TENANT);
    assert.ok(sub, 'subscription não persistiu');
    assert.equal(sub.canonicalStatus, 'TRIAL');
    assert.equal(sub.planId, 'professional');
    assert.equal(db.tenantSettings[TEST_TENANT]?.companyName, 'Tenant Verify');
    assert.equal(db.tenantPaymentConfigs[TEST_TENANT]?.pixKey, 'verify@pix');
    assert.equal(db.notificationPrefs[TEST_TENANT]?.quoteFollowup, true);
    assert.equal(db.studioConfigs[TEST_TENANT]?.rules?.enabled, true);
    console.log('2. round-trip: ok');
  }

  // 3. Update + delete diff
  {
    const driver = createDriver('supabase');
    const db = await driver.load();
    const client = db.clients.find((c: any) => c.id === clientId);
    client.name = 'Cliente Verify Atualizado';
    client.city = 'Campinas';
    db.notifications = db.notifications.filter((n: any) => n.id !== 'notif_verify');
    db.payables = db.payables.filter((p: any) => p.id !== 'pay_verify');
    await driver.save(db);
    console.log('3. atualização/remoção: ok');
  }
  {
    const driver = createDriver('supabase');
    const db = await driver.load();
    const client = db.clients.find((c: any) => c.id === clientId);
    assert.equal(client?.name, 'Cliente Verify Atualizado');
    assert.equal(client?.city, 'Campinas');
    assert.equal(db.notifications.some((n: any) => n.id === 'notif_verify'), false);
    assert.equal(db.payables.some((p: any) => p.id === 'pay_verify'), false);
    console.log('4. verificação pós-diff: ok');
  }

  // 4. Save without changes must not error and must keep data intact
  {
    const driver = createDriver('supabase');
    const db = await driver.load();
    await driver.save(db);
    console.log('5. save no-op: ok');
  }
} catch (error) {
  failed = true;
  console.error('FALHA na verificação de persistência:', error);
} finally {
  try {
    await cleanup();
    const driver = createDriver('supabase');
    const db = await driver.load();
    assert.ok(db);
    assert.equal(db.tenants.some((t: any) => t.id === TEST_TENANT), false);
    assert.equal((db.clients || []).some((c: any) => matchesTest(c)), false);
    assert.equal(db.tenantSettings[TEST_TENANT], undefined);
    console.log('6. limpeza: ok');
  } catch (cleanupError) {
    failed = true;
    console.error('FALHA na limpeza dos dados de verificação:', cleanupError);
  }
}

process.exit(failed ? 1 : 0);
