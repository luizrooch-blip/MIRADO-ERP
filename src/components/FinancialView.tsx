'use client';

import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Wallet,
  ShoppingBag,
  Layers,
  Percent,
  UserCheck,
  ArrowDownRight,
  ArrowUpRight,
  TrendingUp,
  FileSpreadsheet,
  QrCode,
} from 'lucide-react';
import { useDb } from '../context/DbContext';
import { PageHeader, Badge } from './ui';
import { OverviewTab } from './financial/OverviewTab';
import { WalletTab } from './financial/WalletTab';
import { SalesBillingTab } from './financial/SalesBillingTab';
import { CostsLossesTab } from './financial/CostsLossesTab';
import { ProfitabilityTab } from './financial/ProfitabilityTab';
import { ProLaboreTab } from './financial/ProLaboreTab';
import { PayablesTab } from './financial/PayablesTab';
import { ReceivablesTab } from './financial/ReceivablesTab';
import { CashFlowTab } from './financial/CashFlowTab';
import { DreTab } from './financial/DreTab';
import { GatewayTab } from './financial/GatewayTab';
import {
  computeCashFlowSeries,
  computeFinancialOverview,
  computeOrderSalesAnalytics,
  evaluateFinancialAlerts,
  isRealMonetaryFlow,
  resolvePeriodRange,
  type FinancialPeriodPreset,
} from '../utils/controllership';
import { formatDateBR, getTodayLocalIso } from '../utils/date';
import {
  createEditorialPdfDoc,
  resolvePdfBranding,
  loadLogoWithDimensions,
  drawEditorialHeader,
  drawEditorialTable,
  drawFinancialSummaryBox,
  finalizeEditorialPdf,
  formatCurrencyBR,
} from '../utils/pdf';
import { toast } from './Toast';

export type FinancialActiveTab =
  | 'overview'
  | 'wallet'
  | 'sales'
  | 'costs'
  | 'profitability'
  | 'prolabore'
  | 'payables'
  | 'receivables'
  | 'cashflow'
  | 'dre'
  | 'gateway';

export interface FinancialViewProps {
  initialFilter?: {
    tab?: FinancialActiveTab | 'dashboard';
    type?: 'all' | 'income' | 'expense';
    search?: string;
  };
  onNavigate?: (view: string, params?: Record<string, any>) => void;
}

const NAV_ITEMS: Array<{ id: FinancialActiveTab; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Visão Geral', icon: <LayoutDashboard size={14} /> },
  { id: 'wallet', label: 'Carteira & Caixa', icon: <Wallet size={14} /> },
  { id: 'sales', label: 'Faturamento', icon: <ShoppingBag size={14} /> },
  { id: 'costs', label: 'Custos & Perdas', icon: <Layers size={14} /> },
  { id: 'profitability', label: 'Margens', icon: <Percent size={14} /> },
  { id: 'prolabore', label: 'Pró-labore', icon: <UserCheck size={14} /> },
  { id: 'payables', label: 'A Pagar', icon: <ArrowDownRight size={14} /> },
  { id: 'receivables', label: 'A Receber', icon: <ArrowUpRight size={14} /> },
  { id: 'cashflow', label: 'Fluxo de Caixa', icon: <TrendingUp size={14} /> },
  { id: 'dre', label: 'DRE Gerencial', icon: <FileSpreadsheet size={14} /> },
  { id: 'gateway', label: 'PIX & Gateway', icon: <QrCode size={14} /> },
];

