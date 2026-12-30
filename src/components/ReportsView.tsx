'use client';

import React, { useMemo, useState } from 'react';
import { useDb } from '../context/DbContext';
import {
  FileBarChart2,
  Package,
  ShoppingBag,
  Hammer,
  Users,
  DollarSign,
  TrendingUp,
  Download,
  Printer,
  ArrowUpRight,
  AlertTriangle,
  type LucideIcon,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { PageHeader, Card, StatCard, Button, Badge, EmptyState, AnimatedDownloadButton } from './ui';
import { MotionReveal } from './ui/MotionPrimitives';
import { getTodayLocalIso, toDateIsoPrefix, formatDateBR } from '../utils/date';
import { getChartPalette } from '../utils/theme';
import { toast } from './Toast';
import { InventoryIntelligencePanel } from './reports/InventoryIntelligencePanel';

type ReportTab =
  | 'overview'
  | 'intelligence'
  | 'inventory'
  | 'sales'
  | 'production'
  | 'pricing'
  | 'financial';

type PeriodFilter = '7d' | 'mes' | 'ano' | 'todos';

const formatBRL = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    Number.isFinite(value) ? value : 0
  );

function escapeCsv(val: unknown): string {
  const s = String(val ?? '');
  if (/[",;\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csv = [
    headers.map(escapeCsv).join(';'),
    ...rows.map((r) => r.map(escapeCsv).join(';')),
  ].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  toast.success('Exportado com sucesso', `Arquivo ${filename} gerado.`);
}

export const ReportsView: React.FC = () => {
  const {
    inventory,
    products,
    orders,
    clients,
    productionTasks,
    transactions,
    settings,
    currentTenant,
    currentAtelier,
  } = useDb();

  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [period, setPeriod] = useState<PeriodFilter>('mes');

  const palette = useMemo(
    () =>
      getChartPalette({
        primaryColor: settings?.primaryColor,
        secondaryColor: settings?.secondaryColor,
        accentColor: settings?.accentColor,
      }),
    [settings?.primaryColor, settings?.secondaryColor, settings?.accentColor]
  );

  const todayStr = getTodayLocalIso();
  const currentMonthStr = todayStr.substring(0, 7);
  const currentYearStr = todayStr.substring(0, 4);

  const inPeriod = (rawDate?: string) => {
    if (period === 'todos' || !rawDate) return true;
    const prefix = toDateIsoPrefix(rawDate);
    if (period === 'mes') return prefix.startsWith(currentMonthStr);
    if (period === 'ano') return prefix.startsWith(currentYearStr);
    if (period === '7d') {
      const target = new Date(`${prefix}T00:00:00`).getTime();
      const now = new Date(`${todayStr}T00:00:00`).getTime();
      const diffDays = (now - target) / (1000 * 60 * 60 * 24);
      return diffDays >= 0 && diffDays <= 7;
    }
    return true;
  };

  const activeInventory = useMemo(() => inventory.filter((i) => !i.isDeleted), [inventory]);
  const activeProducts = useMemo(() => products.filter((p) => !p.isDeleted), [products]);
  const activeClients = useMemo(() => clients.filter((c) => !c.isDeleted), [clients]);
  const activeOrders = useMemo(
    () => orders.filter((o) => !o.isDeleted && !o.isCancelled && o.status !== 'cancelled'),
    [orders]
  );
  const filteredOrders = useMemo(
    () => activeOrders.filter((o) => inPeriod(o.date)),
    [activeOrders, period, todayStr]
  );
  const filteredTransactions = useMemo(
    () => transactions.filter((t) => !t.isDeleted && inPeriod(t.date)),
    [transactions, period, todayStr]
  );

  const stockTotalValue = useMemo(
    () => activeInventory.reduce((acc, i) => acc + i.quantity * i.unitValue, 0),
    [activeInventory]
  );
  const lowStockItems = useMemo(
    () => activeInventory.filter((i) => i.quantity <= (i.minQuantity || 0)),
    [activeInventory]
  );

  const salesRevenue = useMemo(
    () => filteredOrders.reduce((acc, o) => acc + o.totalValue, 0),
    [filteredOrders]
  );
  const averageTicket = filteredOrders.length > 0 ? salesRevenue / filteredOrders.length : 0;

  const totalIncome = useMemo(
    () =>
      filteredTransactions
        .filter((t) => t.type === 'income')
        .reduce((acc, t) => acc + t.value, 0),
    [filteredTransactions]
  );
  const totalExpense = useMemo(
    () =>
      filteredTransactions
        .filter((t) => t.type === 'expense')
        .reduce((acc, t) => acc + t.value, 0),
    [filteredTransactions]
  );
  const netProfit = totalIncome - totalExpense;
  const profitMargin = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;

  const productionSummary = useMemo(() => {
    const done = productionTasks.filter((t) => t.status === 'done').length;
    const inProgress = productionTasks.filter((t) => t.status === 'producing').length;
    const waiting = productionTasks.filter((t) => t.status === 'todo').length;
    const finishing = productionTasks.filter((t) => t.status === 'finishing').length;
    return { total: productionTasks.length, done, inProgress, waiting, finishing };
  }, [productionTasks]);

  const productProfitability = useMemo(
    () =>
      activeProducts
        .map((p) => {
          const materials = (p.composition || []).reduce((acc, c) => acc + (c.cost || 0), 0);
          const loss = materials * ((p.lossPercent || 0) / 100);
          const labor = ((p.productionTimeMin || 0) / 60) * (p.laborHourlyRate ?? settings?.laborHourlyRate ?? 0);
          const extras =
            (p.costEmbalagem || 0) +
            (p.costEnergia || 0) +
            (p.costFerramentas || 0) +
            (p.costOperacional || 0);
          const cost = materials + loss + labor + extras;
          const profit = p.sellingPrice - cost;
          const margin = p.sellingPrice > 0 ? (profit / p.sellingPrice) * 100 : 0;
          return { ...p, cost, profit, margin };
        })
        .sort((a, b) => b.margin - a.margin),
    [activeProducts, settings?.laborHourlyRate]
  );

  const clientRanking = useMemo(() => {
    const map = new Map<string, { name: string; count: number; total: number }>();
    filteredOrders.forEach((o) => {
      const key = o.clientId || o.clientName;
      const prev = map.get(key) || { name: o.clientName || 'Cliente', count: 0, total: 0 };
      prev.count += 1;
      prev.total += o.totalValue;
      map.set(key, prev);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredOrders]);

  const chartData = useMemo(
    () => [
      { name: 'Entradas', valor: Number(totalIncome.toFixed(2)) },
      { name: 'Saídas', valor: Number(totalExpense.toFixed(2)) },
      { name: 'Lucro Líq.', valor: Number(netProfit.toFixed(2)) },
      { name: 'Vendas', valor: Number(salesRevenue.toFixed(2)) },
    ],
    [totalIncome, totalExpense, netProfit, salesRevenue]
  );

  const handleExportCurrent = () => {
    if (activeTab === 'inventory') {
      downloadCsv(
        `relatorio-estoque-${todayStr}.csv`,
        ['Código', 'Material', 'Categoria', 'Qtd.', 'Unidade', 'Mínimo', 'Custo Unit. (R$)', 'Valor Total (R$)'],
        activeInventory.map((i) => [
          i.code || '',
          i.name,
          i.category,
          i.quantity,
          i.unit,
          i.minQuantity || 0,
          i.unitValue.toFixed(2),
          (i.quantity * i.unitValue).toFixed(2),
        ])
      );
      return;
    }
    if (activeTab === 'sales') {
      downloadCsv(
        `relatorio-vendas-${todayStr}.csv`,
        ['Pedido', 'Data', 'Cliente', 'Status', 'Total (R$)'],
        filteredOrders.map((o) => [
          o.orderNumber,
          formatDateBR(o.date),
          o.clientName,
          o.status,
          o.totalValue.toFixed(2),
        ])
      );
      return;
    }
    if (activeTab === 'pricing') {
      downloadCsv(
        `relatorio-rentabilidade-${todayStr}.csv`,
        ['SKU', 'Produto', 'Categoria', 'Custo (R$)', 'Preço Venda (R$)', 'Lucro (R$)', 'Margem (%)'],
        productProfitability.map((p) => [
          p.sku || '',
          p.name,
          p.category,
          p.cost.toFixed(2),
          p.sellingPrice.toFixed(2),
          p.profit.toFixed(2),
          p.margin.toFixed(1),
        ])
      );
      return;
    }
    if (activeTab === 'production') {
      downloadCsv(
        `relatorio-producao-${todayStr}.csv`,
        ['Ordem', 'Produto', 'Pedido', 'Responsável', 'Status'],
        productionTasks.map((t) => [
          t.id,
          t.productName,
          t.orderNumber || '',
          t.responsible || '',
          t.status,
        ])
      );
      return;
    }
    downloadCsv(
      `relatorio-financeiro-${todayStr}.csv`,
      ['Data', 'Contato / Notas', 'Categoria', 'Tipo', 'Valor (R$)'],
      filteredTransactions.map((t) => [
        formatDateBR(t.date),
        t.notes || t.contactName || '',
        t.category,
        t.type === 'income' ? 'Entrada' : 'Saída',
        t.value.toFixed(2),
      ])
    );
  };

  const tabs: Array<{ id: ReportTab; label: string; icon: LucideIcon }> = [
    { id: 'overview', label: 'Visão Geral', icon: FileBarChart2 },
    { id: 'intelligence', label: 'Inteligência de Consumo', icon: TrendingUp },
    { id: 'inventory', label: 'Estoque', icon: Package },
    { id: 'sales', label: 'Vendas & Clientes', icon: Users },
    { id: 'production', label: 'Produção', icon: Hammer },
    { id: 'pricing', label: 'Rentabilidade', icon: DollarSign },
    { id: 'financial', label: 'Financeiro', icon: TrendingUp },
  ];

  return (
    <div className="space-y-6 select-none font-sans">
      <PageHeader
        title="Relatórios & Inteligência Gerencial"
        description={`Análises consolidadas de ${currentTenant?.name || settings?.nomeFantasia || 'MIRADO'}${
          currentAtelier ? ` · ${currentAtelier.name}` : ''
        }`}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <div className="flex items-center gap-1 bg-[var(--surface-subtle)] p-1 rounded-xl border border-[var(--border)]">
              {(
                [
                  { id: '7d', label: '7D' },
                  { id: 'mes', label: 'Mês' },
                  { id: 'ano', label: 'Ano' },
                  { id: 'todos', label: 'Tudo' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    period === p.id
                      ? 'bg-[var(--secondary)] text-[var(--secondary-foreground)]'
                      : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <AnimatedDownloadButton
              label="Exportar CSV"
              size="sm"
              onClick={handleExportCurrent}
            />
            <Button
              variant="primary"
              size="sm"
              beam
              leftIcon={<Printer size={14} />}
              onClick={() => window.print()}
            >
              Imprimir / PDF
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-1.5 bg-[var(--surface)] border border-[var(--border)] p-1.5 rounded-2xl overflow-x-auto no-scrollbar print:hidden">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 whitespace-nowrap flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <MotionReveal blur delay={0.03} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          title="Faturamento no Período"
          value={formatBRL(salesRevenue)}
          subtitle={`${filteredOrders.length} pedidos ativos`}
          variant="gold"
          icon={<ShoppingBag size={18} />}
        />
        <StatCard
          title="Lucro Líquido Realizado"
          value={formatBRL(netProfit)}
          subtitle={`Margem: ${profitMargin.toFixed(1)}%`}
          icon={<TrendingUp size={18} />}
        />
        <StatCard
          title="Valor em Estoque"
          value={formatBRL(stockTotalValue)}
          subtitle={`${lowStockItems.length} item(ns) em alerta`}
          icon={<Package size={18} />}
        />
        <StatCard
          title="Ticket Médio"
          value={formatBRL(averageTicket)}
          subtitle={`${activeClients.length} clientes cadastrados`}
          icon={<ArrowUpRight size={18} />}
        />
      </MotionReveal>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card padding="lg" className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--fg)]">Comparativo Financeiro &amp; Comercial</h3>
                <p className="text-xs text-[var(--fg-muted)]">Entradas, saídas, lucro líquido e volume de vendas</p>
              </div>
            </div>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--fg-muted)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--fg-muted)' }} />
                  <Tooltip
                    formatter={(v: unknown) => formatBRL(Number(v || 0))}
                    contentStyle={{
                      background: 'var(--popover)',
                      border: '1px solid var(--border)',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="valor" fill={palette.primary} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card padding="lg" className="lg:col-span-4 space-y-4">
            <h3 className="text-sm font-bold text-[var(--fg)]">Saúde Operacional</h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                <span className="text-[var(--fg-muted)]">Tarefas de Produção</span>
                <span className="font-bold font-mono">{productionSummary.total}</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                <span className="text-[var(--fg-muted)]">Em Produção</span>
                <Badge variant="info">{productionSummary.inProgress}</Badge>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                <span className="text-[var(--fg-muted)]">Concluídas</span>
                <Badge variant="success">{productionSummary.done}</Badge>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                <span className="text-[var(--fg-muted)] inline-flex items-center gap-1.5">
                  <AlertTriangle size={13} className="text-amber-500" /> Reposição Necessária
                </span>
                <Badge variant={lowStockItems.length > 0 ? 'warning' : 'neutral'}>
                  {lowStockItems.length}
                </Badge>
              </div>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'intelligence' && (
        <InventoryIntelligencePanel inventory={activeInventory} />
      )}

      {activeTab === 'inventory' && (
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--fg)]">
              Posição Analítica de Estoque ({activeInventory.length} itens)
            </h3>
            <span className="text-xs font-mono font-bold text-[var(--primary)]">
              Total: {formatBRL(stockTotalValue)}
            </span>
          </div>
          {activeInventory.length === 0 ? (
            <EmptyState icon={<Package size={24} />} title="Nenhum item em estoque" description="Cadastre matérias-primas no módulo de Estoque para gerar relatórios." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--fg-muted)]">
                  <tr>
                    <th className="py-2.5 pr-3">Material</th>
                    <th className="py-2.5 px-3">Categoria</th>
                    <th className="py-2.5 px-3 text-right">Saldo</th>
                    <th className="py-2.5 px-3 text-right">Mínimo</th>
                    <th className="py-2.5 px-3 text-right">Custo Unit.</th>
                    <th className="py-2.5 pl-3 text-right">Valor Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {activeInventory.map((item) => {
                    const isLow = item.quantity <= (item.minQuantity || 0);
                    return (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-3 font-semibold text-[var(--fg)]">
                          {item.name}
                          {isLow && <Badge variant="warning" className="ml-2">Baixo</Badge>}
                        </td>
                        <td className="py-2.5 px-3 text-[var(--fg-muted)]">{item.category}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{item.quantity} {item.unit}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-[var(--fg-muted)]">{item.minQuantity || 0}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatBRL(item.unitValue)}</td>
                        <td className="py-2.5 pl-3 text-right font-mono font-bold">{formatBRL(item.quantity * item.unitValue)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'sales' && (
        <Card padding="lg" className="space-y-4">
          <h3 className="text-sm font-bold text-[var(--fg)]">
            Ranking de Clientes no Período ({clientRanking.length})
          </h3>
          {clientRanking.length === 0 ? (
            <EmptyState icon={<Users size={24} />} title="Sem vendas no período" description="Altere o filtro de período ou registre novos pedidos." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--fg-muted)]">
                  <tr>
                    <th className="py-2.5 pr-3">Cliente</th>
                    <th className="py-2.5 px-3 text-right">Pedidos</th>
                    <th className="py-2.5 px-3 text-right">Ticket Médio</th>
                    <th className="py-2.5 pl-3 text-right">Total Comprado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {clientRanking.map((row) => (
                    <tr key={row.name}>
                      <td className="py-2.5 pr-3 font-semibold text-[var(--fg)]">{row.name}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{row.count}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatBRL(row.total / row.count)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono font-bold text-[var(--primary)]">{formatBRL(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'production' && (
        <Card padding="lg" className="space-y-4">
          <h3 className="text-sm font-bold text-[var(--fg)]">
            Produtividade &amp; Etapas do Chão de Fábrica ({productionTasks.length} ordens)
          </h3>
          {productionTasks.length === 0 ? (
            <EmptyState icon={<Hammer size={24} />} title="Sem ordens de produção" description="As ordens aparecerão aqui automaticamente ao criar pedidos." />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                <p className="text-[11px] font-bold uppercase text-[var(--fg-muted)]">Aguardando / Separação</p>
                <p className="text-2xl font-bold font-mono mt-1">{productionSummary.waiting}</p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                <p className="text-[11px] font-bold uppercase text-[var(--fg-muted)]">Em Produção</p>
                <p className="text-2xl font-bold font-mono mt-1 text-[var(--primary)]">{productionSummary.inProgress}</p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                <p className="text-[11px] font-bold uppercase text-[var(--fg-muted)]">Acabamento / Embalagem</p>
                <p className="text-2xl font-bold font-mono mt-1">{productionSummary.finishing}</p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                <p className="text-[11px] font-bold uppercase text-[var(--fg-muted)]">Concluídas</p>
                <p className="text-2xl font-bold font-mono mt-1 text-emerald-600 dark:text-emerald-400">{productionSummary.done}</p>
              </div>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'pricing' && (
        <Card padding="lg" className="space-y-4">
          <h3 className="text-sm font-bold text-[var(--fg)]">
            Rentabilidade por Produto ({productProfitability.length})
          </h3>
          {productProfitability.length === 0 ? (
            <EmptyState icon={<DollarSign size={24} />} title="Nenhum produto cadastrado" description="Cadastre produtos com ficha técnica para acompanhar margens." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--fg-muted)]">
                  <tr>
                    <th className="py-2.5 pr-3">Produto</th>
                    <th className="py-2.5 px-3 text-right">Custo</th>
                    <th className="py-2.5 px-3 text-right">Venda</th>
                    <th className="py-2.5 px-3 text-right">Lucro Unit.</th>
                    <th className="py-2.5 pl-3 text-right">Margem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {productProfitability.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[var(--fg)]">{p.name}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatBRL(p.cost)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatBRL(p.sellingPrice)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">{formatBRL(p.profit)}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <Badge variant={p.margin >= 30 ? 'success' : p.margin >= 15 ? 'warning' : 'danger'}>
                          {p.margin.toFixed(1)}%
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'financial' && (
        <Card padding="lg" className="space-y-4">
          <h3 className="text-sm font-bold text-[var(--fg)]">
            Demonstrativo Resumido de Lançamentos ({filteredTransactions.length})
          </h3>
          {filteredTransactions.length === 0 ? (
            <EmptyState icon={<TrendingUp size={24} />} title="Sem movimentações no período" description="Os lançamentos do Financeiro aparecerão aqui automaticamente." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--fg-muted)]">
                  <tr>
                    <th className="py-2.5 pr-3">Data</th>
                    <th className="py-2.5 px-3">Descrição</th>
                    <th className="py-2.5 px-3">Categoria</th>
                    <th className="py-2.5 px-3">Tipo</th>
                    <th className="py-2.5 pl-3 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredTransactions.slice(0, 60).map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3 font-mono text-[var(--fg-muted)]">{formatDateBR(t.date)}</td>
                      <td className="py-2.5 px-3 font-semibold text-[var(--fg)]">{t.notes || t.contactName || 'Lançamento'}</td>
                      <td className="py-2.5 px-3 text-[var(--fg-muted)]">{t.category}</td>
                      <td className="py-2.5 px-3">
                        <Badge variant={t.type === 'income' ? 'success' : 'danger'}>
                          {t.type === 'income' ? 'Entrada' : 'Saída'}
                        </Badge>
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-bold">
                        {t.type === 'income' ? '+' : '-'} {formatBRL(t.value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
