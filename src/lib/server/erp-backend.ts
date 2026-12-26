import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DEFAULT_ROSARY_TEMPLATES, DEFAULT_STUDIO_RULES } from '../studio/catalogHelpers';
import type { RbacActionId, RbacMatrix, RbacModuleId } from '../../domain/types/rbac';
import type {
  StudioClientAccount,
  StudioCreation,
  StudioRequest,
  StudioTenantConfig,
} from '../../types/studio';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const RUNTIME_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
const RUNTIME_JWT_SECRET = crypto.randomBytes(32).toString('hex');
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || RUNTIME_ENCRYPTION_KEY;
const JWT_SECRET = process.env.JWT_SECRET || RUNTIME_JWT_SECRET;
const IV_LENGTH = 16;

export interface ErpDatabaseSchema {
  tenants: any[];
  subscriptions: any[];
  ateliers: any[];
  users: any[];
  clients: any[];
  inventory: any[];
  products: any[];
  quotes: any[];
  orders: any[];
  productionTasks: any[];
  transactions: any[];
  settings: any;
  tenantSettings?: Record<string, any>;
  notifications: any[];
  auditLogs: any[];
  passwordResetTokens: any[];
  payables: any[];
  receivables: any[];
  paymentCharges: any[];
  paymentConfig: {
    enabled: boolean;
    gateway: string;
    pixKey: string;
    autoReconcile: boolean;
    sandbox: boolean;
  };
  tenantPaymentConfigs?: Record<string, {
    enabled: boolean;
    gateway: string;
    pixKey: string;
    autoReconcile: boolean;
    sandbox: boolean;
  }>;
  studioClients: StudioClientAccount[];
  studioCreations: StudioCreation[];
  studioRequests: StudioRequest[];
  studioConfigs?: Record<string, StudioTenantConfig>;
  teamInvitations: any[];
  notificationPrefs?: Record<string, { newStudioRequest: boolean; pendingDigest: boolean; quoteFollowup: boolean }>;
  trialRegistry?: Array<{
    identityKey: string;
    email: string;
    userId: string;
    tenantId: string;
    startedAt: string;
  }>;
  stripeWebhookEvents?: Array<{
    eventId: string;
    eventType: string;
    processedAt: string;
  }>;
  billingInvoices?: any[];
}

export interface RequestUser {
  id: string;
  name: string;
  username?: string;
  email: string;
  role: string;
  isAdmin?: boolean;
  isOwner?: boolean;
  tenantId?: string;
  activeTenantId?: string;
  tenants?: any[];
  rbacPreset?: string;
  rbacMatrix?: RbacMatrix;
}

export function encryptField(text: string): string {
  try {
    if (!text || typeof text !== 'string') return text || '';
    const iv = crypto.randomBytes(IV_LENGTH);
    const keyBuffer = crypto.createHash('sha256').update(ENCRYPTION_KEY).digest();
    const cipher = crypto.createCipheriv('aes-256-cbc', keyBuffer, iv);
    let encrypted = cipher.update(text);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return iv.toString('hex') + ':' + encrypted.toString('hex');
  } catch {
    return text || '';
  }
}

export function decryptField(text: string): string {
  try {
    if (!text || typeof text !== 'string' || !text.includes(':')) return text || '';
    const textParts = text.split(':');
    const iv = Buffer.from(textParts.shift()!, 'hex');
    const encryptedText = Buffer.from(textParts.join(':'), 'hex');
    const keyBuffer = crypto.createHash('sha256').update(ENCRYPTION_KEY).digest();
    const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuffer, iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
  } catch {
    return text || '';
  }
}

/**
 * Hashes password using per-user random salt with scrypt.
 * Format: `scrypt:<saltHex>:<derivedKeyHex>`
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against either a modern `scrypt:<salt>:<hash>`
 * or a legacy SHA-256 hex digest.
 */
