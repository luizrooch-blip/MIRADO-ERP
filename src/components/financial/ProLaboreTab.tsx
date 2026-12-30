'use client';

import React, { useState } from 'react';
import {
  UserCheck,
  ShieldCheck,
  AlertTriangle,
  Plus,
  Trash2,
  Settings,
} from 'lucide-react';
import { useDb } from '../../context/DbContext';
import type { OwnerDrawKind } from '../../types/erp';
import { formatBRL, type ProLaboreAnalysis } from '../../utils/controllership';
import { formatDateBR, getTodayLocalIso } from '../../utils/date';
import { Card, Badge, Button, EmptyState, Modal, MotionReveal } from '../ui';
import { toast } from '../Toast';

interface ProLaboreTabProps {
  analysis: ProLaboreAnalysis;
}

const KIND_META: Record<OwnerDrawKind, { label: string; badge: 'info' | 'success' | 'warning'; note: string }> = {
  pro_labore: {
    label: 'Pró-labore',
    badge: 'info',
    note: 'Remuneração fixa pelo trabalho — entra como custo gerencial na DRE.',
  },
  profit_distribution: {
    label: 'Distribuição de Lucros',
    badge: 'success',
    note: 'Destinação do lucro líquido — impacta o caixa, NÃO é despesa operacional.',
  },
  extraordinary_withdrawal: {
    label: 'Retirada Extraordinária',
    badge: 'warning',
    note: 'Retirada eventual fora do planejamento — impacta o caixa, separada do pró-labore.',
  },
};

const inputClass =
  'w-full px-3.5 py-2.5 border border-[var(--input-border)] rounded-xl text-xs bg-[var(--input-bg)] text-[var(--fg)] focus:outline-hidden focus:ring-2 focus:ring-[var(--focus-ring)]';

