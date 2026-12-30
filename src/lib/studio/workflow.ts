import type { StudioRequest, StudioRequestStatus } from '../../types/studio';

export interface StudioStatusMeta {
  label: string;
  shortLabel: string;
  variant: 'neutral' | 'warning' | 'info' | 'success' | 'danger' | 'primary';
  stepOrder: number;
}

export const STUDIO_REQUEST_STATUS_META: Record<StudioRequestStatus, StudioStatusMeta> = {
  pendente_avaliacao: {
    label: 'Solicitação recebida',
    shortLabel: 'Recebida',
    variant: 'warning',
    stepOrder: 1,
  },
  em_analise: {
    label: 'Em análise',
    shortLabel: 'Em análise',
    variant: 'info',
    stepOrder: 2,
  },
  aguardando_informacoes: {
    label: 'Aguardando informações',
    shortLabel: 'Aguard. info',
    variant: 'warning',
    stepOrder: 2,
  },
  aguardando_precificacao: {
    label: 'Aguardando precificação',
    shortLabel: 'Aguard. preço',
    variant: 'warning',
    stepOrder: 3,
  },
  em_precificacao: {
    label: 'Em precificação',
    shortLabel: 'Em preço',
    variant: 'primary',
    stepOrder: 4,
  },
  precificacao_concluida: {
    label: 'Precificação concluída',
    shortLabel: 'Precificada',
    variant: 'success',
    stepOrder: 5,
  },
  orcamento_em_preparacao: {
    label: 'Orçamento em preparação',
    shortLabel: 'Prep. orçamento',
    variant: 'primary',
    stepOrder: 6,
  },
  aprovado_internamente: {
    label: 'Aprovado internamente',
    shortLabel: 'Aprov. interno',
    variant: 'success',
    stepOrder: 6,
  },
  convertido_orcamento: {
    label: 'Orçamento preparado',
    shortLabel: 'Orç. preparado',
    variant: 'success',
    stepOrder: 7,
  },
  orcamento_enviado: {
    label: 'Orçamento enviado',
    shortLabel: 'Enviado',
    variant: 'info',
    stepOrder: 8,
  },
  aguardando_resposta_cliente: {
    label: 'Aguardando resposta do cliente',
    shortLabel: 'Aguard. cliente',
    variant: 'warning',
    stepOrder: 9,
  },
  orcamento_aprovado: {
    label: 'Orçamento aprovado',
    shortLabel: 'Aprovado',
    variant: 'success',
    stepOrder: 10,
  },
  orcamento_recusado: {
    label: 'Orçamento recusado',
    shortLabel: 'Recusado',
    variant: 'danger',
    stepOrder: 10,
  },
  convertida_pedido: {
    label: 'Convertida em pedido',
    shortLabel: 'Virou pedido',
    variant: 'success',
    stepOrder: 11,
  },
  concluido: {
    label: 'Concluído',
    shortLabel: 'Concluído',
    variant: 'success',
    stepOrder: 12,
  },
  recusado: {
    label: 'Recusado',
    shortLabel: 'Recusado',
    variant: 'danger',
    stepOrder: 10,
  },
  cancelado: {
    label: 'Cancelado',
    shortLabel: 'Cancelado',
    variant: 'neutral',
    stepOrder: 12,
  },
};

export const VALID_STUDIO_STATUSES = new Set<StudioRequestStatus>(
  Object.keys(STUDIO_REQUEST_STATUS_META) as StudioRequestStatus[]
);

/**
 * Prevents the Central from marking completion statuses without the corresponding
 * module record (cost snapshot, quote, or order) actually being saved.
 */
export function validateStudioStatusTransition(
  request: Pick<StudioRequest, 'costSnapshot' | 'quoteId' | 'orderId'>,
  nextStatus: StudioRequestStatus,
  incoming?: { hasCostSnapshot?: boolean; hasQuoteId?: boolean; hasOrderId?: boolean }
): { ok: boolean; reason?: string } {
  const hasPrice = Boolean(incoming?.hasCostSnapshot || (request.costSnapshot && request.costSnapshot.finalPrice > 0));
  const hasQuote = Boolean(incoming?.hasQuoteId || request.quoteId);
  const hasOrder = Boolean(incoming?.hasOrderId || request.orderId);

  if (nextStatus === 'precificacao_concluida' && !hasPrice) {
    return {
      ok: false,
      reason: 'Para marcar como "Precificação concluída", registre primeiro o cálculo no módulo Precificação.',
    };
  }
  if (
    (nextStatus === 'convertido_orcamento' ||
      nextStatus === 'orcamento_enviado' ||
      nextStatus === 'aguardando_resposta_cliente' ||
      nextStatus === 'orcamento_aprovado') &&
    !hasQuote
  ) {
    return {
      ok: false,
      reason: 'Para avançar para este status, gere primeiro o orçamento no módulo Orçamentos.',
    };
  }
  if (nextStatus === 'convertida_pedido' && !hasOrder) {
    return {
      ok: false,
      reason: 'Para marcar como "Convertida em pedido", converta o orçamento aprovado no módulo Orçamentos.',
    };
  }
  return { ok: true };
}

export function broadcastStudioCatalogUpdated(tenantId: string) {
  if (typeof window === 'undefined') return;
  const payload = { tenantId, updatedAt: Date.now() };
  try {
    window.localStorage.setItem(`mirado_studio_sync:${tenantId}`, String(payload.updatedAt));
  } catch {}
  try {
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel('mirado_studio_sync');
      ch.postMessage(payload);
      ch.close();
    }
  } catch {}
}
