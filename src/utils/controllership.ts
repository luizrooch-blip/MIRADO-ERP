import type {
  AccountPayable,
  AccountReceivable,
  CostBehavior,
  FinancialAccount,
  FinancialCategory,
  FinancialCategoryGroup,
  FinancialLossRecord,
  FinancialLossType,
  FinancialSettings,
  FinancialTransaction,
  InventoryItem,
  Order,
  OwnerDraw,
  Product,
  Quote,
  SystemSettings,
} from '../types/erp';
import {
  addDaysLocal,
  getDaysInMonth,
  getTodayLocalIso,
  isDateOverdue,
  parseLocalDate,
  toDateIsoPrefix,
} from './date';
import { roundCurrency, roundQty, safeDiv, safeNumber } from './finance';
import { calculateProductCostBreakdown } from './pricing';

// ============================================================================
// DEFAULT STRUCTURAL CHART OF ACCOUNTS (Categories only — ZERO fake transactions)
// ============================================================================

export const CATEGORY_GROUP_META: Record<
  FinancialCategoryGroup,
  {
    label: string;
    shortLabel: string;
    description: string;
    isExpense: boolean;
    dreSection:
      | 'revenue'
      | 'direct_cost'
      | 'operating'
      | 'pro_labore'
      | 'financial_tax'
      | 'non_operating'
      | 'none';
  }
> = {
  revenue: {
    label: 'Receitas de Vendas e Serviços',
    shortLabel: 'Receitas',
    description: 'Entradas provenientes de vendas de peças, encomendas e restaurações.',
    isExpense: false,
    dreSection: 'revenue',
  },
  direct_cost: {
    label: 'Custos Diretos de Produção',
    shortLabel: 'Custos Diretos',
    description: 'Matérias-primas, insumos, embalagens e mão de obra direta aplicada às peças.',
    isExpense: true,
    dreSection: 'direct_cost',
  },
  indirect_cost: {
    label: 'Custos Indiretos de Produção',
    shortLabel: 'Custos Indiretos',
    description: 'Energia, internet, aluguel produtivo, manutenção e depreciação de equipamentos.',
    isExpense: true,
    dreSection: 'operating',
  },
  admin_expense: {
    label: 'Despesas Administrativas',
    shortLabel: 'Administrativas',
    description: 'Contabilidade, sistemas, assinaturas, materiais de escritório e terceirizados.',
    isExpense: true,
    dreSection: 'operating',
  },
  commercial_expense: {
    label: 'Despesas Comerciais',
    shortLabel: 'Comerciais',
    description: 'Marketing, publicidade, comissões e ações de divulgação.',
    isExpense: true,
    dreSection: 'operating',
  },
  financial_expense: {
    label: 'Despesas Financeiras',
    shortLabel: 'Financeiras',
    description: 'Taxas de cartão, tarifas bancárias, intermediadores, juros e antecipações.',
    isExpense: true,
    dreSection: 'financial_tax',
  },
  loss: {
    label: 'Perdas e Retrabalho',
    shortLabel: 'Perdas',
    description: 'Desperdício de insumos, danos, erros de produção, retrabalho e peças inutilizadas.',
    isExpense: true,
    dreSection: 'operating',
  },
  pro_labore: {
    label: 'Pró-labore e Encargos',
    shortLabel: 'Pró-labore',
    description: 'Remuneração fixa mensal planejada/retirada pelo proprietário e encargos.',
    isExpense: true,
    dreSection: 'pro_labore',
  },
  tax: {
    label: 'Tributos e Obrigações Fiscais',
    shortLabel: 'Tributos',
    description: 'Impostos sobre vendas, DAS/MEI/Simples e demais obrigações tributárias.',
    isExpense: true,
    dreSection: 'financial_tax',
  },
  profit_distribution: {
    label: 'Distribuição de Lucros',
    shortLabel: 'Dist. de Lucros',
    description: 'Destinação do lucro líquido aos sócios (não entra como despesa operacional).',
    isExpense: false,
    dreSection: 'non_operating',
  },
  extraordinary_withdrawal: {
    label: 'Retiradas Extraordinárias',
    shortLabel: 'Retirada Extra',
    description: 'Retiradas eventuais fora do pró-labore planejado (impactam o caixa, não o custo).',
    isExpense: false,
    dreSection: 'non_operating',
  },
  transfer: {
    label: 'Transferências Internas',
    shortLabel: 'Transferências',
    description: 'Movimentação entre carteiras da própria empresa (não é receita nem despesa).',
    isExpense: false,
    dreSection: 'none',
  },
  adjustment: {
    label: 'Ajustes e Conciliação',
    shortLabel: 'Ajustes',
    description: 'Ajustes manuais identificados para conciliação de saldos.',
    isExpense: false,
    dreSection: 'none',
  },
};

export const LOSS_TYPE_LABELS: Record<FinancialLossType, string> = {
  waste: 'Desperdício de insumos',
  damaged: 'Materiais danificados',
  production_error: 'Erro de produção',
  rework: 'Retrabalho',
  discarded_product: 'Produto inutilizado',
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  pix: 'PIX',
  credit_card: 'Cartão de Crédito',
  debit_card: 'Cartão de Débito',
  cash: 'Dinheiro',
  bank_slip: 'Boleto',
  bank_transfer: 'Transferência',
  marketplace: 'Marketplace',
  outros: 'Outros',
};

export function formatPaymentMethodLabel(method?: string | null): string {
  if (!method) return '—';
  const key = method.trim().toLowerCase();
  return PAYMENT_METHOD_LABELS[key] || method;
}

export function getDefaultFinancialSettings(): FinancialSettings {
  return {
    plannedMonthlyProLabore: 0,
    proLaboreChargesPercent: 0,
    workingCapitalReserve: 0,
    dueSoonWarningDays: 5,
    maxCommitmentPercent: 70,
    maxWastePercent: 5,
  };
}

export function getDefaultFinancialCategories(tenantId?: string): FinancialCategory[] {
  const baseDate = '2026-01-01T00:00:00.000Z';
  const defs: Array<{
    id: string;
    name: string;
    group: FinancialCategoryGroup;
    behavior: CostBehavior;
    defaultRecurrence?: FinancialCategory['defaultRecurrence'];
  }> = [
    // Receitas
    { id: 'cat_rev_terco', name: 'Venda de Terço', group: 'revenue', behavior: 'variable' },
    { id: 'cat_rev_produtos', name: 'Venda de Produtos', group: 'revenue', behavior: 'variable' },
    { id: 'cat_rev_restauracao', name: 'Restauração Sacra', group: 'revenue', behavior: 'variable' },
    { id: 'cat_rev_religiosos', name: 'Artigos Religiosos', group: 'revenue', behavior: 'variable' },
    { id: 'cat_rev_lembrancas', name: 'Lembranças de Batizado', group: 'revenue', behavior: 'variable' },
    { id: 'cat_rev_paroquiais', name: 'Artigos Paroquiais', group: 'revenue', behavior: 'variable' },
    { id: 'cat_rev_outras', name: 'Outras Receitas', group: 'revenue', behavior: 'variable' },

    // Custos Diretos
    { id: 'cat_cd_mp', name: 'Matérias-primas', group: 'direct_cost', behavior: 'variable' },
    { id: 'cat_cd_insumos', name: 'Insumos', group: 'direct_cost', behavior: 'variable' },
    { id: 'cat_cd_embalagens', name: 'Embalagens', group: 'direct_cost', behavior: 'variable' },
    { id: 'cat_cd_mod', name: 'Mão de obra direta', group: 'direct_cost', behavior: 'variable' },

    // Custos Indiretos
    { id: 'cat_ci_energia', name: 'Energia elétrica', group: 'indirect_cost', behavior: 'variable', defaultRecurrence: 'monthly' },
    { id: 'cat_ci_internet', name: 'Internet', group: 'indirect_cost', behavior: 'fixed', defaultRecurrence: 'monthly' },
    { id: 'cat_ci_manutencao', name: 'Manutenção', group: 'indirect_cost', behavior: 'variable' },
    { id: 'cat_ci_depreciacao', name: 'Depreciação de equipamentos', group: 'indirect_cost', behavior: 'fixed', defaultRecurrence: 'monthly' },
    { id: 'cat_ci_aluguel', name: 'Aluguel do espaço produtivo', group: 'indirect_cost', behavior: 'fixed', defaultRecurrence: 'monthly' },
    { id: 'cat_ci_outros', name: 'Outros custos de estrutura', group: 'indirect_cost', behavior: 'fixed', defaultRecurrence: 'monthly' },

    // Despesas Administrativas
    { id: 'cat_adm_contab', name: 'Contabilidade', group: 'admin_expense', behavior: 'fixed', defaultRecurrence: 'monthly' },
    { id: 'cat_adm_sistemas', name: 'Sistemas e assinaturas', group: 'admin_expense', behavior: 'fixed', defaultRecurrence: 'monthly' },
    { id: 'cat_adm_materiais', name: 'Materiais administrativos', group: 'admin_expense', behavior: 'variable' },
    { id: 'cat_adm_terceiros', name: 'Serviços terceirizados', group: 'admin_expense', behavior: 'variable' },

    // Despesas Comerciais
    { id: 'cat_com_mkt', name: 'Marketing', group: 'commercial_expense', behavior: 'variable' },
    { id: 'cat_com_pub', name: 'Publicidade', group: 'commercial_expense', behavior: 'variable' },
    { id: 'cat_com_comissoes', name: 'Comissões', group: 'commercial_expense', behavior: 'variable' },
    { id: 'cat_com_divulg', name: 'Divulgação', group: 'commercial_expense', behavior: 'variable' },

    // Despesas Financeiras
    { id: 'cat_fin_cartao', name: 'Taxas de cartão', group: 'financial_expense', behavior: 'variable' },
    { id: 'cat_fin_tarifas', name: 'Tarifas bancárias', group: 'financial_expense', behavior: 'fixed', defaultRecurrence: 'monthly' },
    { id: 'cat_fin_interm', name: 'Intermediadores', group: 'financial_expense', behavior: 'variable' },
    { id: 'cat_fin_juros', name: 'Juros e antecipações', group: 'financial_expense', behavior: 'variable' },

    // Perdas
    { id: 'cat_perda_desp', name: 'Desperdício de insumos', group: 'loss', behavior: 'variable' },
    { id: 'cat_perda_danif', name: 'Materiais danificados', group: 'loss', behavior: 'variable' },
    { id: 'cat_perda_erro', name: 'Erros de produção', group: 'loss', behavior: 'variable' },
    { id: 'cat_perda_retrab', name: 'Retrabalho', group: 'loss', behavior: 'variable' },
    { id: 'cat_perda_inutil', name: 'Produtos inutilizados', group: 'loss', behavior: 'variable' },

    // Pró-labore
    { id: 'cat_pro_valor', name: 'Pró-labore', group: 'pro_labore', behavior: 'fixed', defaultRecurrence: 'monthly' },
    { id: 'cat_pro_encargos', name: 'Encargos de pró-labore', group: 'pro_labore', behavior: 'fixed', defaultRecurrence: 'monthly' },

    // Tributos
    { id: 'cat_trib_obrig', name: 'Obrigações tributárias', group: 'tax', behavior: 'variable', defaultRecurrence: 'monthly' },
    { id: 'cat_trib_vendas', name: 'Impostos sobre vendas', group: 'tax', behavior: 'variable' },
    { id: 'cat_trib_outros', name: 'Demais encargos tributários', group: 'tax', behavior: 'variable' },

    // Não operacionais (separados)
    { id: 'cat_dist_lucro', name: 'Distribuição de lucros', group: 'profit_distribution', behavior: 'variable' },
    { id: 'cat_ret_extra', name: 'Retirada extraordinária', group: 'extraordinary_withdrawal', behavior: 'variable' },
  ];

  return defs.map((d) => ({
    ...d,
    tenantId,
    defaultRecurrence: d.defaultRecurrence || 'none',
    isSystem: true,
    isActive: true,
    createdAt: baseDate,
  }));
}

// ============================================================================
// PERIOD FILTERS & PREVIOUS PERIOD COMPARISON
// ============================================================================

export type FinancialPeriodPreset =
  | 'current_month'
  | 'previous_month'
  | 'quarter'
  | 'semester'
  | 'year'
  | 'custom';

