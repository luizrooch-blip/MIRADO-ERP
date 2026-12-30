'use client';

import React, { useMemo, useState } from 'react';
import {
  ShoppingBag,
  CheckCircle2,
  Clock,
  Receipt,
  Package,
  Users,
  Tag,
  Calendar,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Card, Badge, EmptyState, MotionReveal } from '../ui';
import {
  formatBRL,
  formatPaymentMethodLabel,
  type SalesAnalyticsResult,
} from '../../utils/controllership';
import { formatDateBR } from '../../utils/date';
import { getChartPalette } from '../../utils/theme';
import { useDb } from '../../context/DbContext';

interface SalesBillingTabProps {
  sales: SalesAnalyticsResult;
  periodLabel: string;
}

type ViewMode = 'orders' | 'products' | 'categories' | 'clients' | 'period';

export const SalesBillingTab: React.FC<SalesBillingTabProps> = ({ sales, periodLabel }) => {
  const { settings } = useDb();
  const [viewMode, setViewMode] = useState<ViewMode>('orders');

  const palette = useMemo(
    () =>
      getChartPalette({
        primaryColor: settings?.primaryColor,
        secondaryColor: settings?.secondaryColor,
        accentColor: settings?.accentColor,
      }),
    [settings?.primaryColor, settings?.secondaryColor, settings?.accentColor]
  );

  const receivedPct =
    sales.totalNetRevenue > 0 ? Math.min(100, (sales.totalReceived / sales.totalNetRevenue) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* KPI Strip: Faturamento vs Recebido vs Pendente */}
      <MotionReveal delay={0.03} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card tone="sky" padding="md" className="space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold opacity-80">
            <span>Faturamento Bruto</span>
            <ShoppingBag size={16} />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatBRL(sales.totalGrossSales)}</div>
          <p className="text-[11px] opacity-75">
            {sales.rows.length} pedido(s) · Desc.: {formatBRL(sales.totalDiscounts)}
          </p>
        </Card>

        <Card tone="lavender" padding="md" className="space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold opacity-80">
            <span>Receita Líquida</span>
            <Receipt size={16} />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatBRL(sales.totalNetRevenue)}</div>
          <p className="text-[11px] opacity-75">Taxas fin.: {formatBRL(sales.totalFees)}</p>
        </Card>

        <Card tone="lime" padding="md" className="space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold opacity-80">
            <span>Efetivamente Recebido</span>
            <CheckCircle2 size={16} />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatBRL(sales.totalReceived)}</div>
          <p className="text-[11px] opacity-75">{receivedPct.toFixed(1)}% do faturamento liquidado</p>
        </Card>

        <Card tone="amber" padding="md" className="space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold opacity-80">
            <span>Pendente a Receber</span>
            <Clock size={16} />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatBRL(sales.totalPending)}</div>
          <p className="text-[11px] opacity-75">Ainda não disponível em caixa</p>
        </Card>
      </MotionReveal>

      {/* Conversion bar */}
      <Card padding="md" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[var(--fg)]">
            Faturamento vs Recebimento ({periodLabel})
          </span>
          <span className="font-mono text-[var(--fg-muted)]">
            {formatBRL(sales.totalReceived)} / {formatBRL(sales.totalNetRevenue)} ({receivedPct.toFixed(1)}%)
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-subtle)] overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-500"
            style={{ width: `${receivedPct}%` }}
          />
        </div>
      </Card>

      {/* View Mode Tabs */}
      <div className="flex items-center gap-1 bg-[var(--surface-subtle)] p-1 rounded-xl border border-[var(--border)] overflow-x-auto no-scrollbar w-fit max-w-full">
        {(
          [
            { id: 'orders', label: 'Por Pedido', icon: <Receipt size={13} /> },
            { id: 'products', label: 'Por Produto', icon: <Package size={13} /> },
            { id: 'categories', label: 'Por Categoria', icon: <Tag size={13} /> },
            { id: 'clients', label: 'Por Cliente', icon: <Users size={13} /> },
            { id: 'period', label: 'Por Período', icon: <Calendar size={13} /> },
          ] as Array<{ id: ViewMode; label: string; icon: React.ReactNode }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setViewMode(tab.id)}
            className={`shrink-0 whitespace-nowrap min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              viewMode === tab.id
                ? 'bg-[var(--surface)] text-[var(--fg)] shadow-xs border border-[var(--border)]'
                : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Mode 1: Orders */}
      {viewMode === 'orders' && (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[11px] font-bold text-[var(--fg-muted)] uppercase tracking-wider">
                  <th className="py-3 px-4">Pedido</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Produto(s)</th>
                  <th className="py-3 px-4 text-right">Bruto</th>
                  <th className="py-3 px-4 text-right">Desc.</th>
                  <th className="py-3 px-4 text-right">Líquido</th>
                  <th className="py-3 px-4">Forma / Parc.</th>
                  <th className="py-3 px-4 text-right">Taxas</th>
                  <th className="py-3 px-4">Prev. Receb.</th>
                  <th className="py-3 px-4 text-right">Recebido</th>
                  <th className="py-3 px-4 text-right">Pendente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs text-[var(--fg-secondary)]">
                {sales.rows.map((r) => (
                  <tr key={r.orderId} className="hover:bg-[var(--table-hover)]">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-[var(--fg)]">{r.orderNumber}</div>
                      <div className="text-[11px] text-[var(--fg-muted)]">{formatDateBR(r.saleDate)}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-[var(--fg)] whitespace-nowrap">{r.clientName}</td>
                    <td className="py-3 px-4 max-w-[180px] truncate">{r.productSummary}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatBRL(r.grossValue)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                      {r.discount > 0 ? `- ${formatBRL(r.discount)}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[var(--fg)]">
                      {formatBRL(r.netRevenue)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-[11px]">
                      {formatPaymentMethodLabel(r.paymentMethod)} ({r.installments}x)
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--fg-muted)]">
                      {r.feeAmount > 0 ? formatBRL(r.feeAmount) : '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
                      {r.dueDates.length > 0 ? formatDateBR(r.dueDates[0]) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatBRL(r.receivedAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                      {formatBRL(r.pendingAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sales.rows.length === 0 && (
            <div className="p-8">
              <EmptyState
                icon={<ShoppingBag size={26} />}
                title="Nenhum pedido confirmado neste período"
                description="Pedidos criados ou convertidos de orçamentos aparecem aqui automaticamente, sem duplicidade."
              />
            </div>
          )}
        </Card>
      )}

      {/* Mode 2: Products */}
      {viewMode === 'products' && (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[11px] font-bold text-[var(--fg-muted)] uppercase">
                  <th className="py-3 px-4">Produto</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4 text-right">Qtd.</th>
                  <th className="py-3 px-4 text-right">Faturamento</th>
                  <th className="py-3 px-4 text-right">Participação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {sales.byProduct.map((p, i) => (
                  <tr key={i} className="hover:bg-[var(--table-hover)]">
                    <td className="py-3 px-4 font-semibold text-[var(--fg)]">{p.name}</td>
                    <td className="py-3 px-4 text-[var(--fg-muted)]">{p.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{p.qty}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">{formatBRL(p.revenue)}</td>
                    <td className="py-3 px-4 text-right">
                      <Badge variant="info" size="xs" className="font-mono">{p.sharePercent.toFixed(1)}%</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sales.byProduct.length === 0 && <div className="p-8 text-center text-xs text-[var(--fg-muted)]">Sem vendas por produto no período.</div>}
        </Card>
      )}

      {/* Mode 3: Categories */}
      {viewMode === 'categories' && (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[11px] font-bold text-[var(--fg-muted)] uppercase">
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4 text-right">Unidades</th>
                  <th className="py-3 px-4 text-right">Faturamento</th>
                  <th className="py-3 px-4 text-right">Participação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {sales.byCategory.map((c, i) => (
                  <tr key={i} className="hover:bg-[var(--table-hover)]">
                    <td className="py-3 px-4 font-semibold text-[var(--fg)]">{c.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.qty}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">{formatBRL(c.revenue)}</td>
                    <td className="py-3 px-4 text-right">
                      <Badge variant="neutral" size="xs" className="font-mono">{c.sharePercent.toFixed(1)}%</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sales.byCategory.length === 0 && <div className="p-8 text-center text-xs text-[var(--fg-muted)]">Sem vendas por categoria no período.</div>}
        </Card>
      )}

      {/* Mode 4: Clients */}
      {viewMode === 'clients' && (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[11px] font-bold text-[var(--fg-muted)] uppercase">
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4 text-right">Pedidos</th>
                  <th className="py-3 px-4 text-right">Faturamento</th>
                  <th className="py-3 px-4 text-right">Recebido</th>
                  <th className="py-3 px-4 text-right">Pendente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {sales.byClient.map((cl, i) => (
                  <tr key={i} className="hover:bg-[var(--table-hover)]">
                    <td className="py-3 px-4 font-semibold text-[var(--fg)]">{cl.clientName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{cl.ordersCount}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">{formatBRL(cl.revenue)}</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">{formatBRL(cl.received)}</td>
                    <td className="py-3 px-4 text-right font-mono text-amber-600 dark:text-amber-400 tabular-nums">{formatBRL(cl.pending)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sales.byClient.length === 0 && <div className="p-8 text-center text-xs text-[var(--fg-muted)]">Sem vendas por cliente no período.</div>}
        </Card>
      )}

      {/* Mode 5: Period */}
      {viewMode === 'period' && (
        <Card padding="md" className="space-y-4">
          <h3 className="text-sm font-bold text-[var(--fg)]">Faturamento vs Recebido por Mês</h3>
          {sales.byPeriod.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--fg-muted)]">Sem dados suficientes para exibir o gráfico no período.</div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sales.byPeriod} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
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
                  <Bar dataKey="sales" name="Faturado" fill={palette.primary} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="received" name="Recebido" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="pending" name="Pendente" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
