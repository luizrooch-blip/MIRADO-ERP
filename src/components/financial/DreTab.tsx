'use client';

import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileDown,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { Card, Badge, Button, MotionReveal } from '../ui';
import {
  formatBRL,
  formatPct,
  type ManagerialDreResult,
} from '../../utils/controllership';
import { formatDateBR, getTodayLocalIso } from '../../utils/date';
import { useDb } from '../../context/DbContext';
import { toast } from '../Toast';
import {
  createEditorialPdfDoc,
  resolvePdfBranding,
  loadLogoWithDimensions,
  drawEditorialHeader,
  drawEditorialTable,
  finalizeEditorialPdf,
  formatCurrencyBR,
} from '../../utils/pdf';

interface DreTabProps {
  dre: ManagerialDreResult;
  periodLabel: string;
}

export const DreTab: React.FC<DreTabProps> = ({ dre, periodLabel }) => {
  const { settings } = useDb();
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  const toggleLine = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExportDrePdf = async () => {
    toast.info('Gerando DRE', 'Preparando Demonstrativo Gerencial em PDF...');
    try {
      const branding = resolvePdfBranding(settings);
      const logoAsset = await loadLogoWithDimensions(branding.logoUrl);
      const doc = await createEditorialPdfDoc();
      const todayIso = getTodayLocalIso();
      const code = `DRE-${todayIso.replace(/-/g, '')}`;
      const meta = {
        documentTypeLabel: 'DRE Gerencial',
        documentCode: code,
        issueDate: formatDateBR(todayIso),
        secondaryDateLabel: 'Período',
        secondaryDateValue: `${formatDateBR(dre.startDate)} a ${formatDateBR(dre.endDate)}`,
        statusLabel: dre.netResult >= 0 ? 'Lucro Estimado' : 'Prejuízo Estimado',
        statusTone: (dre.netResult >= 0 ? 'accent' : 'danger') as 'accent' | 'danger',
        subtitle: `Demonstrativo Gerencial do Resultado · ${periodLabel}`,
      };
      const onNewPage = () => drawEditorialHeader(doc, branding, meta, logoAsset, true);
      const startY = drawEditorialHeader(doc, branding, meta, logoAsset, false);

      const columns = [
        { header: '#', width: 12, align: 'center' as const },
        { header: 'Linha Gerencial', width: 108, align: 'left' as const, bold: true },
        { header: '% Receita Líq.', width: 26, align: 'right' as const },
        { header: 'Valor (R$)', width: 34, align: 'right' as const, bold: true },
      ];
      const rows = dre.lines.map((l) => [
        String(l.lineNumber),
        l.label,
        `${l.percentOfRevenue.toFixed(1)}%`,
        formatCurrencyBR(l.amount),
      ]);
      drawEditorialTable(doc, branding, columns, rows, startY, onNewPage);
      finalizeEditorialPdf(doc, branding, code);
      doc.save(`DRE_Gerencial_${todayIso}.pdf`);
      toast.success('DRE exportada!', `Arquivo DRE_Gerencial_${todayIso}.pdf salvo.`);
    } catch (e) {
      console.error('DRE PDF error', e);
      toast.error('Erro', 'Não foi possível gerar o PDF da DRE.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--fg)]">
            Demonstrativo Gerencial do Resultado — {periodLabel}
          </h3>
          <p className="text-xs text-[var(--fg-muted)] mt-0.5">
            {formatDateBR(dre.startDate)} até {formatDateBR(dre.endDate)} · Clique em uma linha com lançamentos para expandir e auditar sua composição.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={handleExportDrePdf} icon={<FileDown size={14} />}>
          Exportar DRE PDF
        </Button>
      </Card>

      {/* Anti-duplication transparency notices */}
      {dre.antiDuplicationNotes.length > 0 && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3.5 space-y-1 text-xs text-emerald-800 dark:text-emerald-300">
          <div className="font-bold flex items-center gap-1.5">
            <ShieldCheck size={14} /> Proteção contra duplicidade aplicada automaticamente:
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
            {dre.antiDuplicationNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 10-line Hierarchical Statement */}
      <MotionReveal delay={0.04}>
        <Card padding="none" className="overflow-hidden">
          <div className="divide-y divide-[var(--border-subtle)]">
            {dre.lines.map((line) => {
              const hasItems = line.items.length > 0;
              const isOpen = Boolean(expandedKeys[line.key]);
              return (
                <div key={line.key}>
                  <button
                    type="button"
                    disabled={!hasItems}
                    onClick={() => hasItems && toggleLine(line.key)}
                    className={`w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors ${
                      line.isTotal
                        ? 'bg-[var(--surface-subtle)] font-bold'
                        : 'hover:bg-[var(--table-hover)]'
                    } ${hasItems ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px] font-mono font-bold text-[var(--fg-muted)] flex items-center justify-center shrink-0">
                        {line.lineNumber}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs sm:text-sm ${line.isTotal ? 'font-bold text-[var(--fg)]' : 'font-medium text-[var(--fg-secondary)]'}`}>
                            {line.label}
                          </span>
                          {hasItems && (
                            <Badge variant="neutral" size="xs" className="font-mono">
                              {line.items.length}
                            </Badge>
                          )}
                        </div>
                        {line.hint && (
                          <p className="text-[11px] text-[var(--fg-muted)] font-normal hidden sm:block mt-0.5">
                            {line.hint}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 sm:gap-5 shrink-0">
                      <span className="text-[11px] font-mono text-[var(--fg-muted)] tabular-nums hidden min-[420px]:inline">
                        {formatPct(line.percentOfRevenue)}
                      </span>
                      <span
                        className={`text-sm sm:text-base font-mono font-bold tabular-nums min-w-[100px] text-right ${
                          line.tone === 'positive'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : line.tone === 'negative'
                              ? 'text-rose-600 dark:text-rose-400'
                              : line.tone === 'accent'
                                ? 'text-[var(--primary)]'
                                : 'text-[var(--fg)]'
                        }`}
                      >
                        {line.operator === '-' && line.amount > 0 ? '- ' : ''}
                        {formatBRL(line.amount)}
                      </span>
                      <span className="w-4 flex justify-center text-[var(--fg-subtle)]">
                        {hasItems ? (isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />) : null}
                      </span>
                    </div>
                  </button>

                  {hasItems && isOpen && (
                    <div className="bg-[var(--bg-canvas)]/60 border-t border-[var(--border-subtle)] px-4 sm:px-8 py-2.5 divide-y divide-[var(--border-subtle)]">
                      {line.items.map((it) => (
                        <div key={it.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-medium text-[var(--fg)] truncate">{it.label}</div>
                            <div className="text-[11px] text-[var(--fg-muted)]">
                              {it.source}
                              {it.date ? ` · ${formatDateBR(it.date)}` : ''}
                              {it.note ? ` · ${it.note}` : ''}
                            </div>
                          </div>
                          <span className="font-mono font-bold tabular-nums text-[var(--fg)] shrink-0">
                            {formatBRL(it.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </MotionReveal>

      {/* Non-operating destination section */}
      <Card padding="md" className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg-muted)] flex items-center gap-1.5">
              <Info size={13} /> Destinação do Resultado (Fora do Resultado Operacional)
            </h4>
            <p className="text-xs text-[var(--fg-muted)]">
              Estes valores reduzem o saldo em caixa, mas <strong>não</strong> são despesas operacionais do negócio.
            </p>
          </div>
          <span className="text-sm font-mono font-bold text-[var(--fg)] shrink-0">
            {formatBRL(dre.nonOperatingDraws.total)}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 flex items-center justify-between">
            <span className="text-[var(--fg-secondary)]">Distribuição de Lucros</span>
            <strong className="font-mono">{formatBRL(dre.nonOperatingDraws.profitDistribution)}</strong>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 flex items-center justify-between">
            <span className="text-[var(--fg-secondary)]">Retiradas Extraordinárias</span>
            <strong className="font-mono">{formatBRL(dre.nonOperatingDraws.extraordinaryWithdrawals)}</strong>
          </div>
        </div>
      </Card>
    </div>
  );
};