export interface PeriodRange {
  preset: FinancialPeriodPreset;
  label: string;
  startDate: string;
  endDate: string;
  prevLabel: string;
  prevStartDate: string;
  prevEndDate: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function monthRange(year: number, month1Based: number): { start: string; end: string } {
  const days = getDaysInMonth(year, month1Based);
  return {
    start: `${year}-${pad2(month1Based)}-01`,
    end: `${year}-${pad2(month1Based)}-${pad2(days)}`,
  };
}

function shiftMonth(year: number, month1Based: number, delta: number): { year: number; month: number } {
  const total = year * 12 + (month1Based - 1) + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 + 1 };
}

export function resolvePeriodRange(
  preset: FinancialPeriodPreset,
  customStart?: string,
  customEnd?: string,
  refDateIso?: string
): PeriodRange {
  const todayIso = toDateIsoPrefix(refDateIso) || getTodayLocalIso();
  const [y, m] = todayIso.split('-').map(Number);

  if (preset === 'previous_month') {
    const cur = shiftMonth(y, m, -1);
    const prev = shiftMonth(y, m, -2);
    const curR = monthRange(cur.year, cur.month);
    const prevR = monthRange(prev.year, prev.month);
    return {
      preset,
      label: 'Mês anterior',
      startDate: curR.start,
      endDate: curR.end,
      prevLabel: 'Mês retrasado',
      prevStartDate: prevR.start,
      prevEndDate: prevR.end,
    };
  }

  if (preset === 'quarter') {
    const qStartM = Math.floor((m - 1) / 3) * 3 + 1;
    const qStart = monthRange(y, qStartM).start;
    const qEnd = monthRange(y, qStartM + 2).end;
    const pq = shiftMonth(y, qStartM, -3);
    const pqEnd = shiftMonth(y, qStartM, -1);
    return {
      preset,
      label: 'Trimestre atual',
      startDate: qStart,
      endDate: qEnd,
      prevLabel: 'Trimestre anterior',
      prevStartDate: monthRange(pq.year, pq.month).start,
      prevEndDate: monthRange(pqEnd.year, pqEnd.month).end,
    };
  }

  if (preset === 'semester') {
    const sStartM = m <= 6 ? 1 : 7;
    const sStart = monthRange(y, sStartM).start;
    const sEnd = monthRange(y, sStartM + 5).end;
    const ps = shiftMonth(y, sStartM, -6);
    const psEnd = shiftMonth(y, sStartM, -1);
    return {
      preset,
      label: 'Semestre atual',
      startDate: sStart,
      endDate: sEnd,
      prevLabel: 'Semestre anterior',
      prevStartDate: monthRange(ps.year, ps.month).start,
      prevEndDate: monthRange(psEnd.year, psEnd.month).end,
    };
  }

  if (preset === 'year') {
    return {
      preset,
      label: `Ano ${y}`,
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
      prevLabel: `Ano ${y - 1}`,
      prevStartDate: `${y - 1}-01-01`,
      prevEndDate: `${y - 1}-12-31`,
    };
  }

  if (preset === 'custom' && customStart && customEnd) {
    const start = customStart <= customEnd ? customStart : customEnd;
    const end = customStart <= customEnd ? customEnd : customStart;
    const sd = parseLocalDate(start);
    const ed = parseLocalDate(end);
    const spanDays =
      sd && ed ? Math.max(1, Math.round((ed.getTime() - sd.getTime()) / 86_400_000) + 1) : 30;
    const prevEnd = addDaysLocal(start, -1);
    const prevStart = addDaysLocal(prevEnd, -(spanDays - 1));
    return {
      preset,
      label: 'Período personalizado',
      startDate: start,
      endDate: end,
      prevLabel: `${spanDays}d anteriores`,
      prevStartDate: prevStart,
      prevEndDate: prevEnd,
    };
  }

  const curR = monthRange(y, m);
  const prev = shiftMonth(y, m, -1);
  const prevR = monthRange(prev.year, prev.month);
  return {
    preset: 'current_month',
    label: 'Mês atual',
    startDate: curR.start,
    endDate: curR.end,
    prevLabel: 'Mês anterior',
    prevStartDate: prevR.start,
    prevEndDate: prevR.end,
  };
}

export function isDateInRange(dateStr: string | undefined | null, start: string, end: string): boolean {
  const iso = toDateIsoPrefix(dateStr);
  if (!iso) return false;
  return iso >= start && iso <= end;
}

// ============================================================================
// TRANSACTION CLASSIFICATION & INTEGRITY GUARDS
// ============================================================================

export function isTransferTransaction(tx: FinancialTransaction): boolean {
  return Boolean(tx.isTransfer || tx.movementKind === 'transfer' || tx.categoryGroup === 'transfer');
}

export function isReversedTransaction(tx: FinancialTransaction): boolean {
  return Boolean(tx.status === 'reversed' || tx.isReversal || tx.movementKind === 'reversal');
}

export function isNonOperatingDraw(tx: FinancialTransaction): boolean {
  return (
    tx.movementKind === 'profit_distribution' ||
    tx.movementKind === 'extraordinary_withdrawal' ||
    tx.categoryGroup === 'profit_distribution' ||
    tx.categoryGroup === 'extraordinary_withdrawal'
  );
}

export function isRealMonetaryFlow(tx: FinancialTransaction): boolean {
  return !tx.isDeleted && !isTransferTransaction(tx) && !isReversedTransaction(tx);
}

export function isInventoryPurchaseCategory(category?: string): boolean {
  const norm = (category || '').toLowerCase();
  return (
    norm.includes('compra de materi') ||
    norm.includes('compra de matéria') ||
    norm.includes('compra de materia') ||
    norm.includes('matéria-prima') ||
    norm.includes('materia-prima') ||
    norm.includes('insumo')
  );
}

export function classifyTransaction(
  tx: FinancialTransaction,
  categories: FinancialCategory[] = []
): { group: FinancialCategoryGroup; behavior: CostBehavior } {
  if (isTransferTransaction(tx)) {
    return { group: 'transfer', behavior: 'variable' };
  }
  if (tx.isAdjustment || tx.movementKind === 'adjustment') {
    return { group: 'adjustment', behavior: 'variable' };
  }
  if (tx.movementKind === 'pro_labore' || tx.categoryGroup === 'pro_labore') {
    return { group: 'pro_labore', behavior: tx.costBehavior || 'fixed' };
  }
  if (tx.movementKind === 'profit_distribution' || tx.categoryGroup === 'profit_distribution') {
    return { group: 'profit_distribution', behavior: 'variable' };
  }
  if (tx.movementKind === 'extraordinary_withdrawal' || tx.categoryGroup === 'extraordinary_withdrawal') {
    return { group: 'extraordinary_withdrawal', behavior: 'variable' };
  }
  if (tx.categoryGroup) {
    return { group: tx.categoryGroup, behavior: tx.costBehavior || 'variable' };
  }

  const normCat = (tx.category || '').trim().toLowerCase();
  const matched = categories.find((c) => c.name.trim().toLowerCase() === normCat);
  if (matched) {
    return { group: matched.group, behavior: tx.costBehavior || matched.behavior };
  }

  if (tx.type === 'income') {
    return { group: 'revenue', behavior: 'variable' };
  }

  if (normCat.includes('pró-labore') || normCat.includes('pro-labore') || normCat.includes('pro labore')) {
    return { group: 'pro_labore', behavior: 'fixed' };
  }
  if (normCat.includes('distribuição de lucro') || normCat.includes('distribuicao de lucro')) {
    return { group: 'profit_distribution', behavior: 'variable' };
  }
  if (normCat.includes('retirada extra')) {
    return { group: 'extraordinary_withdrawal', behavior: 'variable' };
  }
  if (normCat.includes('perda') || normCat.includes('desperd') || normCat.includes('retrabal') || normCat.includes('danific')) {
    return { group: 'loss', behavior: 'variable' };
  }
  if (normCat.includes('impost') || normCat.includes('tribut') || normCat.includes('das') || normCat.includes('mei') || normCat.includes('fiscal')) {
    return { group: 'tax', behavior: 'variable' };
  }
  if (normCat.includes('taxa') || normCat.includes('tarifa') || normCat.includes('juros') || normCat.includes('intermediad') || normCat.includes('banc')) {
    return { group: 'financial_expense', behavior: 'variable' };
  }
  if (normCat.includes('marketing') || normCat.includes('publicidad') || normCat.includes('comiss') || normCat.includes('divulg') || normCat.includes('anúnci')) {
    return { group: 'commercial_expense', behavior: 'variable' };
  }
  if (normCat.includes('contabil') || normCat.includes('sistema') || normCat.includes('assinatura') || normCat.includes('administrativ') || normCat.includes('terceir')) {
    return { group: 'admin_expense', behavior: normCat.includes('terceir') ? 'variable' : 'fixed' };
  }
  if (normCat.includes('aluguel') || normCat.includes('condomín') || normCat.includes('internet') || normCat.includes('deprecia')) {
    return { group: 'indirect_cost', behavior: 'fixed' };
  }
  if (normCat.includes('energia') || normCat.includes('água') || normCat.includes('agua') || normCat.includes('manuten') || normCat.includes('ferramenta') || normCat.includes('frete') || normCat.includes('correio') || normCat.includes('estrutura')) {
    return { group: 'indirect_cost', behavior: 'variable' };
  }
  if (
    normCat.includes('matéria') ||
    normCat.includes('materia') ||
    normCat.includes('insumo') ||
    normCat.includes('embalag') ||
    normCat.includes('mão de obra') ||
    normCat.includes('mao de obra') ||
    normCat.includes('compra')
  ) {
    return { group: 'direct_cost', behavior: 'variable' };
  }

  return { group: 'admin_expense', behavior: 'variable' };
}

// ============================================================================
// WALLET & CASH BALANCE SUMMARY (Strictly separates real vs pending vs projected)
// ============================================================================

export interface AccountBalanceBreakdown {
  accountId: string;
  name: string;
  type: FinancialAccount['type'];
  institution?: string;
  color?: string;
  isDefault?: boolean;
  initialBalance: number;
  inflows: number;
  outflows: number;
  transfersIn: number;
  transfersOut: number;
  adjustments: number;
  currentBalance: number;
}

export interface WalletSummary {
  hasAccounts: boolean;
  initialBalanceTotal: number;
  totalInflows: number;
  totalOutflows: number;
  totalTransfersVolume: number;
  recordedBalance: number;
  availableBalance: number;
  committedBalance: number;
  projectedBalance: number;
  openPayablesTotal: number;
  overduePayablesTotal: number;
  dueSoonPayablesTotal: number;
  openReceivablesTotal: number;
  overdueReceivablesTotal: number;
  pendingProLaboreMonth: number;
  unassignedBalance: number;
  accounts: AccountBalanceBreakdown[];
}

