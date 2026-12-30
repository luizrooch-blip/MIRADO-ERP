'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  History,
  MessageCircle,
  Package,
  Search,
  Send,
  ShoppingCart,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { InventoryItem, SystemSettings } from '../../types/erp';
import type {
  RosaryTemplate,
  StudioRequest,
  StudioRequestStatus,
} from '../../types/studio';
import { formatDateBR } from '../../utils/date';
import { normalizeBrWhatsapp } from '../../lib/studio/whatsapp';
import {
  STUDIO_REQUEST_STATUS_META,
  validateStudioStatusTransition,
} from '../../lib/studio/workflow';
import { Badge, Button, Card, EmptyState } from '../ui';
import { toast } from '../Toast';

interface StudioRequestsAdminPanelProps {
  requests: StudioRequest[];
  counts: Record<string, number>;
  inventory: InventoryItem[];
  settings: Partial<SystemSettings>;
  templates?: RosaryTemplate[];
  initialSelectedRequestId?: string;
  getHeaders: () => Record<string, string> | Promise<Record<string, string>>;
  onReload: () => void;
  onNavigate?: (view: string, params?: Record<string, any>) => void;
}

const ROLE_LABELS: Record<string, string> = {
  ave_maria: 'Ave-Maria',
  pai_nosso: 'Pai-Nosso',
  entremeio: 'Entremeio',
  crucifixo: 'Crucifixo',
  separador: 'Separador',
  fio_corrente: 'Fio / Corrente',
  embalagem: 'Embalagem',
};

