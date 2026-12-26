'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  History,
  MessageCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import type { InventoryItem, SystemSettings } from '../../types/erp';
import type {
  StudioCostSnapshot,
  StudioRequest,
  StudioRequestStatus,
} from '../../types/studio';
import { calculateOfficialProductPrice } from '../../utils/costing';
import { formatDateBR } from '../../utils/date';
import { normalizeBrWhatsapp } from '../../lib/studio/whatsapp';
import { Badge, Button, Card, EmptyState } from '../ui';
import { toast } from '../Toast';

const STATUS_META: Record<
  StudioRequestStatus,
  { label: string; variant: 'neutral' | 'warning' | 'info' | 'success' | 'danger' | 'primary' }
> = {
  pendente_avaliacao: { label: 'Pendente de avaliação', variant: 'warning' },
  em_analise: { label: 'Em análise', variant: 'info' },
  aguardando_informacoes: { label: 'Aguardando informações', variant: 'warning' },
  em_precificacao: { label: 'Em precificação', variant: 'primary' },
  aprovado_internamente: { label: 'Aprovado internamente', variant: 'success' },
  convertido_orcamento: { label: 'Convertido em orçamento', variant: 'success' },
  orcamento_enviado: { label: 'Orçamento enviado', variant: 'info' },
  concluido: { label: 'Concluído', variant: 'success' },
  recusado: { label: 'Recusado', variant: 'danger' },
  cancelado: { label: 'Cancelado', variant: 'neutral' },
};

interface StudioRequestsAdminPanelProps {
  requests: StudioRequest[];
  counts: Record<string, number>;
  inventory: InventoryItem[];
  settings: Partial<SystemSettings>;
  getHeaders: () => Record<string, string>;
  onReload: () => void;
  onNavigate?: (view: string) => void;
}