export function computeWalletSummary(params: {
  accounts: FinancialAccount[];
  transactions: FinancialTransaction[];
  payables: AccountPayable[];
  receivables: AccountReceivable[];
  financialSettings?: FinancialSettings;
  ownerDraws?: OwnerDraw[];
  todayIso?: string;
}): WalletSummary {
  const todayIso = params.todayIso || getTodayLocalIso();
  const finSettings = params.financialSettings || getDefaultFinancialSettings();
  const warningDays = Math.max(1, finSettings.dueSoonWarningDays || 5);
  const dueSoonLimit = addDaysLocal(todayIso, warningDays);
  const currentMonth = todayIso.slice(0, 7);

  const activeAccounts = params.accounts.filter((a) => !a.isDeleted && a.isActive !== false);
  const activeTx = params.transactions.filter((t) => !t.isDeleted);

  const accountMap = new Map<string, AccountBalanceBreakdown>();
  activeAccounts.forEach((acc) => {
    accountMap.set(acc.id, {
      accountId: acc.id,
      name: acc.name,
      type: acc.type,
      institution: acc.institution,
      color: acc.color,
      isDefault: acc.isDefault,
      initialBalance: roundCurrency(safeNumber(acc.initialBalance, 0)),
      inflows: 0,
      outflows: 0,
      transfersIn: 0,
      transfersOut: 0,
      adjustments: 0,
      currentBalance: 0,
    });
  });

  let totalInflows = 0;
  let totalOutflows = 0;
  let totalTransfersVolume = 0;
  let unassignedBalance = 0;

  activeTx.forEach((tx) => {
    if (isReversedTransaction(tx)) return;
    const val = roundCurrency(Math.max(0, safeNumber(tx.value, 0)));
    const bucket = tx.accountId ? accountMap.get(tx.accountId) : undefined;

    if (isTransferTransaction(tx)) {
      if (tx.type === 'expense') {
        totalTransfersVolume = roundCurrency(totalTransfersVolume + val);
        if (bucket) bucket.transfersOut = roundCurrency(bucket.transfersOut + val);
        if (tx.destinationAccountId) {
          // Support single-entry legacy transfers that also carry destinationAccountId without paired row
          const hasPair = activeTx.some(
            (other) =>
              other.id !== tx.id &&
              tx.transferGroupId &&
              other.transferGroupId === tx.transferGroupId &&
              other.type === 'income'
          );
          if (!hasPair) {
            const destBucket = accountMap.get(tx.destinationAccountId);
            if (destBucket) destBucket.transfersIn = roundCurrency(destBucket.transfersIn + val);
          }
        }
      } else if (bucket) {
        bucket.transfersIn = roundCurrency(bucket.transfersIn + val);
      }
      return;
    }

    if (tx.isAdjustment || tx.movementKind === 'adjustment') {
      const signed = tx.type === 'income' ? val : -val;
      if (bucket) {
        bucket.adjustments = roundCurrency(bucket.adjustments + signed);
      } else {
        unassignedBalance = roundCurrency(unassignedBalance + signed);
      }
      return;
    }

    if (tx.type === 'income') {
      totalInflows = roundCurrency(totalInflows + val);
      if (bucket) bucket.inflows = roundCurrency(bucket.inflows + val);
      else unassignedBalance = roundCurrency(unassignedBalance + val);
    } else {
      totalOutflows = roundCurrency(totalOutflows + val);
      if (bucket) bucket.outflows = roundCurrency(bucket.outflows + val);
      else unassignedBalance = roundCurrency(unassignedBalance - val);
    }
  });

  let initialBalanceTotal = 0;
  let assignedBalanceTotal = 0;
  const accountsBreakdown: AccountBalanceBreakdown[] = [];

  accountMap.forEach((b) => {
    b.currentBalance = roundCurrency(
      b.initialBalance + b.inflows - b.outflows + b.transfersIn - b.transfersOut + b.adjustments
    );
    initialBalanceTotal = roundCurrency(initialBalanceTotal + b.initialBalance);
    assignedBalanceTotal = roundCurrency(assignedBalanceTotal + b.currentBalance);
    accountsBreakdown.push(b);
  });

  const recordedBalance = roundCurrency(assignedBalanceTotal + unassignedBalance);

  // Payables commitment (never conflated with spent cash)
  let openPayablesTotal = 0;
  let overduePayablesTotal = 0;
  let dueSoonPayablesTotal = 0;
  params.payables.forEach((p) => {
    if (p.isDeleted || p.status === 'paid' || p.status === 'cancelled') return;
    const rem = roundCurrency(Math.max(0, safeNumber(p.amount, 0) - safeNumber(p.paidAmount, 0)));
    if (rem <= 0) return;
    openPayablesTotal = roundCurrency(openPayablesTotal + rem);
    const dueIso = toDateIsoPrefix(p.dueDate);
    if (dueIso && isDateOverdue(dueIso, todayIso)) {
      overduePayablesTotal = roundCurrency(overduePayablesTotal + rem);
    } else if (dueIso && dueIso <= dueSoonLimit) {
      dueSoonPayablesTotal = roundCurrency(dueSoonPayablesTotal + rem);
    }
  });

  // Receivables pending (NEVER included in availableBalance!)
  let openReceivablesTotal = 0;
  let overdueReceivablesTotal = 0;
  params.receivables.forEach((r) => {
    if (r.isDeleted || r.status === 'received' || r.status === 'cancelled') return;
    const rem = roundCurrency(Math.max(0, safeNumber(r.amount, 0) - safeNumber(r.receivedAmount, 0)));
    if (rem <= 0) return;
    openReceivablesTotal = roundCurrency(openReceivablesTotal + rem);
    if (r.dueDate && isDateOverdue(r.dueDate, todayIso)) {
      overdueReceivablesTotal = roundCurrency(overdueReceivablesTotal + rem);
    }
  });

  // Pending pró-labore planned for current month
  const withdrawnProLaboreMonth = (params.ownerDraws || [])
    .filter((d) => !d.isDeleted && d.status === 'paid' && d.kind === 'pro_labore' && d.month === currentMonth)
    .reduce((acc, d) => acc + safeNumber(d.amount, 0) + safeNumber(d.chargesAmount, 0), 0);
  const plannedProLaboreTotal = roundCurrency(
    safeNumber(finSettings.plannedMonthlyProLabore, 0) *
      (1 + safeNumber(finSettings.proLaboreChargesPercent, 0) / 100)
  );
  const pendingProLaboreMonth = roundCurrency(Math.max(0, plannedProLaboreTotal - withdrawnProLaboreMonth));

  const committedBalance = roundCurrency(overduePayablesTotal + dueSoonPayablesTotal + pendingProLaboreMonth);
  const availableBalance = roundCurrency(recordedBalance);
  const projectedBalance = roundCurrency(recordedBalance + openReceivablesTotal - openPayablesTotal);

  return {
    hasAccounts: activeAccounts.length > 0,
    initialBalanceTotal,
    totalInflows,
    totalOutflows,
    totalTransfersVolume,
    recordedBalance,
    availableBalance,
    committedBalance,
    projectedBalance,
    openPayablesTotal,
    overduePayablesTotal,
    dueSoonPayablesTotal,
    openReceivablesTotal,
    overdueReceivablesTotal,
    pendingProLaboreMonth,
    unassignedBalance,
    accounts: accountsBreakdown,
  };
}

// ============================================================================
// ORDER SALES ANALYTICS (Faturamento vs Recebido vs Pendente)
// ============================================================================

export interface OrderSaleRow {
  orderId: string;
  orderNumber: string;
  clientId?: string;
  clientName: string;
  productSummary: string;
  itemsCount: number;
  grossValue: number;
  discount: number;
  netRevenue: number;
  paymentMethod: string;
  installments: number;
  feeAmount: number;
  saleDate: string;
  dueDates: string[];
  receivedAmount: number;
  pendingAmount: number;
  status: Order['status'];
  receivableIds: string[];
}

export interface SalesAnalyticsResult {
  rows: OrderSaleRow[];
  totalGrossSales: number;
  totalDiscounts: number;
  totalCancelled: number;
  totalNetRevenue: number;
  totalReceived: number;
  totalPending: number;
  totalFees: number;
  byProduct: Array<{ name: string; category: string; qty: number; revenue: number; sharePercent: number }>;
  byCategory: Array<{ category: string; qty: number; revenue: number; sharePercent: number }>;
  byClient: Array<{ clientName: string; ordersCount: number; revenue: number; received: number; pending: number }>;
  byPeriod: Array<{ period: string; label: string; sales: number; received: number; pending: number }>;
}

export function computeOrderSalesAnalytics(params: {
  orders: Order[];
  receivables: AccountReceivable[];
  products: Product[];
  quotes?: Quote[];
  startDate: string;
  endDate: string;
}): SalesAnalyticsResult {
  const { orders, receivables, products, quotes = [], startDate, endDate } = params;
  const prodMap = new Map<string, Product>();
  products.forEach((p) => prodMap.set(p.id, p));

  const recByOrder = new Map<string, AccountReceivable[]>();
  receivables.forEach((r) => {
    if (r.isDeleted || r.status === 'cancelled') return;
    if (r.orderId) {
      const list = recByOrder.get(r.orderId) || [];
      list.push(r);
      recByOrder.set(r.orderId, list);
    }
  });

  const quoteById = new Map<string, Quote>();
  quotes.forEach((q) => quoteById.set(q.id, q));

  const rows: OrderSaleRow[] = [];
  let totalGrossSales = 0;
  let totalDiscounts = 0;
  let totalCancelled = 0;
  let totalReceived = 0;
  let totalPending = 0;
  let totalFees = 0;

  const productAgg = new Map<string, { name: string; category: string; qty: number; revenue: number }>();
  const categoryAgg = new Map<string, { category: string; qty: number; revenue: number }>();
  const clientAgg = new Map<string, { clientName: string; ordersCount: number; revenue: number; received: number; pending: number }>();
  const periodAgg = new Map<string, { period: string; label: string; sales: number; received: number; pending: number }>();

  orders.forEach((order) => {
    if (order.isDeleted) return;
    const orderDate = toDateIsoPrefix(order.date || order.createdAt);
    if (!isDateInRange(orderDate, startDate, endDate)) return;

    const orderValue = roundCurrency(Math.max(0, safeNumber(order.totalValue, 0)));
    if (order.isCancelled || order.status === 'cancelled') {
      totalCancelled = roundCurrency(totalCancelled + orderValue);
      return;
    }

    const originQuote = order.originQuoteId ? quoteById.get(order.originQuoteId) : undefined;
    const linkedRecs = recByOrder.get(order.id) || [];
    const itemsSum = roundCurrency(
      (order.items || []).reduce(
        (acc, it) => acc + safeNumber(it.total, safeNumber(it.quantity, 0) * safeNumber(it.price, 0)),
        0
      )
    );
    const quoteDiscount = roundCurrency(Math.max(0, safeNumber(originQuote?.discount, 0)));
    const recDiscount = roundCurrency(
      linkedRecs.reduce((acc, r) => acc + Math.max(0, safeNumber(r.discountAmount, 0)), 0)
    );
    const discount = Math.max(quoteDiscount, recDiscount);
    const grossValue = roundCurrency(Math.max(orderValue + discount, itemsSum));
    const netRevenue = roundCurrency(Math.max(0, grossValue - discount));

    const recReceived = roundCurrency(
      linkedRecs.reduce((acc, r) => acc + Math.max(0, safeNumber(r.receivedAmount, 0)), 0)
    );
    const recTotal = roundCurrency(
      linkedRecs.reduce((acc, r) => acc + Math.max(0, safeNumber(r.amount, 0)), 0)
    );
    const recFees = roundCurrency(
      linkedRecs.reduce((acc, r) => acc + Math.max(0, safeNumber(r.feeAmount, 0)), 0)
    );
    const receivedAmount = Math.min(netRevenue, recReceived);
    const pendingAmount = roundCurrency(Math.max(0, (recTotal > 0 ? recTotal : netRevenue) - recReceived));
    const installments = Math.max(
      1,
      linkedRecs.reduce((mx, r) => Math.max(mx, r.totalInstallments || 1), 1)
    );
    const dueDates = linkedRecs
      .map((r) => toDateIsoPrefix(r.dueDate))
      .filter(Boolean)
      .sort();
    if (dueDates.length === 0 && order.dueDate) {
      dueDates.push(toDateIsoPrefix(order.dueDate));
    }

    const items = order.items || [];
    const productSummary =
      items.length === 0
        ? '—'
        : items.length === 1
          ? `${items[0].productName} (${items[0].quantity}x)`
          : `${items[0].productName} +${items.length - 1}`;

    rows.push({
      orderId: order.id,
      orderNumber: order.orderNumber,
      clientId: order.clientId,
      clientName: order.clientName || 'Cliente',
      productSummary,
      itemsCount: items.reduce((s, i) => s + safeNumber(i.quantity, 0), 0),
      grossValue,
      discount,
      netRevenue,
      paymentMethod: linkedRecs[0]?.paymentMethod || 'pix',
      installments,
      feeAmount: recFees,
      saleDate: orderDate,
      dueDates,
      receivedAmount,
      pendingAmount,
      status: order.status,
      receivableIds: linkedRecs.map((r) => r.id),
    });

    totalGrossSales = roundCurrency(totalGrossSales + grossValue);
    totalDiscounts = roundCurrency(totalDiscounts + discount);
    totalReceived = roundCurrency(totalReceived + receivedAmount);
    totalPending = roundCurrency(totalPending + pendingAmount);
    totalFees = roundCurrency(totalFees + recFees);

    // Aggregate by product & category
    items.forEach((it) => {
      const prod = prodMap.get(it.productId);
      const cat = prod?.category || 'Outros';
      const lineRev = roundCurrency(safeNumber(it.total, safeNumber(it.quantity, 0) * safeNumber(it.price, 0)));
      const pKey = it.productId || it.productName;
      const pCur = productAgg.get(pKey) || { name: it.productName || 'Produto', category: cat, qty: 0, revenue: 0 };
      pCur.qty = roundQty(pCur.qty + safeNumber(it.quantity, 0));
      pCur.revenue = roundCurrency(pCur.revenue + lineRev);
      productAgg.set(pKey, pCur);

      const cCur = categoryAgg.get(cat) || { category: cat, qty: 0, revenue: 0 };
      cCur.qty = roundQty(cCur.qty + safeNumber(it.quantity, 0));
      cCur.revenue = roundCurrency(cCur.revenue + lineRev);
      categoryAgg.set(cat, cCur);
    });

    // Aggregate by client
    const clKey = order.clientId || order.clientName || 'Cliente';
    const clCur = clientAgg.get(clKey) || {
      clientName: order.clientName || 'Cliente',
      ordersCount: 0,
      revenue: 0,
      received: 0,
      pending: 0,
    };
    clCur.ordersCount += 1;
    clCur.revenue = roundCurrency(clCur.revenue + netRevenue);
    clCur.received = roundCurrency(clCur.received + receivedAmount);
    clCur.pending = roundCurrency(clCur.pending + pendingAmount);
    clientAgg.set(clKey, clCur);

    // Aggregate by month
    const mKey = orderDate.slice(0, 7);
    const dt = parseLocalDate(`${mKey}-15`);
    const label = dt ? dt.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }) : mKey;
    const mCur = periodAgg.get(mKey) || { period: mKey, label, sales: 0, received: 0, pending: 0 };
    mCur.sales = roundCurrency(mCur.sales + netRevenue);
    mCur.received = roundCurrency(mCur.received + receivedAmount);
    mCur.pending = roundCurrency(mCur.pending + pendingAmount);
    periodAgg.set(mKey, mCur);
  });

  const totalNetRevenue = roundCurrency(Math.max(0, totalGrossSales - totalDiscounts));
  const prodTotal = Array.from(productAgg.values()).reduce((s, p) => s + p.revenue, 0);

  return {
    rows: rows.sort((a, b) => b.saleDate.localeCompare(a.saleDate)),
    totalGrossSales,
    totalDiscounts,
    totalCancelled,
    totalNetRevenue,
    totalReceived,
    totalPending,
    totalFees,
    byProduct: Array.from(productAgg.values())
      .map((p) => ({ ...p, sharePercent: roundCurrency(safeDiv(p.revenue, prodTotal) * 100) }))
      .sort((a, b) => b.revenue - a.revenue),
    byCategory: Array.from(categoryAgg.values())
      .map((c) => ({ ...c, sharePercent: roundCurrency(safeDiv(c.revenue, prodTotal) * 100) }))
      .sort((a, b) => b.revenue - a.revenue),
    byClient: Array.from(clientAgg.values()).sort((a, b) => b.revenue - a.revenue),
    byPeriod: Array.from(periodAgg.values()).sort((a, b) => a.period.localeCompare(b.period)),
  };
}

