'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Boxes,
  Calculator,
  Check,
  FileText,
  Hammer,
  Layers,
  LayoutDashboard,
  Maximize2,
  Settings,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';

export interface ErpModuleShowcaseItem {
  number: string;
  id: string;
  title: string;
  screenshot: string;
  description: string;
  features: string[];
  benefit: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

export const MIRADO_ELEVEN_MODULES: ErpModuleShowcaseItem[] = [
  {
    number: '01',
    id: 'dashboard',
    title: 'Dashboard',
    screenshot: '/images/screenshots/module-01-dashboard.png',
    description: 'Visão executiva personalizável do dia a dia do ateliê em um único painel.',
    features: [
      'Indicadores personalizáveis (exibir, ocultar, arrastar e fixar)',
      'Metas mensais de faturamento, lucro, vendas e peças concluídas',
      'Alertas de solicitações do Estúdio 2D, entregas e estoque baixo',
    ],
    benefit: 'Enxergue rapidamente o que exige atenção hoje sem abrir várias planilhas.',
    icon: LayoutDashboard,
  },
  {
    number: '02',
    id: 'inventory',
    title: 'Estoque de Insumos',
    screenshot: '/images/screenshots/module-02-inventory.png',
    description: 'Controle completo de contas, pérolas, metais, cruzes, fios e embalagens.',
    features: [
      'Três unidades de medida independentes (compra, estoque e consumo)',
      'Custo Médio Ponderado (CMP) atualizado nas entradas',
      'Separação entre saldo físico, reservado em orçamentos e disponível',
    ],
    benefit: 'Evita prometer encomendas sem material e mantém o custo real atualizado.',
    icon: Boxes,
  },
  {
    number: '03',
    id: 'purchases',
    title: 'Compras Necessárias',
    screenshot: '/images/screenshots/module-03-purchases.png',
    description: 'Lista automática de reposição baseada no estoque mínimo e na demanda real.',
    features: [
      'Cálculo do déficit exato de cada insumo crítico',
      'Estimativa financeira total para reposição',
      'Rastreabilidade dos itens abaixo do ponto de reposição',
    ],
    benefit: 'Planeje compras com antecedência e evite atrasos na produção por falta de peça.',
    icon: ShoppingBag,
  },
  {
    number: '04',
    id: 'products',
    title: 'Produtos',
    screenshot: '/images/screenshots/module-04-products.png',
    description: 'Catálogo estruturado com ficha técnica (BOM) e composição real de cada peça.',
    features: [
      'SKU sequencial automático por categoria',
      'Lista de materiais vinculada ao Estoque',
      'Tempo de produção, peso final e variações de preço por canal',
    ],
    benefit: 'Padronize suas receitas e saiba exatamente quanto cada modelo consome.',
    icon: Layers,
  },
  {
    number: '05',
    id: 'pricing',
    title: 'Precificação',
    screenshot: '/images/screenshots/module-05-pricing.png',
    description: 'Motor guiado de formação de preço com explicações claras em cada campo.',
    features: [
      'Soma insumos, perdas técnicas, mão de obra e custos indiretos',
      'Simulação de margem líquida em Pix, Cartão 1x, 12x e Marketplace',
      'Recebe solicitações do Estúdio 2D e devolve o preço calculado à Central',
    ],
    benefit: 'Precifique com segurança e proteja o seu lucro mesmo sem formação contábil.',
    icon: Calculator,
  },
  {
    number: '06',
    id: 'clients',
    title: 'Clientes',
    screenshot: '/images/screenshots/module-06-clients.png',
    description: 'Cadastro organizado de pessoas físicas, noivas, paróquias e lojistas (PJ).',
    features: [
      'Suporte a PF/PJ, múltiplos endereços e WhatsApp',
      'Integração direta com orçamentos e solicitações do Estúdio 2D',
      'Histórico centralizado de atendimento no ateliê',
    ],
    benefit: 'Agilize o atendimento e mantenha o contato de cada cliente sempre à mão.',
    icon: Users,
  },
  {
    number: '07',
    id: 'quotes',
    title: 'Orçamentos',
    screenshot: '/images/screenshots/module-07-quotes.png',
    description: 'Emissão profissional de propostas comerciais em PDF com a marca do ateliê.',
    features: [
      'Validade, prazo de produção, desconto, frete e observações',
      'Reserva preventiva de insumos enquanto a proposta está ativa',
      'Recebe dados prontos da Central do Ateliê após a precificação',
    ],
    benefit: 'Envie propostas elegantes sem redigitar informações e converta em pedido com um clique.',
    icon: FileText,
  },
  {
    number: '08',
    id: 'orders',
    title: 'Pedidos',
    screenshot: '/images/screenshots/module-08-orders.png',
    description: 'Gestão completa dos pedidos confirmados, prazos e linha do tempo.',
    features: [
      'Baixa automática de insumos na conversão do orçamento',
      'Criação imediata de tarefas de produção e título a receber',
      'Histórico detalhado de avanço, entrega e cancelamento',
    ],
    benefit: 'Mantenha cada encomenda rastreada da aprovação até a entrega ao cliente.',
    icon: ShoppingCart,
  },
  {
    number: '09',
    id: 'production',
    title: 'Chão de Fábrica',
    screenshot: '/images/screenshots/module-09-production.png',
    description: 'Quadro visual estilo Kanban para acompanhar cada peça na bancada.',
    features: [
      'Colunas de acompanhamento do andamento produtivo',
      'Miniatura 2D e detalhes das peças vindas do Estúdio',
      'Sincronização automática do progresso no pedido do cliente',
    ],
    benefit: 'Saiba em segundos o que está pendente, em montagem, em acabamento ou concluído.',
    icon: Hammer,
  },
  {
    number: '10',
    id: 'financial',
    title: 'Financeiro',
    screenshot: '/images/screenshots/module-10-financial.png',
    description: 'Fluxo de caixa, contas a pagar, contas a receber e cobranças integradas.',
    features: [
      'Lançamentos de receitas e despesas com parcelamento exato',
      'Recebíveis gerados automaticamente a partir dos pedidos',
      'Exportação de relatórios e leitura OCR de comprovantes',
    ],
    benefit: 'Acompanhe entradas, saídas e saúde financeira real do ateliê sem retrabalho.',
    icon: TrendingUp,
  },
  {
    number: '11',
    id: 'settings',
    title: 'Perfil e Configurações',
    screenshot: '/images/screenshots/module-11-settings.png',
    description: 'Identidade visual, tema claro/escuro, equipe, permissões e dados da conta.',
    features: [
      'Logotipo, paleta de 3 cores e cabeçalho aplicados nos PDFs',
      'Gestão de equipe, convites, matriz de permissões (RBAC) e auditoria',
      'Perfil pessoal, segurança, sessões e gestão da assinatura',
    ],
    benefit: 'Deixe o sistema com a cara do seu ateliê e controle quem acessa cada área.',
    icon: Settings,
  },
];

export interface LandingModulesShowcaseProps {
  availableScreenshots?: string[];
}

export const LandingModulesShowcase: React.FC<LandingModulesShowcaseProps> = ({
  availableScreenshots,
}) => {
  const [selectedId, setSelectedId] = useState<string>(MIRADO_ELEVEN_MODULES[0].id);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [lightboxItem, setLightboxItem] = useState<ErpModuleShowcaseItem | null>(null);

  const selected =
    MIRADO_ELEVEN_MODULES.find((m) => m.id === selectedId) || MIRADO_ELEVEN_MODULES[0];
  const SelectedIcon = selected.icon;
  const isAvailableOnDisk =
    availableScreenshots === undefined || availableScreenshots.includes(selected.screenshot);
  const canDisplayImage = isAvailableOnDisk && !failedImages[selected.id];

  return (
    <section id="modulos" className="py-16 sm:py-22 bg-white border-y border-[#EFE6D6]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-2 mirada-reveal">
          <div className="flex items-center justify-center gap-3 text-[#C69E58]" aria-hidden="true">
            <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#D5BA87]" />
            <span className="w-2 h-2 rotate-45 bg-[#C69E58]" />
            <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#D5BA87]" />
          </div>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#1F1C18]">
            Os 11 módulos integrados do MIRADO
          </h2>
          <p className="text-sm text-[#665B4E]">
            Clique em qualquer módulo para explorar a tela real do sistema, suas funcionalidades e como ela facilita a gestão do seu ateliê.
          </p>
        </div>

        {/* Interactive Module Spotlight */}
        <AnimatePresence mode="wait">
        <motion.div
          key={selected.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-[28px] bg-[#FAF7F2] border border-[#E6DAC4] p-4 sm:p-6 shadow-[0_20px_48px_-26px_rgba(88,65,28,0.22)] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          <div className="lg:col-span-7">
            <div className="relative rounded-2xl overflow-hidden border border-[#DFD2BC] bg-white shadow-sm aspect-[16/10] flex items-center justify-center">
              {canDisplayImage ? (
                <>
                  <img
                    src={selected.screenshot}
                    alt={`Captura real da tela ${selected.title} do MIRADO ERP`}
                    loading="lazy"
                    decoding="async"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [selected.id]: true }))
                    }
                    className="w-full h-full object-cover object-top"
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxItem(selected)}
                    aria-label={`Ampliar tela do módulo ${selected.title}`}
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1F1C18]/85 hover:bg-[#1F1C18] text-white text-[11px] font-semibold cursor-pointer backdrop-blur-sm"
                  >
                    <Maximize2 size={12} />
                    <span>Ampliar tela</span>
                  </button>
                </>
              ) : (
                <div className="p-8 text-center space-y-2.5 max-w-md">
                  <div className="w-12 h-12 rounded-2xl bg-[#F4EAD8] text-[#9A7231] flex items-center justify-center mx-auto">
                    <SelectedIcon size={22} />
                  </div>
                  <p className="text-sm font-bold text-[#1F1C18]">
                    Captura pendente: {selected.title}
                  </p>
                  <p className="text-xs text-[#6B5F50] leading-relaxed">
                    Esta tela real existe no ERP autenticado. Adicione a imagem em:
                    <code className="block mt-1.5 text-[11px] leading-snug bg-white px-2.5 py-1.5 rounded-lg border border-[#E6DAC4] break-all">
                      {selected.screenshot}
                    </code>
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F4EAD8] text-[#8A6427] font-mono text-xs font-bold">
                Módulo {selected.number}
              </span>
              <span className="w-8 h-8 rounded-full bg-white border border-[#E6DAC4] text-[#9A7231] flex items-center justify-center">
                <SelectedIcon size={16} />
              </span>
            </div>
            <h3 className="text-2xl font-bold tracking-[-0.02em] text-[#1F1C18]">
              {selected.title}
            </h3>
            <p className="text-sm text-[#554B3F] leading-relaxed">{selected.description}</p>

            <ul className="space-y-2 text-[13px] text-[#3A3229]">
              {selected.features.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <Check size={15} className="text-[#B88E4A] shrink-0 mt-0.5" strokeWidth={2.5} />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            <div className="p-3.5 rounded-2xl bg-white border border-[#E8DBC5] text-xs text-[#4A4136]">
              <strong className="text-[#8A6427] block mb-0.5">Benefício prático para o ateliê</strong>
              {selected.benefit}
            </div>
          </div>
        </motion.div>
        </AnimatePresence>

        {/* Selector Grid for All 11 Modules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MIRADO_ELEVEN_MODULES.map((mod) => {
            const Icon = mod.icon;
            const active = mod.id === selected.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setSelectedId(mod.id)}
                className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex flex-col gap-2 ${
                  active
                    ? 'bg-[#FAF3E6] border-[#B88E4A] shadow-[0_12px_28px_-16px_rgba(154,114,49,0.35)]'
                    : 'bg-[#FCFBF8] border-[#EAE0CF] hover:border-[#CFAF75] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#B88E4A] text-white'
                        : 'bg-[#F4EAD8] text-[#9A7231]'
                    }`}
                  >
                    <Icon size={15} />
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#9A7231]">
                    {mod.number}
                  </span>
                </div>
                <h4 className="text-[13.5px] font-bold text-[#1F1C18] leading-snug">
                  {mod.title}
                </h4>
                <p className="text-[11.5px] text-[#665B4E] leading-relaxed line-clamp-2">
                  {mod.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lightbox for Full-Size Real Screen Capture */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="max-w-5xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl border border-[#E5D7BF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#EFE6D6] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#9A7231]">
                  {lightboxItem.number}
                </span>
                <span className="font-bold text-sm text-[#1F1C18]">{lightboxItem.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="Fechar ampliação"
                className="w-8 h-8 rounded-full hover:bg-[#FAF4E8] flex items-center justify-center cursor-pointer text-[#4A4136]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="bg-[#F4F6FA] p-2 sm:p-4 max-h-[82vh] overflow-auto">
              <img
                src={lightboxItem.screenshot}
                alt={`Tela real ampliada — ${lightboxItem.title}`}
                className="w-full h-auto rounded-xl border border-[#DFD2BC]"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
