'use client';

import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  AlertTriangle,
  Layers,
  Tag,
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
import { useDb } from '../../context/DbContext';
import type {
  CostBehavior,
  FinancialCategory,
  FinancialCategoryGroup,
  FinancialLossType,
  FinancialRecurrence,
} from '../../types/erp';
import {
  CATEGORY_GROUP_META,
  LOSS_TYPE_LABELS,
  classifyTransaction,
  collectPeriodLosses,
  formatBRL,
  isDateInRange,
  isRealMonetaryFlow,
  type PeriodRange,
} from '../../utils/controllership';
import { formatDateBR, getTodayLocalIso } from '../../utils/date';
import { Card, Badge, Button, EmptyState, Modal, MotionReveal } from '../ui';
import { toast } from '../Toast';

interface CostsLossesTabProps {
  period: PeriodRange;
}

const EDITABLE_GROUPS: FinancialCategoryGroup[] = [
  'direct_cost',
  'indirect_cost',
  'admin_expense',
  'commercial_expense',
  'financial_expense',
  'loss',
  'pro_labore',
  'tax',
];

const RECURRENCE_LABELS: Record<FinancialRecurrence, string> = {
  none: 'Única',
  weekly: 'Semanal',
  monthly: 'Mensal',
  quarterly: 'Trimestral',
  yearly: 'Anual',
};

const inputClass =
  'w-full px-3.5 py-2.5 border border-[var(--input-border)] rounded-xl text-xs bg-[var(--input-bg)] text-[var(--fg)] focus:outline-hidden focus:ring-2 focus:ring-[var(--focus-ring)]';