// ============================================================================
// REALIZED LOSSES AGGREGATOR (Inventory movements + Manual/Production records)
// ============================================================================

export function collectPeriodLosses(params: {
  inventory: InventoryItem[];
  lossRecords: FinancialLossRecord[];
  startDate: string;
  endDate: string;
}): FinancialLossRecord[] {
  const result: FinancialLossRecord[] = [];
  const seenSourceIds = new Set<string>();

  params.lossRecords.forEach((rec) => {
    if (rec.isDeleted) return;
    if (!isDateInRange(rec.date, params.startDate, params.endDate)) return;
    result.push(rec);
    if (rec.sourceId) seenSourceIds.add(rec.sourceId);
  });

  params.inventory.forEach((item) => {
    if (item.isDeleted) return;
    (item.movements || []).forEach((mov) => {
      if (mov.type !== 'perda') return;
      if (seenSourceIds.has(mov.id)) return;
      const movDate = toDateIsoPrefix(mov.date);
      if (!isDateInRange(movDate, params.startDate, params.endDate)) return;
      const qty = Math.abs(safeNumber(mov.amount, 0));
      const unitCost = safeNumber(mov.unitValue, item.averageCost || item.unitValue || 0);
      const totalCost = roundCurrency(safeNumber(mov.cost, qty * unitCost));
      result.push({
        id: `inv_loss_${mov.id}`,
        date: movDate,
        lossType: 'waste',
        sourceModule: 'inventory',
        sourceId: mov.id,
        inventoryItemId: item.id,
        inventoryItemName: item.name,
        quantity: qty,
        unitCost,
        totalCost,
        reason: mov.reason || 'Perda registrada no estoque',
        createdAt: mov.date,
      });
    });
  });

  return result.sort((a, b) => b.date.localeCompare(a.date));
}

// ============================================================================
// MANAGERIAL DRE (10-LINE HIERARCHICAL STATEMENT — ZERO DOUBLE DEDUCTION)
// ============================================================================

export interface DreDetailItem {
  id: string;
  date: string;
  label: string;
  source: string;
  amount: number;
  note?: string;
}

export interface DreLine {
  lineNumber: number;
  key: string;
  label: string;
  operator: '+' | '-' | '=';
  amount: number;
  percentOfRevenue: number;
  isTotal?: boolean;
  tone?: 'neutral' | 'positive' | 'negative' | 'accent';
  hint?: string;
  items: DreDetailItem[];
}

export interface ManagerialDreResult {
  startDate: string;
  endDate: string;
  lines: DreLine[];
  grossBilling: number;
  discountsAndCancels: number;
  netRevenue: number;
  directCosts: number;
  grossProfit: number;
  operatingExpenses: number;
  proLaboreAndCharges: number;
  operatingResult: number;
  financialAndTaxes: number;
  netResult: number;
  totalLosses: number;
  nonOperatingDraws: {
    profitDistribution: number;
    extraordinaryWithdrawals: number;
    total: number;
    items: DreDetailItem[];
  };
  antiDuplicationNotes: string[];
  hasOrderRevenueBasis: boolean;
}

function estimateOrderDirectMaterialCost(
  order: Order,
  products: Product[],
  inventory: InventoryItem[]
): { cost: number; sourceLabel: string } {
  const prodMap = new Map<string, Product>();
  products.forEach((p) => prodMap.set(p.id, p));
  const invMap = new Map<string, InventoryItem>();
  inventory.forEach((i) => invMap.set(i.id, i));

  let total = 0;
  let hasBom = false;

  (order.items || []).forEach((it) => {
    const prod = prodMap.get(it.productId);
    const comp =
      it.customComposition && it.customComposition.length > 0
        ? it.customComposition
        : prod?.composition || [];
    const qty = Math.max(0, safeNumber(it.quantity, 0));

    if (comp.length > 0) {
      hasBom = true;
      comp.forEach((c) => {
        const mat = invMap.get(c.materialId);
        const unitCost = mat ? (mat.averageCost && mat.averageCost > 0 ? mat.averageCost : mat.unitValue) : 0;
        const lineCost = c.cost && c.cost > 0 ? c.cost : c.quantity * unitCost;
        total += lineCost * qty;
      });
    }
    if (prod?.costEmbalagem) {
      total += safeNumber(prod.costEmbalagem, 0) * qty;
    }
  });

  return { cost: roundCurrency(total), sourceLabel: hasBom ? 'BOM/Estoque' : 'Sem ficha técnica' };
}

