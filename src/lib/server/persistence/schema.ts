import crypto from 'crypto';
import { DEFAULT_ROSARY_TEMPLATES, DEFAULT_STUDIO_RULES } from '../../studio/catalogHelpers';
import type {
  StudioClientAccount,
  StudioCreation,
  StudioRequest,
  StudioTenantConfig,
} from '../../../types/studio';
import { hashPassword } from '../passwords';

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

export const DEFAULT_TENANT_ID = 'tenant_atelie_sagrado';

export const DEFAULT_SETTINGS = {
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

export const DEFAULT_PAYMENT_CONFIG = {
  enabled: false,
  gateway: 'pix_bacen',
  pixKey: '',
  autoReconcile: true,
  sandbox: false,
};

export function createDefaultDatabase(): ErpDatabaseSchema {
  return {
    tenants: [
      {
        id: DEFAULT_TENANT_ID,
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
        tenantId: DEFAULT_TENANT_ID,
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
      [DEFAULT_TENANT_ID]: { ...DEFAULT_SETTINGS },
    },
    notifications: [],
    auditLogs: [
      {
        id: 'l1',
        tenantId: DEFAULT_TENANT_ID,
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
      [DEFAULT_TENANT_ID]: { ...DEFAULT_PAYMENT_CONFIG },
    },
    subscriptions: [],
    ateliers: [
      {
        id: 'atl_matriz',
        organizationId: DEFAULT_TENANT_ID,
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
      [DEFAULT_TENANT_ID]: {
        materials: {},
        templates: DEFAULT_ROSARY_TEMPLATES,
        rules: { ...DEFAULT_STUDIO_RULES },
      },
    },
  };
}

export function ensureDbShape(raw: Partial<ErpDatabaseSchema> | null | undefined): ErpDatabaseSchema {
  const defaults = createDefaultDatabase();
  const db = { ...defaults, ...(raw || {}) } as ErpDatabaseSchema;

  db.tenants = Array.isArray(db.tenants) ? db.tenants : [];
  db.subscriptions = Array.isArray(db.subscriptions) ? db.subscriptions : [];
  db.trialRegistry = Array.isArray(db.trialRegistry) ? db.trialRegistry : [];
  db.stripeWebhookEvents = Array.isArray(db.stripeWebhookEvents) ? db.stripeWebhookEvents : [];
  db.billingInvoices = Array.isArray(db.billingInvoices) ? db.billingInvoices : [];
  db.ateliers = Array.isArray(db.ateliers) ? db.ateliers : [];
  db.users = Array.isArray(db.users) ? db.users : [];
  db.clients = Array.isArray(db.clients) ? db.clients : [];
  db.inventory = Array.isArray(db.inventory) ? db.inventory : [];
  db.products = Array.isArray(db.products) ? db.products : [];
  db.quotes = Array.isArray(db.quotes) ? db.quotes : [];
  db.orders = Array.isArray(db.orders) ? db.orders : [];
  db.productionTasks = Array.isArray(db.productionTasks) ? db.productionTasks : [];
  db.transactions = Array.isArray(db.transactions) ? db.transactions : [];
  db.notifications = Array.isArray(db.notifications) ? db.notifications : [];
  db.auditLogs = Array.isArray(db.auditLogs) ? db.auditLogs : [];
  db.passwordResetTokens = Array.isArray(db.passwordResetTokens) ? db.passwordResetTokens : [];
  db.payables = Array.isArray(db.payables) ? db.payables : [];
  db.receivables = Array.isArray(db.receivables) ? db.receivables : [];
  db.paymentCharges = Array.isArray(db.paymentCharges) ? db.paymentCharges : [];
  db.settings = db.settings || { ...DEFAULT_SETTINGS };
  db.tenantSettings = db.tenantSettings || {};
  db.paymentConfig = db.paymentConfig || { ...DEFAULT_PAYMENT_CONFIG };
  db.tenantPaymentConfigs = db.tenantPaymentConfigs || {};
  db.studioClients = Array.isArray(db.studioClients) ? db.studioClients : [];
  db.studioCreations = Array.isArray(db.studioCreations) ? db.studioCreations : [];
  db.studioRequests = Array.isArray(db.studioRequests) ? db.studioRequests : [];
  db.studioConfigs = db.studioConfigs || {};
  db.teamInvitations = Array.isArray(db.teamInvitations) ? db.teamInvitations : [];
  db.notificationPrefs = db.notificationPrefs || {};

  return db;
}

/**
 * Tenant id used when a legacy record has no explicit tenant (matches `matchesTenant`).
 */
export function recordTenantId(record: any, fallback: string = DEFAULT_TENANT_ID): string {
  const raw = record?.tenantId || record?.organizationId || record?.tenant_id;
  return raw ? String(raw) : fallback;
}

export function newRecordId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
}