export function StudioRequestsAdminPanel({
  requests,
  counts,
  inventory,
  settings,
  getHeaders,
  onReload,
  onNavigate,
}: StudioRequestsAdminPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Admin evaluation state
  const [statusNote, setStatusNote] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [lossPercent, setLossPercent] = useState(3);
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [laborHourlyRate, setLaborHourlyRate] = useState(Number(settings.laborHourlyRate || 30));
  const [indirectCosts, setIndirectCosts] = useState(Number(settings.indirectCosts ?? 5.5));
  const [variableTaxesPercent, setVariableTaxesPercent] = useState(Number(settings.taxPercent ?? 6));
  const [targetMarginPercent, setTargetMarginPercent] = useState(
    Math.min(75, Math.max(15, Number(settings.defaultMarginPercent || 50)))
  );
  const [discountAmount, setDiscountAmount] = useState(0);
  const [customFinalPrice, setCustomFinalPrice] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState(false);

  const selected = useMemo(
    () => requests.find((r) => r.id === selectedId) || null,
    [requests, selectedId]
  );

  const openDetail = (req: StudioRequest) => {
    setSelectedId(req.id);
    setInternalNotes(req.internalNotes || '');
    setStatusNote('');
    if (req.costSnapshot) {
      setLossPercent(req.costSnapshot.lossPercent);
      setEstimatedMinutes(req.costSnapshot.estimatedMinutes);
      setLaborHourlyRate(req.costSnapshot.laborHourlyRate);
      setIndirectCosts(req.costSnapshot.indirectCosts);
      setVariableTaxesPercent(req.costSnapshot.variableTaxesPercent);
      setTargetMarginPercent(req.costSnapshot.targetMarginPercent);
      setDiscountAmount(req.costSnapshot.discountAmount);
      setCustomFinalPrice(String(req.costSnapshot.finalPrice));
    } else {
      setCustomFinalPrice('');
      setDiscountAmount(0);
    }
  };

  // Official pricing calculation (reusing src/utils/costing.ts — single source of truth!)
  const calc = useMemo(() => {
    if (!selected) return null;
    const bom = selected.adjustedBom?.length ? selected.adjustedBom : selected.originalBom;
    const pricedBom = bom.map((b) => {
      const mat = inventory.find((i) => i.id === b.materialId);
      const unitCost = Number(mat?.unitValue || 0);
      const avail = mat ? Math.max(0, Number(mat.quantity || 0) - Number(mat.reserved || 0)) : 0;
      return {
        ...b,
        unitPrice: unitCost,
        totalPrice: Number((unitCost * b.quantity).toFixed(2)),
        availableStock: avail,
        isStockSufficient: avail >= b.quantity,
      };
    });
    const rawMaterialsCost = Number(
      pricedBom.reduce((acc, item) => acc + (item.totalPrice || 0), 0).toFixed(2)
    );
    const lossCost = Number((rawMaterialsCost * (Math.max(0, lossPercent) / 100)).toFixed(2));
    const laborCost = Number(((Math.max(1, estimatedMinutes) / 60) * Math.max(0, laborHourlyRate)).toFixed(2));
    const manufacturingCost = Number((rawMaterialsCost + lossCost + laborCost).toFixed(2));
    const pricing = calculateOfficialProductPrice({
      manufacturingCost,
      allocatedFixedCosts: indirectCosts,
      variableTaxesPercent,
      targetMarginPercent,
    });
    const parsedOverride = parseFloat(customFinalPrice.replace(',', '.'));
    const baseFinal =
      Number.isFinite(parsedOverride) && parsedOverride > 0
        ? parsedOverride
        : pricing.suggestedPrice;
    const finalPrice = Math.max(0, Number((baseFinal - Math.max(0, discountAmount)).toFixed(2)));

    return {
      pricedBom,
      rawMaterialsCost,
      lossCost,
      laborCost,
      manufacturingCost,
      pricing,
      finalPrice,
    };
  }, [
    selected,
    inventory,
    lossPercent,
    estimatedMinutes,
    laborHourlyRate,
    indirectCosts,
    variableTaxesPercent,
    targetMarginPercent,
    discountAmount,
    customFinalPrice,
  ]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.clientWhatsapp.toLowerCase().includes(q) ||
        r.templateName.toLowerCase().includes(q)
      );
    });
  }, [requests, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const buildSnapshot = (): StudioCostSnapshot | undefined => {
    if (!calc) return undefined;
    return {
      capturedAt: new Date().toISOString(),
      formula: 'calculateOfficialProductPrice((mfg + fixos) / (1 - taxas - margem))',
      rawMaterialsCost: calc.rawMaterialsCost,
      lossPercent,
      lossCost: calc.lossCost,
      laborHourlyRate,
      estimatedMinutes,
      laborCost: calc.laborCost,
      indirectCosts,
      manufacturingCost: calc.manufacturingCost,
      variableTaxesPercent,
      variableTaxesAmount: calc.pricing.variableTaxesAmount,
      targetMarginPercent,
      suggestedPrice: calc.pricing.suggestedPrice,
      discountAmount,
      finalPrice: calc.finalPrice,
      bomItems: calc.pricedBom,
    };
  };

  const handleUpdateStatus = async (nextStatus?: StudioRequestStatus) => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch('/api/studio/requests', {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({
          id: selected.id,
          status: nextStatus || selected.status,
          statusNote: statusNote.trim() || undefined,
          internalNotes,
          costSnapshot: buildSnapshot(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error('Erro', data.message || 'Não foi possível atualizar a solicitação.');
        return;
      }
      toast.success('Solicitação atualizada', `${selected.code} salva com histórico auditável.`);
      setStatusNote('');
      onReload();
    } catch {
      toast.error('Erro de conexão', 'Falha ao salvar avaliação.');
    } finally {
      setSaving(false);
    }
  };

  const handleConvertToQuote = async () => {
    if (!selected || !calc) return;
    setConverting(true);
    try {
      const snapshot = buildSnapshot();
      const res = await fetch(`/api/studio/requests/${selected.id}/convert`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ costSnapshot: snapshot, finalPrice: calc.finalPrice }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error('Conversão bloqueada', data.message || 'Verifique os dados da solicitação.');
        return;
      }
      toast.success(
        'Convertida em Orçamento',
        `Orçamento ${data.quote.quoteNumber} criado com memória de cálculo congelada.`
      );
      onReload();
      if (onNavigate) onNavigate('quotes');
    } catch {
      toast.error('Erro', 'Não foi possível converter em orçamento.');
    } finally {
      setConverting(false);
    }
  };

  if (selected && calc) {
    const wa = normalizeBrWhatsapp(selected.clientWhatsapp);
    const meta = STATUS_META[selected.status];
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSelectedId(null)}
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
          >
            Voltar para Solicitações
          </Button>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={meta.variant}>{meta.label}</Badge>
            <a
              href={`${wa.waUrl}?text=${encodeURIComponent(
                `Olá ${selected.clientName}! Analisamos sua proposta ${selected.code} (${selected.templateName}) no ateliê.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Chamar no WhatsApp
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Client Data + Original Composition + History */}
          <div className="lg:col-span-5 space-y-4">
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[var(--primary)]">{selected.code}</span>
                <span className="text-xs text-[var(--fg-muted)]">{formatDateBR(selected.createdAt)}</span>
              </div>
              <h3 className="text-lg font-bold text-[var(--fg)]">{selected.clientName}</h3>
              <p className="text-xs text-[var(--fg-secondary)] font-mono">{selected.clientWhatsapp}</p>
              <p className="text-xs text-[var(--fg-muted)]">{selected.compositionDescription}</p>

              {selected.previewImageUrl && (
                <div className="rounded-xl bg-[#F8F9FB] border border-[var(--border)] p-3 flex items-center justify-center">
                  <img
                    src={selected.previewImageUrl}
                    alt={selected.code}
                    className="max-h-72 object-contain"
                  />
                </div>
              )}

              {(selected.clientPhotoOriginalUrl || selected.clientPhotoProcessedUrl) && (
                <div className="pt-2 border-t border-[var(--border)] flex items-center gap-3">
                  {selected.clientPhotoOriginalUrl && (
                    <div className="text-center space-y-1">
                      <img
                        src={selected.clientPhotoOriginalUrl}
                        alt="Original"
                        className="w-14 h-14 rounded-lg object-cover border border-[var(--border)]"
                      />
                      <span className="block text-[11px] text-[var(--fg-muted)]">Original</span>
                    </div>
                  )}
                  {selected.clientPhotoProcessedUrl && (
                    <div className="text-center space-y-1">
                      <img
                        src={selected.clientPhotoProcessedUrl}
                        alt="Ajustada"
                        className="w-14 h-14 rounded-full object-cover border border-[var(--border)]"
                      />
                      <span className="block text-[11px] text-[var(--fg-muted)]">Circular</span>
                    </div>
                  )}
                </div>
              )}
            </Card>

            <Card padding="md" className="space-y-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[var(--primary)]" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg)]">
                  Histórico de Status ({selected.history?.length || 0})
                </h4>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {(selected.history || []).map((h) => (
                  <div key={h.id} className="text-xs p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--fg)]">
                        {STATUS_META[h.toStatus]?.label || h.toStatus}
                      </span>
                      <span className="text-[11px] text-[var(--fg-muted)]">{formatDateBR(h.date)}</span>
                    </div>
                    <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">{h.user}</p>
                    {h.note && <p className="text-xs text-[var(--fg-secondary)] mt-1">{h.note}</p>}
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Right: Official Cost Memory & Status Control */}
          <div className="lg:col-span-7 space-y-4">
            <Card padding="md" className="space-y-4">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[var(--primary)]" />
                <h4 className="text-sm font-bold text-[var(--fg)]">
                  Memória de Cálculo Oficial (Estoque &amp; Precificação)
                </h4>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] text-xs max-h-52 overflow-y-auto">
                {calc.pricedBom.map((item) => (
                  <div key={`${item.materialId}-${item.role}`} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--fg)] truncate">{item.name}</p>
                      <p className="text-[11px] text-[var(--fg-muted)]">
                        {item.quantity} {item.unit} × R$ {(item.unitPrice || 0).toFixed(2)} · Disp:{' '}
                        <span className={item.isStockSufficient ? 'text-emerald-700' : 'text-rose-600 font-semibold'}>
                          {item.availableStock}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[var(--fg)] shrink-0">
                      R$ {(item.totalPrice || 0).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-[var(--border)]">
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Perdas (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    step={0.5}
                    value={lossPercent}
                    onChange={(e) => setLossPercent(Number(e.target.value) || 0)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Tempo (min)</span>
                  <input
                    type="number"
                    min={1}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 30)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Hora M.O. (R$)</span>
                  <input
                    type="number"
                    min={0}
                    value={laborHourlyRate}
                    onChange={(e) => setLaborHourlyRate(Number(e.target.value) || 0)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Fixos alocados (R$)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={indirectCosts}
                    onChange={(e) => setIndirectCosts(Number(e.target.value) || 0)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Taxas var. (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={45}
                    step={0.5}
                    value={variableTaxesPercent}
                    onChange={(e) => setVariableTaxesPercent(Number(e.target.value) || 0)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Margem desejada (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    step={1}
                    value={targetMarginPercent}
                    onChange={(e) => setTargetMarginPercent(Number(e.target.value) || 0)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono"
                  />
                </label>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border)] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="block text-[11px] text-[var(--fg-muted)]">Insumos + Perda</span>
                  <span className="font-mono font-bold">
                    R$ {(calc.rawMaterialsCost + calc.lossCost).toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--fg-muted)]">Mão de obra</span>
                  <span className="font-mono font-bold">R$ {calc.laborCost.toFixed(2)}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--fg-muted)]">Preço sugerido</span>
                  <span className="font-mono font-bold text-[var(--primary)]">
                    R$ {calc.pricing.suggestedPrice.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--fg-muted)]">Preço final</span>
                  <span className="font-mono font-bold text-emerald-700 text-sm">
                    R$ {calc.finalPrice.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Preço base manual (opcional)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    placeholder={calc.pricing.suggestedPrice.toFixed(2)}
                    value={customFinalPrice}
                    onChange={(e) => setCustomFinalPrice(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Desconto (R$)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono"
                  />
                </label>
              </div>
            </Card>

            <Card padding="md" className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-[var(--fg-muted)]">Observações internas da análise</span>
                <textarea
                  rows={2}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <label className="sm:col-span-5 space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Alterar status</span>
                  <select
                    value={selected.status}
                    onChange={(e) => handleUpdateStatus(e.target.value as StudioRequestStatus)}
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)]"
                  >
                    {Object.entries(STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="sm:col-span-7 space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Justificativa / nota do histórico</span>
                  <input
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Ex: Confirmada disponibilidade das contas"
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => handleUpdateStatus()}
                >
                  {saving ? 'Salvando…' : 'Salvar Avaliação'}
                </Button>
                {selected.quoteId ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onNavigate?.('quotes')}
                    leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                  >
                    Ver Orçamento {selected.quoteNumber}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={converting || calc.finalPrice <= 0}
                    onClick={handleConvertToQuote}
                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  >
                    {converting ? 'Convertendo…' : 'Converter em Orçamento'}
                  </Button>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Real KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total', value: counts.total || 0, tone: 'text-[var(--fg)]' },
          { label: 'Pendentes', value: counts.pendente_avaliacao || 0, tone: 'text-amber-600' },
          { label: 'Em análise', value: counts.em_analise || 0, tone: 'text-sky-600' },
          { label: 'Em precificação', value: counts.em_precificacao || 0, tone: 'text-[var(--primary)]' },
          { label: 'Orçamentos', value: (counts.convertido_orcamento || 0) + (counts.orcamento_enviado || 0), tone: 'text-emerald-600' },
          { label: 'Recusadas / Canc.', value: (counts.recusado || 0) + (counts.cancelado || 0), tone: 'text-rose-600' },
        ].map((kpi) => (
          <Card key={kpi.label} padding="sm" className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--fg-muted)] block truncate">
              {kpi.label}
            </span>
            <span className={`text-2xl font-bold font-mono tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </span>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card padding="sm" className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--fg-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por código, cliente ou WhatsApp…"
            className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-xs"
        >
          <option value="all">Todos os status</option>
          {Object.entries(STATUS_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </Card>

      {paged.length === 0 ? (
        <EmptyState
          icon={<FileText size={26} />}
          title="Nenhuma solicitação encontrada"
          description="Quando clientes enviarem propostas pelo Studio 2D, elas aparecerão aqui para avaliação e precificação."
        />
      ) : (
        <div className="space-y-2.5">
          {paged.map((r) => {
            const meta = STATUS_META[r.status] || { label: r.status, variant: 'neutral' as const };
            return (
              <Card
                key={r.id}
                hoverable
                padding="sm"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                onClick={() => openDetail(r)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#F8F9FB] border border-[var(--border)] shrink-0 overflow-hidden flex items-center justify-center">
                    {r.previewImageUrl ? (
                      <img src={r.previewImageUrl} alt={r.code} className="w-full h-full object-contain" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-[var(--primary)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[var(--primary)]">{r.code}</span>
                      <span className="text-sm font-semibold text-[var(--fg)] truncate">{r.clientName}</span>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </div>
                    <p className="text-xs text-[var(--fg-muted)] mt-0.5 truncate">
                      {r.clientWhatsapp} · {r.templateName} ·{' '}
                      <Clock className="w-3 h-3 inline mr-0.5" />
                      {formatDateBR(r.createdAt)}
                    </p>
                  </div>
                </div>
                <Button type="button" variant="outline" size="sm">
                  Avaliar
                </Button>
              </Card>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 pt-2 text-xs">
              <Button size="xs" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Anterior
              </Button>
              <span className="text-[var(--fg-muted)] font-mono">
                {page}/{totalPages}
              </span>
              <Button size="xs" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Próxima
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
