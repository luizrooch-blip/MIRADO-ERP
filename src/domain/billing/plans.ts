import type { BillingPlan, BillingCyclePricing } from './types.ts';

export const TRIAL_DURATION_DAYS = 20;

export const DEFAULT_CYCLE_PRICING: BillingCyclePricing[] = [
  {
    cycle: 'monthly',
    label: 'Mensal',
    durationDays: 30,
    total: 49.9,
    monthlyEquivalent: 49.9,
    discountPercent: 0,
    savings: 0,
    badge: 'Ciclo Padrão',
  },
  {
    cycle: 'quarterly',
    label: 'Trimestral',
    durationDays: 90,
    total: 134.7,
    monthlyEquivalent: 44.9,
    discountPercent: 10,
    savings: 15.0,
    badge: '10% de Desconto',
  },
  {
    cycle: 'semiannual',
    label: 'Semestral',
    durationDays: 180,
    total: 239.5,
    monthlyEquivalent: 39.9,
    discountPercent: 20,
    savings: 59.9,
    badge: 'Mais Popular · 20% OFF',
    popular: true,
  },
  {
    cycle: 'annual',
    label: 'Anual',
    durationDays: 365,
    total: 419.0,
    monthlyEquivalent: 34.9,
    discountPercent: 30,
    savings: 179.8,
    badge: 'Maior Economia · 30% OFF',
  },
];

export const BILLING_PLANS: BillingPlan[] = [
  {
    id: 'basic',
    name: 'Plano MIRADO Completo',
    badge: 'Acesso Integral & Ilimitado',
    description:
      'Acesso completo a todos os 11 módulos de gestão artesanal, precificação real, Kanban de produção, financeiro e Studio Virtual.',
    priceMonthly: 49.9,
    priceAnnual: 34.9,
    currency: 'BRL',
    trialDays: TRIAL_DURATION_DAYS,
    popular: true,
    active: true,
    features: {
      customers: true,
      products: true,
      inventory: true,
      purchases: true,
      sales: true,
      quotes: true,
      production: true,
      financial: true,
      advancedPricing: true,
      multiAtelier: true,
      auditLogs: true,
      exportReports: true,
      apiAccess: true,
    },
    limits: {
      maxUsers: -1,
      maxAteliers: -1,
      maxProducts: -1,
      maxOrdersPerMonth: -1,
      maxQuotesPerMonth: -1,
      maxStorageMb: -1,
    },
    featureBulletPoints: [
      '20 dias gratuitos para experimentar sem cobrança',
      'Acesso integral aos 11 módulos do ERP',
      'Estoque em 3 unidades com Custo Médio Ponderado (CMP)',
      'Precificação científica com perdas técnicas e hora trabalhada',
      'Orçamentos em PDF com reserva automática de insumos',
      'Chão de fábrica Kanban em 7 etapas',
      'Studio Virtual conectado ao estoque real',
      'Financeiro completo, contas a pagar/receber e conciliação Pix',
      'Gestão de equipe com permissões granulares (RBAC)',
      'Isolamento multi-tenant, auditoria e segurança LGPD',
    ],
    cycles: DEFAULT_CYCLE_PRICING,
  },
];

/**
 * Allows pricing overrides via server configuration / settings without code changes.
 */
export function resolveConfiguredPlans(billingConfigOverride?: Partial<{
  planName: string;
  planDescription: string;
  trialDays: number;
  cycles: Partial<Record<BillingCyclePricing['cycle'], { total?: number; monthlyEquivalent?: number; discountPercent?: number }>>;
}>): BillingPlan[] {
  const base = BILLING_PLANS[0];
  if (!billingConfigOverride) return BILLING_PLANS;

  const trialDays =
    typeof billingConfigOverride.trialDays === 'number' && billingConfigOverride.trialDays > 0
      ? Math.floor(billingConfigOverride.trialDays)
      : base.trialDays;

  const cycles = DEFAULT_CYCLE_PRICING.map((item) => {
    const ov = billingConfigOverride.cycles?.[item.cycle];
    if (!ov) return item;
    const total = typeof ov.total === 'number' && ov.total > 0 ? ov.total : item.total;
    const monthlyEquivalent =
      typeof ov.monthlyEquivalent === 'number' && ov.monthlyEquivalent > 0
        ? ov.monthlyEquivalent
        : Number((total / Math.max(1, Math.round(item.durationDays / 30))).toFixed(2));
    const discountPercent =
      typeof ov.discountPercent === 'number' && ov.discountPercent >= 0
        ? ov.discountPercent
        : item.discountPercent;
    const baseMonthly = billingConfigOverride.cycles?.monthly?.total ?? DEFAULT_CYCLE_PRICING[0].total;
    const months = Math.max(1, Math.round(item.durationDays / 30));
    const savings = Math.max(0, Number((baseMonthly * months - total).toFixed(2)));
    return { ...item, total, monthlyEquivalent, discountPercent, savings };
  });

  const monthlyCycle = cycles.find((c) => c.cycle === 'monthly') || cycles[0];
  const annualCycle = cycles.find((c) => c.cycle === 'annual') || cycles[cycles.length - 1];

  return [
    {
      ...base,
      name: billingConfigOverride.planName || base.name,
      description: billingConfigOverride.planDescription || base.description,
      trialDays,
      priceMonthly: monthlyCycle.monthlyEquivalent,
      priceAnnual: annualCycle.monthlyEquivalent,
      cycles,
    },
  ];
}

export const getPlanById = (planId?: string): BillingPlan => {
  return BILLING_PLANS.find((p) => p.id === planId) || BILLING_PLANS[0];
};
