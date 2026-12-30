'use client';

import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Plus,
  ArrowLeftRight,
  SlidersHorizontal,
  Search,
  CheckCircle2,
  RotateCcw,
  Landmark,
  Banknote,
  Smartphone,
  CreditCard,
  Trash2,
  Edit3,
  Lock,
  TrendingUp,
} from 'lucide-react';
import { useDb } from '../../context/DbContext';
import {
  type FinancialAccountType,
  type FinancialCategoryGroup,
  type FinancialTransaction,
  type TransactionType,
} from '../../types/erp';
import {
  CATEGORY_GROUP_META,
  formatBRL,
  formatPaymentMethodLabel,
  isReversedTransaction,
  isTransferTransaction,
  type WalletSummary,
} from '../../utils/controllership';
import { formatDateBR, getTodayLocalIso, parseLocalDate } from '../../utils/date';
import { Button, Badge, Card, EmptyState, Modal, ConfirmDialog, MotionReveal } from '../ui';
import { Pagination } from '../Pagination';
import { toast } from '../Toast';

interface WalletTabProps {
  walletSummary: WalletSummary;
  onExportPdf?: () => void;
}

const inputClass =
  'w-full px-3.5 py-2.5 border border-[var(--input-border)] rounded-xl text-xs bg-[var(--input-bg)] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-hidden focus:ring-2 focus:ring-[var(--focus-ring)] focus:border-[var(--primary)] transition-colors';

const ACCOUNT_TYPE_META: Record<FinancialAccountType, { label: string; icon: React.ReactNode }> = {
  cash: { label: 'Caixa Físico', icon: <Banknote size={15} /> },
  checking: { label: 'Conta Corrente', icon: <Landmark size={15} /> },
  savings: { label: 'Poupança / Reserva', icon: <Landmark size={15} /> },
  digital_wallet: { label: 'Carteira Digital / PIX', icon: <Smartphone size={15} /> },
  card_settlement: { label: 'Maquininha / Cartão', icon: <CreditCard size={15} /> },
  other: { label: 'Outra Conta', icon: <Wallet size={15} /> },
};

