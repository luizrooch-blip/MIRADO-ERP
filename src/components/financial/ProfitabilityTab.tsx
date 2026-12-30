'use client';

import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  TrendingDown,
  TrendingUp,
  Calculator,
} from 'lucide-react';
import { Card, Badge, Button, EmptyState, MotionReveal } from '../ui';
import {
  formatBRL,
  formatPct,
  type ProfitabilityAnalysisResult,
} from '../../utils/controllership';

interface ProfitabilityTabProps {
  profitability: ProfitabilityAnalysisResult;
  minMarginPercent: number;
  onOpenPricing?: () => void;
}

export const ProfitabilityTab: React.FC<ProfitabilityTabProps> = ({
  profitability,
  minMarginPercent,
  onOpenPricing,
}) => {
  return (
    <div className="space-y-6">
      {/* Margin KPI Strip */}
      <MotionReveal delay={0.03} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Card tone="lavender" padding="md">
          <span className="text-[11px] font-semibold opacity-80">Margem Bruta</span>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatPct(profitability.avgGrossMarginPercent)}</div>
        </Card>
        <Card tone="sky" padding="md">
          <span className="text-[11px] font-semibold opacity-80">Margem Operacional</span>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatPct(profitability.avgOperatingMarginPercent)}</div>
        </Card>
        <Card tone={profitability.avgNetMarginPercent >= 0 ? 'lime' : 'rose'} padding="md">
          <span className="text-[11px] font-semibold opacity-80">Margem Líquida</span>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatPct(profitability.avgNetMarginPercent)}</div>
        </Card>
        <Card tone="amber" padding="md">
          <span className="text-[11px] font-semibold opacity-80">Markup Médio</span>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatPct(profitability.avgMarkupPercent)}</div>
        </Card>
        <Card tone="rose" padding="md">
          <span className="text-[11px] font-semibold opacity-80">Desperdício / Retrabalho</span>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatPct(profitability.wastePercentOfDirectCost)}</div>
          <span className="text-[10px] opacity-75 block">
            {formatBRL(profitability.totalLossCost)} (retr.: {formatBRL(profitability.totalReworkCost)})
          </span>
        </Card>
      </MotionReveal>

      {/* Low margin alert + controlled integration notice */}
      <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--fg)]">
            <Calculator size={15} className="text-[var(--primary)]" />
            Integração Bidirecional Controlada com Precificação
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            Os custos realizados usam o custo médio ponderado do estoque. <strong>Nenhum preço é alterado automaticamente</strong> sem sua aprovação no módulo de Precificação.
          </p>
        </div>
        {onOpenPricing && (
          <Button size="sm" variant="outline" onClick={onOpenPricing} icon={<ArrowUpRight size={14} />}>
            Abrir Precificação
          </Button>
        )}
      </Card>

      {profitability.belowMinMarginProducts.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <div>
            <strong>Alerta de Margem Reduzida:</strong> {profitability.belowMinMarginProducts.length} produto(s) estão abaixo da margem mínima definida ({minMarginPercent}%):{' '}
            {profitability.belowMinMarginProducts.slice(0, 5).map((p) => p.name).join(', ')}.
          </div>
        </div>
      )}

      {/* Top vs Bottom Contributors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card padding="md" className="space-y-3">
          <h3 className="text-sm font-bold text-[var(--fg)] flex items-center gap-2">
            <Award size={15} className="text-emerald-600 dark:text-emerald-400" />
            Produtos que Mais Sustentam o Resultado
          </h3>
          {profitability.topContributors.length === 0 ? (
            <p className="text-xs text-[var(--fg-muted)] py-4">Sem vendas registradas no período para ranqueamento.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {profitability.topContributors.map((p) => (
                <div key={p.productId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--fg)] truncate">{p.name}</div>
                    <div className="text-[11px] text-[var(--fg-muted)]">
                      {p.soldQty} un. · Margem contrib.: {formatPct(p.contributionMarginPercent)}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                    {formatBRL(p.totalContributionValue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="md" className="space-y-3">
          <h3 className="text-sm font-bold text-[var(--fg)] flex items-center gap-2">
            <TrendingDown size={15} className="text-rose-600 dark:text-rose-400" />
            Menor Contribuição / Atenção
          </h3>
          {profitability.bottomContributors.length === 0 ? (
            <p className="text-xs text-[var(--fg-muted)] py-4">Sem vendas registradas no período.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {profitability.bottomContributors.map((p) => (
                <div key={p.productId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--fg)] truncate">{p.name}</div>
                    <div className="text-[11px] text-[var(--fg-muted)]">
                      {p.soldQty} un. · Margem contrib.: {formatPct(p.contributionMarginPercent)}
                    </div>
                  </div>
                  <span className={`font-mono font-bold shrink-0 ${p.totalContributionValue >= 0 ? 'text-[var(--fg)]' : 'text-rose-600 dark:text-rose-400'}`}>
                    {formatBRL(p.totalContributionValue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Detailed Comparison Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--fg)] flex items-center gap-2">
            <TrendingUp size={15} className="text-[var(--primary)]" />
            Estimado vs Realizado por Produto
          </h3>
          <span className="text-[11px] text-[var(--fg-muted)]">Margem mínima: {minMarginPercent}%</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[11px] font-bold text-[var(--fg-muted)] uppercase">
                <th className="py-3 px-4">Produto</th>
                <th className="py-3 px-4 text-right">Custo Est.</th>
                <th className="py-3 px-4 text-right">Custo Real.</th>
                <th className="py-3 px-4 text-right">Preço Plan.</th>
                <th className="py-3 px-4 text-right">Preço Prat.</th>
                <th className="py-3 px-4 text-right">Taxas</th>
                <th className="py-3 px-4 text-right">Marg. Contrib.</th>
                <th className="py-3 px-4 text-right">Marg. Bruta</th>
                <th className="py-3 px-4 text-right">Markup</th>
                <th className="py-3 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {profitability.rows.map((r) => (
                <tr key={r.productId} className={`hover:bg-[var(--table-hover)] ${r.belowMinMargin ? 'bg-amber-500/5' : ''}`}>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[var(--fg)]">{r.name}</div>
                    <div className="text-[11px] text-[var(--fg-muted)]">{r.category} · {r.sku}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatBRL(r.estimatedCost)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{formatBRL(r.realizedCost)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatBRL(r.plannedPrice)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{formatBRL(r.avgPracticedPrice)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--fg-muted)]">{formatBRL(r.incidentFees)}</td>
                  <td className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${r.belowMinMargin ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {formatPct(r.contributionMarginPercent)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPct(r.grossMarginPercent)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPct(r.markupPercent)}</td>
                  <td className="py-3 px-4 text-center">
                    <Badge variant={r.belowMinMargin ? 'warning' : 'success'} size="xs">
                      {r.belowMinMargin ? 'Abaixo mín.' : 'Saudável'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {profitability.rows.length === 0 && (
          <div className="p-8">
            <EmptyState
              icon={<Calculator size={26} />}
              title="Nenhum produto cadastrado"
              description="Cadastre seus produtos e fichas técnicas para comparar custo estimado, custo realizado e margens."
            />
          </div>
        )}
      </Card>
    </div>
  );
};
