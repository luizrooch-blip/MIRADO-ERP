'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, TrendingUp, Calendar } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Card, Badge, MotionReveal } from '../ui';
import {
  computeCashFlowSeries,
  formatBRL,
  type CashFlowGranularity,
} from '../../utils/controllership';
import { useDb } from '../../context/DbContext';

export const CashFlowTab: React.FC = () => {
  const { financialAccounts, transactions, payables, receivables } = useDb();
  const [granularity, setGranularity] = useState<CashFlowGranularity>('monthly');

  const series = useMemo(
    () =>
      computeCashFlowSeries({
        granularity,
        accounts: financialAccounts,
        transactions,
        payables,
        receivables,
      }),
    [granularity, financialAccounts, transactions, payables, receivables]
  );

  const negativePeriods = useMemo(() => series.filter((b) => b.isNegativeProjected), [series]);

  return (
    <div className="space-y-6">
      <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
          <Calendar size={14} />
          <span>Distinção clara entre fluxo <strong className="text-[var(--fg)]">realizado</strong> e <strong className="text-[var(--fg)]">projetado</strong>.</span>
        </div>
        <div className="flex items-center gap-1 bg-[var(--surface-subtle)] p-1 rounded-xl border border-[var(--border)]">
          {(
            [
              { id: 'daily', label: 'Diário' },
              { id: 'weekly', label: 'Semanal' },
              { id: 'monthly', label: 'Mensal' },
            ] as Array<{ id: CashFlowGranularity; label: string }>
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGranularity(g.id)}
              className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                granularity === g.id
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </Card>

      {negativePeriods.length > 0 && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <div>
            <strong>Alerta de insuficiência de caixa projetada:</strong>{' '}
            {negativePeriods.length} período(s) apresentam projeção negativa (primeiro: <strong>{negativePeriods[0].label}</strong> com{' '}
            <strong className="font-mono">{formatBRL(negativePeriods[0].closingProjected)}</strong>).
          </div>
        </div>
      )}

      <MotionReveal delay={0.04}>
        <Card padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--fg)] flex items-center gap-2">
              <TrendingUp size={15} className="text-[var(--primary)]" />
              Projeção de Fluxo de Caixa ({granularity === 'daily' ? 'Diário' : granularity === 'weekly' ? 'Semanal' : 'Mensal'})
            </h3>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--fg-muted)]">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />Entr. Realiz.</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-300" />Entr. Prev.</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />Saídas Realiz.</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-rose-300" />Saídas Prev.</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-0.5 bg-sky-500" />Saldo Projetado</span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--fg-subtle)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--fg-subtle)' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                <ReferenceLine y={0} stroke="#e11d48" strokeDasharray="4 4" />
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
                <Bar dataKey="realizedInflows" name="Entradas Realizadas" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar dataKey="projectedInflows" name="Entradas Previstas" fill="#6ee7b7" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar dataKey="realizedOutflows" name="Saídas Realizadas" fill="#e11d48" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar dataKey="projectedOutflows" name="Saídas Previstas" fill="#fda4af" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Line type="monotone" dataKey="closingProjected" name="Saldo Projetado" stroke="#0284c7" strokeWidth={2.4} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </MotionReveal>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[11px] font-bold text-[var(--fg-muted)] uppercase tracking-wider">
                <th className="py-3 px-4">Período</th>
                <th className="py-3 px-4 text-right">Saldo Inicial</th>
                <th className="py-3 px-4 text-right">Entr. Prev.</th>
                <th className="py-3 px-4 text-right">Entr. Realiz.</th>
                <th className="py-3 px-4 text-right">Saídas Prev.</th>
                <th className="py-3 px-4 text-right">Saídas Realiz.</th>
                <th className="py-3 px-4 text-right">Saldo Realiz.</th>
                <th className="py-3 px-4 text-right">Saldo Projetado</th>
                <th className="py-3 px-4 text-center">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs text-[var(--fg-secondary)]">
              {series.map((b) => (
                <tr key={b.key} className={`hover:bg-[var(--table-hover)] ${b.isNegativeProjected ? 'bg-rose-500/5' : ''}`}>
                  <td className="py-3 px-4 font-semibold text-[var(--fg)] whitespace-nowrap">
                    {b.label} {b.isFuture && <span className="text-[10px] font-normal text-[var(--fg-muted)]">(proj.)</span>}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatBRL(b.openingBalance)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700/80 dark:text-emerald-300/80">{formatBRL(b.projectedInflows)}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{formatBRL(b.realizedInflows)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700/80 dark:text-rose-300/80">{formatBRL(b.projectedOutflows)}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">{formatBRL(b.realizedOutflows)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatBRL(b.closingRealized)}</td>
                  <td className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${b.isNegativeProjected ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--fg)]'}`}>
                    {formatBRL(b.closingProjected)}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <Badge variant={b.isNegativeProjected ? 'danger' : 'success'} size="xs">
                      {b.isNegativeProjected ? 'Insuficiente' : 'Saudável'}
                    </Badge>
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
