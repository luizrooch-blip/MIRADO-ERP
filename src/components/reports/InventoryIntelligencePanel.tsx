'use client';

import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  TrendingUp,
  ShoppingBag,
  AlertTriangle,
  Download,
  Clock,
  Info,
} from 'lucide-react';
import type { InventoryItem } from '../../types/erp';
import {
  computeInventoryIntelligence,
  type ConsumptionPeriodPreset,
} from '../../utils/inventoryIntelligence';
import { formatDateBR, getTodayLocalIso } from '../../utils/date';
import { Card, StatCard, Badge, Button } from '../ui';

interface InventoryIntelligencePanelProps {
  inventory: InventoryItem[];
}

const PERIOD_OPTIONS: Array<{ id: ConsumptionPeriodPreset; label: string }> = [
  { id: '30d', label: 'Últimos 30 dias' },
  { id: 'quarter', label: 'Trimestre' },
  { id: 'semester', label: 'Semestre' },
  { id: 'year', label: 'Ano' },
  { id: 'custom', label: 'Personalizado' },
];

export const InventoryIntelligencePanel: React.FC<InventoryIntelligencePanelProps> = ({
  inventory,
}) => {
  const todayIso = getTodayLocalIso();
  const [preset, setPreset] = useState<ConsumptionPeriodPreset>('30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date(`${todayIso}T00:00:00`);
    d.setDate(d.getDate() - 29);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(todayIso);

  const analytics = useMemo(
    () => computeInventoryIntelligence(inventory, preset, customStart, customEnd, todayIso),
    [inventory, preset, customStart, customEnd, todayIso]
  );

  const topChartData = useMemo(
    () =>
      analytics.rows
        .filter((r) => r.consumedQty > 0)
        .slice(0, 8)
        .map((r) => ({
          name: r.name.length > 18 ? `${r.name.slice(0, 17)}…` : r.name,
          consumo: r.consumedQty,
          custo: r.consumedCost,
        })),
    [analytics.rows]
  );

  const exportCsv = () => {
    const headers = [
      'Código',
      'Material',
      'Categoria',
      'Unidade',
      'Saldo Atual',
      'Disponível',
      'Consumo Efetivo',
      'Custo Consumido',
      '% Participação',
      'Curva ABC',
      'Compras (Qtd)',
      'Perdas',
      'Consumo Médio Mensal',
      'Tempo Médio Entre Compras (d)',
      'Cobertura Estimada (d)',
      'Previsão de Ruptura',
      'Sugestão Compra',
    ];
    const lines = [
      headers.join(';'),
      ...analytics.rows.map((r) =>
        [
          r.code,
          `"${r.name.replace(/"/g, '""')}"`,
          `"${r.category.replace(/"/g, '""')}"`,
          r.unit,
          r.currentStock,
          r.availableStock,
          r.consumedQty,
          r.consumedCost.toFixed(2).replace('.', ','),
          `${r.sharePercent}%`,
          r.abcClass,
          r.purchasedQty,
          r.lossQty,
          r.avgMonthlyConsumption ?? '',
          r.avgDaysBetweenPurchases ?? '',
          r.estimatedDaysRemaining ?? '',
          r.estimatedStockoutDate ?? '',
          r.recommendedPurchaseQty,
        ].join(';')
      ),
    ];
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inteligencia-estoque-${analytics.startDate}-a-${analytics.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <Card padding="md" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[var(--fg)]">
              Inteligência de Estoque & Ranking de Consumo
            </h3>
            <p className="text-xs text-[var(--fg-muted)] mt-0.5">
              Período: <strong className="font-mono">{formatDateBR(analytics.startDate)}</strong> até{' '}
              <strong className="font-mono">{formatDateBR(analytics.endDate)}</strong> ({analytics.periodDays} dias) · Comparado ao período anterior.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer min-h-[34px] ${
                  preset === opt.id
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                    : 'bg-[var(--surface-subtle)] text-[var(--fg-muted)] border-[var(--border)] hover:text-[var(--fg)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <Button variant="outline" size="xs" onClick={exportCsv} leftIcon={<Download size={13} />}>
              CSV
            </Button>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--border-subtle)] text-xs">
            <label className="flex items-center gap-2 font-semibold text-[var(--fg-secondary)]">
              Início:
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
              />
            </label>
            <label className="flex items-center gap-2 font-semibold text-[var(--fg-secondary)]">
              Fim:
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
              />
            </label>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Consumo Efetivo"
          value={`${analytics.totalConsumedQty.toLocaleString('pt-BR')} un.`}
          subtitle={`Custo: R$ ${analytics.totalConsumedCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
          variant="sky"
          icon={<TrendingUp size={18} />}
        />
        <StatCard
          title="Compras no Período"
          value={`${analytics.totalPurchasedQty.toLocaleString('pt-BR')} un.`}
          subtitle={`Investido: R$ ${analytics.totalPurchasedCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
          variant="lime"
          icon={<ShoppingBag size={18} />}
        />
        <StatCard
          title="Perdas Registradas"
          value={`${analytics.totalLossQty.toLocaleString('pt-BR')} un.`}
          subtitle="Separado do consumo de produção"
          variant="rose"
          icon={<AlertTriangle size={18} />}
        />
        <StatCard
          title="Rupturas Previstas (≤15d)"
          value={`${analytics.rows.filter((r) => r.estimatedDaysRemaining !== null && r.estimatedDaysRemaining <= 15).length}`}
          subtitle="Itens com histórico suficiente"
          variant="amber"
          icon={<Clock size={18} />}
        />
      </div>

      {topChartData.length === 0 ? (
        <Card padding="md" className="text-center py-8 space-y-2">
          <Info size={20} className="mx-auto text-[var(--primary)]" />
          <p className="text-sm font-semibold text-[var(--fg)]">
            Sem histórico suficiente de consumo efetivo neste período
          </p>
          <p className="text-xs text-[var(--fg-muted)] max-w-xl mx-auto">
            Compras e ajustes manuais não entram como consumo. Conforme pedidos e produções forem registrados com baixa de estoque, o ranking, a Curva ABC e a previsão de ruptura serão calculados automaticamente com dados reais.
          </p>
        </Card>
      ) : (
        <Card padding="md" className="space-y-3">
          <h4 className="text-xs sm:text-sm font-bold text-[var(--fg)] uppercase tracking-wider">
            Materiais com Maior Consumo Efetivo (Produção / Pedidos)
          </h4>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topChartData} margin={{ top: 8, right: 16, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--fg-muted)' }} angle={-15} textAnchor="end" />
                <YAxis tick={{ fontSize: 11, fill: 'var(--fg-muted)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--popover)',
                    borderColor: 'var(--border)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="consumo" name="Qtd Consumida" fill="var(--primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[var(--fg-muted)] uppercase font-bold tracking-wider">
                <th className="p-3 text-[11px]">Material</th>
                <th className="p-3 text-[11px]">Consumo Efetivo</th>
                <th className="p-3 text-[11px]">% Part. / ABC</th>
                <th className="p-3 text-[11px]">Compras (Sep.)</th>
                <th className="p-3 text-[11px]">Méd. Mensal</th>
                <th className="p-3 text-[11px]">Méd. entre Compras</th>
                <th className="p-3 text-[11px]">Estoque / Ruptura</th>
                <th className="p-3 text-[11px]">Sugestão Compra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {analytics.rows.map((row) => (
                <tr key={row.itemId} className="hover:bg-[var(--table-hover)] transition-colors">
                  <td className="p-3">
                    <div className="font-bold text-[var(--fg)]">{row.name}</div>
                    <div className="text-[11px] text-[var(--fg-muted)] font-mono">
                      {row.code} · {row.category}
                    </div>
                  </td>
                  <td className="p-3 font-mono tabular-nums">
                    <div className="font-bold text-[var(--fg)]">
                      {row.consumedQty} {row.unit}
                    </div>
                    {row.consumptionDeltaPct !== null ? (
                      <div className={`text-[10px] ${row.consumptionDeltaPct > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                        {row.consumptionDeltaPct > 0 ? '+' : ''}
                        {row.consumptionDeltaPct}% vs anterior
                      </div>
                    ) : (
                      <div className="text-[10px] text-[var(--fg-subtle)]">Sem base anterior</div>
                    )}
                  </td>
                  <td className="p-3 font-mono tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <span>{row.sharePercent}%</span>
                      {row.abcClass !== '-' && (
                        <Badge
                          variant={row.abcClass === 'A' ? 'danger' : row.abcClass === 'B' ? 'warning' : 'neutral'}
                          size="xs"
                        >
                          {row.abcClass}
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="p-3 font-mono tabular-nums">
                    <div>{row.purchasedQty} {row.unit}</div>
                    <div className="text-[10px] text-[var(--fg-subtle)]">{row.purchaseCount} compra(s)</div>
                  </td>
                  <td className="p-3 font-mono tabular-nums text-[var(--fg-secondary)]">
                    {row.avgMonthlyConsumption !== null ? `${row.avgMonthlyConsumption} ${row.unit}` : 'Hist. insuf.'}
                  </td>
                  <td className="p-3 font-mono tabular-nums text-[var(--fg-secondary)]">
                    {row.avgDaysBetweenPurchases !== null ? `${row.avgDaysBetweenPurchases} dias` : '< 2 compras'}
                  </td>
                  <td className="p-3 font-mono tabular-nums">
                    <div className="font-semibold text-[var(--fg)]">
                      Disp: {row.availableStock} {row.unit}
                    </div>
                    {row.estimatedDaysRemaining !== null ? (
                      <div className={`text-[10px] ${row.estimatedDaysRemaining <= 15 ? 'text-rose-600 font-bold' : 'text-[var(--fg-muted)]'}`}>
                        ~{row.estimatedDaysRemaining}d ({row.estimatedStockoutDate ? formatDateBR(row.estimatedStockoutDate) : '-'})
                      </div>
                    ) : (
                      <div className="text-[10px] text-[var(--fg-subtle)]">Sem previsão</div>
                    )}
                  </td>
                  <td className="p-3 font-mono tabular-nums">
                    {row.recommendedPurchaseQty > 0 ? (
                      <Badge variant={row.availableStock <= row.minQuantity ? 'danger' : 'warning'} size="xs">
                        +{row.recommendedPurchaseQty} {row.unit}
                      </Badge>
                    ) : (
                      <Badge variant="success" size="xs">OK</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