export function verifyPassword(password: string, storedHash: string): { valid: boolean; needsRehash: boolean } {
  if (!password || !storedHash || typeof storedHash !== 'string') {
    return { valid: false, needsRehash: false };
  }

  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return { valid: false, needsRehash: false };
    const [, salt, expectedHex] = parts;
    try {
      const derivedBuf = crypto.scryptSync(password, salt, 64);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      if (derivedBuf.length !== expectedBuf.length) {
        return { valid: false, needsRehash: false };
      }
      return { valid: crypto.timingSafeEqual(derivedBuf, expectedBuf), needsRehash: false };
    } catch {
      return { valid: false, needsRehash: false };
    }
  }

  // Legacy SHA-256 support (auto-migrated on login)
  const legacyHash = crypto.createHash('sha256').update(password + 'atelie-salt-2026').digest('hex');
  try {
    const legacyBuf = Buffer.from(legacyHash, 'hex');
    const storedBuf = Buffer.from(storedHash, 'hex');
    if (legacyBuf.length === storedBuf.length && crypto.timingSafeEqual(legacyBuf, storedBuf)) {
      return { valid: true, needsRehash: true };
    }
  } catch {
    // ignore malformed hex
  }
  return { valid: false, needsRehash: false };
}

function base64UrlEncode(str: string): string {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

export function signJwt(payload: Record<string, any>, expiresInSeconds = 3600): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const fullPayload = { ...payload, exp };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const signatureInput = `${encodedHeader}.${encodedPayload}`;

  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(signatureInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${signatureInput}.${signature}`;
}

export function verifyJwt(token: string): any | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, signature] = parts;
    const signatureInput = `${headerB64}.${payloadB64}`;

    const expectedSignature = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(signatureInput)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSignature);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(payloadB64));
    if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

const DEFAULT_SETTINGS = {
  companyName: 'Ateliê Sagrado',
  logo: '📿',
  cnpj: '12.345.678/0001-90',
  phone: '(11) 98765-4321',
  address: 'Rua das Rosas, 108, Bairro das Graças - São Paulo/SP',
  defaultMarginPercent: 120,
  indirectCosts: 5.5,
  laborHourlyRate: 25.0,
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

function createDefaultDatabase(): ErpDatabaseSchema {
  return {
    tenants: [
      {
        id: 'tenant_atelie_sagrado',
        name: 'Ateliê Sagrado',
        slug: 'matriz',
        document: '12.345.678/0001-90',
        razaoSocial: 'Ateliê Sagrado Arte Sacra LTDA',
        nomeFantasia: 'Ateliê Sagrado',
        email: 'contato@ateliesagrado.com.br',
        phone: '(11) 98765-4321',
        address: 'Rua das Flores, 120 - Centro, São Paulo/SP',
        primaryColor: '#D4AF37',
        planId: 'professional',
        status: 'active',
        ownerId: 'u1',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    users: [
      {
        id: 'u1',
        username: 'admin',
        name: 'Administrador Titular',
        email: 'admin@atelie.com',
        password: hashPassword('301310Lr'),
        role: 'ADMIN',
        tenantId: 'tenant_atelie_sagrado',
        photo: '',
        preferences: { theme: 'light', language: 'pt-BR' },
        createdAt: new Date().toISOString(),
      },
    ],
    clients: [],
    inventory: [],
    products: [],
    quotes: [],
    orders: [],
    productionTasks: [],
    transactions: [],
    settings: { ...DEFAULT_SETTINGS },
    tenantSettings: {
      tenant_atelie_sagrado: { ...DEFAULT_SETTINGS },
    },
    notifications: [],
    auditLogs: [
      {
        id: 'l1',
        tenantId: 'tenant_atelie_sagrado',
        user: 'admin@atelie.com',
        action: 'Sistema Inicializado',
        timestamp: new Date().toISOString(),
        details: 'MIRADO — ERP & Ateliê Católico inicializado em Next.js App Router.',
      },
    ],
    payables: [],
    receivables: [],
    paymentCharges: [],
    paymentConfig: { ...DEFAULT_PAYMENT_CONFIG },
    tenantPaymentConfigs: {
      tenant_atelie_sagrado: { ...DEFAULT_PAYMENT_CONFIG },
    },
    subscriptions: [],
    ateliers: [
      {
        id: 'atl_matriz',
        organizationId: 'tenant_atelie_sagrado',
        name: 'Bancada Central de Montagem',
        code: 'ATL-01',
        operatorIds: ['u1'],
        isActive: true,
        notes: 'Unidade principal de confecção',
        createdAt: new Date().toISOString(),
      },
    ],
    passwordResetTokens: [],
    studioClients: [],
    studioCreations: [],
    studioRequests: [],
    teamInvitations: [],
    notificationPrefs: {},
    studioConfigs: {
      tenant_atelie_sagrado: {
        materials: {},
        templates: DEFAULT_ROSARY_TEMPLATES,
        rules: { ...DEFAULT_STUDIO_RULES },
      },
    },
  };
}

function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getDb(): ErpDatabaseSchema {
  ensureDirectories();
  let db: ErpDatabaseSchema;

  if (fs.existsSync(DB_FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    } catch {
      db = createDefaultDatabase();
      saveDb(db);
    }
  } else {
    db = createDefaultDatabase();
    saveDb(db);
  }

  db.tenants = db.tenants || [];
  db.subscriptions = db.subscriptions || [];
  db.trialRegistry = db.trialRegistry || [];
  db.stripeWebhookEvents = db.stripeWebhookEvents || [];
  db.billingInvoices = db.billingInvoices || [];
  db.ateliers = db.ateliers || [];
  db.users = db.users || [];
  db.clients = db.clients || [];
  db.inventory = db.inventory || [];
  db.products = db.products || [];
  db.quotes = db.quotes || [];
  db.orders = db.orders || [];
  db.productionTasks = db.productionTasks || [];
  db.transactions = db.transactions || [];
  db.notifications = db.notifications || [];
  db.auditLogs = db.auditLogs || [];
  db.passwordResetTokens = db.passwordResetTokens || [];
  db.payables = db.payables || [];
  db.receivables = db.receivables || [];
  db.paymentCharges = db.paymentCharges || [];
  db.settings = db.settings || { ...DEFAULT_SETTINGS };
  db.tenantSettings = db.tenantSettings || {};
  db.paymentConfig = db.paymentConfig || { ...DEFAULT_PAYMENT_CONFIG };
  db.tenantPaymentConfigs = db.tenantPaymentConfigs || {};
  db.studioClients = db.studioClients || [];
  db.studioCreations = db.studioCreations || [];
  db.studioRequests = db.studioRequests || [];
  db.studioConfigs = db.studioConfigs || {};
  db.teamInvitations = db.teamInvitations || [];
  db.notificationPrefs = db.notificationPrefs || {};
  return db;
}

export function saveDb(db: ErpDatabaseSchema): void {
  ensureDirectories();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

export function isActiveRecord(item: any): boolean {
  return Boolean(item) && item.isDeleted !== true;
}

export function matchesTenant(item: any, tenantId: string): boolean {
  if (!item || !isActiveRecord(item)) return false;
  const itemTenant = item.tenantId || item.organizationId;
  if (!itemTenant) {
    return tenantId === 'tenant_atelie_sagrado';
  }
  return itemTenant === tenantId;
}

export function getTenantSettings(db: ErpDatabaseSchema, tenantId: string): any {
  const tenantRecord = db.tenants.find((t) => t.id === tenantId);
  const perTenant = db.tenantSettings?.[tenantId] || tenantRecord?.settings;
  if (perTenant) {
    return { ...DEFAULT_SETTINGS, ...perTenant };
  }
  if (tenantId === 'tenant_atelie_sagrado' && db.settings) {
    return { ...DEFAULT_SETTINGS, ...db.settings };
  }
  return {
    ...DEFAULT_SETTINGS,
    companyName: tenantRecord?.nomeFantasia || tenantRecord?.name || DEFAULT_SETTINGS.companyName,
    cnpj: tenantRecord?.document || '',
    phone: tenantRecord?.phone || '',
    address: tenantRecord?.address || '',
  };
}

export function updateTenantSettings(db: ErpDatabaseSchema, tenantId: string, patch: Record<string, any>): any {
  const current = getTenantSettings(db, tenantId);
  const updated = { ...current, ...patch };
  db.tenantSettings = db.tenantSettings || {};
  db.tenantSettings[tenantId] = updated;
  if (tenantId === 'tenant_atelie_sagrado') {
    db.settings = updated;
  }
  return updated;
}

export function getTenantPaymentConfig(db: ErpDatabaseSchema, tenantId: string) {
  const perTenant = db.tenantPaymentConfigs?.[tenantId];
  if (perTenant) {
    return { ...DEFAULT_PAYMENT_CONFIG, ...perTenant };
  }
  if (tenantId === 'tenant_atelie_sagrado' && db.paymentConfig) {
    return { ...DEFAULT_PAYMENT_CONFIG, ...db.paymentConfig };
  }
  return { ...DEFAULT_PAYMENT_CONFIG };
}

export function updateTenantPaymentConfig(db: ErpDatabaseSchema, tenantId: string, patch: Record<string, any>) {
  const current = getTenantPaymentConfig(db, tenantId);
  const updated = { ...current, ...patch };
  db.tenantPaymentConfigs = db.tenantPaymentConfigs || {};
  db.tenantPaymentConfigs[tenantId] = updated;
  if (tenantId === 'tenant_atelie_sagrado') {
    db.paymentConfig = updated;
  }
  return updated;
}

export function writeAuditLog(
  db: ErpDatabaseSchema,
  user: string,
  action: string,
  details: string,
  tenantId: string = 'tenant_atelie_sagrado'
) {
  const newLog = {
    id: 'l' + Date.now() + Math.random().toString(36).substring(2, 6),
    tenantId,
    user,
    action,
    timestamp: new Date().toISOString(),
    details,
  };
  db.auditLogs.unshift(newLog);
  if (db.auditLogs.length > 1000) db.auditLogs.pop();
  saveDb(db);
}

export function authenticateRequest(request: Request): {
  user: RequestUser;
  tenantId: string;
  db: ErpDatabaseSchema;
  errorResponse?: Response;
} {
  const db = getDb();
  const authHeader = request.headers.get('authorization');
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  const tokenPayload = token ? verifyJwt(token) : null;
  if (!tokenPayload || !tokenPayload.id || tokenPayload.type === 'studio_client') {
    return {
      user: { id: '', name: '', email: '', role: '' },
      tenantId: '',
      db,
      errorResponse: Response.json(
        { error: 'Não autorizado', message: 'Sessão inválida ou expirada. Faça login novamente.' },
        { status: 401 }
      ),
    };
  }

  const storedUser = db.users.find((u: any) => u.id === tokenPayload.id && u.isDeleted !== true);
  if (storedUser && (storedUser.isActive === false || Boolean(storedUser.removedAt))) {
    return {
      user: { id: '', name: '', email: '', role: '' },
      tenantId: '',
      db,
      errorResponse: Response.json(
        { error: 'Acesso suspenso', message: 'Seu acesso a este ambiente foi suspenso ou encerrado pelo administrador.' },
        { status: 403 }
      ),
    };
  }
  const user: RequestUser = storedUser
    ? {
        id: storedUser.id,
        name: storedUser.name,
        username: storedUser.username,
        email: storedUser.email,
        role: storedUser.role,
        isAdmin: storedUser.isAdmin,
        isOwner: storedUser.isOwner,
        tenantId: storedUser.tenantId,
        activeTenantId: storedUser.activeTenantId,
        tenants: storedUser.tenants,
        rbacPreset: storedUser.rbacPreset,
        rbacMatrix: storedUser.rbacMatrix,
      }
    : {
        id: tokenPayload.id,
        name: tokenPayload.name || '',
        username: tokenPayload.username,
        email: tokenPayload.email || '',
        role: tokenPayload.role || '',
        tenantId: tokenPayload.tenantId,
        activeTenantId: tokenPayload.activeTenantId,
      };

  const userTenant = user.activeTenantId || user.tenantId || 'tenant_atelie_sagrado';
  const ownedTenants = db.tenants.filter((t: any) => t.ownerId === user.id).map((t: any) => t.id);
  const memberTenants = (user.tenants || []).map((t: any) => t.tenantId);
  const allowedTenants = Array.from(new Set([userTenant, ...ownedTenants, ...memberTenants].filter(Boolean)));

  const headerTenant = request.headers.get('x-tenant-id') || '';
  let tenantId = userTenant;
  if (headerTenant && headerTenant !== userTenant) {
    if (!allowedTenants.includes(headerTenant)) {
      return {
        user,
        tenantId: userTenant,
        db,
        errorResponse: Response.json(
          {
            error: 'Isolamento Multi-Tenant',
            message: 'Acesso negado: Você não possui autorização para acessar os dados de outra organização.',
          },
          { status: 403 }
        ),
      };
    }
    tenantId = headerTenant;
  }

  return { user, tenantId, db };
}

export function checkRole(user: RequestUser | undefined, roles: string[]): Response | null {
  if (!user || !user.id) {
    return Response.json({ error: 'Não autorizado', message: 'Acesso não autenticado.' }, { status: 401 });
  }

  const currentRole = (user.role || '').toUpperCase();
  const normalizedRequired = roles.map((r) => r.toUpperCase());

  if (currentRole === 'ADMIN' || currentRole === 'ADMINISTRADOR' || currentRole === 'SUPER_ADMIN') {
    return null;
  }

  const roleMatches = normalizedRequired.some((reqRole) => {
    if (currentRole === reqRole) return true;
    if (reqRole === 'VENDEDOR' && (currentRole === 'COMERCIAL' || currentRole === 'ATENDIMENTO')) return true;
    if (
      reqRole === 'PRODUÇÃO' &&
      (currentRole === 'PRODUCAO' || currentRole === 'ARTESÃO' || currentRole === 'ARTESAO' || currentRole === 'FABRICA')
    )
      return true;
    if (reqRole === 'ESTOQUISTA' && (currentRole === 'ALMOXARIFE' || currentRole === 'ESTOQUE')) return true;
    return false;
  });

  if (roleMatches) return null;

  return Response.json(
    {
      error: 'Permissão Insuficiente',
      message: `Esta operação requer o cargo de: ${roles.join(', ')}. Cargo atual: ${user.role}`,
    },
    { status: 403 }
  );
}

/**
 * Granular RBAC check enforcing the 13x5 matrix stored on the member profile.
 * Falls back to legacy `checkRole` only when a user does not yet have a custom matrix.
 */
export function checkPermission(
  user: RequestUser | undefined,
  moduleId: RbacModuleId,
  action: RbacActionId,
  fallbackRoles: string[] = ['ADMIN']
): Response | null {
  if (!user || !user.id) {
    return Response.json({ error: 'Não autorizado', message: 'Acesso não autenticado.' }, { status: 401 });
  }

  const currentRole = (user.role || '').toUpperCase();
  if (
    user.isOwner === true ||
    currentRole === 'ADMIN' ||
    currentRole === 'ADMINISTRADOR' ||
    currentRole === 'SUPER_ADMIN' ||
    user.rbacPreset === 'admin'
  ) {
    return null;
  }

  const matrix = user.rbacMatrix;
  if (matrix && matrix[moduleId] && typeof matrix[moduleId][action] === 'boolean') {
    if (matrix[moduleId][action]) return null;
    const actionLabel: Record<RbacActionId, string> = {
      view: 'visualizar',
      create: 'criar',
      edit: 'editar',
      delete: 'excluir',
      approve: 'aprovar',
    };
    return Response.json(
      {
        error: 'Permissão Insuficiente',
        message: `Você não possui permissão para ${actionLabel[action]} no módulo "${moduleId}".`,
      },
      { status: 403 }
    );
  }

  return checkRole(user, fallbackRoles);
}

/**
 * Checks whether the authenticated user is the workspace owner or master administrator.
 * Collaborators must never contract, cancel, or modify the workspace subscription.
 */
export function isTenantBillingOwner(
  user: RequestUser | undefined,
  db: ErpDatabaseSchema,
  tenantId: string
): boolean {
  if (!user || !user.id) return false;
  const tenant = db.tenants.find((t: any) => t.id === tenantId);
  if (tenant && tenant.ownerId && tenant.ownerId === user.id) return true;
  if (user.isOwner) return true;
  const roleUpper = String(user.role || '').toUpperCase();
  return roleUpper === 'ADMIN' || user.isAdmin === true;
}

export function requireBillingOwner(
  user: RequestUser | undefined,
  db: ErpDatabaseSchema,
  tenantId: string
): Response | null {
  if (!isTenantBillingOwner(user, db, tenantId)) {
    return Response.json(
      {
        error: 'Acesso restrito',
        message:
          'Apenas o administrador principal do ateliê pode contratar, alterar ou cancelar a assinatura.',
      },
      { status: 403 }
    );
  }
  return null;
}

/**
 * Reads the workspace subscription from persisted DB state and automatically transitions
 * expired 20-day trials to TRIAL_EXPIRED on the server side.
 */
export function getTenantSubscriptionState(db: ErpDatabaseSchema, tenantId: string) {
  const { BillingService } = require('../../domain/billing/BillingService');
  let subIdx = db.subscriptions.findIndex((s: any) => s.organizationId === tenantId);

  if (subIdx === -1) {
    // Existing legacy seeded workspace fallback — never resets an already recorded trial
    const tenant = db.tenants.find((t: any) => t.id === tenantId);
    const createdAt = tenant?.createdAt ? new Date(tenant.createdAt) : new Date();
    const trialSub = BillingService.createTrialSubscription(tenantId, tenant?.ownerId, createdAt);
    db.subscriptions.push(trialSub);
    subIdx = db.subscriptions.length - 1;
    saveDb(db);
  }

  const sub = db.subscriptions[subIdx];
  const canonicalStatus = BillingService.resolveCanonicalState(sub);
  const legacyStatus = BillingService.toLegacyStatus(canonicalStatus);

  if (sub.canonicalStatus !== canonicalStatus || sub.status !== legacyStatus) {
    const prev = sub.canonicalStatus || sub.status;
    sub.canonicalStatus = canonicalStatus;
    sub.status = legacyStatus;
    if (canonicalStatus === 'TRIAL_EXPIRED' && !sub.expiredAt) {
      sub.expiredAt = new Date().toISOString();
      writeAuditLog(
        db,
        'sistema@mirado',
        'Trial Encerrado',
        `Período gratuito de 20 dias encerrado automaticamente (${tenantId}). Dados preservados.`,
        tenantId
      );
    } else if (prev !== canonicalStatus) {
      saveDb(db);
    }
  }

  const writeAllowed = BillingService.isOperationalWriteAllowed(sub);
  const daysRemaining = BillingService.getDaysUntilRenewal(sub);
  const trialDaysRemaining = BillingService.getTrialDaysRemaining(sub);
  const isTrial = canonicalStatus === 'TRIAL';
  const isTrialExpired = canonicalStatus === 'TRIAL_EXPIRED';
  const isExpired = !writeAllowed;

  return {
    subscription: sub,
    canonicalStatus,
    writeAllowed,
    daysRemaining,
    trialDaysRemaining,
    isTrial,
    isTrialExpired,
    isExpired,
    trialStage: BillingService.getTrialStage(
      isTrial ? trialDaysRemaining : daysRemaining,
      isTrialExpired
    ),
  };
}

/**
 * Backend enforcement guard for operational mutations.
 * Returns 402 Payment Required when the workspace trial expired or subscription is inactive.
 * Read-only GET requests and billing endpoints remain accessible to preserve all data.
 */
export function checkSubscriptionAccess(
  db: ErpDatabaseSchema,
  tenantId: string
): Response | null {
  const state = getTenantSubscriptionState(db, tenantId);
  if (state.writeAllowed) return null;

  const message =
    state.canonicalStatus === 'TRIAL_EXPIRED'
      ? 'Seu período gratuito de 20 dias chegou ao fim. Seus dados continuam preservados. Escolha um plano para continuar operando.'
      : state.canonicalStatus === 'PAST_DUE'
        ? 'Há uma pendência financeira na assinatura do ateliê. Regularize o pagamento para retomar novas alterações.'
        : 'A assinatura deste ambiente não está ativa. Seus dados permanecem preservados — escolha um plano para reativar.';

  return Response.json(
    {
      error: 'Assinatura necessária',
      code: state.canonicalStatus,
      canonicalStatus: state.canonicalStatus,
      message,
    },
    { status: 402 }
  );
}

export function getTenantStudioConfig(db: ErpDatabaseSchema, tenantId: string): StudioTenantConfig {
  const existing = db.studioConfigs?.[tenantId];
  return {
    materials: existing?.materials ? { ...existing.materials } : {},
    templates:
      existing?.templates && existing.templates.length > 0
        ? existing.templates
        : DEFAULT_ROSARY_TEMPLATES.map((t) => ({ ...t })),
    rules: {
      ...DEFAULT_STUDIO_RULES,
      ...(existing?.rules || {}),
    },
  };
}

export function updateTenantStudioConfig(
  db: ErpDatabaseSchema,
  tenantId: string,
  patch: Partial<StudioTenantConfig>
): StudioTenantConfig {
  const current = getTenantStudioConfig(db, tenantId);
  const updated: StudioTenantConfig = {
    materials: patch.materials ? { ...current.materials, ...patch.materials } : current.materials,
    templates: patch.templates ?? current.templates,
    rules: patch.rules ? { ...current.rules, ...patch.rules } : current.rules,
  };
  db.studioConfigs = db.studioConfigs || {};
  db.studioConfigs[tenantId] = updated;
  return updated;
}

export function authenticateStudioClient(
  request: Request,
  expectedTenantId?: string
): {
  client: StudioClientAccount | null;
  tenantId: string;
  db: ErpDatabaseSchema;
  errorResponse?: Response;
} {
  const db = getDb();
  const authHeader = request.headers.get('authorization');
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const payload = token ? verifyJwt(token) : null;

  if (!payload || !payload.id || payload.type !== 'studio_client') {
    return {
      client: null,
      tenantId: expectedTenantId || 'tenant_atelie_sagrado',
      db,
      errorResponse: Response.json(
        { error: 'Não autorizado', message: 'Faça login no Studio Virtual para continuar.' },
        { status: 401 }
      ),
    };
  }

  const client = db.studioClients.find((c) => c.id === payload.id);
  if (!client) {
    return {
      client: null,
      tenantId: expectedTenantId || payload.tenantId || 'tenant_atelie_sagrado',
      db,
      errorResponse: Response.json(
        { error: 'Não autorizado', message: 'Conta de cliente não encontrada.' },
        { status: 401 }
      ),
    };
  }

  const tenantId = expectedTenantId || client.tenantId || 'tenant_atelie_sagrado';
  if (client.tenantId && client.tenantId !== tenantId) {
    return {
      client: null,
      tenantId,
      db,
      errorResponse: Response.json(
        { error: 'Acesso negado', message: 'Cliente não pertence a este ateliê.' },
        { status: 403 }
      ),
    };
  }

  return { client, tenantId, db };
}

export function resolvePublicTenantId(db: ErpDatabaseSchema, requestedTenant?: string | null): string {
  const key = (requestedTenant || '').trim();
  if (key) {
    const matched = db.tenants.find((t: any) => t.id === key || t.slug === key);
    if (matched?.id) return matched.id;
  }
  return db.tenants[0]?.id || 'tenant_atelie_sagrado';
}

export function nextOrderNumber(db: ErpDatabaseSchema, tenantId: string, year?: string): string {
  const targetYear = year || new Date().toISOString().slice(0, 4);
  const prefix = `PED-${targetYear}-`;
  let maxSeq = 0;
  db.orders
    .filter((o) => matchesTenant(o, tenantId))
    .forEach((o) => {
      const num = String(o.orderNumber || '');
      if (num.startsWith(prefix)) {
        const parsed = parseInt(num.slice(prefix.length), 10);
        if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
      }
    });
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function computeTenantInventoryAvailability(
  db: ErpDatabaseSchema,
  tenantId: string,
  excludeQuoteId?: string
): Map<string, number> {
  const reservedMap = new Map<string, number>();
  const productMap = new Map<string, any>();

  db.products.filter((p) => matchesTenant(p, tenantId)).forEach((p) => {
    productMap.set(p.id, p);
  });

  db.quotes
    .filter(
      (q) =>
        matchesTenant(q, tenantId) &&
        q.id !== excludeQuoteId &&
        (q.status === 'pending' || q.status === 'analysis' || q.status === 'approved')
    )
    .forEach((q) => {
      (q.items || []).forEach((qi: any) => {
        const composition = qi.customComposition || productMap.get(qi.productId)?.composition || [];
        composition.forEach((comp: any) => {
          if (!comp.materialId) return;
          const current = reservedMap.get(comp.materialId) || 0;
          reservedMap.set(comp.materialId, current + (Number(comp.quantity) || 0) * (Number(qi.quantity) || 1));
        });
      });
    });

  const availableMap = new Map<string, number>();
  db.inventory
    .filter((item) => matchesTenant(item, tenantId))
    .forEach((item) => {
      const quoteReserved = reservedMap.get(item.id) || 0;
      const storedReserved = excludeQuoteId ? 0 : Number(item.reserved || 0);
      const effectiveReserved = Math.max(quoteReserved, storedReserved);
      const qty = Number(item.quantity || 0);
      availableMap.set(item.id, Math.max(0, Number((qty - effectiveReserved).toFixed(2))));
    });

  return availableMap;
}