export function computeManagerialDre(params: {
  orders: Order[];
  receivables: AccountReceivable[];
  transactions: FinancialTransaction[];
  categories: FinancialCategory[];
  products: Product[];
  inventory: InventoryItem[];
  lossRecords: FinancialLossRecord[];
  ownerDraws: OwnerDraw[];
  quotes?: Quote[];
  financialSettings?: FinancialSettings;
  startDate: string;
  endDate: string;
}): ManagerialDreResult {
  const {
    orders,
    receivables,
    transactions,
    categories,
    products,
    inventory,
    lossRecords,
    ownerDraws,
    quotes = [],
    startDate,
    endDate,
  } = params;

  const antiDuplicationNotes: string[] = [];

  const billingItems: DreDetailItem[] = [];
  const discountCancelItems: DreDetailItem[] = [];
  const directCostItems: DreDetailItem[] = [];
  const operatingItems: DreDetailItem[] = [];
  const proLaboreItems: DreDetailItem[] = [];
  const financialTaxItems: DreDetailItem[] = [];
  const nonOpItems: DreDetailItem[] = [];

  // 1 & 2. Revenue basis: Prefer confirmed Orders + Quotes discounts (accrual basis).
  // Standalone revenue transactions NOT linked to an order/receivable are added once so nothing is missed or duplicated.
  const quoteById = new Map<string, Quote>();
  quotes.forEach((q) => quoteById.set(q.id, q));

  const recByOrder = new Map<string, AccountReceivable[]>();
  receivables.forEach((r) => {
    if (r.isDeleted || r.status === 'cancelled') return;
    if (r.orderId) {
      const arr = recByOrder.get(r.orderId) || [];
      arr.push(r);
      recByOrder.set(r.orderId, arr);
    }
  });

  const periodOrders = orders.filter(
    (o) => !o.isDeleted && isDateInRange(o.date || o.createdAt, startDate, endDate)
  );
  const activePeriodOrders = periodOrders.filter((o) => !o.isCancelled && o.status !== 'cancelled');
  const cancelledPeriodOrders = periodOrders.filter((o) => o.isCancelled || o.status === 'cancelled');

  let grossBilling = 0;
  let discountsAndCancels = 0;
  let orderBomCostTotal = 0;

  activePeriodOrders.forEach((o) => {
    const dt = toDateIsoPrefix(o.date || o.createdAt);
    const quote = o.originQuoteId ? quoteById.get(o.originQuoteId) : undefined;
    const linkedRecs = recByOrder.get(o.id) || [];
    const itemsSum = roundCurrency(
      (o.items || []).reduce((s, it) => s + safeNumber(it.total, safeNumber(it.quantity, 0) * safeNumber(it.price, 0)), 0)
    );
    const discount = Math.max(
      roundCurrency(safeNumber(quote?.discount, 0)),
      roundCurrency(linkedRecs.reduce((s, r) => s + safeNumber(r.discountAmount, 0), 0))
    );
    const gross = roundCurrency(Math.max(safeNumber(o.totalValue, 0) + discount, itemsSum));

    grossBilling = roundCurrency(grossBilling + gross);
    billingItems.push({
      id: `ord_${o.id}`,
      date: dt,
      label: `Pedido ${o.orderNumber} — ${o.clientName}`,
      source: 'Pedidos',
      amount: gross,
    });

    if (discount > 0) {
      discountsAndCancels = roundCurrency(discountsAndCancels + discount);
      discountCancelItems.push({
        id: `disc_${o.id}`,
        date: dt,
        label: `Desconto no pedido ${o.orderNumber}`,
        source: 'Orçamentos/Pedidos',
        amount: discount,
      });
    }

    const bom = estimateOrderDirectMaterialCost(o, products, inventory);
    if (bom.cost > 0) {
      orderBomCostTotal = roundCurrency(orderBomCostTotal + bom.cost);
      directCostItems.push({
        id: `bom_${o.id}`,
        date: dt,
        label: `Materiais consumidos — ${o.orderNumber}`,
        source: bom.sourceLabel,
        amount: bom.cost,
      });
    }
  });

  cancelledPeriodOrders.forEach((o) => {
    const dt = toDateIsoPrefix(o.date || o.createdAt);
    const val = roundCurrency(Math.max(0, safeNumber(o.totalValue, 0)));
    if (val > 0) {
      // Show cancellation only when gross billing is also accounted for in period
      grossBilling = roundCurrency(grossBilling + val);
      billingItems.push({
        id: `ord_c_g_${o.id}`,
        date: dt,
        label: `Pedido ${o.orderNumber} (cancelado)`,
        source: 'Pedidos',
        amount: val,
      });
      discountsAndCancels = roundCurrency(discountsAndCancels + val);
      discountCancelItems.push({
        id: `ord_c_d_${o.id}`,
        date: dt,
        label: `Cancelamento — ${o.orderNumber}`,
        source: 'Pedidos',
        amount: val,
      });
    }
  });

  // Standalone revenue transactions (not linked to order or receivable)
  const linkedOrderIds = new Set(activePeriodOrders.map((o) => o.id));
  let directCostTxTotal = 0;
  let operatingExpenses = 0;
  let proLaboreTxTotal = 0;
  let financialAndTaxes = 0;
  let profitDistTotal = 0;
  let extraWithdrawTotal = 0;
  let skippedInventoryPurchases = 0;
  let skippedTransfersCount = 0;

  transactions.forEach((tx) => {
    if (tx.isDeleted) return;
    if (!isDateInRange(tx.date, startDate, endDate)) return;
    if (isReversedTransaction(tx)) return;

    if (isTransferTransaction(tx)) {
      skippedTransfersCount += 1;
      return;
    }

    const val = roundCurrency(Math.max(0, safeNumber(tx.value, 0)));
    if (val <= 0) return;

    const { group } = classifyTransaction(tx, categories);
    if (group === 'adjustment') return;

    if (tx.type === 'income') {
      // Do NOT double-count revenue that already came from an Order or Receivable linked to an Order
      if (tx.orderId && linkedOrderIds.has(tx.orderId)) return;
      if (tx.receivableId) {
        const rec = receivables.find((r) => r.id === tx.receivableId);
        if (rec?.orderId && linkedOrderIds.has(rec.orderId)) return;
      }
      if (tx.reconciledToType === 'order' || tx.reconciledToType === 'receivable') {
        const rec = receivables.find((r) => r.id === tx.reconciledToId);
        if (rec?.orderId) return;
        if (activePeriodOrders.length > 0 && tx.notes?.includes('PED-')) return;
      }
      grossBilling = roundCurrency(grossBilling + val);
      billingItems.push({
        id: `tx_inc_${tx.id}`,
        date: toDateIsoPrefix(tx.date),
        label: `${tx.category} — ${tx.contactName}`,
        source: 'Caixa avulso',
        amount: val,
        note: tx.notes,
      });
      return;
    }

    // EXPENSE SIDE
    if (group === 'profit_distribution') {
      profitDistTotal = roundCurrency(profitDistTotal + val);
      nonOpItems.push({
        id: `tx_pd_${tx.id}`,
        date: toDateIsoPrefix(tx.date),
        label: `Distribuição de lucros — ${tx.contactName}`,
        source: 'Pró-labore/Retiradas',
        amount: val,
      });
      return;
    }
    if (group === 'extraordinary_withdrawal') {
      extraWithdrawTotal = roundCurrency(extraWithdrawTotal + val);
      nonOpItems.push({
        id: `tx_ew_${tx.id}`,
        date: toDateIsoPrefix(tx.date),
        label: `Retirada extraordinária — ${tx.contactName}`,
        source: 'Pró-labore/Retiradas',
        amount: val,
      });
      return;
    }
    if (group === 'pro_labore') {
      proLaboreTxTotal = roundCurrency(proLaboreTxTotal + val);
      proLaboreItems.push({
        id: `tx_pl_${tx.id}`,
        date: toDateIsoPrefix(tx.date),
        label: `${tx.category} — ${tx.contactName}`,
        source: 'Caixa/Pró-labore',
        amount: val,
      });
      return;
    }
    if (group === 'direct_cost') {
      // Anti-duplication rule: if period orders already computed BOM material cost,
      // do not ALSO deduct inventory stock purchases as a second cost of production.
      if (orderBomCostTotal > 0 && isInventoryPurchaseCategory(tx.category)) {
        skippedInventoryPurchases = roundCurrency(skippedInventoryPurchases + val);
        return;
      }
      directCostTxTotal = roundCurrency(directCostTxTotal + val);
      directCostItems.push({
        id: `tx_dc_${tx.id}`,
        date: toDateIsoPrefix(tx.date),
        label: `${tx.category} — ${tx.contactName}`,
        source: 'Lançamento',
        amount: val,
        note: tx.notes,
      });
      return;
    }
    if (group === 'financial_expense' || group === 'tax') {
      financialAndTaxes = roundCurrency(financialAndTaxes + val);
      financialTaxItems.push({
        id: `tx_ft_${tx.id}`,
        date: toDateIsoPrefix(tx.date),
        label: `${tx.category} — ${tx.contactName}`,
        source: group === 'tax' ? 'Tributos' : 'Financeiro',
        amount: val,
      });
      return;
    }

    // indirect_cost, admin_expense, commercial_expense, loss
    operatingExpenses = roundCurrency(operatingExpenses + val);
    operatingItems.push({
      id: `tx_op_${tx.id}`,
      date: toDateIsoPrefix(tx.date),
      label: `${tx.category} — ${tx.contactName}`,
      source: CATEGORY_GROUP_META[group].shortLabel,
      amount: val,
      note: tx.notes,
    });
  });

  // Include period inventory/manual losses if not already logged as expense transactions
  const periodLosses = collectPeriodLosses({ inventory, lossRecords, startDate, endDate });
  let totalLosses = 0;
  periodLosses.forEach((loss) => {
    const lCost = roundCurrency(Math.max(0, safeNumber(loss.totalCost, 0)));
    if (lCost <= 0) return;
    totalLosses = roundCurrency(totalLosses + lCost);
    operatingExpenses = roundCurrency(operatingExpenses + lCost);
    operatingItems.push({
      id: `loss_${loss.id}`,
      date: loss.date,
      label: `${LOSS_TYPE_LABELS[loss.lossType]} — ${loss.inventoryItemName || loss.productName || loss.reason}`,
      source: loss.sourceModule === 'inventory' ? 'Estoque (Perda)' : 'Perdas/Retrabalho',
      amount: lCost,
      note: loss.reason,
    });
  });

  // Include owner draws not yet linked to a transaction (avoiding double count)
  const linkedDrawIds = new Set(transactions.filter((t) => !t.isDeleted && t.ownerDrawId).map((t) => t.ownerDrawId!));
  ownerDraws.forEach((d) => {
    if (d.isDeleted || d.status !== 'paid') return;
    if (linkedDrawIds.has(d.id)) return;
    if (!isDateInRange(d.date, startDate, endDate)) return;
    const totalVal = roundCurrency(safeNumber(d.amount, 0) + safeNumber(d.chargesAmount, 0));
    if (totalVal <= 0) return;
    if (d.kind === 'pro_labore') {
      proLaboreTxTotal = roundCurrency(proLaboreTxTotal + totalVal);
      proLaboreItems.push({
        id: `draw_pl_${d.id}`,
        date: toDateIsoPrefix(d.date),
        label: `Pró-labore (${d.month})`,
        source: 'Pró-labore',
        amount: totalVal,
      });
    } else if (d.kind === 'profit_distribution') {
      profitDistTotal = roundCurrency(profitDistTotal + totalVal);
      nonOpItems.push({
        id: `draw_pd_${d.id}`,
        date: toDateIsoPrefix(d.date),
        label: `Distribuição de lucros (${d.month})`,
        source: 'Retiradas',
        amount: totalVal,
      });
    } else {
      extraWithdrawTotal = roundCurrency(extraWithdrawTotal + totalVal);
      nonOpItems.push({
        id: `draw_ew_${d.id}`,
        date: toDateIsoPrefix(d.date),
        label: `Retirada extraordinária (${d.month})`,
        source: 'Retiradas',
        amount: totalVal,
      });
    }
  });

  // Include payment fees recorded on period receivables not yet booked as financial expense transactions
  const hasFeeTx = transactions.some(
    (t) => !t.isDeleted && isDateInRange(t.date, startDate, endDate) && classifyTransaction(t, categories).group === 'financial_expense'
  );
  if (!hasFeeTx) {
    receivables.forEach((r) => {
      if (r.isDeleted || r.status === 'cancelled') return;
      if (!isDateInRange(r.issueDate, startDate, endDate)) return;
      const fee = roundCurrency(Math.max(0, safeNumber(r.feeAmount, 0)));
      if (fee > 0) {
        financialAndTaxes = roundCurrency(financialAndTaxes + fee);
        financialTaxItems.push({
          id: `rec_fee_${r.id}`,
          date: toDateIsoPrefix(r.issueDate),
          label: `Taxa financeira — ${r.description}`,
          source: 'Contas a Receber',
          amount: fee,
        });
      }
    });
  }

  if (skippedInventoryPurchases > 0) {
    antiDuplicationNotes.push(
      `R$ ${skippedInventoryPurchases.toFixed(2)} em compras de insumos não foram deduzidos novamente na DRE porque o custo direto já considera a ficha técnica (BOM) dos pedidos do período.`
    );
  }
  if (skippedTransfersCount > 0) {
    antiDuplicationNotes.push(
      `${skippedTransfersCount} transferência(s) interna(s) entre carteiras foram desconsideradas do resultado.`
    );
  }
  if (profitDistTotal + extraWithdrawTotal > 0) {
    antiDuplicationNotes.push(
      `R$ ${(profitDistTotal + extraWithdrawTotal).toFixed(2)} em distribuição de lucros/retiradas extraordinárias não foram abatidos como despesa operacional.`
    );
  }

  const netRevenue = roundCurrency(Math.max(0, grossBilling - discountsAndCancels));
  const directCosts = roundCurrency(orderBomCostTotal + directCostTxTotal);
  const grossProfit = roundCurrency(netRevenue - directCosts);
  const operatingResult = roundCurrency(grossProfit - operatingExpenses - proLaboreTxTotal);
  const netResult = roundCurrency(operatingResult - financialAndTaxes);

  const pct = (v: number) => (netRevenue > 0 ? roundCurrency(safeDiv(v, netRevenue) * 100) : 0);

  const lines: DreLine[] = [
    {
      lineNumber: 1,
      key: 'gross_billing',
      label: 'Faturamento bruto',
      operator: '+',
      amount: grossBilling,
      percentOfRevenue: pct(grossBilling),
      tone: 'neutral',
      hint: 'Soma dos pedidos confirmados no período e receitas avulsas sem vínculo com pedido.',
      items: billingItems,
    },
    {
      lineNumber: 2,
      key: 'discounts_cancels',
      label: '(-) Descontos e cancelamentos',
      operator: '-',
      amount: discountsAndCancels,
      percentOfRevenue: pct(discountsAndCancels),
      tone: discountsAndCancels > 0 ? 'negative' : 'neutral',
      hint: 'Descontos concedidos em orçamentos/pedidos e pedidos cancelados no período.',
      items: discountCancelItems,
    },
    {
      lineNumber: 3,
      key: 'net_revenue',
      label: '(=) Receita líquida',
      operator: '=',
      amount: netRevenue,
      percentOfRevenue: netRevenue > 0 ? 100 : 0,
      isTotal: true,
      tone: 'accent',
      hint: 'Faturamento bruto menos descontos e cancelamentos.',
      items: [],
    },
    {
      lineNumber: 4,
      key: 'direct_costs',
      label: '(-) Custos diretos de produção',
      operator: '-',
      amount: directCosts,
      percentOfRevenue: pct(directCosts),
      tone: directCosts > 0 ? 'negative' : 'neutral',
      hint: 'Materiais e embalagens consumidos (BOM) ou lançamentos diretos sem duplicidade de compras.',
      items: directCostItems,
    },
    {
      lineNumber: 5,
      key: 'gross_profit',
      label: '(=) Lucro bruto',
      operator: '=',
      amount: grossProfit,
      percentOfRevenue: pct(grossProfit),
      isTotal: true,
      tone: grossProfit >= 0 ? 'positive' : 'negative',
      hint: 'Receita líquida menos custos diretos de produção.',
      items: [],
    },
    {
      lineNumber: 6,
      key: 'operating_expenses',
      label: '(-) Despesas e custos operacionais',
      operator: '-',
      amount: operatingExpenses,
      percentOfRevenue: pct(operatingExpenses),
      tone: operatingExpenses > 0 ? 'negative' : 'neutral',
      hint: 'Custos indiretos, despesas administrativas, comerciais e perdas produtivas.',
      items: operatingItems,
    },
    {
      lineNumber: 7,
      key: 'pro_labore',
      label: '(-) Pró-labore e encargos correspondentes',
      operator: '-',
      amount: proLaboreTxTotal,
      percentOfRevenue: pct(proLaboreTxTotal),
      tone: proLaboreTxTotal > 0 ? 'negative' : 'neutral',
      hint: 'Apenas o pró-labore (não inclui distribuição de lucros nem retiradas extraordinárias).',
      items: proLaboreItems,
    },
    {
      lineNumber: 8,
      key: 'operating_result',
      label: '(=) Resultado operacional gerencial',
      operator: '=',
      amount: operatingResult,
      percentOfRevenue: pct(operatingResult),
      isTotal: true,
      tone: operatingResult >= 0 ? 'positive' : 'negative',
      hint: 'Resultado gerado pela operação do ateliê após custos, despesas e pró-labore.',
      items: [],
    },
    {
      lineNumber: 9,
      key: 'financial_and_taxes',
      label: '(-) Despesas financeiras e tributos ainda não contemplados',
      operator: '-',
      amount: financialAndTaxes,
      percentOfRevenue: pct(financialAndTaxes),
      tone: financialAndTaxes > 0 ? 'negative' : 'neutral',
      hint: 'Taxas de cartão, tarifas, juros, antecipações e obrigações tributárias.',
      items: financialTaxItems,
    },
    {
      lineNumber: 10,
      key: 'net_result',
      label: '(=) Resultado líquido gerencial estimado',
      operator: '=',
      amount: netResult,
      percentOfRevenue: pct(netResult),
      isTotal: true,
      tone: netResult >= 0 ? 'positive' : 'negative',
      hint: 'Lucro gerencial estimado do período (diferente do saldo bancário).',
      items: [],
    },
  ];

  return {
    startDate,
    endDate,
    lines,
    grossBilling,
    discountsAndCancels,
    netRevenue,
    directCosts,
    grossProfit,
    operatingExpenses,
    proLaboreAndCharges: proLaboreTxTotal,
    operatingResult,
    financialAndTaxes,
    netResult,
    totalLosses,
    nonOperatingDraws: {
      profitDistribution: profitDistTotal,
      extraordinaryWithdrawals: extraWithdrawTotal,
      total: roundCurrency(profitDistTotal + extraWithdrawTotal),
      items: nonOpItems,
    },
    antiDuplicationNotes,
    hasOrderRevenueBasis: activePeriodOrders.length > 0,
  };
}