export const WalletTab: React.FC<WalletTabProps> = ({ walletSummary, onExportPdf }) => {
  const {
    financialAccounts,
    financialCategories,
    transactions,
    addFinancialAccount,
    updateFinancialAccount,
    deleteFinancialAccount,
    addTransaction,
    transferBetweenAccounts,
    reverseTransaction,
    reconcileTransaction,
  } = useDb();

  // Filters
  const [search, setSearch] = useState('');
  const [filterAccount, setFilterAccount] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterMethod, setFilterMethod] = useState('all');
  const [filterDateStart, setFilterDateStart] = useState('');
  const [filterDateEnd, setFilterDateEnd] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Modals
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<FinancialAccountType>('cash');
  const [accInstitution, setAccInstitution] = useState('');
  const [accInitialBalance, setAccInitialBalance] = useState('0');
  const [accInitialDate, setAccInitialDate] = useState(() => getTodayLocalIso());
  const [accDefault, setAccDefault] = useState(false);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txMode, setTxMode] = useState<'entry' | 'adjustment'>('entry');
  const [txType, setTxType] = useState<TransactionType>('income');
  const [txCategory, setTxCategory] = useState('');
  const [txAccountId, setTxAccountId] = useState('');
  const [txContact, setTxContact] = useState('');
  const [txValue, setTxValue] = useState('');
  const [txDate, setTxDate] = useState(() => getTodayLocalIso());
  const [txMethod, setTxMethod] = useState('pix');
  const [txNotes, setTxNotes] = useState('');

  const [transferOpen, setTransferOpen] = useState(false);
  const [trFrom, setTrFrom] = useState('');
  const [trTo, setTrTo] = useState('');
  const [trAmount, setTrAmount] = useState('');
  const [trDate, setTrDate] = useState(() => getTodayLocalIso());
  const [trNotes, setTrNotes] = useState('');

  const [reverseTarget, setReverseTarget] = useState<FinancialTransaction | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [deleteAccTarget, setDeleteAccTarget] = useState<{ id: string; name: string } | null>(null);

  const accountNameMap = useMemo(() => {
    const m = new Map<string, string>();
    financialAccounts.forEach((a) => m.set(a.id, a.name));
    return m;
  }, [financialAccounts]);

  const filteredTx = useMemo(() => {
    return transactions
      .filter((t) => {
        if (t.isDeleted) return false;
        if (filterAccount !== 'all' && t.accountId !== filterAccount) return false;
        if (filterCategory !== 'all' && t.category !== filterCategory) return false;
        if (filterMethod !== 'all' && (t.paymentMethod || '').toLowerCase() !== filterMethod.toLowerCase()) return false;
        if (filterDateStart && t.date < filterDateStart) return false;
        if (filterDateEnd && t.date > filterDateEnd) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const hit =
            (t.category || '').toLowerCase().includes(q) ||
            (t.contactName || '').toLowerCase().includes(q) ||
            (t.notes || '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => (parseLocalDate(b.date)?.getTime() || 0) - (parseLocalDate(a.date)?.getTime() || 0));
  }, [transactions, filterAccount, filterCategory, filterMethod, filterDateStart, filterDateEnd, search]);

  const paginatedTx = useMemo(() => {
    const s = (currentPage - 1) * itemsPerPage;
    return filteredTx.slice(s, s + itemsPerPage);
  }, [filteredTx, currentPage, itemsPerPage]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => {
      if (!t.isDeleted && t.category) set.add(t.category);
    });
    return Array.from(set).sort();
  }, [transactions]);

  const openNewAccount = () => {
    setEditingAccountId(null);
    setAccName('');
    setAccType('cash');
    setAccInstitution('');
    setAccInitialBalance('0');
    setAccInitialDate(getTodayLocalIso());
    setAccDefault(financialAccounts.length === 0);
    setAccountModalOpen(true);
  };

  const openEditAccount = (id: string) => {
    const acc = financialAccounts.find((a) => a.id === id);
    if (!acc) return;
    setEditingAccountId(id);
    setAccName(acc.name);
    setAccType(acc.type);
    setAccInstitution(acc.institution || '');
    setAccInitialBalance(String(acc.initialBalance || 0));
    setAccInitialDate(acc.initialBalanceDate || getTodayLocalIso());
    setAccDefault(Boolean(acc.isDefault));
    setAccountModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) {
      toast.error('Informe o nome da carteira/conta.');
      return;
    }
    const initBal = parseFloat(accInitialBalance) || 0;
    if (editingAccountId) {
      await updateFinancialAccount(editingAccountId, {
        name: accName.trim(),
        type: accType,
        institution: accInstitution.trim() || undefined,
        initialBalance: initBal,
        initialBalanceDate: accInitialDate,
        isDefault: accDefault,
      });
      toast.success('Carteira atualizada com sucesso!');
    } else {
      await addFinancialAccount({
        name: accName.trim(),
        type: accType,
        institution: accInstitution.trim() || undefined,
        initialBalance: initBal,
        initialBalanceDate: accInitialDate,
        isDefault: accDefault,
        isActive: true,
      });
      toast.success('Carteira cadastrada com sucesso!');
    }
    setAccountModalOpen(false);
  };

  const openTxModal = (mode: 'entry' | 'adjustment', type: TransactionType) => {
    setTxMode(mode);
    setTxType(type);
    const defaultCat =
      mode === 'adjustment'
        ? 'Ajuste de Saldo'
        : type === 'income'
          ? financialCategories.find((c) => c.group === 'revenue')?.name || 'Venda de Terço'
          : financialCategories.find((c) => c.group === 'direct_cost')?.name || 'Matérias-primas';
    setTxCategory(defaultCat);
    setTxAccountId(financialAccounts.find((a) => a.isDefault)?.id || financialAccounts[0]?.id || '');
    setTxContact('');
    setTxValue('');
    setTxDate(getTodayLocalIso());
    setTxMethod('pix');
    setTxNotes('');
    setTxModalOpen(true);
  };

  const handleSaveTx = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(txValue);
    if (isNaN(val) || val <= 0) {
      toast.error('Informe um valor válido.');
      return;
    }
    if (txMode === 'adjustment' && !txNotes.trim()) {
      toast.error('Descreva o motivo do ajuste para manter a rastreabilidade.');
      return;
    }
    const matchedCat = financialCategories.find((c) => c.name === txCategory);
    const group: FinancialCategoryGroup =
      txMode === 'adjustment'
        ? 'adjustment'
        : matchedCat?.group || (txType === 'income' ? 'revenue' : 'admin_expense');

    addTransaction({
      type: txType,
      movementKind: txMode === 'adjustment' ? 'adjustment' : txType === 'income' ? 'revenue' : 'expense',
      isAdjustment: txMode === 'adjustment',
      category: txCategory || (txMode === 'adjustment' ? 'Ajuste de Saldo' : 'Geral'),
      categoryGroup: group,
      costBehavior: matchedCat?.behavior,
      accountId: txAccountId || undefined,
      contactName: txContact.trim() || (txMode === 'adjustment' ? 'Ajuste Interno' : txType === 'income' ? 'Cliente' : 'Fornecedor'),
      value: val,
      date: txDate,
      paymentMethod: txMethod,
      notes: txNotes.trim(),
      status: 'posted',
      reconciled: txMode === 'adjustment',
    });
    toast.success(txMode === 'adjustment' ? 'Ajuste identificado registrado!' : 'Movimentação registrada na carteira!');
    setTxModalOpen(false);
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await transferBetweenAccounts({
      fromAccountId: trFrom,
      toAccountId: trTo,
      amount: parseFloat(trAmount) || 0,
      date: trDate,
      notes: trNotes,
    });
    if (!res.success) {
      toast.error(res.error || 'Não foi possível transferir.');
      return;
    }
    toast.success('Transferência registrada! Não afeta receitas nem despesas.');
    setTransferOpen(false);
  };

  const handleConfirmReverse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    if (!reverseReason.trim()) {
      toast.error('Informe o motivo do estorno.');
      return;
    }
    const res = reverseTransaction(reverseTarget.id, reverseReason);
    if (!res.success) {
      toast.error(res.error || 'Erro ao estornar.');
      return;
    }
    toast.success('Estorno registrado com histórico e rastreabilidade!');
    setReverseTarget(null);
    setReverseReason('');
  };

  return (
    <div className="space-y-6">
      {/* 4 distinct balance cards */}
      <MotionReveal delay={0.03} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <Card tone="sky" padding="md" className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold opacity-80">
            <span>1. Saldo Atual Registrado</span>
            <Wallet size={16} />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatBRL(walletSummary.recordedBalance)}</div>
          <p className="text-[11px] opacity-75">Saldo inicial + entradas − saídas efetivadas</p>
        </Card>

        <Card tone={walletSummary.availableBalance >= 0 ? 'lime' : 'rose'} padding="md" className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold opacity-80">
            <span>2. Saldo Disponível</span>
            <CheckCircle2 size={16} />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatBRL(walletSummary.availableBalance)}</div>
          <p className="text-[11px] opacity-75">Vendas não recebidas não entram aqui</p>
        </Card>

        <Card tone="amber" padding="md" className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold opacity-80">
            <span>3. Valores Comprometidos</span>
            <Lock size={16} />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatBRL(walletSummary.committedBalance)}</div>
          <p className="text-[11px] opacity-75">
            Vencidas ({formatBRL(walletSummary.overduePayablesTotal)}) + próximas + pró-labore
          </p>
        </Card>

        <Card tone="lavender" padding="md" className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold opacity-80">
            <span>4. Saldo Projetado</span>
            <TrendingUp size={16} />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatBRL(walletSummary.projectedBalance)}</div>
          <p className="text-[11px] opacity-75">
            + A receber ({formatBRL(walletSummary.openReceivablesTotal)}) − A pagar ({formatBRL(walletSummary.openPayablesTotal)})
          </p>
        </Card>
      </MotionReveal>

      {/* Accounts / Wallets grid */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--fg)]">Contas e Carteiras do Ateliê</h3>
            <p className="text-xs text-[var(--fg-muted)]">
              Transferências internas movimentam os saldos entre contas sem gerar receita ou despesa.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {financialAccounts.length >= 2 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setTrFrom(financialAccounts[0]?.id || '');
                  setTrTo(financialAccounts[1]?.id || '');
                  setTrAmount('');
                  setTrNotes('');
                  setTransferOpen(true);
                }}
                icon={<ArrowLeftRight size={14} />}
              >
                Transferir
              </Button>
            )}
            <Button size="sm" variant="primary" onClick={openNewAccount} icon={<Plus size={14} />}>
              Nova Carteira
            </Button>
          </div>
        </div>

        {walletSummary.accounts.length === 0 ? (
          <EmptyState
            icon={<Wallet size={24} />}
            title="Nenhuma carteira cadastrada ainda"
            description="Cadastre seu caixa físico, conta bancária ou carteira PIX com saldo inicial para acompanhar cada movimentação com precisão."
            actionLabel="Cadastrar Primeira Carteira"
            onAction={openNewAccount}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {walletSummary.accounts.map((acc) => {
              const meta = ACCOUNT_TYPE_META[acc.type] || ACCOUNT_TYPE_META.other;
              return (
                <div
                  key={acc.accountId}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                        {meta.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-[var(--fg)] truncate">{acc.name}</span>
                          {acc.isDefault && <Badge variant="info" size="xs">Padrão</Badge>}
                        </div>
                        <span className="text-[11px] text-[var(--fg-muted)] block truncate">
                          {meta.label}
                          {acc.institution ? ` · ${acc.institution}` : ''}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAccount(acc.accountId)}
                        className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        title="Editar carteira"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteAccTarget({ id: acc.accountId, name: acc.name })}
                        className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                        title="Excluir carteira"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[var(--fg)]">
                    {formatBRL(acc.currentBalance)}
                  </div>
                  <div className="grid grid-cols-3 gap-1 pt-2 border-t border-[var(--border-subtle)] text-[10px] text-[var(--fg-muted)]">
                    <div>
                      <span className="block">Inicial</span>
                      <strong className="font-mono text-[var(--fg)]">{formatBRL(acc.initialBalance)}</strong>
                    </div>
                    <div>
                      <span className="block">Entradas</span>
                      <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                        +{formatBRL(acc.inflows + acc.transfersIn)}
                      </strong>
                    </div>
                    <div>
                      <span className="block">Saídas</span>
                      <strong className="font-mono text-rose-600 dark:text-rose-400">
                        -{formatBRL(acc.outflows + acc.transfersOut)}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {walletSummary.unassignedBalance !== 0 && (
          <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2.5">
            Há <strong>{formatBRL(walletSummary.unassignedBalance)}</strong> em lançamentos anteriores sem carteira vinculada. Eles já estão incluídos no Saldo Atual Registrado.
          </div>
        )}
      </Card>

      {/* Actions & Filters Bar */}
      <Card padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="success" onClick={() => openTxModal('entry', 'income')} icon={<Plus size={14} />}>
              Entrada
            </Button>
            <Button size="sm" variant="outline" onClick={() => openTxModal('entry', 'expense')} icon={<Plus size={14} />}>
              Saída
            </Button>
            <Button size="sm" variant="outline" onClick={() => openTxModal('adjustment', 'income')} icon={<SlidersHorizontal size={14} />}>
              Ajuste Identificado
            </Button>
          </div>
          {onExportPdf && (
            <Button size="sm" variant="outline" onClick={onExportPdf}>
              Exportar PDF
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <input
              type="text"
              placeholder="Buscar descrição, contato, nota..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full min-h-[38px] pl-9 pr-3 py-2 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
            />
            <Search size={14} className="absolute left-3 top-3 text-[var(--fg-subtle)]" />
          </div>
          <select
            value={filterAccount}
            onChange={(e) => {
              setFilterAccount(e.target.value);
              setCurrentPage(1);
            }}
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
          >
            <option value="all">Todas as carteiras</option>
            {financialAccounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <select
            value={filterCategory}
            onChange={(e) => {
              setFilterCategory(e.target.value);
              setCurrentPage(1);
            }}
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
          >
            <option value="all">Todas as categorias</option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={filterMethod}
            onChange={(e) => {
              setFilterMethod(e.target.value);
              setCurrentPage(1);
            }}
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
          >
            <option value="all">Qualquer meio</option>
            <option value="pix">PIX</option>
            <option value="credit_card">Cartão de Crédito</option>
            <option value="debit_card">Cartão de Débito</option>
            <option value="cash">Dinheiro</option>
            <option value="bank_slip">Boleto</option>
            <option value="bank_transfer">Transferência</option>
          </select>
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={filterDateStart}
              onChange={(e) => {
                setFilterDateStart(e.target.value);
                setCurrentPage(1);
              }}
              className="w-1/2 min-h-[38px] px-2 py-1 text-[11px] rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
              title="Data inicial"
            />
            <input
              type="date"
              value={filterDateEnd}
              onChange={(e) => {
                setFilterDateEnd(e.target.value);
                setCurrentPage(1);
              }}
              className="w-1/2 min-h-[38px] px-2 py-1 text-[11px] rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
              title="Data final"
            />
          </div>
        </div>
      </Card>

      {/* Movements Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--table-header)] text-[11px] font-bold text-[var(--fg-muted)] uppercase tracking-wider">
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4">Tipo / Origem</th>
                <th className="py-3 px-4">Categoria &amp; Nota</th>
                <th className="py-3 px-4">Carteira / Destino</th>
                <th className="py-3 px-4">Meio</th>
                <th className="py-3 px-4 text-right">Valor</th>
                <th className="py-3 px-4 text-center">Conciliado</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs text-[var(--fg-secondary)]">
              {paginatedTx.map((tx) => {
                const isTransfer = isTransferTransaction(tx);
                const isReversed = isReversedTransaction(tx);
                const accName = tx.accountId ? accountNameMap.get(tx.accountId) || 'Carteira' : 'Sem carteira';
                const destName = tx.destinationAccountId ? accountNameMap.get(tx.destinationAccountId) : undefined;
                return (
                  <tr
                    key={tx.id}
                    className={`hover:bg-[var(--table-hover)] transition-colors ${isReversed ? 'opacity-55 line-through' : ''}`}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">{formatDateBR(tx.date)}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {isTransfer ? (
                        <Badge variant="info" size="xs">Transferência</Badge>
                      ) : tx.isReversal ? (
                        <Badge variant="neutral" size="xs">Estorno</Badge>
                      ) : tx.isAdjustment ? (
                        <Badge variant="warning" size="xs">Ajuste</Badge>
                      ) : tx.type === 'income' ? (
                        <Badge variant="success" size="xs">Entrada</Badge>
                      ) : (
                        <Badge variant="danger" size="xs">Saída</Badge>
                      )}
                    </td>
                    <td className="py-3 px-4 max-w-[260px]">
                      <div className="font-semibold text-[var(--fg)] truncate">{tx.category}</div>
                      <div className="text-[11px] text-[var(--fg-muted)] truncate">
                        {tx.contactName}
                        {tx.notes ? ` · ${tx.notes}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-[11px]">
                      <span className="font-medium text-[var(--fg)]">{accName}</span>
                      {destName && <span className="text-[var(--fg-muted)]"> → {destName}</span>}
                    </td>
                    <td className="py-3 px-4 text-[11px] whitespace-nowrap">{formatPaymentMethodLabel(tx.paymentMethod)}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        isTransfer
                          ? 'text-sky-600 dark:text-sky-400'
                          : tx.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'} {formatBRL(tx.value)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        disabled={isReversed}
                        onClick={() => reconcileTransaction(tx.id, !tx.reconciled)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer disabled:opacity-40 ${
                          tx.reconciled
                            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--fg-muted)]'
                        }`}
                      >
                        {tx.reconciled ? 'Sim' : 'Não'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {!isReversed && !tx.isReversal && (
                        <button
                          type="button"
                          onClick={() => {
                            setReverseTarget(tx);
                            setReverseReason('');
                          }}
                          className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:text-amber-600 hover:bg-amber-500/10 cursor-pointer"
                          title="Estornar com histórico"
                        >
                          <RotateCcw size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredTx.length === 0 && (
          <div className="p-8">
            <EmptyState
              icon={<Wallet size={26} />}
              title="Nenhuma movimentação encontrada"
              description="Ajuste os filtros ou registre uma entrada, saída ou transferência."
            />
          </div>
        )}
      </Card>

      <Pagination
        currentPage={currentPage}
        totalPages={Math.ceil(filteredTx.length / itemsPerPage)}
        totalItems={filteredTx.length}
        itemsPerPage={itemsPerPage}
        onPageChange={setCurrentPage}
        onItemsPerPageChange={(v) => {
          setItemsPerPage(v);
          setCurrentPage(1);
        }}
        labelSingular="movimentação"
        labelPlural="movimentações"
      />

      {/* Modal: Account CRUD */}
      <Modal
        isOpen={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title={editingAccountId ? 'Editar Carteira / Conta' : 'Nova Carteira / Conta'}
        size="md"
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Nome da Carteira *</label>
            <input
              type="text"
              required
              placeholder="Ex: Caixa Físico, Conta Nubank, Carteira PIX"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Tipo</label>
              <select value={accType} onChange={(e) => setAccType(e.target.value as FinancialAccountType)} className={inputClass}>
                {Object.entries(ACCOUNT_TYPE_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Instituição (opcional)</label>
              <input
                type="text"
                placeholder="Ex: Itaú, Inter, Stone"
                value={accInstitution}
                onChange={(e) => setAccInstitution(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Saldo Inicial (R$)</label>
              <input
                type="number"
                step="0.01"
                value={accInitialBalance}
                onChange={(e) => setAccInitialBalance(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Data do Saldo Inicial</label>
              <input type="date" value={accInitialDate} onChange={(e) => setAccInitialDate(e.target.value)} className={inputClass} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--fg-secondary)] cursor-pointer">
            <input type="checkbox" checked={accDefault} onChange={(e) => setAccDefault(e.target.checked)} />
            <span>Definir como carteira padrão para novas baixas</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setAccountModalOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary">Salvar Carteira</Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Entry / Adjustment */}
      <Modal
        isOpen={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={txMode === 'adjustment' ? 'Registrar Ajuste Identificado' : 'Nova Movimentação na Carteira'}
        size="md"
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTxType('income')}
              className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                txType === 'income'
                  ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--fg-muted)]'
              }`}
            >
              Entrada (+)
            </button>
            <button
              type="button"
              onClick={() => setTxType('expense')}
              className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                txType === 'expense'
                  ? 'bg-rose-500/12 border-rose-500/40 text-rose-700 dark:text-rose-300'
                  : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--fg-muted)]'
              }`}
            >
              Saída (−)
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Categoria *</label>
              {txMode === 'adjustment' ? (
                <input type="text" required value={txCategory} onChange={(e) => setTxCategory(e.target.value)} className={inputClass} />
              ) : (
                <select value={txCategory} onChange={(e) => setTxCategory(e.target.value)} className={inputClass}>
                  {financialCategories
                    .filter((c) => (txType === 'income' ? c.group === 'revenue' : c.group !== 'revenue' && c.group !== 'transfer'))
                    .map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({CATEGORY_GROUP_META[c.group].shortLabel})
                      </option>
                    ))}
                </select>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Carteira / Conta</label>
              <select value={txAccountId} onChange={(e) => setTxAccountId(e.target.value)} className={inputClass}>
                <option value="">Sem carteira vinculada</option>
                {financialAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Valor (R$) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={txValue}
                onChange={(e) => setTxValue(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Data *</label>
              <input type="date" required value={txDate} onChange={(e) => setTxDate(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Forma</label>
              <select value={txMethod} onChange={(e) => setTxMethod(e.target.value)} className={inputClass}>
                <option value="pix">PIX</option>
                <option value="credit_card">Cartão Crédito</option>
                <option value="debit_card">Cartão Débito</option>
                <option value="cash">Dinheiro</option>
                <option value="bank_slip">Boleto</option>
                <option value="bank_transfer">Transferência</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Contato / Origem</label>
            <input type="text" placeholder="Cliente, fornecedor ou responsável" value={txContact} onChange={(e) => setTxContact(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">
              {txMode === 'adjustment' ? 'Justificativa do Ajuste *' : 'Observações'}
            </label>
            <textarea rows={2} required={txMode === 'adjustment'} value={txNotes} onChange={(e) => setTxNotes(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setTxModalOpen(false)}>Cancelar</Button>
            <Button type="submit" variant={txType === 'income' ? 'success' : 'primary'}>Registrar</Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Transfer */}
      <Modal isOpen={transferOpen} onClose={() => setTransferOpen(false)} title="Transferência entre Carteiras" size="sm">
        <form onSubmit={handleTransfer} className="space-y-4">
          <p className="text-xs text-[var(--fg-muted)]">
            Transferências internas são neutras no resultado: não entram como receita nem como despesa.
          </p>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Origem *</label>
            <select value={trFrom} onChange={(e) => setTrFrom(e.target.value)} className={inputClass}>
              {financialAccounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Destino *</label>
            <select value={trTo} onChange={(e) => setTrTo(e.target.value)} className={inputClass}>
              {financialAccounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Valor (R$) *</label>
              <input type="number" step="0.01" min="0.01" required value={trAmount} onChange={(e) => setTrAmount(e.target.value)} className={`${inputClass} font-mono tabular-nums`} />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Data *</label>
              <input type="date" required value={trDate} onChange={(e) => setTrDate(e.target.value)} className={inputClass} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Observação</label>
            <input type="text" placeholder="Ex: Depósito do caixa físico" value={trNotes} onChange={(e) => setTrNotes(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setTransferOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary" icon={<ArrowLeftRight size={14} />}>Confirmar Transferência</Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Reversal */}
      <Modal isOpen={Boolean(reverseTarget)} onClose={() => setReverseTarget(null)} title="Estornar Lançamento" size="sm">
        <form onSubmit={handleConfirmReverse} className="space-y-4">
          <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] text-xs space-y-1">
            <div className="font-bold text-[var(--fg)]">{reverseTarget?.category}</div>
            <div className="font-mono font-bold">{reverseTarget ? formatBRL(reverseTarget.value) : ''}</div>
            <div className="text-[var(--fg-muted)]">O histórico original será preservado e um lançamento inverso de estorno será gravado.</div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--fg-secondary)] mb-1">Motivo do estorno *</label>
            <textarea rows={3} required placeholder="Explique por que este lançamento está sendo estornado..." value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setReverseTarget(null)}>Cancelar</Button>
            <Button type="submit" variant="danger" icon={<RotateCcw size={14} />}>Confirmar Estorno</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteAccTarget)}
        onClose={() => setDeleteAccTarget(null)}
        onConfirm={() => {
          if (!deleteAccTarget) return;
          deleteFinancialAccount(deleteAccTarget.id);
          toast.success('Carteira removida.');
          setDeleteAccTarget(null);
        }}
        title="Excluir Carteira"
        description={<>Deseja remover a carteira <strong>{deleteAccTarget?.name}</strong>? As movimentações históricas continuarão preservadas.</>}
        confirmText="Remover"
        variant="danger"
      />
    </div>
  );
};
