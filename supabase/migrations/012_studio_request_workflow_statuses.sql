-- =============================================================================
-- MIRADO — ERP & Ateliê Católico - Migration 012: Fluxo Completo Central do Ateliê
-- Aditiva e idempotente — preserva 100% dos registros e status legados
-- =============================================================================

ALTER TABLE public.studio_requests
  ADD COLUMN IF NOT EXISTS order_id TEXT,
  ADD COLUMN IF NOT EXISTS order_number TEXT;

-- Atualiza constraint de status para contemplar o fluxo completo:
-- Recebida -> Análise -> Aguardando/Em Precificação -> Precificação Concluída
-- -> Orçamento em Preparação / Preparado -> Enviado -> Aguardando Resposta
-- -> Aprovado / Recusado -> Convertida em Pedido
ALTER TABLE public.studio_requests
  DROP CONSTRAINT IF EXISTS studio_requests_status_check;

ALTER TABLE public.studio_requests
  ADD CONSTRAINT studio_requests_status_check CHECK (status IN (
    'pendente_avaliacao',
    'em_analise',
    'aguardando_informacoes',
    'aguardando_precificacao',
    'em_precificacao',
    'precificacao_concluida',
    'orcamento_em_preparacao',
    'aprovado_internamente',
    'convertido_orcamento',
    'orcamento_enviado',
    'aguardando_resposta_cliente',
    'orcamento_aprovado',
    'orcamento_recusado',
    'convertida_pedido',
    'concluido',
    'recusado',
    'cancelado'
  ));

CREATE INDEX IF NOT EXISTS idx_studio_requests_tenant_quote ON public.studio_requests(tenant_id, quote_id);
CREATE INDEX IF NOT EXISTS idx_studio_requests_tenant_order ON public.studio_requests(tenant_id, order_id);