export function StudioRequestsAdminPanel({
  requests,
  counts,
  inventory,
  initialSelectedRequestId,
  getHeaders,
  onReload,
  onNavigate,
}: StudioRequestsAdminPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedRequestId || null);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [statusNote, setStatusNote] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [showCostDetails, setShowCostDetails] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialSelectedRequestId) {
      setSelectedId(initialSelectedRequestId);
    }
  }, [initialSelectedRequestId]);

  const selected = useMemo(
    () => requests.find((r) => r.id === selectedId) || null,
    [requests, selectedId]
  );

  useEffect(() => {
    if (selected) {
      setInternalNotes(selected.internalNotes || '');
    }
  }, [selected]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.clientWhatsapp.toLowerCase().includes(q) ||
        r.templateName.toLowerCase().includes(q) ||
        (r.quoteNumber || '').toLowerCase().includes(q) ||
        (r.orderNumber || '').toLowerCase().includes(q)
      );
    });
  }, [requests, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const patchRequest = async (
    req: StudioRequest,
    payload: {
      status?: StudioRequestStatus;
      statusNote?: string;
      internalNotes?: string;
    },
    options?: { silentSuccess?: boolean }
  ): Promise<boolean> => {
    if (payload.status) {
      const check = validateStudioStatusTransition(req, payload.status);
      if (!check.ok) {
        toast.warning('Ação necessária', check.reason || 'Conclua a etapa correspondente primeiro.');
        return false;
      }
    }

    setSaving(true);
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/studio/requests', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          id: req.id,
          ...payload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          'Não foi possível atualizar',
          data?.message || data?.error || 'Erro ao atualizar a solicitação.'
        );
        return false;
      }
      if (!options?.silentSuccess) {
        toast.success('Solicitação atualizada', `${req.code} salva com histórico auditável.`);
      }
      setStatusNote('');
      onReload();
      return true;
    } catch {
      toast.error('Erro de conexão', 'Falha ao salvar atualização da solicitação.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleForwardToPricing = async (req: StudioRequest) => {
    const nextStatus: StudioRequestStatus =
      req.costSnapshot && req.costSnapshot.finalPrice > 0
        ? req.status
        : 'em_precificacao';
    await patchRequest(
      req,
      {
        status: nextStatus,
        statusNote: 'Encaminhada da Central do Ateliê para o módulo Precificação.',
        internalNotes,
      },
      { silentSuccess: true }
    );
    toast.info('Encaminhada para Precificação', `Abrindo ${req.code} no motor oficial de custos.`);
    onNavigate?.('pricing', { studioRequest: req });
  };

  const handleForwardToQuotes = async (req: StudioRequest) => {
    if (!req.costSnapshot || req.costSnapshot.finalPrice <= 0) {
      toast.warning(
        'Precificação pendente',
        'Encaminhe a solicitação ao módulo Precificação antes de preparar o orçamento.'
      );
      return;
    }
    if (!req.quoteId) {
      await patchRequest(
        req,
        {
          status: 'orcamento_em_preparacao',
          statusNote: 'Encaminhada para o módulo Orçamentos com preço formado.',
          internalNotes,
        },
        { silentSuccess: true }
      );
    }
    toast.info('Abrindo em Orçamentos', `Dados de ${req.code} transportados para proposta comercial.`);
    onNavigate?.('quotes', { studioRequest: req });
  };

  const handleSendQuoteWhatsapp = async (req: StudioRequest, waUrl: string) => {
    if (req.quoteId && (req.status === 'convertido_orcamento' || req.status === 'precificacao_concluida')) {
      await patchRequest(
        req,
        {
          status: 'orcamento_enviado',
          statusNote: `Orçamento ${req.quoteNumber || ''} encaminhado ao cliente via WhatsApp.`,
        },
        { silentSuccess: true }
      );
    }
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    toast.success('Orçamento encaminhado', 'Acompanhe o retorno do cliente e atualize o status.');
  };

  if (selected) {
    const wa = normalizeBrWhatsapp(selected.clientWhatsapp);
    const meta = STUDIO_REQUEST_STATUS_META[selected.status] || {
      label: selected.status,
      shortLabel: selected.status,
      variant: 'neutral' as const,
      stepOrder: 1,
    };
    const bom = selected.adjustedBom?.length ? selected.adjustedBom : selected.originalBom || [];
    const hasPricing = Boolean(selected.costSnapshot && selected.costSnapshot.finalPrice > 0);
    const hasQuote = Boolean(selected.quoteId);
    const hasOrder = Boolean(selected.orderId);
    const finalPrice = selected.costSnapshot?.finalPrice || 0;

    const waQuoteText = [
      `Olá ${selected.clientName}!`,
      `Preparamos o orçamento da sua personalização ${selected.code} (${selected.templateName}).`,
      selected.quoteNumber ? `Orçamento: ${selected.quoteNumber}` : '',
      selected.compositionDescription ? `Composição: ${selected.compositionDescription}` : '',
      finalPrice > 0 ? `Valor da proposta: R$ ${finalPrice.toFixed(2).replace('.', ',')}` : '',
      `Ficamos à disposição para esclarecer dúvidas e confirmar seu pedido!`,
    ]
      .filter(Boolean)
      .join('\n');

    const waFullUrl = `${wa.waUrl}?text=${encodeURIComponent(waQuoteText)}`;

    const pipelineSteps = [
      { label: 'Recebida', done: true },
      { label: 'Precificação', done: hasPricing },
      { label: 'Orçamento', done: hasQuote },
      { label: 'Enviado', done: ['orcamento_enviado', 'aguardando_resposta_cliente', 'orcamento_aprovado', 'convertida_pedido', 'concluido'].includes(selected.status) },
      { label: 'Pedido', done: hasOrder || selected.status === 'convertida_pedido' },
    ];

    return (
      <div className="space-y-5">
        {/* Top Navigation Bar */}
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
              href={waFullUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full border border-emerald-600/30 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Conversar no WhatsApp
            </a>
          </div>
        </div>

        {/* Visual Pipeline Progress */}
        <Card padding="sm" className="overflow-x-auto no-scrollbar">
          <div className="flex items-center justify-between gap-2 min-w-[460px]">
            {pipelineSteps.map((step, idx) => (
              <React.Fragment key={step.label}>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${
                      step.done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--fg-muted)]'
                    }`}
                  >
                    {step.done ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      step.done ? 'text-[var(--fg)]' : 'text-[var(--fg-muted)]'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                {idx < pipelineSteps.length - 1 && (
                  <div
                    className={`flex-1 h-0.5 rounded-full ${
                      step.done ? 'bg-emerald-500/60' : 'bg-[var(--border)]'
                    }`}
                  />
                )}
              </React.Fragment>
            ))}
          </div>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Complete Visual Inspection of Client's Request */}
          <div className="lg:col-span-5 space-y-4">
            <Card padding="md" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[var(--primary)]">
                  {selected.code}
                </span>
                <span className="text-xs text-[var(--fg-muted)]">
                  Recebida em {formatDateBR(selected.createdAt)}
                </span>
              </div>

              <div>
                <h3 className="text-lg font-bold text-[var(--fg)]">{selected.clientName}</h3>
                <p className="text-xs text-[var(--fg-secondary)] font-mono mt-0.5">
                  {selected.clientWhatsapp}
                </p>
                <p className="text-xs font-semibold text-[var(--primary)] mt-1">
                  {selected.templateName}
                </p>
              </div>

              {selected.previewImageUrl && (
                <div className="rounded-xl bg-[#F4F6FA] border border-[var(--border)] p-3 flex items-center justify-center">
                  <img
                    src={selected.previewImageUrl}
                    alt={`Prévia ${selected.code}`}
                    className="max-h-72 object-contain"
                  />
                </div>
              )}

              <div className="space-y-1.5 text-xs">
                <span className="font-bold text-[var(--fg)] block">Descrição da composição</span>
                <p className="text-[var(--fg-secondary)] leading-relaxed">
                  {selected.compositionDescription}
                </p>
                {selected.originalPersonalization?.engravingText && (
                  <p className="text-[var(--fg-secondary)]">
                    <strong>Gravação:</strong> &ldquo;{selected.originalPersonalization.engravingText}&rdquo;
                  </p>
                )}
                {selected.originalPersonalization?.occasion && (
                  <p className="text-[var(--fg-secondary)]">
                    <strong>Ocasião:</strong> {selected.originalPersonalization.occasion}
                  </p>
                )}
                {selected.originalPersonalization?.dedicationNote && (
                  <p className="text-[var(--fg-secondary)]">
                    <strong>Observações do cliente:</strong> {selected.originalPersonalization.dedicationNote}
                  </p>
                )}
              </div>

              {(selected.clientPhotoOriginalUrl || selected.clientPhotoProcessedUrl) && (
                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center gap-4">
                  {selected.clientPhotoOriginalUrl && (
                    <div className="text-center space-y-1">
                      <img
                        src={selected.clientPhotoOriginalUrl}
                        alt="Foto original enviada"
                        className="w-14 h-14 rounded-lg object-cover border border-[var(--border)]"
                      />
                      <span className="block text-[10.5px] text-[var(--fg-muted)]">Original</span>
                    </div>
                  )}
                  {selected.clientPhotoProcessedUrl && (
                    <div className="text-center space-y-1">
                      <img
                        src={selected.clientPhotoProcessedUrl}
                        alt="Foto circular do entremeio"
                        className="w-14 h-14 rounded-full object-cover border border-[var(--border)]"
                      />
                      <span className="block text-[10.5px] text-[var(--fg-muted)]">Circular</span>
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* Materials Selected by Client (Read-Only Spec) */}
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg)] flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-[var(--primary)]" />
                  Materiais &amp; Quantidades ({bom.length})
                </h4>
              </div>
              <div className="divide-y divide-[var(--border-subtle)] text-xs max-h-64 overflow-y-auto">
                {bom.map((item) => {
                  const invMatch = inventory.find((i) => i.id === item.materialId);
                  const avail = invMatch
                    ? Math.max(0, Number(invMatch.quantity || 0) - Number(invMatch.reserved || 0))
                    : item.availableStock;
                  const enough = typeof avail === 'number' ? avail >= item.quantity : true;
                  return (
                    <div
                      key={`${item.materialId}-${item.role}`}
                      className="py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.cutoutUrl || item.imageUrl ? (
                          <img
                            src={item.cutoutUrl || item.imageUrl}
                            alt={item.name}
                            className="w-9 h-9 rounded-lg object-contain bg-[#F4F6FA] border border-[var(--border)] p-0.5 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] flex items-center justify-center shrink-0">
                            <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-[var(--fg-muted)]">
                            {ROLE_LABELS[item.role] || item.role}
                          </span>
                          <p className="font-semibold text-[var(--fg)] truncate">{item.name}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono text-[11px]">
                        <span className="block font-bold text-[var(--fg)]">
                          {item.quantity} {item.unit}
                        </span>
                        {typeof avail === 'number' && (
                          <span className={enough ? 'text-emerald-600' : 'text-rose-600 font-bold'}>
                            Disp: {avail}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Right: Separated Orchestration Steps (Central -> Precificação -> Orçamentos -> Envio -> Pedido) */}
          <div className="lg:col-span-7 space-y-4">
            {/* 1. Precificação Handoff & Read-Only Return Summary */}
            <Card padding="md" className="space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-[var(--primary)]" />
                    <h4 className="text-sm font-bold text-[var(--fg)]">
                      1. Formação de Preço (Módulo Precificação)
                    </h4>
                  </div>
                  <p className="text-xs text-[var(--fg-muted)]">
                    A Central não duplica cálculos financeiros. Encaminhe esta solicitação para compor custos, margem e preço no módulo oficial de Precificação.
                  </p>
                </div>
                <Badge variant={hasPricing ? 'success' : 'warning'} size="sm">
                  {hasPricing ? 'Precificação concluída' : 'Aguardando precificação'}
                </Badge>
              </div>

              {hasPricing && selected.costSnapshot && (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="block text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                        Preço de venda calculado
                      </span>
                      <span className="text-xl font-bold font-mono tabular-nums text-[var(--fg)]">
                        R$ {selected.costSnapshot.finalPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="text-right text-[11px] text-[var(--fg-muted)]">
                      <span className="block">Ref.: <strong className="font-mono">{selected.code}</strong></span>
                      <span className="block">Concluída em {formatDateBR(selected.costSnapshot.capturedAt)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowCostDetails((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    {showCostDetails ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" /> Ocultar composição de custos
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" /> Consultar composição registrada
                      </>
                    )}
                  </button>

                  {showCostDetails && (
                    <div className="pt-2 border-t border-emerald-500/20 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div>
                        <span className="text-[var(--fg-muted)] block">Insumos + Perda</span>
                        <span className="font-mono font-bold">
                          R$ {(selected.costSnapshot.rawMaterialsCost + selected.costSnapshot.lossCost).toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--fg-muted)] block">Mão de obra</span>
                        <span className="font-mono font-bold">
                          R$ {selected.costSnapshot.laborCost.toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--fg-muted)] block">Custos indiretos</span>
                        <span className="font-mono font-bold">
                          R$ {selected.costSnapshot.indirectCosts.toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--fg-muted)] block">Margem alvo</span>
                        <span className="font-mono font-bold">
                          {selected.costSnapshot.targetMarginPercent}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant={hasPricing ? 'outline' : 'primary'}
                  size="sm"
                  disabled={saving}
                  onClick={() => handleForwardToPricing(selected)}
                  leftIcon={<Calculator className="w-3.5 h-3.5" />}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  {hasPricing ? 'Revisar na Precificação' : 'Encaminhar para Precificação'}
                </Button>
              </div>
            </Card>

            {/* 2. Orçamento Handoff & Dispatch */}
            <Card padding="md" className="space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[var(--primary)]" />
                    <h4 className="text-sm font-bold text-[var(--fg)]">
                      2. Proposta Comercial &amp; Envio (Módulo Orçamentos)
                    </h4>
                  </div>
                  <p className="text-xs text-[var(--fg-muted)]">
                    Prepare e registre a proposta formal no módulo de Orçamentos aproveitando todos os dados e o preço calculado. Depois retorne aqui para enviar ao cliente.
                  </p>
                </div>
                <Badge variant={hasQuote ? 'success' : hasPricing ? 'info' : 'neutral'} size="sm">
                  {hasQuote ? `Orçamento ${selected.quoteNumber}` : hasPricing ? 'Pronto p/ orçamento' : 'Aguarda preço'}
                </Badge>
              </div>

              <div className="flex flex-wrap gap-2">
                {!hasQuote ? (
                  <Button
                    type="button"
                    variant={hasPricing ? 'primary' : 'outline'}
                    size="sm"
                    disabled={saving || !hasPricing}
                    onClick={() => handleForwardToQuotes(selected)}
                    leftIcon={<FileText className="w-3.5 h-3.5" />}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Preparar Orçamento com Dados Prontos
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={saving}
                      onClick={() => handleSendQuoteWhatsapp(selected, waFullUrl)}
                      leftIcon={<Send className="w-3.5 h-3.5" />}
                    >
                      Enviar Orçamento ao Cliente
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onNavigate?.('quotes')}
                      leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                    >
                      Abrir em Orçamentos ({selected.quoteNumber})
                    </Button>
                  </>
                )}
              </div>

              {hasQuote && !hasOrder && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <span className="text-[11px] font-semibold text-[var(--fg-muted)] mr-1">
                    Resposta do cliente:
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={saving}
                    onClick={() =>
                      patchRequest(selected, {
                        status: 'aguardando_resposta_cliente',
                        statusNote: 'Aguardando confirmação do cliente após envio do orçamento.',
                      })
                    }
                  >
                    Aguardando resposta
                  </Button>
                  <Button
                    type="button"
                    variant="success"
                    size="xs"
                    disabled={saving}
                    leftIcon={<ThumbsUp className="w-3 h-3" />}
                    onClick={() =>
                      patchRequest(selected, {
                        status: 'orcamento_aprovado',
                        statusNote: `Cliente aprovou o orçamento ${selected.quoteNumber || ''}. Pronto para converter em Pedido.`,
                      })
                    }
                  >
                    Aprovado
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="xs"
                    disabled={saving}
                    leftIcon={<ThumbsDown className="w-3 h-3" />}
                    onClick={() =>
                      patchRequest(selected, {
                        status: 'orcamento_recusado',
                        statusNote: `Cliente recusou o orçamento ${selected.quoteNumber || ''}.`,
                      })
                    }
                  >
                    Recusado
                  </Button>
                </div>
              )}

              {hasOrder && (
                <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                    <ShoppingCart className="w-4 h-4" />
                    <span>Convertida no Pedido {selected.orderNumber}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => onNavigate?.('orders')}
                  >
                    Ver em Pedidos
                  </Button>
                </div>
              )}
            </Card>

            {/* 3. Notes & Manual Status Update */}
            <Card padding="md" className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-[var(--fg-muted)]">Observações internas do atendimento</span>
                <textarea
                  rows={2}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="Registre detalhes combinados com o cliente ou prazos acordados..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <label className="sm:col-span-5 space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Atualizar status manualmente</span>
                  <select
                    value={selected.status}
                    disabled={saving}
                    onChange={(e) =>
                      patchRequest(selected, {
                        status: e.target.value as StudioRequestStatus,
                        statusNote: statusNote.trim() || undefined,
                        internalNotes,
                      })
                    }
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)]"
                  >
                    {Object.entries(STUDIO_REQUEST_STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="sm:col-span-7 space-y-1">
                  <span className="font-semibold text-[var(--fg-muted)]">Nota do histórico</span>
                  <input
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Ex: Confirmada cor das contas com o cliente"
                    className="w-full h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)]"
                  />
                </label>
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() =>
                    patchRequest(selected, {
                      internalNotes,
                      statusNote: statusNote.trim() || undefined,
                    })
                  }
                >
                  {saving ? 'Salvando…' : 'Salvar Anotações'}
                </Button>
              </div>
            </Card>

            {/* 4. Complete Auditable History Timeline */}
            <Card padding="md" className="space-y-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[var(--primary)]" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg)]">
                  Histórico &amp; Rastreabilidade ({selected.history?.length || 0})
                </h4>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {(selected.history || []).map((h) => (
                  <div
                    key={h.id}
                    className="text-xs p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--fg)]">
                        {STUDIO_REQUEST_STATUS_META[h.toStatus]?.label || h.toStatus}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--fg-muted)]">
                        {new Date(h.date).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">{h.user}</p>
                    {h.note && <p className="text-xs text-[var(--fg-secondary)] mt-1">{h.note}</p>}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Real Pipeline KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total', value: counts.total || 0, tone: 'text-[var(--fg)]' },
          { label: 'Recebidas', value: (counts.pendente_avaliacao || 0) + (counts.em_analise || 0), tone: 'text-amber-600' },
          {
            label: 'Precificação',
            value: (counts.aguardando_precificacao || 0) + (counts.em_precificacao || 0),
            tone: 'text-[var(--primary)]',
          },
          {
            label: 'Precificadas',
            value: (counts.precificacao_concluida || 0) + (counts.orcamento_em_preparacao || 0),
            tone: 'text-sky-600',
          },
          {
            label: 'Em Orçamento',
            value:
              (counts.convertido_orcamento || 0) +
              (counts.orcamento_enviado || 0) +
              (counts.aguardando_resposta_cliente || 0),
            tone: 'text-emerald-600',
          },
          {
            label: 'Pedidos',
            value: (counts.convertida_pedido || 0) + (counts.orcamento_aprovado || 0),
            tone: 'text-emerald-700',
          },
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
            placeholder="Buscar por protocolo, cliente, WhatsApp, orçamento ou pedido…"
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
          {Object.entries(STUDIO_REQUEST_STATUS_META).map(([k, v]) => (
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
          description="Quando clientes enviarem propostas pelo Studio 2D, elas aparecerão aqui para triagem e encaminhamento à Precificação."
        />
      ) : (
        <div className="space-y-2.5">
          {paged.map((r) => {
            const meta = STUDIO_REQUEST_STATUS_META[r.status] || {
              label: r.status,
              shortLabel: r.status,
              variant: 'neutral' as const,
            };
            return (
              <Card
                key={r.id}
                hoverable
                padding="sm"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                onClick={() => setSelectedId(r.id)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#F4F6FA] border border-[var(--border)] shrink-0 overflow-hidden flex items-center justify-center">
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
                      <Badge variant={meta.variant}>{meta.shortLabel}</Badge>
                      {r.costSnapshot && r.costSnapshot.finalPrice > 0 && (
                        <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          R$ {r.costSnapshot.finalPrice.toFixed(2)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--fg-muted)] mt-0.5 truncate">
                      {r.clientWhatsapp} · {r.templateName}
                      {r.quoteNumber ? ` · ${r.quoteNumber}` : ''}
                      {r.orderNumber ? ` · ${r.orderNumber}` : ''} ·{' '}
                      <Clock className="w-3 h-3 inline mr-0.5" />
                      {formatDateBR(r.createdAt)}
                    </p>
                  </div>
                </div>
                <Button type="button" variant="outline" size="sm">
                  Gerenciar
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