export const ProLaboreTab: React.FC<ProLaboreTabProps> = ({ analysis }) => {
  const {
    ownerDraws,
    financialAccounts,
    financialSettings,
    addOwnerDraw,
    deleteOwnerDraw,
    updateFinancialSettings,
  } = useDb();

  const [configOpen, setConfigOpen] = useState(false);
  const [cfgPlanned, setCfgPlanned] = useState(String(financialSettings.plannedMonthlyProLabore || 0));
  const [cfgCharges, setCfgCharges] = useState(String(financialSettings.proLaboreChargesPercent || 0));
  const [cfgReserve, setCfgReserve] = useState(String(financialSettings.workingCapitalReserve || 0));

  const [drawOpen, setDrawOpen] = useState(false);
  const [drawKind, setDrawKind] = useState<OwnerDrawKind>('pro_labore');
  const [drawAmount, setDrawAmount] = useState('');
  const [drawCharges, setDrawCharges] = useState('0');
  const [drawDate, setDrawDate] = useState(() => getTodayLocalIso());
  const [drawAccountId, setDrawAccountId] = useState('');
  const [drawMethod, setDrawMethod] = useState('pix');
  const [drawNotes, setDrawNotes] = useState('');

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateFinancialSettings({
      plannedMonthlyProLabore: Math.max(0, parseFloat(cfgPlanned) || 0),
      proLaboreChargesPercent: Math.max(0, parseFloat(cfgCharges) || 0),
      workingCapitalReserve: Math.max(0, parseFloat(cfgReserve) || 0),
    });
    toast.success('Planejamento de pró-labore atualizado.');
    setConfigOpen(false);
  };

  const handleSaveDraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(drawAmount) || 0;
    const chg = drawKind === 'pro_labore' ? parseFloat(drawCharges) || 0 : 0;
    if (amt <= 0) {
      toast.error('Informe um valor válido.');
      return;
    }
    await addOwnerDraw({
      kind: drawKind,
      month: drawDate.slice(0, 7),
      plannedAmount: drawKind === 'pro_labore' ? analysis.plannedAmount : 0,
      amount: amt,
      chargesAmount: chg,
      date: drawDate,
      accountId: drawAccountId || undefined,
      paymentMethod: drawMethod,
      status: 'paid',
      notes: drawNotes.trim(),
    });
    toast.success(`${KIND_META[drawKind].label} registrado e refletido na carteira!`);
    setDrawOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header action strip */}
      <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-bold text-[var(--fg)] flex items-center gap-2">
            <UserCheck size={16} className="text-[var(--primary)]" />
            Pró-labore, Distribuição de Lucros &amp; Retiradas ({analysis.month})
          </h3>
          <p className="text-xs text-[var(--fg-muted)]">
            Separa remuneração fixa do proprietário de lucros distribuídos e retiradas extraordinárias.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            icon={<Settings size={14} />}
            onClick={() => {
              setCfgPlanned(String(financialSettings.plannedMonthlyProLabore || 0));
              setCfgCharges(String(financialSettings.proLaboreChargesPercent || 0));
              setCfgReserve(String(financialSettings.workingCapitalReserve || 0));
              setConfigOpen(true);
            }}
          >
            Planejar Pró-labore
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Plus size={14} />}
            onClick={() => {
              setDrawKind('pro_labore');
              setDrawAmount(analysis.pendingProLabore > 0 ? analysis.pendingProLabore.toFixed(2) : '');
              setDrawCharges('0');
              setDrawDate(getTodayLocalIso());
              setDrawAccountId(financialAccounts.find((a) => a.isDefault)?.id || financialAccounts[0]?.id || '');
              setDrawNotes('');
              setDrawOpen(true);
            }}
          >
            Registrar Retirada
          </Button>
        </div>
      </Card>

      {/* Safe withdrawal ceiling banner */}
      <Card
        tone={analysis.isProLaboreSafe ? 'lime' : 'amber'}
        padding="md"
        className="flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          {analysis.isProLaboreSafe ? (
            <ShieldCheck size={22} className="text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle size={22} className="text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider opacity-80">
              Quanto pode ser retirado com segurança agora
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums">
              {formatBRL(analysis.maxSafeWithdrawal)}
            </div>
            <p className="text-xs opacity-80">
              Calculado como: Saldo disponível − Compromissos 30d ({formatBRL(analysis.commitmentsNext30d)}) − Capital de giro ({formatBRL(analysis.workingCapitalReserve)}).
            </p>
          </div>
        </div>
        <div className="text-xs font-semibold">
          {analysis.isProLaboreSafe ? (
            <span>Pró-labore pendente cabe no caixa com segurança.</span>
          ) : (
            <span>Atenção: pró-labore pendente ({formatBRL(analysis.pendingProLabore)}) excede o teto seguro.</span>
          )}
        </div>
      </Card>

      {/* KPI Cards */}
      <MotionReveal delay={0.04} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Card padding="md">
          <span className="text-[11px] text-[var(--fg-muted)] font-semibold">Pró-labore Planejado</span>
          <div className="text-lg font-bold font-mono mt-1">{formatBRL(analysis.plannedAmount)}</div>
          <span className="text-[10px] text-[var(--fg-subtle)]">Encargos est.: {formatBRL(analysis.plannedCharges)}</span>
        </Card>
        <Card padding="md">
          <span className="text-[11px] text-[var(--fg-muted)] font-semibold">Pró-labore Retirado</span>
          <div className="text-lg font-bold font-mono text-[var(--primary)] mt-1">{formatBRL(analysis.withdrawnProLabore)}</div>
          <span className="text-[10px] text-[var(--fg-subtle)]">Encargos pagos: {formatBRL(analysis.withdrawnCharges)}</span>
        </Card>
        <Card padding="md">
          <span className="text-[11px] text-[var(--fg-muted)] font-semibold">Pró-labore Pendente</span>
          <div className="text-lg font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">{formatBRL(analysis.pendingProLabore)}</div>
        </Card>
        <Card padding="md">
          <span className="text-[11px] text-[var(--fg-muted)] font-semibold">Distribuição de Lucros</span>
          <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">{formatBRL(analysis.profitDistributions)}</div>
          <span className="text-[10px] text-[var(--fg-subtle)]">Fora da despesa operacional</span>
        </Card>
        <Card padding="md">
          <span className="text-[11px] text-[var(--fg-muted)] font-semibold">Retiradas Extraordinárias</span>
          <div className="text-lg font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">{formatBRL(analysis.extraordinaryWithdrawals)}</div>
          <span className="text-[10px] text-[var(--fg-subtle)]">Separadas do resultado</span>
        </Card>
      </MotionReveal>

      {/* History Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border)]">
          <h4 className="text-sm font-bold text-[var(--fg)]">Histórico de Retiradas</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[11px] font-bold text-[var(--fg-muted)] uppercase">
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4">Competência</th>
                <th className="py-3 px-4">Natureza</th>
                <th className="py-3 px-4">Observação</th>
                <th className="py-3 px-4 text-right">Valor</th>
                <th className="py-3 px-4 text-right">Encargos</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {ownerDraws.map((d) => (
                <tr key={d.id} className="hover:bg-[var(--table-hover)]">
                  <td className="py-3 px-4 font-mono whitespace-nowrap">{formatDateBR(d.date)}</td>
                  <td className="py-3 px-4 font-mono">{d.month}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <Badge variant={KIND_META[d.kind].badge} size="xs">{KIND_META[d.kind].label}</Badge>
                  </td>
                  <td className="py-3 px-4 text-[var(--fg-muted)]">{d.notes || '—'}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">{formatBRL(d.amount)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--fg-muted)]">{formatBRL(d.chargesAmount || 0)}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        deleteOwnerDraw(d.id);
                        toast.success('Retirada estornada/removida.');
                      }}
                      className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {ownerDraws.length === 0 && (
          <div className="p-8">
            <EmptyState
              icon={<UserCheck size={26} />}
              title="Nenhuma retirada registrada"
              description="Configure seu pró-labore mensal planejado e registre suas retiradas com clareza sobre o impacto no caixa."
              actionLabel="Registrar Retirada"
              onAction={() => setDrawOpen(true)}
            />
          </div>
        )}
      </Card>

      {/* Modal: Plan */}
      <Modal isOpen={configOpen} onClose={() => setConfigOpen(false)} title="Planejar Pró-labore & Capital de Giro" size="sm">
        <form onSubmit={handleSaveConfig} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Pró-labore Mensal Planejado (R$)</label>
            <input type="number" step="0.01" min="0" value={cfgPlanned} onChange={(e) => setCfgPlanned(e.target.value)} className={`${inputClass} font-mono`} />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Encargos sobre Pró-labore (%)</label>
            <input type="number" step="0.1" min="0" max="100" value={cfgCharges} onChange={(e) => setCfgCharges(e.target.value)} className={`${inputClass} font-mono`} />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Reserva Mínima de Capital de Giro (R$)</label>
            <input type="number" step="0.01" min="0" value={cfgReserve} onChange={(e) => setCfgReserve(e.target.value)} className={`${inputClass} font-mono`} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setConfigOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary">Salvar Planejamento</Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Draw */}
      <Modal isOpen={drawOpen} onClose={() => setDrawOpen(false)} title="Registrar Retirada do Proprietário" size="md">
        <form onSubmit={handleSaveDraw} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--fg-secondary)]">Natureza da Retirada *</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['pro_labore', 'profit_distribution', 'extraordinary_withdrawal'] as OwnerDrawKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setDrawKind(k)}
                  className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                    drawKind === k
                      ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)]'
                      : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--fg-muted)]'
                  }`}
                >
                  {KIND_META[k].label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--fg-muted)]">{KIND_META[drawKind].note}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Valor (R$) *</label>
              <input type="number" step="0.01" min="0.01" required value={drawAmount} onChange={(e) => setDrawAmount(e.target.value)} className={`${inputClass} font-mono`} />
            </div>
            {drawKind === 'pro_labore' && (
              <div>
                <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Encargos (R$)</label>
                <input type="number" step="0.01" min="0" value={drawCharges} onChange={(e) => setDrawCharges(e.target.value)} className={`${inputClass} font-mono`} />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Data *</label>
              <input type="date" required value={drawDate} onChange={(e) => setDrawDate(e.target.value)} className={inputClass} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Carteira de Origem</label>
              <select value={drawAccountId} onChange={(e) => setDrawAccountId(e.target.value)} className={inputClass}>
                <option value="">Sem carteira vinculada</option>
                {financialAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Forma</label>
              <select value={drawMethod} onChange={(e) => setDrawMethod(e.target.value)} className={inputClass}>
                <option value="pix">PIX</option>
                <option value="bank_transfer">Transferência</option>
                <option value="cash">Dinheiro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Observação</label>
            <input type="text" placeholder="Referência ou justificativa..." value={drawNotes} onChange={(e) => setDrawNotes(e.target.value)} className={inputClass} />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setDrawOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary">Confirmar Retirada</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