// ============================================================================
// PRICING & PROFITABILITY ANALYSIS (Estimated vs Realized)
// ============================================================================

export interface ProductProfitabilityRow {
  productId: string;
  name: string;
  sku: string;
  category: string;
  estimatedCost: number;
  realizedCost: number;
  plannedPrice: number;
  avgPracticedPrice: number;
  incidentFees: number;
  soldQty: number;
  soldRevenue: number;
  contributionMarginValue: number;
  contributionMarginPercent: number;
  grossMarginPercent: number;
  operatingMarginPercent: number;
  finalProfitabilityPercent: number;
  markupPercent: number;
  totalContributionValue: number;
  belowMinMargin: boolean;
  priceDriftPercent: number;
}

export interface ProfitabilityAnalysisResult {
  rows: ProductProfitabilityRow[];
  byCategory: Array<{ category: string; revenue: number; cost: number; profit: number; marginPercent: number }>;
  topContributors: ProductProfitabilityRow[];
  bottomContributors: ProductProfitabilityRow[];
  belowMinMarginProducts: ProductProfitabilityRow[];
  avgGrossMarginPercent: number;
  avgOperatingMarginPercent: number;
  avgNetMarginPercent: number;
  avgMarkupPercent: number;
  wastePercentOfDirectCost: number;
  totalLossCost: number;
  totalReworkCost: number;
}

export function computePricingProfitability(params: {
  products: Product[];
  orders: Order[];
  inventory: InventoryItem[];
  lossRecords: FinancialLossRecord[];
  settings: SystemSettings;
  dre: ManagerialDreResult;
  startDate: string;
  endDate: string;
}): ProfitabilityAnalysisResult {
  const { products, orders, inventory, lossRecords, settings, dre, startDate, endDate } = params;
  const minMargin = safeNumber(settings.minMarginPercent, 30);
  const feePct = safeNumber(settings.taxPercent, 0);

  const activeProducts = products.filter((p) => !p.isDeleted);
  const invAvgMap = new Map<string, number>();
  inventory.forEach((i) => {
    invAvgMap.set(i.id, i.averageCost && i.averageCost > 0 ? i.averageCost : i.unitValue || 0);
  });

  // Sold metrics per product in period
  const soldMap = new Map<
    string,
    { qty: number; revenue: number; customCostSum: number; customCostQty: number }
  >();
  orders.forEach((o) => {
    if (o.isDeleted || o.isCancelled || o.status === 'cancelled') return;
    if (!isDateInRange(o.date || o.createdAt, startDate, endDate)) return;
    (o.items || []).forEach((it) => {
      const qty = Math.max(0, safeNumber(it.quantity, 0));
      const rev = roundCurrency(safeNumber(it.total, qty * safeNumber(it.price, 0)));
      const cur = soldMap.get(it.productId) || { qty: 0, revenue: 0, customCostSum: 0, customCostQty: 0 };
      cur.qty = roundQty(cur.qty + qty);
      cur.revenue = roundCurrency(cur.revenue + rev);
      if (it.customComposition && it.customComposition.length > 0) {
        const customUnit = it.customComposition.reduce((s, c) => {
          const u = invAvgMap.get(c.materialId) ?? 0;
          return s + (c.cost && c.cost > 0 ? c.cost : c.quantity * u);
        }, 0);
        cur.customCostSum += customUnit * qty;
        cur.customCostQty += qty;
      }
      soldMap.set(it.productId, cur);
    });
  });

  const operatingShareRatio = dre.netRevenue > 0 ? safeDiv(dre.operatingExpenses + dre.proLaboreAndCharges, dre.netRevenue) : 0;

  const rows: ProductProfitabilityRow[] = activeProducts.map((prod) => {
    const breakdown = calculateProductCostBreakdown(prod, inventory, settings);
    const estimatedCost = roundCurrency(breakdown.totalBaseCost);
    const plannedPrice = roundCurrency(safeNumber(prod.sellingPrice, 0));

    // Realized unit cost using CMP when available + labor & indirect
    const cmpMatCost = (prod.composition || []).reduce((s, c) => {
      const u = invAvgMap.get(c.materialId) ?? 0;
      return s + c.quantity * u;
    }, 0);
    const sold = soldMap.get(prod.id);
    const matCostRealized =
      sold && sold.customCostQty > 0 ? sold.customCostSum / sold.customCostQty : cmpMatCost;
    const realizedCost = roundCurrency(
      matCostRealized * (1 + breakdown.lossPercent / 100) +
        breakdown.laborCost +
        breakdown.indirectCostsTotal
    );

    const avgPracticedPrice =
      sold && sold.qty > 0 ? roundCurrency(safeDiv(sold.revenue, sold.qty)) : plannedPrice;
    const incidentFees = roundCurrency(avgPracticedPrice * (feePct / 100));
    const unitContribution = roundCurrency(avgPracticedPrice - realizedCost - incidentFees);
    const contributionMarginPercent =
      avgPracticedPrice > 0 ? roundCurrency(safeDiv(unitContribution, avgPracticedPrice) * 100) : 0;
    const grossMarginPercent =
      avgPracticedPrice > 0
        ? roundCurrency(safeDiv(avgPracticedPrice - realizedCost, avgPracticedPrice) * 100)
        : 0;
    const allocatedOpPerUnit = roundCurrency(avgPracticedPrice * operatingShareRatio);
    const operatingMarginPercent =
      avgPracticedPrice > 0
        ? roundCurrency(safeDiv(avgPracticedPrice - realizedCost - allocatedOpPerUnit, avgPracticedPrice) * 100)
        : 0;
    const finalProfitabilityPercent =
      avgPracticedPrice > 0
        ? roundCurrency(safeDiv(unitContribution - allocatedOpPerUnit, avgPracticedPrice) * 100)
        : 0;
    const markupPercent =
      realizedCost > 0 ? roundCurrency(safeDiv(avgPracticedPrice - realizedCost, realizedCost) * 100) : 0;
    const totalContributionValue = roundCurrency(unitContribution * (sold?.qty || 0));
    const priceDriftPercent =
      plannedPrice > 0 ? roundCurrency(safeDiv(avgPracticedPrice - plannedPrice, plannedPrice) * 100) : 0;

    return {
      productId: prod.id,
      name: prod.name,
      sku: prod.sku,
      category: prod.category || 'Outros',
      estimatedCost,
      realizedCost,
      plannedPrice,
      avgPracticedPrice,
      incidentFees,
      soldQty: sold?.qty || 0,
      soldRevenue: sold?.revenue || 0,
      contributionMarginValue: unitContribution,
      contributionMarginPercent,
      grossMarginPercent,
      operatingMarginPercent,
      finalProfitabilityPercent,
      markupPercent,
      totalContributionValue,
      belowMinMargin: avgPracticedPrice > 0 && contributionMarginPercent < minMargin,
      priceDriftPercent,
    };
  });

  const catAgg = new Map<string, { category: string; revenue: number; cost: number; profit: number }>();
  rows.forEach((r) => {
    const rev = r.soldRevenue > 0 ? r.soldRevenue : 0;
    const cost = r.soldQty > 0 ? roundCurrency(r.realizedCost * r.soldQty) : 0;
    const profit = roundCurrency(rev - cost);
    const cur = catAgg.get(r.category) || { category: r.category, revenue: 0, cost: 0, profit: 0 };
    cur.revenue = roundCurrency(cur.revenue + rev);
    cur.cost = roundCurrency(cur.cost + cost);
    cur.profit = roundCurrency(cur.profit + profit);
    catAgg.set(r.category, cur);
  });

  const soldRows = rows.filter((r) => r.soldQty > 0).sort((a, b) => b.totalContributionValue - a.totalContributionValue);
  const topContributors = soldRows.slice(0, 5);
  const bottomContributors = [...soldRows].reverse().slice(0, 5);
  const belowMinMarginProducts = rows.filter((r) => r.belowMinMargin);

  const periodLosses = collectPeriodLosses({ inventory, lossRecords, startDate, endDate });
  const totalLossCost = roundCurrency(periodLosses.reduce((s, l) => s + safeNumber(l.totalCost, 0), 0));
  const totalReworkCost = roundCurrency(
    periodLosses.filter((l) => l.lossType === 'rework').reduce((s, l) => s + safeNumber(l.totalCost, 0), 0)
  );
  const wastePercentOfDirectCost =
    dre.directCosts > 0 ? roundCurrency(safeDiv(totalLossCost, dre.directCosts) * 100) : 0;

  return {
    rows: rows.sort((a, b) => b.soldRevenue - a.soldRevenue || a.name.localeCompare(b.name)),
    byCategory: Array.from(catAgg.values())
      .map((c) => ({
        ...c,
        marginPercent: c.revenue > 0 ? roundCurrency(safeDiv(c.profit, c.revenue) * 100) : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue),
    topContributors,
    bottomContributors,
    belowMinMarginProducts,
    avgGrossMarginPercent: dre.netRevenue > 0 ? roundCurrency(safeDiv(dre.grossProfit, dre.netRevenue) * 100) : 0,
    avgOperatingMarginPercent: dre.netRevenue > 0 ? roundCurrency(safeDiv(dre.operatingResult, dre.netRevenue) * 100) : 0,
    avgNetMarginPercent: dre.netRevenue > 0 ? roundCurrency(safeDiv(dre.netResult, dre.netRevenue) * 100) : 0,
    avgMarkupPercent: dre.directCosts > 0 ? roundCurrency(safeDiv(dre.netRevenue - dre.directCosts, dre.directCosts) * 100) : 0,
    wastePercentOfDirectCost,
    totalLossCost,
    totalReworkCost,
  };
}

// ============================================================================
// PRO-LABORE & SAFE WITHDRAWAL CEILING
// ============================================================================

export interface ProLaboreAnalysis {
  month: string;
  plannedAmount: number;
  chargesPercent: number;
  plannedCharges: number;
  plannedTotal: number;
  withdrawnProLabore: number;
  withdrawnCharges: number;
  pendingProLabore: number;
  profitDistributions: number;
  extraordinaryWithdrawals: number;
  workingCapitalReserve: number;
  commitmentsNext30d: number;
  maxSafeWithdrawal: number;
  isProLaboreSafe: boolean;
  safetyGap: number;
}

export function computeProLaboreAnalysis(params: {
  draws: OwnerDraw[];
  financialSettings: FinancialSettings;
  walletSummary: WalletSummary;
  payables: AccountPayable[];
  month?: string;
  todayIso?: string;
}): ProLaboreAnalysis {
  const todayIso = params.todayIso || getTodayLocalIso();
  const month = params.month || todayIso.slice(0, 7);
  const next30Limit = addDaysLocal(todayIso, 30);

  const plannedAmount = roundCurrency(Math.max(0, safeNumber(params.financialSettings.plannedMonthlyProLabore, 0)));
  const chargesPercent = roundCurrency(Math.max(0, safeNumber(params.financialSettings.proLaboreChargesPercent, 0)));
  const plannedCharges = roundCurrency(plannedAmount * (chargesPercent / 100));
  const plannedTotal = roundCurrency(plannedAmount + plannedCharges);
  const workingCapitalReserve = roundCurrency(Math.max(0, safeNumber(params.financialSettings.workingCapitalReserve, 0)));

  let withdrawnProLabore = 0;
  let withdrawnCharges = 0;
  let profitDistributions = 0;
  let extraordinaryWithdrawals = 0;

  params.draws.forEach((d) => {
    if (d.isDeleted || d.status !== 'paid' || d.month !== month) return;
    const amt = roundCurrency(Math.max(0, safeNumber(d.amount, 0)));
    const chg = roundCurrency(Math.max(0, safeNumber(d.chargesAmount, 0)));
    if (d.kind === 'pro_labore') {
      withdrawnProLabore = roundCurrency(withdrawnProLabore + amt);
      withdrawnCharges = roundCurrency(withdrawnCharges + chg);
    } else if (d.kind === 'profit_distribution') {
      profitDistributions = roundCurrency(profitDistributions + amt);
    } else {
      extraordinaryWithdrawals = roundCurrency(extraordinaryWithdrawals + amt);
    }
  });

  const pendingProLabore = roundCurrency(Math.max(0, plannedAmount - withdrawnProLabore));

  const commitmentsNext30d = roundCurrency(
    params.payables
      .filter((p) => {
        if (p.isDeleted || p.status === 'paid' || p.status === 'cancelled') return false;
        const due = toDateIsoPrefix(p.dueDate);
        return Boolean(due) && due <= next30Limit;
      })
      .reduce((s, p) => s + Math.max(0, safeNumber(p.amount, 0) - safeNumber(p.paidAmount, 0)), 0)
  );

  const maxSafeWithdrawal = roundCurrency(
    Math.max(0, params.walletSummary.availableBalance - commitmentsNext30d - workingCapitalReserve)
  );
  const isProLaboreSafe = pendingProLabore <= maxSafeWithdrawal;
  const safetyGap = roundCurrency(maxSafeWithdrawal - pendingProLabore);

  return {
    month,
    plannedAmount,
    chargesPercent,
    plannedCharges,
    plannedTotal,
    withdrawnProLabore,
    withdrawnCharges,
    pendingProLabore,
    profitDistributions,
    extraordinaryWithdrawals,
    workingCapitalReserve,
    commitmentsNext30d,
    maxSafeWithdrawal,
    isProLaboreSafe,
    safetyGap,
  };
}

// ============================================================================
// CASH FLOW SERIES (Daily, Weekly, Monthly — Realized vs Projected)
// ============================================================================

export type CashFlowGranularity = 'daily' | 'weekly' | 'monthly';

export interface CashFlowBucket {
  key: string;
  label: string;
  startDate: string;
  endDate: string;
  openingBalance: number;
  projectedInflows: number;
  realizedInflows: number;
  projectedOutflows: number;
  realizedOutflows: number;
  closingRealized: number;
  closingProjected: number;
  isNegativeProjected: boolean;
  isFuture: boolean;
}

function buildBuckets(
  granularity: CashFlowGranularity,
  todayIso: string
): Array<{ key: string; label: string; startDate: string; endDate: string }> {
  const buckets: Array<{ key: string; label: string; startDate: string; endDate: string }> = [];

  if (granularity === 'daily') {
    for (let i = -7; i <= 14; i++) {
      const iso = addDaysLocal(todayIso, i);
      const dt = parseLocalDate(iso);
      buckets.push({
        key: iso,
        label: dt ? `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}` : iso,
        startDate: iso,
        endDate: iso,
      });
    }
    return buckets;
  }

  if (granularity === 'weekly') {
    for (let w = -2; w <= 6; w++) {
      const start = addDaysLocal(todayIso, w * 7);
      const end = addDaysLocal(start, 6);
      const sd = parseLocalDate(start);
      const ed = parseLocalDate(end);
      buckets.push({
        key: start,
        label: sd && ed ? `${pad2(sd.getDate())}/${pad2(sd.getMonth() + 1)}–${pad2(ed.getDate())}/${pad2(ed.getMonth() + 1)}` : start,
        startDate: start,
        endDate: end,
      });
    }
    return buckets;
  }

  // Monthly: 3 months back + current + 3 months ahead
  const [y, m] = todayIso.split('-').map(Number);
  for (let delta = -3; delta <= 3; delta++) {
    const sh = shiftMonth(y, m, delta);
    const rng = monthRange(sh.year, sh.month);
    const dt = parseLocalDate(`${sh.year}-${pad2(sh.month)}-15`);
    buckets.push({
      key: `${sh.year}-${pad2(sh.month)}`,
      label: dt ? dt.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }) : `${sh.year}-${pad2(sh.month)}`,
      startDate: rng.start,
      endDate: rng.end,
    });
  }
  return buckets;
}