export const FinancialView: React.FC<FinancialViewProps> = ({ initialFilter, onNavigate }) => {
  const {
    transactions,
    payables,
    receivables,
    orders,
    quotes,
    products,
    inventory,
    settings,
    financialAccounts,
    financialCategories,
    ownerDraws,
    financialLosses,
    financialSettings,
  } = useDb();

  const mapInitialTab = (t?: FinancialActiveTab | 'dashboard'): FinancialActiveTab => {
    if (!t || t === 'dashboard') return 'overview';
    return t;
  };

  const [activeTab, setActiveTab] = useState<FinancialActiveTab>(() => mapInitialTab(initialFilter?.tab));
  const [periodPreset, setPeriodPreset] = useState<FinancialPeriodPreset>('current_month');
  const [customStart, setCustomStart] = useState(() => {
    const today = getTodayLocalIso();
    return `${today.slice(0, 7)}-01`;
  });
  const [customEnd, setCustomEnd] = useState(() => getTodayLocalIso());

  const period = useMemo(
    () => resolvePeriodRange(periodPreset, customStart, customEnd),
    [periodPreset, customStart, customEnd]
  );

  const overview = useMemo(
    () =>
      computeFinancialOverview({
        period,
        accounts: financialAccounts,
        categories: financialCategories,
        transactions,
        payables,
        receivables,
        orders,
        quotes,
        products,
        inventory,
        lossRecords: financialLosses,
        ownerDraws,
        settings,
        financialSettings,
      }),
    [
      period,
      financialAccounts,
      financialCategories,
      transactions,
      payables,
      receivables,
      orders,
      quotes,
      products,
      inventory,
      financialLosses,
      ownerDraws,
      settings,
      financialSettings,
    ]
  );

  const salesAnalytics = useMemo(
    () =>
      computeOrderSalesAnalytics({
        orders,
        receivables,
        products,
        quotes,
        startDate: period.startDate,
        endDate: period.endDate,
      }),
    [orders, receivables, products, quotes, period.startDate, period.endDate]
  );

  const cashFlowMonthly = useMemo(
    () =>
      computeCashFlowSeries({
        granularity: 'monthly',
        accounts: financialAccounts,
        transactions,
        payables,
        receivables,
      }),
    [financialAccounts, transactions, payables, receivables]
  );

  const alerts = useMemo(
    () =>
      evaluateFinancialAlerts({
        overview,
        payables,
        receivables,
        transactions,
        categories: financialCategories,
        financialSettings,
        cashFlowMonthly,
      }),
    [overview, payables, receivables, transactions, financialCategories, financialSettings, cashFlowMonthly]
  );

  const handleExportWalletPdf = async () => {
    toast.info('Gerando Relatório', 'Exportando extrato financeiro em PDF...');
    try {
      const branding = resolvePdfBranding(settings);
      const logoAsset = await loadLogoWithDimensions(branding.logoUrl);
      const doc = await createEditorialPdfDoc();
      const todayStr = getTodayLocalIso();
      const code = `FIN-${todayStr.replace(/-/g, '')}`;
      const realTx = transactions.filter(isRealMonetaryFlow);
      const totalInc = realTx.filter((t) => t.type === 'income').reduce((s, t) => s + (Number(t.value) || 0), 0);
      const totalExp = realTx.filter((t) => t.type === 'expense').reduce((s, t) => s + (Number(t.value) || 0), 0);

      const meta = {
        documentTypeLabel: 'Extrato Financeiro',
        documentCode: code,
        issueDate: formatDateBR(todayStr),
        secondaryDateLabel: 'Registros',
        secondaryDateValue: `${realTx.length} lançamentos`,
        statusLabel: overview.availableCash >= 0 ? 'Saldo Positivo' : 'Saldo Negativo',
        statusTone: (overview.availableCash >= 0 ? 'accent' : 'danger') as 'accent' | 'danger',
        subtitle: 'Carteira Empresarial & Controladoria MIRADA ERP',
      };
      const onNewPage = () => drawEditorialHeader(doc, branding, meta, logoAsset, true);
      let y = drawEditorialHeader(doc, branding, meta, logoAsset, false);

      const cols = [
        { header: 'Data', width: 24, align: 'left' as const },
        { header: 'Categoria / Histórico', width: 68, align: 'left' as const, bold: true },
        { header: 'Contato', width: 40, align: 'left' as const },
        { header: 'Meio', width: 20, align: 'center' as const },
        { header: 'Valor (R$)', width: 28, align: 'right' as const, bold: true },
      ];
      const rows = realTx.slice(0, 200).map((t) => [
        formatDateBR(t.date),
        t.notes ? `${t.category} — ${t.notes}` : t.category,
        t.contactName || '-',
        t.paymentMethod || '-',
        `${t.type === 'income' ? '+' : '-'} ${formatCurrencyBR(t.value)}`,
      ]);
      if (rows.length > 0) y = drawEditorialTable(doc, branding, cols, rows, y, onNewPage);
      drawFinancialSummaryBox(
        doc,
        branding,
        [
          { label: 'Entradas Efetivas', value: `+ ${formatCurrencyBR(totalInc)}`, tone: 'addition' },
          { label: 'Saídas Efetivas', value: `- ${formatCurrencyBR(totalExp)}`, tone: 'discount' },
        ],
        'Saldo Disponível',
        formatCurrencyBR(overview.availableCash),
        y,
        onNewPage
      );
      finalizeEditorialPdf(doc, branding, code);
      doc.save(`Extrato_Financeiro_${todayStr}.pdf`);
      toast.success('PDF Baixado!', `Arquivo Extrato_Financeiro_${todayStr}.pdf salvo.`);
    } catch (e) {
      console.error('Export PDF error', e);
      toast.error('Erro', 'Não foi possível gerar o PDF financeiro.');
    }
  };

  const criticalAlertCount = alerts.filter((a) => a.severity === 'critical').length;

  return (
    <div className="space-y-5 sm:space-y-6 select-none font-sans">
      <PageHeader
        title="Financeiro & Controladoria"
        description="Visão integrada de caixa, carteira, faturamento, custos, margens, pró-labore, projeções e resultado gerencial."
        actions={
          criticalAlertCount > 0 ? (
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="cursor-pointer"
            >
              <Badge variant="danger" size="sm">
                {criticalAlertCount} alerta(s) crítico(s)
              </Badge>
            </button>
          ) : undefined
        }
      />

      {/* Unified Internal Navigation Bar */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-1.5 shadow-[var(--shadow-card)] overflow-x-auto no-scrollbar">
        <nav aria-label="Seções do módulo Financeiro" className="flex items-center gap-1 min-w-max">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const showAlertDot = item.id === 'overview' && alerts.length > 0;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`relative shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {showAlertDot && !isActive && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 ml-0.5" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Section */}
      {activeTab === 'overview' && (
        <OverviewTab
          overview={overview}
          alerts={alerts}
          preset={periodPreset}
          customStart={customStart}
          customEnd={customEnd}
          onPresetChange={setPeriodPreset}
          onCustomRangeChange={(s, e) => {
            setCustomStart(s);
            setCustomEnd(e);
          }}
          onNavigateTab={(tab) => setActiveTab(tab as FinancialActiveTab)}
        />
      )}

      {activeTab === 'wallet' && (
        <WalletTab
          walletSummary={overview.wallet}
          onExportPdf={handleExportWalletPdf}
        />
      )}

      {activeTab === 'sales' && (
        <SalesBillingTab
          sales={salesAnalytics}
          periodLabel={period.label}
        />
      )}

      {activeTab === 'costs' && <CostsLossesTab period={period} />}

      {activeTab === 'profitability' && (
        <ProfitabilityTab
          profitability={overview.profitability}
          minMarginPercent={settings.minMarginPercent ?? 30}
          onOpenPricing={onNavigate ? () => onNavigate('pricing') : undefined}
        />
      )}

      {activeTab === 'prolabore' && <ProLaboreTab analysis={overview.proLabore} />}

      {activeTab === 'payables' && <PayablesTab />}

      {activeTab === 'receivables' && <ReceivablesTab />}

      {activeTab === 'cashflow' && <CashFlowTab />}

      {activeTab === 'dre' && <DreTab dre={overview.dre} periodLabel={period.label} />}

      {activeTab === 'gateway' && <GatewayTab />}
    </div>
  );
};
