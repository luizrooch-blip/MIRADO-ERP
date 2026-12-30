'use client';

import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  AlertCircle,
  Info,
  ShieldCheck,
  ChevronRight,
  BarChart3,
  PieChart,
  Layers,
  Lock,
  Calendar,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Card, Badge, Button, Modal, MotionReveal } from '../ui';
import {
  formatBRL,
  formatPct,
  type FinancialInsightAlert,
  type FinancialOverviewSummary,
  type FinancialPeriodPreset,
  type KpiDelta,
  type DreDetailItem,
} from '../../utils/controllership';
import { formatDateBR } from '../../utils/date';
import { getChartPalette } from '../../utils/theme';
import { useDb } from '../../context/DbContext';

interface OverviewTabProps {
  overview: FinancialOverviewSummary;
  alerts: FinancialInsightAlert[];
  preset: FinancialPeriodPreset;
  customStart: string;
  customEnd: string;
  onPresetChange: (p: FinancialPeriodPreset) => void;
  onCustomRangeChange: (start: string, end: string) => void;
  onNavigateTab: (tab: string) => void;
}

const PERIOD_OPTIONS: Array<{ id: FinancialPeriodPreset; label: string }> = [
  { id: 'current_month', label: 'Mês atual' },
  { id: 'previous_month', label: 'Mês anterior' },
  { id: 'quarter', label: 'Trimestre' },
  { id: 'semester', label: 'Semestre' },
  { id: 'year', label: 'Ano' },
  { id: 'custom', label: 'Personalizado' },
];