export function computeCashFlowSeries(params: {
  granularity: CashFlowGranularity;
  accounts: FinancialAccount[];
  transactions: FinancialTransaction[];
  payables: AccountPayable[];
  receivables: AccountReceivable[];
  todayIso?: string;
}): CashFlowBucket[] {
  const todayIso = params.todayIso || getTodayLocalIso();
  const buckets = buildBuckets(params.granularity, todayIso);
  if (buckets.length === 0) return [];

  const firstStart = buckets[0].startDate;
  const activeAccounts = params.accounts.filter((a) => !a.isDeleted && a.isActive !== false);
  const initialSum = roundCurrency(
    activeAccounts.reduce((s, a) => s + safeNumber(a.initialBalance, 0), 0)
  );

  // Opening balance prior to first bucket
  let runningRealized = initialSum;
  params.transactions.forEach((tx) => {
    if (tx.isDeleted || isReversedTransaction(tx) || isTransferTransaction(tx)) return;
    const d = toDateIsoPrefix(tx.date);
    if (!d || d >= firstStart) return;
    const val = roundCurrency(Math.max(0, safeNumber(tx.value, 0)));
    runningRealized = roundCurrency(runningRealized + (tx.type === 'income' ? val : -val));
  });

  let runningProjected = runningRealized;

  return buckets.map((b) => {
    let realizedInflows = 0;
    let realizedOutflows = 0;
    let projectedInflows = 0;
    let projectedOutflows = 0;

    params.transactions.forEach((tx) => {
      if (tx.isDeleted || isReversedTransaction(tx) || isTransferTransaction(tx)) return;
      if (!isDateInRange(tx.date, b.startDate, b.endDate)) return;
      const val = roundCurrency(Math.max(0, safeNumber(tx.value, 0)));
      if (tx.type === 'income') realizedInflows = roundCurrency(realizedInflows + val);
      else realizedOutflows = roundCurrency(realizedOutflows + val);
    });

    params.receivables.forEach((r) => {
      if (r.isDeleted || r.status === 'received' || r.status === 'cancelled') return;
      if (!isDateInRange(r.dueDate, b.startDate, b.endDate)) return;
      const rem = roundCurrency(Math.max(0, safeNumber(r.amount, 0) - safeNumber(r.receivedAmount, 0)));
      projectedInflows = roundCurrency(projectedInflows + rem);
    });

    params.payables.forEach((p) => {
      if (p.isDeleted || p.status === 'paid' || p.status === 'cancelled') return;
      if (!isDateInRange(p.dueDate, b.startDate, b.endDate)) return;
      const rem = roundCurrency(Math.max(0, safeNumber(p.amount, 0) - safeNumber(p.paidAmount, 0)));
      projectedOutflows = roundCurrency(projectedOutflows + rem);
    });

    const openingBalance = runningProjected;
    runningRealized = roundCurrency(runningRealized + realizedInflows - realizedOutflows);
    runningProjected = roundCurrency(
      runningProjected + realizedInflows + projectedInflows - realizedOutflows - projectedOutflows
    );

    return {
      ...b,
      openingBalance,
      projectedInflows,
      realizedInflows,
      projectedOutflows,
      realizedOutflows,
      closingRealized: runningRealized,
      closingProjected: runningProjected,
      isNegativeProjected: runningProjected < 0,
      isFuture: b.startDate > todayIso,
    };
  });
}

// ============================================================================
// FINANCIAL OVERVIEW SUMMARY (12 KPIs + Previous Period Delta)
// ============================================================================

export interface KpiDelta {
  value: number;
  prevValue: number;
  deltaPercent: number | null;
  deltaAbsolute: number;
}

export interface FinancialOverviewSummary {
  period: PeriodRange;
  grossBilling: KpiDelta;
  netRevenue: KpiDelta;
  totalReceived: KpiDelta;
  totalExpenses: KpiDelta;
  productionCosts: KpiDelta;
  grossProfit: KpiDelta;
  operatingProfit: KpiDelta;
  estimatedNetResult: KpiDelta;
  availableCash: number;
  committedCash: number;
  accountsReceivable: number;
  accountsPayable: number;
  wallet: WalletSummary;
  dre: ManagerialDreResult;
  prevDre: ManagerialDreResult;
  profitability: ProfitabilityAnalysisResult;
  proLabore: ProLaboreAnalysis;
  monthlyEvolution: Array<{
    month: string;
    label: string;
    receitas: number;
    despesas: number;
    lucro: number;
    caixa: number;
  }>;
}

function makeDelta(cur: number, prev: number): KpiDelta {
  const c = roundCurrency(cur);
  const p = roundCurrency(prev);
  return {
    value: c,
    prevValue: p,
    deltaAbsolute: roundCurrency(c - p),
    deltaPercent: p !== 0 ? roundCurrency(safeDiv(c - p, Math.abs(p)) * 100) : null,
  };
}

export function computeFinancialOverview(params: {
  period: PeriodRange;
  accounts: FinancialAccount[];
  categories: FinancialCategory[];
  transactions: FinancialTransaction[];
  payables: AccountPayable[];
  receivables: AccountReceivable[];
  orders: Order[];
  quotes: Quote[];
  products: Product[];
  inventory: InventoryItem[];
  lossRecords: FinancialLossRecord[];
  ownerDraws: OwnerDraw[];
  settings: SystemSettings;
  financialSettings: FinancialSettings;
  todayIso?: string;
}): FinancialOverviewSummary {
  const todayIso = params.todayIso || getTodayLocalIso();
  const dre = computeManagerialDre({
    orders: params.orders,
    receivables: params.receivables,
    transactions: params.transactions,
    categories: params.categories,
    products: params.products,
    inventory: params.inventory,
    lossRecords: params.lossRecords,
    ownerDraws: params.ownerDraws,
    quotes: params.quotes,
    financialSettings: params.financialSettings,
    startDate: params.period.startDate,
    endDate: params.period.endDate,
  });

  const prevDre = computeManagerialDre({
    orders: params.orders,
    receivables: params.receivables,
    transactions: params.transactions,
    categories: params.categories,
    products: params.products,
    inventory: params.inventory,
    lossRecords: params.lossRecords,
    ownerDraws: params.ownerDraws,
    quotes: params.quotes,
    financialSettings: params.financialSettings,
    startDate: params.period.prevStartDate,
    endDate: params.period.prevEndDate,
  });

  const sumReceived = (s: string, e: string) =>
    roundCurrency(
      params.transactions
        .filter((t) => isRealMonetaryFlow(t) && t.type === 'income' && isDateInRange(t.date, s, e))
        .reduce((acc, t) => acc + Math.max(0, safeNumber(t.value, 0)), 0)
    );

  const curReceived = sumReceived(params.period.startDate, params.period.endDate);
  const prevReceived = sumReceived(params.period.prevStartDate, params.period.prevEndDate);

  const curTotalExp = roundCurrency(dre.operatingExpenses + dre.proLaboreAndCharges + dre.financialAndTaxes);
  const prevTotalExp = roundCurrency(prevDre.operatingExpenses + prevDre.proLaboreAndCharges + prevDre.financialAndTaxes);

  const wallet = computeWalletSummary({
    accounts: params.accounts,
    transactions: params.transactions,
    payables: params.payables,
    receivables: params.receivables,
    financialSettings: params.financialSettings,
    ownerDraws: params.ownerDraws,
    todayIso,
  });

  const profitability = computePricingProfitability({
    products: params.products,
    orders: params.orders,
    inventory: params.inventory,
    lossRecords: params.lossRecords,
    settings: params.settings,
    dre,
    startDate: params.period.startDate,
    endDate: params.period.endDate,
  });

  const proLabore = computeProLaboreAnalysis({
    draws: params.ownerDraws,
    financialSettings: params.financialSettings,
    walletSummary: wallet,
    payables: params.payables,
    month: params.period.startDate.slice(0, 7),
    todayIso,
  });

  // 6-month evolution chart
  const [y, m] = todayIso.split('-').map(Number);
  const monthlyEvolution: FinancialOverviewSummary['monthlyEvolution'] = [];
  let runningCash = roundCurrency(
    params.accounts
      .filter((a) => !a.isDeleted && a.isActive !== false)
      .reduce((s, a) => s + safeNumber(a.initialBalance, 0), 0)
  );
  const sixStartShift = shiftMonth(y, m, -5);
  const sixStart = monthRange(sixStartShift.year, sixStartShift.month).start;
  params.transactions.forEach((t) => {
    if (!isRealMonetaryFlow(t)) return;
    const d = toDateIsoPrefix(t.date);
    if (!d || d >= sixStart) return;
    const v = Math.max(0, safeNumber(t.value, 0));
    runningCash = roundCurrency(runningCash + (t.type === 'income' ? v : -v));
  });

  for (let delta = -5; delta <= 0; delta++) {
    const sh = shiftMonth(y, m, delta);
    const rng = monthRange(sh.year, sh.month);
    const dt = parseLocalDate(`${sh.year}-${pad2(sh.month)}-15`);
    const label = dt ? dt.toLocaleDateString('pt-BR', { month: 'short' }) : `${sh.year}-${pad2(sh.month)}`;
    let receitas = 0;
    let despesas = 0;
    params.transactions.forEach((t) => {
      if (!isRealMonetaryFlow(t)) return;
      if (!isDateInRange(t.date, rng.start, rng.end)) return;
      const v = Math.max(0, safeNumber(t.value, 0));
      if (t.type === 'income') receitas = roundCurrency(receitas + v);
      else despesas = roundCurrency(despesas + v);
    });
    runningCash = roundCurrency(runningCash + receitas - despesas);
    monthlyEvolution.push({
      month: `${sh.year}-${pad2(sh.month)}`,
      label,
      receitas,
      despesas,
      lucro: roundCurrency(receitas - despesas),
      caixa: runningCash,
    });
  }

  return {
    period: params.period,
    grossBilling: makeDelta(dre.grossBilling, prevDre.grossBilling),
    netRevenue: makeDelta(dre.netRevenue, prevDre.netRevenue),
    totalReceived: makeDelta(curReceived, prevReceived),
    totalExpenses: makeDelta(curTotalExp, prevTotalExp),
    productionCosts: makeDelta(dre.directCosts, prevDre.directCosts),
    grossProfit: makeDelta(dre.grossProfit, prevDre.grossProfit),
    operatingProfit: makeDelta(dre.operatingResult, prevDre.operatingResult),
    estimatedNetResult: makeDelta(dre.netResult, prevDre.netResult),
    availableCash: wallet.availableBalance,
    committedCash: wallet.committedBalance,
    accountsReceivable: wallet.openReceivablesTotal,
    accountsPayable: wallet.openPayablesTotal,
    wallet,
    dre,
    prevDre,
    profitability,
    proLabore,
    monthlyEvolution,
  };
}