export const CostsLossesTab: React.FC<CostsLossesTabProps> = ({ period }) => {
  const {
    financialCategories,
    transactions,
    inventory,
    products,
    financialLosses,
    addFinancialCategory,
    updateFinancialCategory,
    deleteFinancialCategory,
    addFinancialLoss,
    deleteFinancialLoss,
  } = useDb();

  const [subTab, setSubTab] = useState<'overview' | 'categories' | 'losses'>('overview');

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<FinancialCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catGroup, setCatGroup] = useState<FinancialCategoryGroup>('indirect_cost');
  const [catBehavior, setCatBehavior] = useState<CostBehavior>('fixed');
  const [catRecurrence, setCatRecurrence] = useState<FinancialRecurrence>('monthly');

  // Loss modal
  const [lossModalOpen, setLossModalOpen] = useState(false);
  const [lossDate, setLossDate] = useState(() => getTodayLocalIso());
  const [lossType, setLossType] = useState<FinancialLossType>('waste');
  const [lossItemId, setLossItemId] = useState('');
  const [lossProductId, setLossProductId] = useState('');
  const [lossQty, setLossQty] = useState('1');
  const [lossUnitCost, setLossUnitCost] = useState('');
  const [lossReason, setLossReason] = useState('');

  const periodLosses = useMemo(
    () =>
      collectPeriodLosses({
        inventory,
        lossRecords: financialLosses,
        startDate: period.startDate,
        endDate: period.endDate,
      }),
    [inventory, financialLosses, period.startDate, period.endDate]
  );

  const groupTotals = useMemo(() => {
    const totals = new Map<FinancialCategoryGroup, number>();
    let fixedTotal = 0;
    let variableTotal = 0;

    transactions.forEach((tx) => {
      if (!isRealMonetaryFlow(tx) || tx.type !== 'expense') return;
      if (!isDateInRange(tx.date, period.startDate, period.endDate)) return;
      const { group, behavior } = classifyTransaction(tx, financialCategories);
      if (group === 'revenue' || group === 'transfer' || group === 'adjustment') return;
      const val = Number(tx.value) || 0;
      totals.set(group, (totals.get(group) || 0) + val);
      if (group !== 'profit_distribution' && group !== 'extraordinary_withdrawal') {
        if (behavior === 'fixed') fixedTotal += val;
        else variableTotal += val;
      }
    });

    const lossSum = periodLosses.reduce((s, l) => s + (Number(l.totalCost) || 0), 0);
    if (lossSum > 0) {
      totals.set('loss', (totals.get('loss') || 0) + lossSum);
      variableTotal += lossSum;
    }

    const chart = EDITABLE_GROUPS.map((g) => ({
      group: g,
      label: CATEGORY_GROUP_META[g].shortLabel,
      valor: Number((totals.get(g) || 0).toFixed(2)),
    }));

    return { totals, chart, fixedTotal, variableTotal, lossSum };
  }, [transactions, financialCategories, periodLosses, period.startDate, period.endDate]);

  const openNewCategory = (g: FinancialCategoryGroup = 'indirect_cost') => {
    setEditingCat(null);
    setCatName('');
    setCatGroup(g);
    setCatBehavior(g === 'direct_cost' || g === 'loss' || g === 'commercial_expense' ? 'variable' : 'fixed');
    setCatRecurrence('none');
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: FinancialCategory) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatGroup(cat.group);
    setCatBehavior(cat.behavior);
    setCatRecurrence(cat.defaultRecurrence || 'none');
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      toast.error('Informe o nome da categoria.');
      return;
    }
    if (editingCat) {
      await updateFinancialCategory(editingCat.id, {
        name: catName.trim(),
        group: catGroup,
        behavior: catBehavior,
        defaultRecurrence: catRecurrence,
      });
      toast.success('Categoria atualizada.');
    } else {
      await addFinancialCategory({
        name: catName.trim(),
        group: catGroup,
        behavior: catBehavior,
        defaultRecurrence: catRecurrence,
        isActive: true,
        isSystem: false,
      });
      toast.success('Categoria adicionada ao plano gerencial.');
    }
    setCatModalOpen(false);
  };

  const handleSaveLoss = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(lossQty) || 0;
    const unitCost = parseFloat(lossUnitCost) || 0;
    if (qty <= 0 || unitCost <= 0 || !lossReason.trim()) {
      toast.error('Preencha quantidade, custo unitário e motivo da perda.');
      return;
    }
    const mat = inventory.find((i) => i.id === lossItemId);
    const prod = products.find((p) => p.id === lossProductId);
    await addFinancialLoss({
      date: lossDate,
      lossType,
      sourceModule: 'production',
      inventoryItemId: mat?.id,
      inventoryItemName: mat?.name,
      productId: prod?.id,
      productName: prod?.name,
      quantity: qty,
      unitCost,
      totalCost: qty * unitCost,
      reason: lossReason.trim(),
    });
    toast.success('Perda/retrabalho registrado na controladoria!');
    setLossModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-[var(--surface-subtle)] p-1 rounded-xl border border-[var(--border)]">
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'overview' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-xs border border-[var(--border)]' : 'text-[var(--fg-muted)]'
            }`}
          >
            Visão por Grupo
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'categories' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-xs border border-[var(--border)]' : 'text-[var(--fg-muted)]'
            }`}
          >
            Categorias Editáveis
          </button>
          <button
            type="button"
            onClick={() => setSubTab('losses')}
            className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'losses' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-xs border border-[var(--border)]' : 'text-[var(--fg-muted)]'
            }`}
          >
            Perdas &amp; Retrabalho ({periodLosses.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setLossModalOpen(true)} icon={<AlertTriangle size={14} />}>
            Registrar Perda
          </Button>
          <Button size="sm" variant="primary" onClick={() => openNewCategory()} icon={<Plus size={14} />}>
            Nova Categoria
          </Button>
        </div>
      </div>

      {/* Subtab 1: Overview */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          <MotionReveal delay={0.03} className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <Card tone="amber" padding="md">
              <span className="text-xs font-semibold opacity-80">Custos &amp; Despesas Fixas</span>
              <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatBRL(groupTotals.fixedTotal)}</div>
              <span className="text-[11px] opacity-70">Estrutura recorrente (aluguel, sistemas, pró-labore...)</span>
            </Card>
            <Card tone="sky" padding="md">
              <span className="text-xs font-semibold opacity-80">Custos &amp; Despesas Variáveis</span>
              <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatBRL(groupTotals.variableTotal)}</div>
              <span className="text-[11px] opacity-70">Oscilam com o volume de produção e vendas</span>
            </Card>
            <Card tone="rose" padding="md">
              <span className="text-xs font-semibold opacity-80">Perdas &amp; Retrabalho</span>
              <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatBRL(groupTotals.lossSum)}</div>
              <span className="text-[11px] opacity-70">{periodLosses.length} ocorrência(s) no período</span>
            </Card>
          </MotionReveal>

          <Card padding="md" className="space-y-3">
            <h3 className="text-sm font-bold text-[var(--fg)] flex items-center gap-2">
              <Layers size={15} className="text-[var(--primary)]" />
              Distribuição de Custos e Despesas ({period.label})
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groupTotals.chart} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--fg-subtle)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--fg-subtle)' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                  <Tooltip
                    formatter={(v: unknown) => [formatBRL(Number(v)), 'Total']}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid var(--border)',
                      backgroundColor: 'var(--popover)',
                      color: 'var(--popover-fg)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="valor" name="Total" fill="#2D5BE3" radius={[6, 6, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {EDITABLE_GROUPS.map((g) => {
              const meta = CATEGORY_GROUP_META[g];
              const total = groupTotals.totals.get(g) || 0;
              return (
                <Card key={g} padding="sm" className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--fg)]">{meta.shortLabel}</span>
                    <button
                      type="button"
                      onClick={() => openNewCategory(g)}
                      className="text-[10px] font-bold text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      + cat.
                    </button>
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[var(--fg)]">{formatBRL(total)}</div>
                  <p className="text-[11px] text-[var(--fg-muted)] line-clamp-2">{meta.description}</p>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Subtab 2: Editable Categories */}
      {subTab === 'categories' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {EDITABLE_GROUPS.map((g) => {
            const meta = CATEGORY_GROUP_META[g];
            const cats = financialCategories.filter((c) => c.group === g);
            return (
              <Card key={g} padding="md" className="space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                  <div>
                    <h4 className="text-xs font-bold text-[var(--fg)] uppercase tracking-wider flex items-center gap-1.5">
                      <Tag size={12} className="text-[var(--primary)]" />
                      {meta.label}
                    </h4>
                  </div>
                  <Button size="xs" variant="outline" onClick={() => openNewCategory(g)} icon={<Plus size={12} />}>
                    Adicionar
                  </Button>
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {cats.map((cat) => (
                    <div key={cat.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--fg)] truncate block">{cat.name}</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Badge variant={cat.behavior === 'fixed' ? 'warning' : 'info'} size="xs">
                            {cat.behavior === 'fixed' ? 'Fixo' : 'Variável'}
                          </Badge>
                          {cat.defaultRecurrence && cat.defaultRecurrence !== 'none' && (
                            <Badge variant="neutral" size="xs">
                              {RECURRENCE_LABELS[cat.defaultRecurrence]}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCategory(cat)}
                          className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer"
                          title="Editar"
                        >
                          <Edit3 size={13} />
                        </button>
                        {!cat.isSystem && (
                          <button
                            type="button"
                            onClick={() => {
                              deleteFinancialCategory(cat.id);
                              toast.success('Categoria removida.');
                            }}
                            className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                            title="Remover"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {cats.length === 0 && (
                    <p className="py-3 text-xs text-[var(--fg-muted)]">Nenhuma categoria cadastrada neste grupo.</p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Subtab 3: Losses & Rework */}
      {subTab === 'losses' && (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[11px] font-bold text-[var(--fg-muted)] uppercase">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Tipo</th>
                  <th className="py-3 px-4">Origem</th>
                  <th className="py-3 px-4">Item / Produto</th>
                  <th className="py-3 px-4">Motivo</th>
                  <th className="py-3 px-4 text-right">Qtd.</th>
                  <th className="py-3 px-4 text-right">Custo Total</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {periodLosses.map((l) => (
                  <tr key={l.id} className="hover:bg-[var(--table-hover)]">
                    <td className="py-3 px-4 font-mono whitespace-nowrap">{formatDateBR(l.date)}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Badge variant="danger" size="xs">{LOSS_TYPE_LABELS[l.lossType]}</Badge>
                    </td>
                    <td className="py-3 px-4 text-[var(--fg-muted)] capitalize">{l.sourceModule}</td>
                    <td className="py-3 px-4 font-medium text-[var(--fg)]">{l.inventoryItemName || l.productName || '—'}</td>
                    <td className="py-3 px-4 text-[var(--fg-muted)] max-w-[220px] truncate">{l.reason}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{l.quantity}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      {formatBRL(l.totalCost)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!l.id.startsWith('inv_loss_') && (
                        <button
                          type="button"
                          onClick={() => {
                            deleteFinancialLoss(l.id);
                            toast.success('Registro de perda removido.');
                          }}
                          className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {periodLosses.length === 0 && (
            <div className="p-8">
              <EmptyState
                icon={<AlertTriangle size={26} />}
                title="Nenhuma perda registrada no período"
                description="Perdas lançadas no Estoque de Insumos são importadas automaticamente. Você também pode registrar desperdícios e retrabalho de produção manualmente."
                actionLabel="Registrar Perda / Retrabalho"
                onAction={() => setLossModalOpen(true)}
              />
            </div>
          )}
        </Card>
      )}

      {/* Modal: Category */}
      <Modal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? 'Editar Categoria Gerencial' : 'Nova Categoria Gerencial'}
        size="sm"
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Nome da Categoria *</label>
            <input type="text" required value={catName} onChange={(e) => setCatName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Grupo</label>
            <select value={catGroup} onChange={(e) => setCatGroup(e.target.value as FinancialCategoryGroup)} className={inputClass}>
              {EDITABLE_GROUPS.map((g) => (
                <option key={g} value={g}>{CATEGORY_GROUP_META[g].label}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Classificação</label>
              <select value={catBehavior} onChange={(e) => setCatBehavior(e.target.value as CostBehavior)} className={inputClass}>
                <option value="fixed">Fixo</option>
                <option value="variable">Variável</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Recorrência</label>
              <select value={catRecurrence} onChange={(e) => setCatRecurrence(e.target.value as FinancialRecurrence)} className={inputClass}>
                {Object.entries(RECURRENCE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setCatModalOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary">Salvar</Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Manual Loss / Rework */}
      <Modal
        isOpen={lossModalOpen}
        onClose={() => setLossModalOpen(false)}
        title="Registrar Perda / Desperdício / Retrabalho"
        size="md"
      >
        <form onSubmit={handleSaveLoss} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Data *</label>
              <input type="date" required value={lossDate} onChange={(e) => setLossDate(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Tipo *</label>
              <select value={lossType} onChange={(e) => setLossType(e.target.value as FinancialLossType)} className={inputClass}>
                {Object.entries(LOSS_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Insumo (opcional)</label>
              <select
                value={lossItemId}
                onChange={(e) => {
                  setLossItemId(e.target.value);
                  const mat = inventory.find((i) => i.id === e.target.value);
                  if (mat && !lossUnitCost) setLossUnitCost(String(mat.averageCost || mat.unitValue || 0));
                }}
                className={inputClass}
              >
                <option value="">Nenhum insumo específico</option>
                {inventory.filter((i) => !i.isDeleted).map((i) => (
                  <option key={i.id} value={i.id}>{i.name} ({formatBRL(i.averageCost || i.unitValue)})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Produto afetado (opcional)</label>
              <select value={lossProductId} onChange={(e) => setLossProductId(e.target.value)} className={inputClass}>
                <option value="">Nenhum produto específico</option>
                {products.filter((p) => !p.isDeleted).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Quantidade *</label>
              <input type="number" step="0.01" min="0.01" required value={lossQty} onChange={(e) => setLossQty(e.target.value)} className={`${inputClass} font-mono`} />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Custo Unitário (R$) *</label>
              <input type="number" step="0.01" min="0.01" required value={lossUnitCost} onChange={(e) => setLossUnitCost(e.target.value)} className={`${inputClass} font-mono`} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Motivo / Causa *</label>
            <textarea rows={2} required placeholder="Ex: Cordão rompeu na montagem final" value={lossReason} onChange={(e) => setLossReason(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setLossModalOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary">Salvar Perda</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