interface KpiCardSpec {
  id: string;
  title: string;
  value: number;
  subtitle: string;
  delta?: KpiDelta;
  invertDeltaTone?: boolean;
  tone?: 'default' | 'emerald' | 'rose' | 'amber' | 'sky' | 'lavender';
  icon: React.ReactNode;
  compositionTitle: string;
  compositionHint: string;
  compositionItems: DreDetailItem[];
  onQuickTab?: string;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  overview,
  alerts,
  preset,
  customStart,
  customEnd,
  onPresetChange,
  onCustomRangeChange,
  onNavigateTab,
}) => {
  const { settings } = useDb();
  const [selectedKpi, setSelectedKpi] = useState<KpiCardSpec | null>(null);
  const [showAllAlerts, setShowAllAlerts] = useState(false);

  const palette = useMemo(
    () =>
      getChartPalette({
        primaryColor: settings?.primaryColor,
        secondaryColor: settings?.secondaryColor,
        accentColor: settings?.accentColor,
      }),
    [settings?.primaryColor, settings?.secondaryColor, settings?.accentColor]
  );

  const { dre, wallet } = overview;

  const findLineItems = (key: string) => dre.lines.find((l) => l.key === key)?.items || [];

  const row1Kpis: KpiCardSpec[] = [
    {
      id: 'gross_billing',
      title: 'Faturamento Bruto',
      value: overview.grossBilling.value,
      subtitle: 'Pedidos confirmados + avulsos',
      delta: overview.grossBilling,
      tone: 'sky',
      icon: <BarChart3 size={17} />,
      compositionTitle: 'Composição do Faturamento Bruto',
      compositionHint: 'Pedidos confirmados no período (competência) somados às receitas avulsas sem vínculo com pedido. Diferente de valor já recebido.',
      compositionItems: findLineItems('gross_billing'),
      onQuickTab: 'sales',
    },
    {
      id: 'net_revenue',
      title: 'Receita Líquida',
      value: overview.netRevenue.value,
      subtitle: 'Após descontos e cancelamentos',
      delta: overview.netRevenue,
      tone: 'lavender',
      icon: <TrendingUp size={17} />,
      compositionTitle: 'Composição da Receita Líquida',
      compositionHint: 'Faturamento bruto menos descontos concedidos e cancelamentos registrados no período.',
      compositionItems: [
        ...findLineItems('gross_billing'),
        ...findLineItems('discounts_cancels').map((i) => ({ ...i, amount: -Math.abs(i.amount) })),
      ],
      onQuickTab: 'dre',
    },
    {
      id: 'total_received',
      title: 'Total Recebido',
      value: overview.totalReceived.value,
      subtitle: 'Entradas efetivas em caixa',
      delta: overview.totalReceived,
      tone: 'emerald',
      icon: <ArrowUpRight size={17} />,
      compositionTitle: 'Sobre o Total Recebido',
      compositionHint: 'Representa apenas dinheiro efetivamente entrado nas carteiras no período (transferências internas e estornos são excluídos).',
      compositionItems: findLineItems('gross_billing').filter((i) => i.source === 'Caixa avulso'),
      onQuickTab: 'wallet',
    },
    {
      id: 'total_expenses',
      title: 'Total de Despesas',
      value: overview.totalExpenses.value,
      subtitle: 'Operacionais, pró-labore, fin. e trib.',
      delta: overview.totalExpenses,
      invertDeltaTone: true,
      tone: 'rose',
      icon: <TrendingDown size={17} />,
      compositionTitle: 'Composição de Despesas',
      compositionHint: 'Custos indiretos, administrativas, comerciais, perdas, pró-labore, despesas financeiras e tributos. Não duplica compras já absorvidas via BOM.',
      compositionItems: [
        ...findLineItems('operating_expenses'),
        ...findLineItems('pro_labore'),
        ...findLineItems('financial_and_taxes'),
      ],
      onQuickTab: 'costs',
    },
  ];

  const row2Kpis: KpiCardSpec[] = [
    {
      id: 'production_costs',
      title: 'Custos de Produção',
      value: overview.productionCosts.value,
      subtitle: 'Materiais, insumos e embalagens',
      delta: overview.productionCosts,
      invertDeltaTone: true,
      tone: 'amber',
      icon: <Layers size={17} />,
      compositionTitle: 'Composição dos Custos de Produção',
      compositionHint: 'Custos diretos da ficha técnica (BOM) dos pedidos do período ou lançamentos diretos sem duplicidade.',
      compositionItems: findLineItems('direct_costs'),
      onQuickTab: 'costs',
    },
    {
      id: 'gross_profit',
      title: 'Lucro Bruto',
      value: overview.grossProfit.value,
      subtitle: `Margem bruta: ${formatPct(overview.profitability.avgGrossMarginPercent)}`,
      delta: overview.grossProfit,
      tone: overview.grossProfit.value >= 0 ? 'emerald' : 'rose',
      icon: <PieChart size={17} />,
      compositionTitle: 'Composição do Lucro Bruto',
      compositionHint: 'Receita líquida menos custos diretos de produção.',
      compositionItems: findLineItems('direct_costs').map((i) => ({ ...i, amount: -Math.abs(i.amount) })),
      onQuickTab: 'profitability',
    },
    {
      id: 'operating_profit',
      title: 'Lucro Operacional',
      value: overview.operatingProfit.value,
      subtitle: `Margem oper.: ${formatPct(overview.profitability.avgOperatingMarginPercent)}`,
      delta: overview.operatingProfit,
      tone: overview.operatingProfit.value >= 0 ? 'emerald' : 'rose',
      icon: <DollarSign size={17} />,
      compositionTitle: 'Composição do Lucro Operacional',
      compositionHint: 'Lucro bruto menos custos indiretos, administrativas, comerciais, perdas e pró-labore.',
      compositionItems: [...findLineItems('operating_expenses'), ...findLineItems('pro_labore')],
      onQuickTab: 'dre',
    },
    {
      id: 'net_result',
      title: 'Resultado Líquido Estimado',
      value: overview.estimatedNetResult.value,
      subtitle: `Margem líq.: ${formatPct(overview.profitability.avgNetMarginPercent)}`,
      delta: overview.estimatedNetResult,
      tone: overview.estimatedNetResult.value >= 0 ? 'emerald' : 'rose',
      icon: <DollarSign size={17} />,
      compositionTitle: 'Composição do Resultado Líquido',
      compositionHint: 'Lucro gerencial estimado após despesas financeiras e tributos. Não confundir com saldo bancário.',
      compositionItems: findLineItems('financial_and_taxes'),
      onQuickTab: 'dre',
    },
  ];

  const row3Kpis: KpiCardSpec[] = [
    {
      id: 'available_cash',
      title: 'Saldo Disponível em Caixa',
      value: overview.availableCash,
      subtitle: 'Dinheiro efetivamente registrado',
      tone: overview.availableCash >= 0 ? 'emerald' : 'rose',
      icon: <Wallet size={17} />,
      compositionTitle: 'Saldo Disponível por Carteira',
      compositionHint: 'Soma dos saldos iniciais e movimentações efetivadas. Não inclui vendas ainda não recebidas.',
      compositionItems: wallet.accounts.map((a) => ({
        id: a.accountId,
        date: '',
        label: a.name,
        source: a.institution || 'Carteira',
        amount: a.currentBalance,
      })),
      onQuickTab: 'wallet',
    },
    {
      id: 'committed_cash',
      title: 'Saldo Comprometido',
      value: overview.committedCash,
      subtitle: 'Vencidas + próximas + pró-labore',
      tone: 'amber',
      icon: <Lock size={17} />,
      compositionTitle: 'Detalhamento do Comprometimento',
      compositionHint: 'Valores já comprometidos com obrigações imediatas e pró-labore planejado ainda não retirado.',
      compositionItems: [
        { id: 'c_ov', date: '', label: 'Contas a pagar vencidas', source: 'Contas a Pagar', amount: wallet.overduePayablesTotal },
        { id: 'c_ds', date: '', label: 'Contas a vencer em breve', source: 'Contas a Pagar', amount: wallet.dueSoonPayablesTotal },
        { id: 'c_pl', date: '', label: 'Pró-labore pendente no mês', source: 'Pró-labore', amount: wallet.pendingProLaboreMonth },
      ].filter((x) => x.amount > 0),
      onQuickTab: 'payables',
    },
    {
      id: 'accounts_receivable',
      title: 'Contas a Receber',
      value: overview.accountsReceivable,
      subtitle: wallet.overdueReceivablesTotal > 0 ? `${formatBRL(wallet.overdueReceivablesTotal)} em atraso` : 'Em aberto de clientes',
      tone: 'sky',
      icon: <ArrowUpRight size={17} />,
      compositionTitle: 'Posição de Contas a Receber',
      compositionHint: 'Valores de vendas e cobranças ainda não recebidos. Só entram no caixa após baixa financeira.',
      compositionItems: [
        { id: 'ar_open', date: '', label: 'Total em aberto', source: 'Recebíveis', amount: wallet.openReceivablesTotal },
        { id: 'ar_ov', date: '', label: 'Parcelas em atraso', source: 'Inadimplência', amount: wallet.overdueReceivablesTotal },
      ].filter((x) => x.amount > 0),
      onQuickTab: 'receivables',
    },
    {
      id: 'accounts_payable',
      title: 'Contas a Pagar',
      value: overview.accountsPayable,
      subtitle: wallet.overduePayablesTotal > 0 ? `${formatBRL(wallet.overduePayablesTotal)} vencido` : 'Obrigações em aberto',
      tone: wallet.overduePayablesTotal > 0 ? 'rose' : 'default',
      icon: <ArrowDownRight size={17} />,
      compositionTitle: 'Posição de Contas a Pagar',
      compositionHint: 'Obrigações financeiras futuras ou vencidas ainda não pagas.',
      compositionItems: [
        { id: 'ap_open', date: '', label: 'Total em aberto', source: 'Obrigações', amount: wallet.openPayablesTotal },
        { id: 'ap_ov', date: '', label: 'Títulos vencidos', source: 'Atraso', amount: wallet.overduePayablesTotal },
      ].filter((x) => x.amount > 0),
      onQuickTab: 'payables',
    },
  ];

  const toneClass = (tone?: KpiCardSpec['tone']) => {
    switch (tone) {
      case 'emerald':
        return 'bento-lime';
      case 'rose':
        return 'bento-rose';
      case 'amber':
        return 'bento-amber';
      case 'sky':
        return 'bento-sky';
      case 'lavender':
        return 'bento-lavender';
      default:
        return 'bg-[var(--surface)] border-[var(--border)] text-[var(--fg)]';
    }
  };

  const renderDeltaBadge = (delta?: KpiDelta, invert?: boolean) => {
    if (!delta) return null;
    if (delta.deltaPercent === null) {
      return (
        <span className="text-[11px] opacity-65 font-medium">
          Sem base no período ant.
        </span>
      );
    }
    const isPositiveNum = delta.deltaPercent >= 0;
    const isGood = invert ? !isPositiveNum : isPositiveNum;
    return (
      <span
        className={`text-[11px] font-bold font-mono tabular-nums ${
          delta.deltaPercent === 0
            ? 'opacity-65'
            : isGood
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-rose-700 dark:text-rose-300'
        }`}
      >
        {isPositiveNum ? '+' : ''}
        {delta.deltaPercent.toFixed(1)}% vs {overview.period.prevLabel.toLowerCase()}
      </span>
    );
  };

  const renderKpiRow = (label: string, items: KpiCardSpec[]) => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--fg-subtle)]">{label}</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {items.map((kpi) => (
          <button
            key={kpi.id}
            type="button"
            onClick={() => setSelectedKpi(kpi)}
            className={`text-left rounded-[20px] border p-4 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-2.5 min-h-[118px] ${toneClass(
              kpi.tone
            )}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold opacity-80 truncate">{kpi.title}</span>
              <span className="w-8 h-8 rounded-xl bg-black/5 dark:bg-white/10 flex items-center justify-center shrink-0">
                {kpi.icon}
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight truncate">
                {formatBRL(kpi.value)}
              </div>
              <p className="text-[11px] opacity-75 truncate mt-0.5">{kpi.subtitle}</p>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
              <div className="truncate">{renderDeltaBadge(kpi.delta, kpi.invertDeltaTone)}</div>
              <span className="text-[10px] font-bold opacity-70 shrink-0 flex items-center gap-0.5">
                Detalhar <ChevronRight size={11} />
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  const visibleAlerts = showAllAlerts ? alerts : alerts.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Period Filter Bar */}
      <Card padding="sm" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <Calendar size={14} className="text-[var(--fg-muted)] shrink-0 ml-1 mr-1" />
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPresetChange(opt.id)}
              className={`shrink-0 whitespace-nowrap min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                preset === opt.id
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--fg-muted)]">
          {preset === 'custom' ? (
            <>
              <input
                type="date"
                value={customStart}
                onChange={(e) => onCustomRangeChange(e.target.value, customEnd)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] text-xs"
              />
              <span>até</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => onCustomRangeChange(customStart, e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] text-xs"
              />
            </>
          ) : (
            <span className="font-mono text-[11px] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-2.5 py-1 rounded-lg">
              {formatDateBR(overview.period.startDate)} — {formatDateBR(overview.period.endDate)}
            </span>
          )}
        </div>
      </Card>

      {/* Smart Financial Intelligence Alerts */}
      {alerts.length > 0 && (
        <MotionReveal delay={0.03}>
          <Card padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400" />
                <h3 className="text-sm font-bold text-[var(--fg)]">
                  Inteligência Financeira &amp; Alertas ({alerts.length})
                </h3>
              </div>
              {alerts.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllAlerts((v) => !v)}
                  className="text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
                >
                  {showAllAlerts ? 'Mostrar menos' : `Ver todos (${alerts.length})`}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {visibleAlerts.map((alert) => {
                const isCrit = alert.severity === 'critical';
                const isWarn = alert.severity === 'warning';
                return (
                  <div
                    key={alert.id}
                    className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
                      isCrit
                        ? 'bg-rose-500/8 border-rose-500/25'
                        : isWarn
                          ? 'bg-amber-500/8 border-amber-500/25'
                          : 'bg-sky-500/8 border-sky-500/25'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--fg)]">
                          {isCrit ? (
                            <AlertCircle size={13} className="text-rose-600 dark:text-rose-400 shrink-0" />
                          ) : isWarn ? (
                            <AlertTriangle size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
                          ) : (
                            <Info size={13} className="text-sky-600 dark:text-sky-400 shrink-0" />
                          )}
                          {alert.title}
                        </span>
                        {alert.metricValue && (
                          <Badge variant={isCrit ? 'danger' : isWarn ? 'warning' : 'info'} size="xs" className="shrink-0 font-mono">
                            {alert.metricValue}
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--fg-secondary)] leading-relaxed">{alert.description}</p>
                      <p className="text-[11px] text-[var(--fg-muted)] italic">{alert.recommendation}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab(alert.targetTab)}
                      className="text-[11px] font-bold text-[var(--primary)] hover:underline flex items-center gap-1 w-fit cursor-pointer"
                    >
                      Analisar <ChevronRight size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          </Card>
        </MotionReveal>
      )}

      {alerts.length === 0 && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/8 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
          <ShieldCheck size={15} className="shrink-0" />
          <span>Nenhum alerta financeiro crítico detectado com os dados atuais.</span>
        </div>
      )}

      {/* 12 KPIs arranged cleanly in 3 logical groups */}
      <MotionReveal delay={0.05} className="space-y-5">
        {renderKpiRow('Vendas, Receitas & Despesas', row1Kpis)}
        {renderKpiRow('Custos, Margens & Resultado Gerencial', row2Kpis)}
        {renderKpiRow('Caixa & Compromissos Financeiros', row3Kpis)}
      </MotionReveal>

      {/* Evolution Charts */}
      <MotionReveal delay={0.08} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card padding="md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--border-subtle)]">
            <div>
              <h3 className="text-sm font-bold text-[var(--fg)]">Evolução: Receitas, Despesas &amp; Lucro</h3>
              <p className="text-[11px] text-[var(--fg-muted)]">Movimentação real efetivada nos últimos 6 meses</p>
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={overview.monthlyEvolution} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--fg-subtle)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--fg-subtle)' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                <Tooltip
                  formatter={(v: unknown) => [formatBRL(Number(v)), '']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--popover)',
                    color: 'var(--popover-fg)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="receitas" name="Entradas" fill={palette.primary} radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Bar dataKey="despesas" name="Saídas" fill="#e11d48" radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Line type="monotone" dataKey="lucro" name="Resultado" stroke="#10b981" strokeWidth={2.2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--border-subtle)]">
            <div>
              <h3 className="text-sm font-bold text-[var(--fg)]">Evolução do Saldo em Caixa</h3>
              <p className="text-[11px] text-[var(--fg-muted)]">Saldo acumulado efetivado (sem vendas pendentes)</p>
            </div>
            <Button size="xs" variant="outline" onClick={() => onNavigateTab('cashflow')}>
              Ver Fluxo Completo
            </Button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview.monthlyEvolution} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="cashEvolGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--fg-subtle)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--fg-subtle)' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                <Tooltip
                  formatter={(v: unknown) => [formatBRL(Number(v)), 'Saldo em Caixa']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--popover)',
                    color: 'var(--popover-fg)',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="caixa" name="Caixa" stroke="#10b981" strokeWidth={2.4} fill="url(#cashEvolGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </MotionReveal>

      {/* Quick shortcut to DRE */}
      <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h4 className="text-sm font-bold text-[var(--fg)]">Demonstrativo Gerencial do Resultado (DRE)</h4>
          <p className="text-xs text-[var(--fg-muted)]">
            Consulte a hierarquia completa de 10 linhas, com expansão de cada lançamento e regras anti-duplicidade.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => onNavigateTab('dre')} icon={<ChevronRight size={14} />}>
          Abrir DRE Gerencial
        </Button>
      </Card>

      {/* KPI Composition Drilldown Modal */}
      <Modal
        isOpen={Boolean(selectedKpi)}
        onClose={() => setSelectedKpi(null)}
        title={selectedKpi?.compositionTitle || ''}
        size="md"
      >
        {selectedKpi && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--fg-subtle)]">
                {selectedKpi.title}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[var(--fg)] mt-1">
                {formatBRL(selectedKpi.value)}
              </div>
              {selectedKpi.delta && (
                <div className="mt-1.5 text-xs text-[var(--fg-muted)]">
                  Período anterior ({overview.period.prevLabel}):{' '}
                  <strong className="font-mono text-[var(--fg)]">{formatBRL(selectedKpi.delta.prevValue)}</strong>
                </div>
              )}
              <p className="text-xs text-[var(--fg-muted)] mt-2 leading-relaxed">{selectedKpi.compositionHint}</p>
            </div>

            {selectedKpi.compositionItems.length > 0 ? (
              <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-xl">
                {selectedKpi.compositionItems.map((it) => (
                  <div key={it.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--fg)] truncate">{it.label}</div>
                      <div className="text-[11px] text-[var(--fg-muted)]">
                        {it.source}
                        {it.date ? ` · ${formatDateBR(it.date)}` : ''}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        it.amount < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--fg)]'
                      }`}
                    >
                      {formatBRL(it.amount)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--fg-muted)] text-center py-4">
                Nenhum item detalhado registrado para este indicador no período selecionado.
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              {selectedKpi.onQuickTab && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    const tab = selectedKpi.onQuickTab!;
                    setSelectedKpi(null);
                    onNavigateTab(tab);
                  }}
                >
                  Ir para seção
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setSelectedKpi(null)}>
                Fechar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