// ============================================================================
// FINANCIAL INTELLIGENCE ALERTS & RECOMMENDATIONS (Section 5 — Read-only!)
// ============================================================================

export interface FinancialInsightAlert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  recommendation: string;
  targetTab: string;
  metricValue?: string;
}

export function evaluateFinancialAlerts(params: {
  overview: FinancialOverviewSummary;
  payables: AccountPayable[];
  receivables: AccountReceivable[];
  transactions: FinancialTransaction[];
  categories: FinancialCategory[];
  financialSettings: FinancialSettings;
  cashFlowMonthly: CashFlowBucket[];
  todayIso?: string;
}): FinancialInsightAlert[] {
  const todayIso = params.todayIso || getTodayLocalIso();
  const { overview, payables, receivables, transactions, categories, financialSettings, cashFlowMonthly } = params;
  const alerts: FinancialInsightAlert[] = [];
  const warningDays = Math.max(1, financialSettings.dueSoonWarningDays || 5);
  const dueSoonLimit = addDaysLocal(todayIso, warningDays);

  // 1. Contas vencidas
  const overduePayables = payables.filter(
    (p) => !p.isDeleted && p.status !== 'paid' && p.status !== 'cancelled' && isDateOverdue(p.dueDate, todayIso)
  );
  if (overduePayables.length > 0) {
    const total = roundCurrency(
      overduePayables.reduce((s, p) => s + Math.max(0, safeNumber(p.amount, 0) - safeNumber(p.paidAmount, 0)), 0)
    );
    alerts.push({
      id: 'fin_overdue_payables',
      severity: 'critical',
      title: `${overduePayables.length} conta(s) a pagar vencida(s)`,
      description: `Há R$ ${total.toFixed(2)} em compromissos em atraso com fornecedores ou estrutura.`,
      recommendation: 'Priorize a negociação ou liquidação desses títulos para evitar juros e bloqueio de insumos.',
      targetTab: 'payables',
      metricValue: `R$ ${total.toFixed(2)}`,
    });
  }

  // 2. Contas próximas do vencimento
  const dueSoonPayables = payables.filter((p) => {
    if (p.isDeleted || p.status === 'paid' || p.status === 'cancelled') return false;
    const due = toDateIsoPrefix(p.dueDate);
    return Boolean(due) && !isDateOverdue(due, todayIso) && due <= dueSoonLimit;
  });
  if (dueSoonPayables.length > 0) {
    const total = roundCurrency(
      dueSoonPayables.reduce((s, p) => s + Math.max(0, safeNumber(p.amount, 0) - safeNumber(p.paidAmount, 0)), 0)
    );
    alerts.push({
      id: 'fin_due_soon_payables',
      severity: 'warning',
      title: `${dueSoonPayables.length} conta(s) próxima(s) do vencimento`,
      description: `R$ ${total.toFixed(2)} vencem nos próximos ${warningDays} dias.`,
      recommendation: 'Confirme se o saldo disponível em caixa cobre esses compromissos antes da data de vencimento.',
      targetTab: 'payables',
      metricValue: `R$ ${total.toFixed(2)}`,
    });
  }

  // 3. Clientes com pagamentos pendentes / inadimplência
  const overdueRecs = receivables.filter(
    (r) => !r.isDeleted && r.status !== 'received' && r.status !== 'cancelled' && isDateOverdue(r.dueDate, todayIso)
  );
  if (overdueRecs.length > 0) {
    const total = roundCurrency(
      overdueRecs.reduce((s, r) => s + Math.max(0, safeNumber(r.amount, 0) - safeNumber(r.receivedAmount, 0)), 0)
    );
    alerts.push({
      id: 'fin_overdue_receivables',
      severity: 'warning',
      title: `${overdueRecs.length} recebimento(s) em atraso`,
      description: `Total pendente vencido de R$ ${total.toFixed(2)} em clientes.`,
      recommendation: 'Envie lembrete amigável ou link PIX para recuperar a liquidez prevista.',
      targetTab: 'receivables',
      metricValue: `R$ ${total.toFixed(2)}`,
    });
  }

  // 4. Produtos com margem reduzida
  if (overview.profitability.belowMinMarginProducts.length > 0) {
    const list = overview.profitability.belowMinMarginProducts;
    alerts.push({
      id: 'fin_low_margin_products',
      severity: 'warning',
      title: `${list.length} produto(s) abaixo da margem mínima`,
      description: `Exemplos: ${list.slice(0, 3).map((p) => p.name).join(', ')}.`,
      recommendation: 'Revise a ficha técnica e os preços praticados no módulo de Precificação (nenhum preço é alterado automaticamente).',
      targetTab: 'profitability',
      metricValue: `${list.length} itens`,
    });
  }

  // 5. Despesas acima da média (vs período anterior)
  if (overview.totalExpenses.prevValue > 0 && overview.totalExpenses.deltaPercent !== null && overview.totalExpenses.deltaPercent > 15) {
    alerts.push({
      id: 'fin_expenses_above_avg',
      severity: 'warning',
      title: `Despesas ${overview.totalExpenses.deltaPercent.toFixed(1)}% acima do período anterior`,
      description: `Passaram de R$ ${overview.totalExpenses.prevValue.toFixed(2)} para R$ ${overview.totalExpenses.value.toFixed(2)}.`,
      recommendation: 'Expanda as linhas operacionais na DRE Gerencial para identificar quais categorias cresceram.',
      targetTab: 'dre',
      metricValue: `+${overview.totalExpenses.deltaPercent.toFixed(1)}%`,
    });
  }

  // 6. Aumento de custos indiretos
  const sumIndirect = (s: string, e: string) =>
    transactions
      .filter((t) => isRealMonetaryFlow(t) && t.type === 'expense' && isDateInRange(t.date, s, e) && classifyTransaction(t, categories).group === 'indirect_cost')
      .reduce((acc, t) => acc + safeNumber(t.value, 0), 0);
  const curInd = sumIndirect(overview.period.startDate, overview.period.endDate);
  const prevInd = sumIndirect(overview.period.prevStartDate, overview.period.prevEndDate);
  if (prevInd > 0 && curInd > prevInd * 1.15) {
    const pct = roundCurrency(safeDiv(curInd - prevInd, prevInd) * 100);
    alerts.push({
      id: 'fin_indirect_increase',
      severity: 'info',
      title: `Custos indiretos subiram ${pct.toFixed(1)}%`,
      description: `De R$ ${prevInd.toFixed(2)} para R$ ${curInd.toFixed(2)} no período.`,
      recommendation: 'Avalie energia, manutenção e assinaturas para revisar os custos fixos de estrutura.',
      targetTab: 'costs',
      metricValue: `+${pct.toFixed(1)}%`,
    });
  }

  // 7. Perdas excessivas
  const maxWaste = safeNumber(financialSettings.maxWastePercent, 5);
  if (overview.profitability.totalLossCost > 0 && overview.profitability.wastePercentOfDirectCost > maxWaste) {
    alerts.push({
      id: 'fin_excessive_losses',
      severity: 'critical',
      title: `Perdas e desperdício em ${overview.profitability.wastePercentOfDirectCost.toFixed(1)}%`,
      description: `R$ ${overview.profitability.totalLossCost.toFixed(2)} perdidos no período (limite configurado: ${maxWaste}%).`,
      recommendation: 'Investigue causas de desperdício de insumos e retrabalho no Chão de Fábrica.',
      targetTab: 'costs',
      metricValue: `R$ ${overview.profitability.totalLossCost.toFixed(2)}`,
    });
  }

  // 8. Saldo de caixa insuficiente / projeção negativa
  const negativeBucket = cashFlowMonthly.find((b) => b.isNegativeProjected);
  if (overview.availableCash < 0 || negativeBucket) {
    alerts.push({
      id: 'fin_insufficient_cash',
      severity: 'critical',
      title: overview.availableCash < 0 ? 'Saldo de caixa negativo' : 'Projeção de caixa insuficiente',
      description:
        overview.availableCash < 0
          ? `Caixa registrado atual em R$ ${overview.availableCash.toFixed(2)}.`
          : `O fluxo projetado fica negativo em ${negativeBucket?.label} (R$ ${negativeBucket?.closingProjected.toFixed(2)}).`,
      recommendation: 'Antecipe recebimentos pendentes, renegocie vencimentos ou segure retiradas não essenciais.',
      targetTab: 'cashflow',
      metricValue: overview.availableCash < 0 ? `R$ ${overview.availableCash.toFixed(2)}` : `R$ ${negativeBucket?.closingProjected.toFixed(2)}`,
    });
  }

  // 9. Comprometimento excessivo do faturamento
  const maxCommit = safeNumber(financialSettings.maxCommitmentPercent, 70);
  if (overview.netRevenue.value > 0) {
    const commitPct = roundCurrency(safeDiv(overview.committedCash, overview.netRevenue.value) * 100);
    if (commitPct > maxCommit) {
      alerts.push({
        id: 'fin_high_commitment',
        severity: 'warning',
        title: `Comprometimento de ${commitPct.toFixed(1)}% da receita líquida`,
        description: `R$ ${overview.committedCash.toFixed(2)} comprometidos frente a R$ ${overview.netRevenue.value.toFixed(2)} de receita líquida.`,
        recommendation: 'Evite assumir novas despesas fixas recorrentes até reduzir o comprometimento.',
        targetTab: 'wallet',
        metricValue: `${commitPct.toFixed(1)}%`,
      });
    }
  }

  // 10. Pró-labore incompatível com disponibilidade
  if (overview.proLabore.plannedAmount > 0 && !overview.proLabore.isProLaboreSafe) {
    alerts.push({
      id: 'fin_prolabore_unsafe',
      severity: 'warning',
      title: 'Pró-labore pendente acima do teto seguro',
      description: `Pró-labore pendente: R$ ${overview.proLabore.pendingProLabore.toFixed(2)} | Teto seguro atual: R$ ${overview.proLabore.maxSafeWithdrawal.toFixed(2)}.`,
      recommendation: 'Ajuste a data ou fracione a retirada para preservar compromissos dos próximos 30 dias e capital de giro.',
      targetTab: 'prolabore',
      metricValue: `Teto R$ ${overview.proLabore.maxSafeWithdrawal.toFixed(2)}`,
    });
  }

  const order: Record<FinancialInsightAlert['severity'], number> = { critical: 3, warning: 2, info: 1 };
  return alerts.sort((a, b) => order[b.severity] - order[a.severity]);
}

// ============================================================================
// UTILITY FORMATTER
// ============================================================================

export function formatBRL(value: number): string {
  const num = safeNumber(value, 0);
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatPct(value: number): string {
  return `${roundCurrency(safeNumber(value, 0)).toFixed(1).replace('.', ',')}%`;
}
