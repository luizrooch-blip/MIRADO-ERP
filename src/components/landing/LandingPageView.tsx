'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
  CreditCard,
  Crown,
  Diamond,
  FileText,
  Hammer,
  Headphones,
  Heart,
  Layers,
  Menu,
  Palette,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { BillingService } from '../../domain/billing/BillingService';
import type { BillingCycle } from '../../domain/types/auth';
import { MiradoLogo } from '../ui/MiradoLogo';
import { LandingModulesShowcase } from './LandingModulesShowcase';
import { LandingStudioShowcase, type DemoVideoChapter } from './LandingStudioShowcase';

export interface LandingLeadData {
  email?: string;
  atelierName?: string;
}

export interface LandingPageViewProps {
  onLogin: () => void;
  onRegister: (planId?: string, billingCycle?: BillingCycle, leadData?: LandingLeadData) => void;
  onOpenApp: () => void;
  isAuthenticated?: boolean;
  userName?: string;
  stripeConfigured?: boolean;
  hasDemoVideo?: boolean;
  demoVideoMp4?: boolean;
  demoVideoWebm?: boolean;
  demoVideoChapters?: DemoVideoChapter[];
  availableModuleScreenshots?: string[];
}

interface KanbanItem {
  id: string;
  code: string;
  title: string;
  client: string;
  price: number;
  step: number;
}

interface StockItem {
  code: string;
  name: string;
  category: string;
  unitBuy: string;
  unitStock: string;
  unitConsume: string;
  physicalQty: number;
  reservedQty: number;
  availableQty: number;
  avgCost: number;
  status: 'critical' | 'warning' | 'normal';
}

const INITIAL_STOCK: StockItem[] = [
  {
    code: 'INS-001',
    name: 'Cristal Checo 8mm Champagne',
    category: 'Contas & Pedrarias',
    unitBuy: 'Fio (100 un)',
    unitStock: 'un',
    unitConsume: 'un',
    physicalQty: 240,
    reservedQty: 180,
    availableQty: 60,
    avgCost: 0.48,
    status: 'critical',
  },
  {
    code: 'INS-002',
    name: 'Fio Cordone Poliamida 210',
    category: 'Fios & Cordões',
    unitBuy: 'Rolo (100m)',
    unitStock: 'm',
    unitConsume: 'cm',
    physicalQty: 120,
    reservedQty: 45,
    availableQty: 75,
    avgCost: 0.85,
    status: 'warning',
  },
  {
    code: 'INS-003',
    name: 'Crucifixo Barroco Ouro 18k',
    category: 'Metais & Cruzes',
    unitBuy: 'Pacote (10 un)',
    unitStock: 'un',
    unitConsume: 'un',
    physicalQty: 32,
    reservedQty: 8,
    availableQty: 24,
    avgCost: 14.5,
    status: 'normal',
  },
  {
    code: 'INS-004',
    name: 'Pérola Shell 10mm Marfim',
    category: 'Contas & Pedrarias',
    unitBuy: 'Fio (45 un)',
    unitStock: 'un',
    unitConsume: 'un',
    physicalQty: 195,
    reservedQty: 59,
    availableQty: 136,
    avgCost: 0.92,
    status: 'normal',
  },
];

const INITIAL_KANBAN: KanbanItem[] = [
  { id: '1', code: '#PED-108', title: 'Terço Crisma Prata 925', client: 'Helena Ramos', price: 240, step: 1 },
  { id: '2', code: '#PED-109', title: '10 Dezenas Batizado Imbuia', client: 'Família Souza', price: 190, step: 1 },
  { id: '3', code: '#PED-104', title: 'Terço Noiva Cristal 10mm', client: 'Maria Eduarda', price: 380, step: 2 },
  { id: '4', code: '#PED-105', title: 'Terço Sacerdotal Hematita', client: 'Pe. Gabriel', price: 175, step: 2 },
  { id: '5', code: '#PED-102', title: 'Terço São Bento Madeira', client: 'Diácono Tiago', price: 150, step: 3 },
  { id: '6', code: '#PED-100', title: 'Terço Família Ouro 18k', client: 'Teresa Vasconcelos', price: 290, step: 4 },
];

const REAL_PLAN_CYCLES: {
  cycle: BillingCycle;
  name: string;
  subtitle: string;
  durationLabel: string;
  badge?: string;
  popular?: boolean;
  icon: 'diamond' | 'layers' | 'crown' | 'star';
  savings: number;
  bullets: string[];
}[] = [
  {
    cycle: 'monthly',
    name: 'Mensal',
    subtitle: 'Ideal para começar',
    durationLabel: '30 dias de acesso',
    icon: 'diamond',
    savings: 0,
    bullets: [
      'Acesso integral aos 11 módulos',
      'Estoque em 3 unidades + CMP',
      'Studio Virtual incluso',
    ],
  },
  {
    cycle: 'quarterly',
    name: 'Trimestral',
    subtitle: '10% de economia',
    durationLabel: '90 dias (3 meses)',
    badge: '-10%',
    icon: 'layers',
    savings: 15.0,
    bullets: [
      'Tudo do plano completo ilimitado',
      'Orçamentos PDF e Kanban',
      'Cancele antes da renovação',
    ],
  },
  {
    cycle: 'semiannual',
    name: 'Semestral',
    subtitle: 'O preferido dos ateliês',
    durationLabel: '180 dias (6 meses)',
    badge: 'Mais Popular',
    popular: true,
    icon: 'crown',
    savings: 59.9,
    bullets: [
      'Todos os módulos sem limites',
      '20% de desconto garantido',
      'Suporte prioritário especializado',
    ],
  },
  {
    cycle: 'annual',
    name: 'Anual',
    subtitle: 'Maior economia do ano',
    durationLabel: '365 dias (12 meses)',
    badge: '30% OFF',
    icon: 'star',
    savings: 179.8,
    bullets: [
      'Menor valor mensal (R$ 34,90)',
      'Economia anual de R$ 179,80',
      'Atualizações contínuas inclusas',
    ],
  },
];

const TESTIMONIALS = [
  {
    quote:
      'O MIRADO trouxe organização, agilidade e paz para o nosso ateliê. Hoje produzimos mais, vendemos melhor e seguimos nossa missão com ainda mais alegria!',
    author: 'Ana Paula Mendes',
    atelier: 'Ateliê Maria de Nazaré',
    avatar: '/images/avatar-ana.jpg',
  },
  {
    quote:
      'Antes eu perdia horas somando fio, cristal e cruz no caderno. Agora o custo médio e a margem saem na hora e sei exatamente o que está reservado.',
    author: 'Marcos Oliveira',
    atelier: 'Oficina Sacra São Bento',
    avatar: '/images/avatar-marcos.jpg',
  },
  {
    quote:
      'Nossos clientes amam montar o terço no Studio Virtual e já receber o orçamento em PDF com a marca do ateliê. Profissionalizou tudo!',
    author: 'Teresa Vasconcelos',
    atelier: 'Ateliê Rosa Mística',
    avatar: '/images/avatar-teresa.jpg',
  },
];

const FEATURES = [
  {
    icon: Palette,
    title: 'Estúdio de Produção',
    desc: 'Configure, visualize e planeje seus terços com o estoque real ativo.',
  },
  {
    icon: Boxes,
    title: 'Controle de Estoque',
    desc: 'Três unidades de medida, saldo reservado e alerta de reposição.',
  },
  {
    icon: Calculator,
    title: 'Custos e Precificação',
    desc: 'Calcule CMP, perdas técnicas, hora trabalhada e venda com segurança.',
  },
  {
    icon: ClipboardCheck,
    title: 'Orçamentos e Pedidos',
    desc: 'Propostas em PDF com sua marca e conversão direta sem redigitar.',
  },
  {
    icon: Hammer,
    title: 'Chão de Fábrica',
    desc: 'Organize cada encomenda em 7 etapas visuais estilo Kanban.',
  },
  {
    icon: TrendingUp,
    title: 'Financeiro Inteligente',
    desc: 'Controle faturamento, contas a pagar/receber e conciliação Pix.',
  },
  {
    icon: BarChart3,
    title: 'Relatórios Avançados',
    desc: 'Tome decisões com DRE, margem real e desempenho do período.',
  },
  {
    icon: ShieldCheck,
    title: 'Segurança e Confiabilidade',
    desc: 'Isolamento multi-tenant, LGPD e auditoria completa por usuário.',
  },
];

const COMPARISON_ROWS = [
  { label: 'Orçamentos e pedidos', old: 'Mensagens perdidas no WhatsApp', next: 'Proposta PDF + link direto no ERP' },
  { label: 'Controle de estoque', old: 'Contagem manual em caderno', next: 'Saldo físico, reservado e CMP automático' },
  { label: 'Cálculo de preço', old: 'Chute sem perda técnica nem hora', next: 'Precificação real com margem preservada' },
  { label: 'Produção na bancada', old: 'Post-its e atrasos de entrega', next: 'Chão de fábrica Kanban em 7 etapas' },
  { label: 'Financeiro do ateliê', old: 'Outra planilha que ninguém atualiza', next: 'Fluxo de caixa, Pix e Stripe integrados' },
];

const MARQUEE_ITEMS = [
  'Estúdio 2D Integrado',
  'Estoque em 3 Unidades',
  'Custo Médio Ponderado',
  'Orçamentos em PDF',
  'Chão de Fábrica Kanban',
  'Financeiro & Pix',
  'Relatórios & DRE',
  'Checkout Seguro Stripe',
  'Multi-tenant & LGPD',
  'Suporte Especializado',
];

const FAQ_ITEMS = [
  {
    q: 'Como funciona o controle de 3 unidades de medida no estoque?',
    a: 'Você compra em rolo, fio ou pacote, controla no estoque em metros ou unidades e consome em centímetros ou peças individuais nas fichas técnicas. A conversão e o custo médio ponderado (CMP) acontecem automaticamente.',
  },
  {
    q: 'Os planos têm diferenças de recursos ou limites escondidos?',
    a: 'Não! Todos os ciclos pertencem ao mesmo Plano MIRADO Completo, com acesso integral e ilimitado aos 11 módulos e ao Studio Virtual. Muda apenas a periodicidade e o desconto: 10% no Trimestral, 20% no Semestral e 30% no Anual.',
  },
  {
    q: 'Como funciona o pagamento e a segurança via Stripe?',
    a: 'Ao criar sua conta e escolher o ciclo desejado, você é direcionado ao checkout seguro da Stripe. Seus dados de cartão nunca ficam salvos no servidor do MIRADO e a confirmação ativa sua assinatura automaticamente via webhook.',
  },
  {
    q: 'O orçamento realmente reserva os insumos antes de virar pedido?',
    a: 'Sim. Ao emitir uma proposta, o sistema separa o saldo reservado do físico disponível, evitando prometer peças sem material na bancada. Quando aprovado, o orçamento vira pedido sem redigitar nada.',
  },
  {
    q: 'Se eu cancelar ou deixar vencer, perco meus dados?',
    a: 'Nunca. Todos os seus produtos, clientes, pedidos e históricos permanecem 100% preservados em modo somente leitura até que você decida renovar sua assinatura.',
  },
  {
    q: 'O Studio Virtual está incluído na assinatura?',
    a: 'Sim. Ele já vem incluso e conectado aos materiais reais ativos do seu estoque, permitindo que seus clientes visualizem e solicitem orçamentos de terços personalizados.',
  },
];

const formatBRL = (value: number) =>
  `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  onLogin,
  onRegister,
  onOpenApp,
  isAuthenticated = false,
  userName = '',
  stripeConfigured = false,
  hasDemoVideo = false,
  demoVideoMp4 = false,
  demoVideoWebm = false,
  demoVideoChapters = [],
  availableModuleScreenshots,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'resumo' | 'estoque' | 'precificacao' | 'kanban' | 'orcamento' | 'studio'
  >('resumo');
  const [testimonialIdx, setTestimonialIdx] = useState(0);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);

  // Simulator states
  const [stockItems, setStockItems] = useState<StockItem[]>(INITIAL_STOCK);
  const [stockSearch, setStockSearch] = useState('');
  const [showAddSupply, setShowAddSupply] = useState(false);
  const [newSupplyName, setNewSupplyName] = useState('');
  const [newSupplyQty, setNewSupplyQty] = useState('100');
  const [newSupplyCost, setNewSupplyCost] = useState('0.70');

  const [kanbanItems, setKanbanItems] = useState<KanbanItem[]>(INITIAL_KANBAN);

  const [calcModel, setCalcModel] = useState<'noiva' | 'tradicional' | 'dezena'>('noiva');
  const [calcHours, setCalcHours] = useState(1.5);
  const [calcHourRate, setCalcHourRate] = useState(34);
  const [calcLossPct, setCalcLossPct] = useState(4);
  const [calcMargin, setCalcMargin] = useState(45);

  const [quoteClient, setQuoteClient] = useState('Maria Eduarda de Alencar');
  const [quoteItem, setQuoteItem] = useState('Terço de Noiva Pérola Shell 10mm — Ouro 18k');
  const [quotePrice, setQuotePrice] = useState(380);
  const [quoteFreight, setQuoteFreight] = useState(32);

  // Inline quick signup handoff (#assinar)
  const [leadCycle, setLeadCycle] = useState<BillingCycle>('semiannual');
  const [leadAtelier, setLeadAtelier] = useState('');
  const [leadEmail, setLeadEmail] = useState('');

  const rootRef = useRef<HTMLDivElement>(null);

  // Scroll-triggered blur-to-sharp reveal (animation-clean)
  useEffect(() => {
    const container = rootRef.current;
    if (!container) return;
    const targets = container.querySelectorAll('.mirada-reveal');
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Auto-rotate testimonials gently
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTestimonialIdx((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  // Flashlight cursor tracking handler (animation-clean)
  const handleFlashlightMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const primaryAction = (cycle: BillingCycle = 'semiannual') => {
    if (isAuthenticated) {
      onOpenApp();
    } else {
      onRegister('basic', cycle);
    }
  };

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    if (!q) return stockItems;
    return stockItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [stockItems, stockSearch]);

  const pricingResult = useMemo(() => {
    const materialBase = calcModel === 'noiva' ? 118 : calcModel === 'tradicional' ? 64 : 31;
    const materialWithLoss = materialBase * (1 + calcLossPct / 100);
    const laborCost = calcHours * calcHourRate;
    const totalCost = materialWithLoss + laborCost;
    const taxPct = 8;
    const divisor = Math.max(0.18, 1 - (taxPct + calcMargin) / 100);
    const suggestedPrice = totalCost / divisor;
    const netProfit = suggestedPrice - totalCost - suggestedPrice * (taxPct / 100);
    return { materialWithLoss, laborCost, totalCost, suggestedPrice, netProfit };
  }, [calcModel, calcHours, calcHourRate, calcLossPct, calcMargin]);

  const handleAddSupply = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSupplyName.trim();
    if (!trimmed) return;
    const qty = Math.max(1, Number(newSupplyQty) || 0);
    const cost = Math.max(0.01, Number(newSupplyCost) || 0);
    const nextCode = `INS-${String(stockItems.length + 1).padStart(3, '0')}`;
    setStockItems((prev) => [
      {
        code: nextCode,
        name: trimmed,
        category: 'Contas & Pedrarias',
        unitBuy: 'Unidade',
        unitStock: 'un',
        unitConsume: 'un',
        physicalQty: qty,
        reservedQty: 0,
        availableQty: qty,
        avgCost: cost,
        status: qty < 30 ? 'warning' : 'normal',
      },
      ...prev,
    ]);
    setNewSupplyName('');
    setShowAddSupply(false);
  };

  const handleAdvanceKanban = (id: string) => {
    setKanbanItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, step: item.step < 4 ? item.step + 1 : 1 } : item
      )
    );
  };

  const handleLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAuthenticated) {
      onOpenApp();
      return;
    }
    onRegister('basic', leadCycle, {
      email: leadEmail.trim(),
      atelierName: leadAtelier.trim(),
    });
  };

  const activeTestimonial = TESTIMONIALS[testimonialIdx];
  const leadPricing = BillingService.getCyclePrice(leadCycle);

  const navLinks = [
    { href: '#topo', label: 'Início' },
    { href: '#modulos', label: 'Módulos' },
    { href: '#estudio-2d', label: 'Estúdio 2D' },
    { href: '#diferenciais', label: 'Diferenciais' },
    { href: '#planos', label: 'Planos' },
    { href: '#faq', label: 'FAQ' },
  ];

  const renderPlanIcon = (kind: 'diamond' | 'layers' | 'crown' | 'star') => {
    if (kind === 'diamond') return <Diamond size={18} />;
    if (kind === 'layers') return <Layers size={18} />;
    if (kind === 'crown') return <Crown size={18} />;
    return <Star size={18} />;
  };

  return (
    <div
      ref={rootRef}
      className="min-h-screen bg-[#FAF7F2] text-[#1F1C18] font-sans antialiased overflow-x-clip selection:bg-[#EBD9B7] selection:text-[#1F1C18]"
    >
      {/* Floating Glass Pill Navbar (mockup reference) */}
      <div className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pb-2 pointer-events-none">
        <header className="pointer-events-auto max-w-6xl mx-auto h-14 px-4 sm:px-5 rounded-full bg-white/82 backdrop-blur-xl border border-[#E7DCC9]/90 shadow-[0_14px_34px_-18px_rgba(94,70,32,0.22)] flex items-center justify-between gap-4">
          <a href="#topo" className="flex items-center gap-2.5 shrink-0 whitespace-nowrap" aria-label="MIRADO — ERP & Ateliê Católico">
            <MiradoLogo variant="icon" tone="dark" className="w-8 h-8 rounded-lg shadow-[0_6px_16px_-6px_rgba(29,24,19,0.45)]" />
            <MiradoLogo variant="wordmark" tone="dark" className="h-[17px] w-auto" />
          </a>

          <nav className="hidden lg:flex items-center gap-6" aria-label="Navegação principal">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[12.5px] font-medium text-[#5A5146] hover:text-[#1F1C18] transition-colors whitespace-nowrap shrink-0 relative after:content-[''] after:block after:h-[1.5px] after:w-0 after:bg-[#B88E4A] after:transition-all hover:after:w-full"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden sm:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={isAuthenticated ? onOpenApp : onLogin}
              className="px-3.5 py-1.5 text-[12.5px] font-semibold text-[#4A4136] hover:text-[#1F1C18] transition-colors whitespace-nowrap cursor-pointer"
            >
              {isAuthenticated ? (userName ? `Olá, ${userName.split(' ')[0]}` : 'Meu painel') : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={() => primaryAction('semiannual')}
              className="h-9 px-4 rounded-full bg-gradient-to-r from-[#C69E58] to-[#A47A36] hover:brightness-105 text-white text-[12.5px] font-semibold transition-all shadow-[0_8px_20px_-8px_rgba(164,122,54,0.65)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <span>{isAuthenticated ? 'Abrir painel' : 'Começar'}</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden w-9 h-9 rounded-full border border-[#E2D6C2] bg-white flex items-center justify-center text-[#1F1C18] cursor-pointer shrink-0"
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
          >
            {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
          </button>
        </header>

        {mobileMenuOpen && (
          <div className="pointer-events-auto lg:hidden mt-2 max-w-6xl mx-auto rounded-3xl bg-white/98 backdrop-blur-xl border border-[#E7DCC9] p-4 shadow-xl space-y-2">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 px-3 rounded-xl text-sm font-medium text-[#4A4136] hover:bg-[#FAF5EB] hover:text-[#1F1C18]"
              >
                {link.label}
              </a>
            ))}
            <div className="pt-2 border-t border-[#EEE5D5] flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (isAuthenticated) onOpenApp();
                  else onLogin();
                }}
                className="w-full py-2.5 rounded-full border border-[#DECFAF] text-sm font-semibold text-[#1F1C18] cursor-pointer"
              >
                {isAuthenticated ? 'Abrir painel' : 'Entrar'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  primaryAction('semiannual');
                }}
                className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#C69E58] to-[#A47A36] text-white text-sm font-semibold cursor-pointer"
              >
                Começar Agora
              </button>
            </div>
          </div>
        )}
      </div>

      <main id="topo">
        {/* HERO — Uploaded MIRADA Mockup layout + real interactive dashboard frame */}
        <section className="relative overflow-hidden pt-8 sm:pt-12 lg:pt-16 pb-16 sm:pb-24">
          {/* Flowing golden silk curves & warm ambient glow */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="absolute -top-20 -right-10 w-[560px] h-[520px] rounded-full bg-[#E8CFA1]/35 blur-[110px]" />
            <div className="absolute top-28 -left-24 w-[420px] h-[380px] rounded-full bg-[#F1E2C6]/60 blur-[95px]" />
            <svg
              viewBox="0 0 1440 620"
              fill="none"
              className="absolute inset-0 w-full h-full opacity-55"
              preserveAspectRatio="xMidYMid slice"
            >
              <path
                d="M-60 440C200 260 460 560 760 360C1060 160 1240 120 1500 180"
                stroke="#CFAF75"
                strokeWidth="1.2"
                strokeOpacity="0.45"
              />
              <path
                d="M-80 180C220 60 560 280 900 140C1180 28 1360 260 1520 220"
                stroke="#CFAF75"
                strokeWidth="1"
                strokeOpacity="0.28"
              />
              <path
                d="M-40 580C320 430 680 620 1080 420C1280 320 1420 340 1520 360"
                fill="#F4ECE0"
                fillOpacity="0.45"
              />
            </svg>
          </div>

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 border border-[#DFCEB0] shadow-[0_6px_18px_-10px_rgba(154,114,49,0.28)] text-[11px] font-semibold text-[#846026]">
                <span className="inline-flex rounded-full h-2 w-2 bg-[#B88E4A] shadow-[0_0_0_3px_rgba(184,142,74,0.22)]" />
                <span>ERP &amp; Studio Virtual para Ateliês Católicos</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[50px] font-bold tracking-[-0.03em] leading-[1.08] text-[#1F1C18]">
                Seu ateliê mais organizado, produtivo e com{' '}
                <span
                  className="text-[#A47A36] italic font-semibold"
                  style={{ fontFamily: 'var(--font-serif, "Playfair Display", Georgia, serif)' }}
                >
                  propósito
                </span>
              </h1>

              <p className="text-sm sm:text-[15.5px] text-[#5B5247] leading-relaxed max-w-lg mx-auto lg:mx-0">
                Planeje, produza, controle e venda com uma plataforma moderna, intuitiva e integrada — do insumo em rolo até o terço entregue nas mãos do cliente.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
                <div className="mirada-beam-wrap w-full sm:w-auto">
                  <span className="mirada-beam-ring" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => primaryAction('semiannual')}
                    className="w-full sm:w-auto h-11 px-6 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white text-[13.5px] font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer shadow-[0_14px_28px_-12px_rgba(158,117,49,0.65)] whitespace-nowrap"
                  >
                    <span>{isAuthenticated ? 'Abrir o ERP' : 'Comece Agora'}</span>
                    <ArrowRight size={15} />
                  </button>
                </div>

                <a
                  href="#demonstracao"
                  className="w-full sm:w-auto h-11 px-6 rounded-full bg-white/85 hover:bg-white border border-[#D9CBB2] text-[#1F1C18] text-[13.5px] font-semibold transition-all inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_-10px_rgba(62,45,18,0.12)] whitespace-nowrap"
                >
                  <span className="w-6 h-6 rounded-full border border-[#B88E4A]/50 flex items-center justify-center text-[#9E7531]">
                    <Play size={10} fill="currentColor" className="ml-0.5" />
                  </span>
                  <span>Ver Demonstração</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 pt-2 text-[12px] text-[#665B4E]">
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-[#B88E4A]" />
                  20 dias gratuitos
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-[#B88E4A]" />
                  Sem cobrança no trial
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-[#B88E4A]" />
                  Contrate quando desejar
                </span>
              </div>
            </div>

            {/* Right — Tilted Crisp Product Preview Window (replaces wireframe from mockup with REAL UI details) */}
            <div className="lg:col-span-6 relative">
              <div className="relative mx-auto max-w-[540px] lg:rotate-[1.8deg] hover:rotate-0 transition-transform duration-700">
                <div className="rounded-[24px] bg-white/95 border border-[#E5D9C5] shadow-[0_34px_70px_-24px_rgba(88,65,28,0.28),inset_0_1px_0_rgba(255,255,255,1)] overflow-hidden">
                  {/* Browser / Tablet Chrome */}
                  <div className="h-9 px-4 bg-[#FAF6F0] border-b border-[#EFE6D6] flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#DFCFC0]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#E7D8B9]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#D8D0C0]" />
                    </div>
                    <span className="text-[10px] font-semibold tracking-[0.06em] uppercase text-[#8A7D6C]">
                      MIRADO · Painel do Ateliê
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Ao vivo
                    </span>
                  </div>

                  {/* Miniature Real ERP Layout */}
                  <div className="grid grid-cols-12 min-h-[290px] sm:min-h-[325px]">
                    {/* Sidebar Mini */}
                    <div className="col-span-3 bg-[#FCF9F4] border-r border-[#F0E7D8] p-3 space-y-2.5 hidden sm:block">
                      <div className="flex items-center gap-1.5 pb-2 border-b border-[#F0E7D8]">
                        <MiradoLogo variant="icon" tone="dark" className="w-5 h-5 rounded-md" />
                        <MiradoLogo variant="wordmark" tone="dark" className="h-[11px] w-auto" />
                      </div>
                      {[
                        { label: 'Dashboard', active: true },
                        { label: 'Estoque', active: false },
                        { label: 'Precificação', active: false },
                        { label: 'Orçamentos', active: false },
                        { label: 'Produção', active: false },
                        { label: 'Studio Virtual', active: false },
                        { label: 'Financeiro', active: false },
                      ].map((nav) => (
                        <div
                          key={nav.label}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold ${
                            nav.active
                              ? 'bg-[#F3E8D4] text-[#7D5A20]'
                              : 'text-[#7F7466]'
                          }`}
                        >
                          {nav.label}
                        </div>
                      ))}
                    </div>

                    {/* Main Dashboard Preview */}
                    <div className="col-span-12 sm:col-span-9 p-4 space-y-3 bg-[#FFFFFF]">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-xl bg-[#FAF4E8] border border-[#E9D9BB] p-2.5">
                          <p className="text-[9.5px] font-semibold text-[#846838]">Faturamento</p>
                          <p className="text-[13px] sm:text-[14px] font-bold text-[#1F1C18] tabular-nums mt-0.5">
                            R$ 14.850
                          </p>
                          <p className="text-[9px] font-semibold text-emerald-700">+24,5%</p>
                        </div>
                        <div className="rounded-xl bg-[#F8F6F2] border border-[#EBE3D6] p-2.5">
                          <p className="text-[9.5px] font-semibold text-[#786E62]">Margem real</p>
                          <p className="text-[13px] sm:text-[14px] font-bold text-[#1F1C18] tabular-nums mt-0.5">
                            64,9%
                          </p>
                          <p className="text-[9px] text-[#84786A]">CMP ativo</p>
                        </div>
                        <div className="rounded-xl bg-[#241E17] text-white p-2.5">
                          <p className="text-[9.5px] text-[#D7C4A4]">Na bancada</p>
                          <p className="text-[13px] sm:text-[14px] font-bold tabular-nums mt-0.5">
                            18 terços
                          </p>
                          <p className="text-[9px] text-[#E6C98F]">6 prontos</p>
                        </div>
                      </div>

                      {/* Real Smooth Golden Revenue Area Chart */}
                      <div className="rounded-xl border border-[#EFE6D6] bg-[#FCFBF8] p-3">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[10px] font-bold text-[#1F1C18]">
                            Evolução de pedidos &amp; entregas
                          </span>
                          <span className="text-[9.5px] font-semibold text-[#9A7231]">
                            Últimos 6 meses
                          </span>
                        </div>
                        <svg viewBox="0 0 360 95" className="w-full h-20" fill="none">
                          <defs>
                            <linearGradient id="miradaChartFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#C69E58" stopOpacity="0.32" />
                              <stop offset="100%" stopColor="#C69E58" stopOpacity="0.02" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M0 78 C45 72, 65 44, 110 52 C155 60, 185 26, 235 34 C285 42, 310 14, 360 18 L360 95 L0 95 Z"
                            fill="url(#miradaChartFill)"
                          />
                          <path
                            d="M0 78 C45 72, 65 44, 110 52 C155 60, 185 26, 235 34 C285 42, 310 14, 360 18"
                            stroke="#B88E4A"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                          />
                          <circle cx="110" cy="52" r="3.5" fill="#fff" stroke="#B88E4A" strokeWidth="2" />
                          <circle cx="235" cy="34" r="3.5" fill="#fff" stroke="#B88E4A" strokeWidth="2" />
                          <circle cx="352" cy="18" r="4" fill="#B88E4A" />
                        </svg>
                      </div>

                      {/* Mini Orders Rows */}
                      <div className="space-y-1.5">
                        {[
                          { code: '#PED-104', name: 'Terço Noiva Cristal 10mm', status: 'Montagem', val: 'R$ 380' },
                          { code: '#PED-102', name: 'Terço São Bento Madeira', status: 'Acabamento', val: 'R$ 150' },
                        ].map((row) => (
                          <div
                            key={row.code}
                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] text-[10px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-bold text-[#9A7231]">{row.code}</span>
                              <span className="font-medium text-[#1F1C18] truncate">{row.name}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="px-2 py-0.5 rounded-full bg-[#F1E5CE] text-[#7D5A20] text-[9px] font-semibold">
                                {row.status}
                              </span>
                              <span className="font-bold tabular-nums text-[#1F1C18]">{row.val}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Floating subtle circular MIRADO brand seal */}
                <div className="hidden lg:block absolute -right-7 -top-9 pointer-events-none select-none opacity-95 drop-shadow-[0_12px_24px_rgba(94,70,32,0.18)]">
                  <MiradoLogo
                    variant="seal-badge"
                    tone="gold"
                    className="w-[88px] h-[88px]"
                  />
                </div>

                {/* Floating miniature artisan photo pill */}
                <div className="hidden sm:flex items-center gap-2.5 absolute -left-5 -bottom-4 px-3 py-2 rounded-2xl bg-white/95 border border-[#E7DAC4] shadow-[0_18px_36px_-14px_rgba(62,45,18,0.22)]">
                  <picture>
                    <source srcSet="/images/studio-rosaries.webp" type="image/webp" />
                    <img
                      src="/images/studio-rosaries.jpg"
                      alt="Terços artesanais configurados no MIRADO"
                      width={44}
                      height={44}
                      decoding="async"
                      className="w-11 h-11 rounded-xl object-cover shrink-0"
                    />
                  </picture>
                  <div className="leading-tight pr-1">
                    <p className="text-[10px] font-semibold text-[#9A7231]">Studio Virtual</p>
                    <p className="text-[11.5px] font-bold text-[#1F1C18]">Catálogo real integrado</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Subtle Marquee Capability Strip (animation-clean) */}
        <section className="border-y border-[#E9DEC9] bg-white/75 py-3.5 overflow-hidden">
          <div className="mirada-marquee-mask">
            <div className="mirada-marquee-track gap-8 items-center">
              {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
                <span
                  key={`${item}-${idx}`}
                  className="inline-flex items-center gap-2.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#7D6E59] whitespace-nowrap"
                >
                  <span className="w-1.5 h-1.5 rotate-45 bg-[#C69E58]" />
                  {item}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Factual Platform Summary Strip */}
        <section className="bg-white border-b border-[#EFE6D6]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EFE6D6]">
            {[
              { value: '11', label: 'Módulos integrados no ERP' },
              { value: '3', label: 'Unidades de medida no estoque' },
              { value: 'Estúdio 2D', label: 'Personalização com estoque real' },
              { value: '20 dias', label: 'Gratuitos para testar na prática' },
            ].map((m) => (
              <div key={m.label} className="py-6 sm:py-8 px-4 text-center space-y-1 mirada-reveal">
                <p className="text-2xl sm:text-3xl font-bold tabular-nums tracking-[-0.03em] text-[#1F1C18]">
                  {m.value}
                </p>
                <p className="text-[11.5px] text-[#72675A]">{m.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 20-Day Free Trial Commercial Section */}
        <section id="trial" className="py-14 sm:py-18 bg-[#F4ECE0]/70 border-y border-[#E6D9C3]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-4 mirada-reveal">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E0CFAF] text-[#8A6427] text-[11px] font-bold uppercase tracking-[0.1em]">
                <Sparkles size={12} />
                Período experimental · 20 dias corridos
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] leading-[1.12] text-[#1F1C18]">
                Conheça o MIRADO na prática.
              </h2>
              <p className="text-sm sm:text-[15px] text-[#5B5247] leading-relaxed max-w-lg">
                Experimente por 20 dias e descubra como organizar, planejar e acompanhar seu ateliê em um único lugar. Sem cobrança durante o período experimental.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => primaryAction('semiannual')}
                  className="h-11 px-6 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white text-[13.5px] font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer shadow-[0_12px_24px_-10px_rgba(158,117,49,0.6)] whitespace-nowrap"
                >
                  <span>Começar gratuitamente</span>
                  <ArrowRight size={15} />
                </button>
                <a
                  href={isAuthenticated ? '/?view=subscription' : '/planos'}
                  className="h-11 px-6 rounded-full bg-white hover:bg-[#FCFBF8] border border-[#D9CBB2] text-[#1F1C18] text-[13.5px] font-semibold transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <span>Conhecer planos</span>
                </a>
              </div>
              <p className="text-[11.5px] text-[#7A6E5F]">
                O período gratuito dura 20 dias corridos a partir da criação da conta. Após o encerramento, você escolhe um plano para continuar — todos os dados permanecem preservados.
              </p>
            </div>

            <div className="lg:col-span-6 mirada-reveal">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  '20 dias gratuitos',
                  'Experimente os módulos disponíveis',
                  'Organize seus produtos e materiais',
                  'Gerencie orçamentos e pedidos',
                  'Conheça o Studio',
                  'Estruture sua equipe',
                ].map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-3 p-4 rounded-2xl bg-white border border-[#EAE0CF] shadow-[0_8px_22px_-16px_rgba(88,65,28,0.18)]"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#F4EAD8] text-[#9A7231] flex items-center justify-center shrink-0">
                      <Check size={13} strokeWidth={2.75} />
                    </span>
                    <span className="text-[13px] font-semibold text-[#1F1C18]">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 11 Real Modules Showcase with Real Screen Captures */}
        <LandingModulesShowcase availableScreenshots={availableModuleScreenshots} />

        {/* Dedicated 2D Studio Showcase & Real Video Demonstration */}
        <LandingStudioShowcase
          onStartTrial={() => primaryAction('semiannual')}
          hasDemoVideo={hasDemoVideo}
          demoVideoMp4={demoVideoMp4}
          demoVideoWebm={demoVideoWebm}
          demoVideoChapters={demoVideoChapters}
        />

        {/* Competitive Differentiators — Strictly Based on Existing MIRADO Features */}
        <section id="diferenciais" className="py-16 sm:py-22 relative">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="text-center max-w-2xl mx-auto space-y-2 mirada-reveal">
              <div className="flex items-center justify-center gap-3 text-[#C69E58]" aria-hidden="true">
                <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#D5BA87]" />
                <span className="w-2 h-2 rotate-45 bg-[#C69E58]" />
                <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#D5BA87]" />
              </div>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#1F1C18]">
                Por que integrar toda a operação no MIRADO
              </h2>
              <p className="text-sm text-[#665B4E]">
                Em vez de planilhas soltas e retrabalho entre ferramentas diferentes, o MIRADO reúne em uma única plataforma as oito frentes que já operam juntas no seu ateliê.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {FEATURES.map((feat, idx) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    onMouseMove={handleFlashlightMove}
                    style={{ transitionDelay: `${idx * 40}ms` }}
                    className="mirada-flashlight mirada-reveal rounded-2xl bg-white border border-[#EAE0CF] p-5 shadow-[0_10px_28px_-18px_rgba(88,65,28,0.18)] hover:-translate-y-0.5 transition-all duration-300"
                  >
                    <div className="relative z-10 flex items-start gap-3.5">
                      <span className="w-10 h-10 rounded-full bg-[#F4EAD8] text-[#9A7231] flex items-center justify-center shrink-0">
                        <Icon size={18} />
                      </span>
                      <div className="space-y-1 min-w-0">
                        <h3 className="text-[13.5px] font-bold text-[#1F1C18] leading-snug">
                          {feat.title}
                        </h3>
                        <p className="text-[12px] text-[#6A5F52] leading-relaxed">{feat.desc}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-3xl bg-[#FAF4E8] border border-[#E6D6B7] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#9A7231]">
                  Fluxo integrado exclusivo
                </p>
                <h3 className="text-xl sm:text-2xl font-bold text-[#1F1C18] tracking-[-0.02em]">
                  Cada módulo faz a sua parte — sem duplicidade de cadastro.
                </h3>
                <p className="text-xs sm:text-sm text-[#5B5247] leading-relaxed">
                  Da solicitação no Estúdio 2D até o financeiro do pedido aprovado, as informações transitam automaticamente entre os módulos do MIRADO preservando histórico, estoque e margem.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-semibold text-[#2E2720]">
                {[
                  'Gestão integrada do ateliê',
                  'Controle de insumos e compras',
                  'Precificação estruturada',
                  'Gestão de clientes e orçamentos',
                  'Controle de pedidos',
                  'Acompanhamento da produção',
                  'Gestão financeira',
                  'Estúdio 2D de personalização',
                ].map((pill) => (
                  <div
                    key={pill}
                    className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-[#E8D9BC]"
                  >
                    <Check size={14} className="text-[#B88E4A] shrink-0" strokeWidth={2.6} />
                    <span>{pill}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Interactive App Tour & Simulator (modocriador.com.br live preview pattern) */}
        <section
          id="demonstracao"
          className="relative overflow-hidden py-16 sm:py-22 bg-[#1D1813] text-[#FAF5EC]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/4 w-[520px] h-[340px] rounded-full bg-[#B88E4A]/22 blur-[120px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 right-10 w-[400px] h-[280px] rounded-full bg-[#9A7231]/18 blur-[110px]"
          />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mirada-reveal">
              <div className="space-y-2 max-w-xl">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#DEC087]">
                  Tour interativo
                </p>
                <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] leading-[1.12]">
                  Veja o MIRADO funcionando antes de criar sua conta.
                </h2>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.07] border border-white/12 overflow-x-auto no-scrollbar max-w-full">
                {(
                  [
                    { id: 'resumo', label: 'Painel' },
                    { id: 'estoque', label: 'Estoque' },
                    { id: 'precificacao', label: 'Precificação' },
                    { id: 'kanban', label: 'Kanban' },
                    { id: 'orcamento', label: 'Orçamento' },
                    { id: 'studio', label: 'Studio' },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#C9A361] text-[#1C160F] shadow-sm'
                          : 'text-[#D6C8B4] hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[26px] bg-[#FAF7F2] text-[#1F1C18] p-4 sm:p-6 shadow-[0_32px_70px_-20px_rgba(0,0,0,0.55)] border border-[#E5D7BF]/60 mirada-reveal overflow-hidden">
              <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
              {activeTab === 'resumo' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-2xl bg-[#F4EAD8] border border-[#E2CFA8] p-4 space-y-1.5">
                      <span className="text-[11px] font-semibold text-[#7E602D]">Faturamento mensal</span>
                      <p className="text-2xl font-bold tabular-nums tracking-[-0.03em]">R$ 14.850</p>
                      <p className="text-[11px] font-semibold text-emerald-800">+24,5% vs mês anterior</p>
                    </div>
                    <div className="rounded-2xl bg-white border border-[#EAE0CF] p-4 space-y-1.5">
                      <span className="text-[11px] font-semibold text-[#6F6558]">Insumos monitorados</span>
                      <p className="text-2xl font-bold tabular-nums tracking-[-0.03em]">
                        {stockItems.length} itens
                      </p>
                      <p className="text-[11px] text-[#7D7162]">
                        {stockItems.filter((i) => i.status === 'critical').length} em reposição crítica
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#EDF5EE] border border-[#CDE2CF] p-4 space-y-1.5">
                      <span className="text-[11px] font-semibold text-[#2C5E35]">Preço sugerido</span>
                      <p className="text-2xl font-bold tabular-nums tracking-[-0.03em] text-[#1B3F22]">
                        {formatBRL(pricingResult.suggestedPrice)}
                      </p>
                      <p className="text-[11px] font-semibold text-[#2C5E35]">
                        Lucro: {formatBRL(pricingResult.netProfit)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#241E17] text-white p-4 space-y-1.5">
                      <span className="text-[11px] font-semibold text-[#D6C3A3]">Produção ativa</span>
                      <p className="text-2xl font-bold tabular-nums tracking-[-0.03em]">
                        {kanbanItems.length} ordens
                      </p>
                      <p className="text-[11px] font-semibold text-[#E8C98E]">
                        {formatBRL(kanbanItems.reduce((s, i) => s + i.price, 0))} na fila
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white border border-[#EAE0CF] overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#FAF6F0] border-b border-[#EFE6D6] flex items-center justify-between text-xs">
                      <span className="font-bold">Ordens recentes na bancada</span>
                      <span className="text-[11px] text-[#7A6E5F]">Clique nas abas acima para simular</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <tbody className="divide-y divide-[#F2EADE]">
                          {kanbanItems.slice(0, 3).map((order) => (
                            <tr key={order.id} className="hover:bg-[#FCF9F4]">
                              <td className="py-2.5 px-4 font-mono font-bold text-[#9A7231] whitespace-nowrap">
                                {order.code}
                              </td>
                              <td className="py-2.5 px-4 font-semibold whitespace-nowrap">{order.client}</td>
                              <td className="py-2.5 px-4 text-[#5D5348]">{order.title}</td>
                              <td className="py-2.5 px-4 tabular-nums font-bold text-right whitespace-nowrap">
                                {formatBRL(order.price)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'estoque' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C7F6E]" />
                      <input
                        type="text"
                        value={stockSearch}
                        onChange={(e) => setStockSearch(e.target.value)}
                        placeholder="Filtrar insumo, código ou categoria..."
                        className="w-full pl-9 pr-4 py-2 rounded-full border border-[#DFD4C2] bg-white text-xs text-[#1F1C18]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddSupply((p) => !p)}
                      className="px-4 py-2 rounded-full bg-[#B88E4A] hover:bg-[#9E7531] text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus size={14} />
                      <span>Adicionar insumo</span>
                    </button>
                  </div>

                  {showAddSupply && (
                    <form
                      onSubmit={handleAddSupply}
                      className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 rounded-2xl bg-white border border-[#E6DAC6]"
                    >
                      <input
                        type="text"
                        value={newSupplyName}
                        onChange={(e) => setNewSupplyName(e.target.value)}
                        placeholder="Ex.: Entremeio N. Sra. Graças"
                        required
                        className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#DFD4C2] text-xs"
                      />
                      <input
                        type="number"
                        value={newSupplyQty}
                        onChange={(e) => setNewSupplyQty(e.target.value)}
                        min={1}
                        className="px-3 py-2 rounded-xl border border-[#DFD4C2] text-xs tabular-nums"
                      />
                      <div className="flex gap-2">
                        <input
                          type="number"
                          step="0.01"
                          value={newSupplyCost}
                          onChange={(e) => setNewSupplyCost(e.target.value)}
                          min={0.01}
                          className="w-full px-3 py-2 rounded-xl border border-[#DFD4C2] text-xs tabular-nums"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-[#1F1C18] text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Salvar
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="rounded-2xl bg-white border border-[#EAE0CF] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#FAF6F0] text-[#706455] border-b border-[#EFE6D6]">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Código</th>
                            <th className="py-2.5 px-4 font-semibold">Insumo</th>
                            <th className="py-2.5 px-4 font-semibold">Conversão</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Físico</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Reservado</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Disponível</th>
                            <th className="py-2.5 px-4 font-semibold text-right">CMP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F2EADE]">
                          {filteredStock.map((item) => (
                            <tr key={item.code} className="hover:bg-[#FCF9F4]">
                              <td className="py-2.5 px-4 font-mono font-bold text-[#9A7231] whitespace-nowrap">
                                {item.code}
                              </td>
                              <td className="py-2.5 px-4 font-medium">{item.name}</td>
                              <td className="py-2.5 px-4 text-[#6B6052] whitespace-nowrap">
                                {item.unitBuy} → {item.unitConsume}
                              </td>
                              <td className="py-2.5 px-4 text-right tabular-nums">{item.physicalQty}</td>
                              <td className="py-2.5 px-4 text-right tabular-nums text-[#6B6052]">
                                {item.reservedQty}
                              </td>
                              <td
                                className={`py-2.5 px-4 text-right tabular-nums font-bold ${
                                  item.status === 'critical'
                                    ? 'text-rose-600'
                                    : item.status === 'warning'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {item.availableQty} {item.unitStock}
                              </td>
                              <td className="py-2.5 px-4 text-right tabular-nums whitespace-nowrap">
                                {formatBRL(item.avgCost)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'precificacao' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 bg-white rounded-2xl border border-[#EAE0CF] p-5 space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'noiva', label: 'Noiva' },
                          { id: 'tradicional', label: 'Tradicional' },
                          { id: 'dezena', label: 'Dezena' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCalcModel(opt.id)}
                          className={`py-2 rounded-full text-xs font-semibold border cursor-pointer transition-all ${
                            calcModel === opt.id
                              ? 'bg-[#241E17] text-white border-[#241E17]'
                              : 'bg-[#FAF7F2] text-[#554B3E] border-[#E3D7C4]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-semibold text-[#4A4136]">
                      <label className="space-y-1.5">
                        <span>Tempo de bancada ({calcHours.toFixed(1)}h)</span>
                        <input
                          type="range"
                          min={0.5}
                          max={6}
                          step={0.5}
                          value={calcHours}
                          onChange={(e) => setCalcHours(Number(e.target.value))}
                          className="w-full accent-[#B88E4A]"
                        />
                      </label>
                      <label className="space-y-1.5">
                        <span>Valor hora (R$ {calcHourRate})</span>
                        <input
                          type="range"
                          min={15}
                          max={90}
                          step={1}
                          value={calcHourRate}
                          onChange={(e) => setCalcHourRate(Number(e.target.value))}
                          className="w-full accent-[#B88E4A]"
                        />
                      </label>
                      <label className="space-y-1.5">
                        <span>Perda técnica ({calcLossPct}%)</span>
                        <input
                          type="range"
                          min={0}
                          max={15}
                          step={1}
                          value={calcLossPct}
                          onChange={(e) => setCalcLossPct(Number(e.target.value))}
                          className="w-full accent-[#B88E4A]"
                        />
                      </label>
                      <label className="space-y-1.5">
                        <span>Margem desejada ({calcMargin}%)</span>
                        <input
                          type="range"
                          min={15}
                          max={70}
                          step={1}
                          value={calcMargin}
                          onChange={(e) => setCalcMargin(Number(e.target.value))}
                          className="w-full accent-[#B88E4A]"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-2xl bg-[#241E17] text-white p-5 flex flex-col justify-between space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-[#D6C3A3]">Preço de venda sugerido</p>
                      <p className="text-3xl sm:text-4xl font-bold tabular-nums tracking-[-0.03em] mt-1">
                        {formatBRL(pricingResult.suggestedPrice)}
                      </p>
                    </div>
                    <div className="space-y-2 text-xs border-t border-white/12 pt-3">
                      <div className="flex justify-between text-[#D6C8B4]">
                        <span>Materiais + perda ({calcLossPct}%)</span>
                        <span className="tabular-nums">{formatBRL(pricingResult.materialWithLoss)}</span>
                      </div>
                      <div className="flex justify-between text-[#D6C8B4]">
                        <span>Mão de obra ({calcHours}h)</span>
                        <span className="tabular-nums">{formatBRL(pricingResult.laborCost)}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-white/12 text-[#E8C98E] font-bold">
                        <span>Lucro líquido preservado</span>
                        <span className="tabular-nums">{formatBRL(pricingResult.netProfit)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'kanban' && (
                <div className="space-y-3">
                  <p className="text-xs text-[#665B4E]">
                    Clique em qualquer cartão para avançar a ordem pela linha de produção.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    {[
                      { step: 1, title: 'Separação', style: 'bg-[#F4EAD8] text-[#7D5A20]' },
                      { step: 2, title: 'Montagem', style: 'bg-[#EEE5D6] text-[#4E3D26]' },
                      { step: 3, title: 'Acabamento', style: 'bg-[#FDF4DC] text-[#7E5210]' },
                      { step: 4, title: 'Pronto p/ envio', style: 'bg-[#E9F3EA] text-[#285931]' },
                    ].map((col) => {
                      const items = kanbanItems.filter((item) => item.step === col.step);
                      return (
                        <div key={col.step} className="space-y-2">
                          <div className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-between ${col.style}`}>
                            <span>{col.title}</span>
                            <span className="tabular-nums">{items.length}</span>
                          </div>
                          {items.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleAdvanceKanban(item.id)}
                              className="w-full text-left p-3.5 rounded-2xl bg-white border border-[#EAE0CF] hover:border-[#B88E4A] transition-all cursor-pointer space-y-1.5"
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-mono font-bold text-[#9A7231]">{item.code}</span>
                                <span className="tabular-nums font-bold">{formatBRL(item.price)}</span>
                              </div>
                              <p className="text-xs font-bold leading-snug">{item.title}</p>
                              <div className="flex items-center justify-between text-[11px] text-[#716658]">
                                <span className="truncate">{item.client}</span>
                                <span className="font-semibold text-[#9A7231] shrink-0">Avançar →</span>
                              </div>
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'orcamento' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 bg-white rounded-2xl border border-[#EAE0CF] p-4 space-y-3">
                    <label className="block space-y-1 text-xs font-semibold text-[#4A4136]">
                      <span>Cliente</span>
                      <input
                        type="text"
                        value={quoteClient}
                        onChange={(e) => setQuoteClient(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#DFD4C2] text-xs"
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold text-[#4A4136]">
                      <span>Descrição da peça</span>
                      <input
                        type="text"
                        value={quoteItem}
                        onChange={(e) => setQuoteItem(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#DFD4C2] text-xs"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block space-y-1 text-xs font-semibold text-[#4A4136]">
                        <span>Valor (R$)</span>
                        <input
                          type="number"
                          value={quotePrice}
                          onChange={(e) => setQuotePrice(Number(e.target.value) || 0)}
                          className="w-full px-3 py-2 rounded-xl border border-[#DFD4C2] text-xs tabular-nums"
                        />
                      </label>
                      <label className="block space-y-1 text-xs font-semibold text-[#4A4136]">
                        <span>Frete (R$)</span>
                        <input
                          type="number"
                          value={quoteFreight}
                          onChange={(e) => setQuoteFreight(Number(e.target.value) || 0)}
                          className="w-full px-3 py-2 rounded-xl border border-[#DFD4C2] text-xs tabular-nums"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DFCEB0] p-6 flex flex-col justify-between space-y-5">
                    <div className="flex items-start justify-between border-b border-[#EFE6D6] pb-3">
                      <div>
                        <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#9A7231]">
                          Proposta comercial PDF
                        </p>
                        <h3 className="text-base font-bold mt-0.5">{quoteClient || 'Cliente'}</h3>
                      </div>
                      <span className="font-mono text-xs text-[#7D7162]">#ORC-2026-041</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 text-xs sm:text-sm">
                      <span className="text-[#4A4136]">{quoteItem || 'Peça artesanal'}</span>
                      <span className="tabular-nums font-bold whitespace-nowrap">{formatBRL(quotePrice)}</span>
                    </div>
                    <div className="pt-3 border-t border-[#EFE6D6] space-y-1 text-xs">
                      <div className="flex justify-between text-[#716658]">
                        <span>Frete estimado</span>
                        <span className="tabular-nums">{formatBRL(quoteFreight)}</span>
                      </div>
                      <div className="flex justify-between text-base font-bold pt-1">
                        <span>Total</span>
                        <span className="tabular-nums text-[#9A7231]">
                          {formatBRL(quotePrice + quoteFreight)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'studio' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-7">
                    <div className="rounded-2xl overflow-hidden border border-[#E7DAC4] bg-white shadow-sm aspect-[16/10]">
                      <picture>
                        <source srcSet="/images/screenshots/studio-2d.webp" type="image/webp" />
                        <img
                          src="/images/screenshots/studio-2d.png"
                          alt="Captura real da interface do Estúdio 2D do MIRADO montando um terço em tempo real"
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover object-top"
                        />
                      </picture>
                    </div>
                  </div>
                  <div className="lg:col-span-5 space-y-4">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4EAD8] text-[#8A6427] text-[11px] font-bold">
                      <Sparkles size={12} />
                      Estúdio 2D Integrado
                    </span>
                    <h3 className="text-2xl font-bold tracking-[-0.02em]">
                      Seu cliente monta o terço usando o seu estoque real.
                    </h3>
                    <p className="text-sm text-[#5B5247] leading-relaxed">
                      Cada conta, entremeio e crucifixo habilitado na Central do Ateliê aparece no configurador 2D sem login e gera proposta pronta com protocolo direto para Precificação e Orçamentos.
                    </p>
                    <a
                      href="/studio"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#241E17] hover:bg-[#382F25] text-white text-xs font-semibold transition-colors"
                    >
                      <Wand2 size={14} />
                      <span>Abrir Estúdio 2D</span>
                      <ArrowUpRight size={14} />
                    </a>
                  </div>
                </div>
              )}
              </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* Editorial Split + Real Artisan Photo + Testimonial Carousel (uploaded MIRADA mockup) */}
        <section id="depoimentos" className="py-16 sm:py-22 relative overflow-hidden">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left — Real Workbench Photo */}
            <div className="lg:col-span-4 mirada-reveal">
              <div className="rounded-3xl overflow-hidden border border-[#E7DAC4] bg-white shadow-[0_24px_54px_-22px_rgba(88,65,28,0.25)]">
                <picture>
                  <source srcSet="/images/atelier-mission.webp" type="image/webp" />
                  <img
                    src="/images/atelier-mission.jpg"
                    alt="Bancada artesanal de ateliê católico com pérolas, alicate e crucifixos dourados"
                    width={960}
                    height={720}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-auto block object-cover aspect-[4/3]"
                  />
                </picture>
              </div>
            </div>

            {/* Center — Mission Copy & Checks */}
            <div className="lg:col-span-4 space-y-4 mirada-reveal">
              <span className="block w-8 h-[2px] bg-[#C69E58]" />
              <h2 className="text-2xl sm:text-[28px] font-bold tracking-[-0.025em] leading-[1.16] text-[#1F1C18]">
                Mais que um sistema.{' '}
                <span className="block text-[#8C6629]">Um parceiro na sua missão.</span>
              </h2>
              <p className="text-[13.5px] text-[#5D5348] leading-relaxed">
                O MIRADO foi pensado para ateliês católicos que desejam crescer, manter a organização e levar ainda mais beleza e significado aos seus produtos.
              </p>
              <ul className="space-y-2.5 pt-1 text-[13px] font-medium text-[#362F27]">
                {[
                  'Interface moderna e intuitiva',
                  'Suporte especializado',
                  'Atualizações contínuas',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#C69E58] text-white flex items-center justify-center shrink-0">
                      <Check size={12} strokeWidth={2.75} />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right — Interactive Testimonial Carousel */}
            <div className="lg:col-span-4 space-y-4 mirada-reveal">
              <div className="relative rounded-3xl bg-white border border-[#EAE0CF] p-6 sm:p-7 shadow-[0_20px_48px_-22px_rgba(88,65,28,0.22)] min-h-[250px] flex flex-col justify-between">
                <span
                  aria-hidden="true"
                  className="text-5xl leading-none font-serif text-[#D4B47B] select-none -mb-2"
                  style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                >
                  &ldquo;
                </span>
                <p className="text-[13.5px] italic text-[#3F382F] leading-relaxed my-2">
                  {activeTestimonial.quote}
                </p>
                <div className="flex items-center gap-3.5 pt-3 border-t border-[#F2EADE]">
                  <picture>
                    <source srcSet={activeTestimonial.avatar.replace(/\.jpg$/i, '.webp')} type="image/webp" />
                    <img
                      src={activeTestimonial.avatar}
                      alt={activeTestimonial.author}
                      width={48}
                      height={48}
                      loading="lazy"
                      decoding="async"
                      className="w-12 h-12 rounded-full object-cover border-2 border-[#E9D7B6] shrink-0"
                    />
                  </picture>
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-[#1F1C18] truncate">
                      {activeTestimonial.author}
                    </p>
                    <p className="text-[11px] text-[#7A6E5F] truncate">
                      {activeTestimonial.atelier}
                    </p>
                    <div className="flex items-center gap-0.5 text-[#C69E58] mt-1">
                      {[0, 1, 2, 3, 4].map((star) => (
                        <Star key={star} size={11} fill="currentColor" />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Carousel Controls */}
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    setTestimonialIdx((prev) => (prev - 1 + TESTIMONIALS.length) % TESTIMONIALS.length)
                  }
                  className="w-8 h-8 rounded-full border border-[#DECFAF] bg-white hover:bg-[#FAF4E8] flex items-center justify-center text-[#5A5044] cursor-pointer"
                  aria-label="Depoimento anterior"
                >
                  <ChevronLeft size={15} />
                </button>
                <div className="flex items-center gap-1.5">
                  {TESTIMONIALS.map((t, idx) => (
                    <button
                      key={t.author}
                      type="button"
                      onClick={() => setTestimonialIdx(idx)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === testimonialIdx ? 'w-6 bg-[#B88E4A]' : 'w-2 bg-[#DFD2BC]'
                      }`}
                      aria-label={`Ver depoimento de ${t.author}`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setTestimonialIdx((prev) => (prev + 1) % TESTIMONIALS.length)}
                  className="w-8 h-8 rounded-full border border-[#DECFAF] bg-white hover:bg-[#FAF4E8] flex items-center justify-center text-[#5A5044] cursor-pointer"
                  aria-label="Próximo depoimento"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Before vs. After Comparison Table (modocriador.com.br) */}
        <section className="py-12 sm:py-16 bg-white border-y border-[#EFE6D6]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8 mirada-reveal">
            <div className="text-center space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9A7231]">
                Tudo num só lugar
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em]">
                Troque controles improvisados por clareza real.
              </h2>
            </div>

            <div className="rounded-3xl border border-[#EAE0CF] overflow-hidden shadow-[0_14px_34px_-20px_rgba(88,65,28,0.18)]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-[13px]">
                  <thead className="bg-[#FAF5EB] text-[#6B5D4A] border-b border-[#EAE0CF]">
                    <tr>
                      <th className="py-3.5 px-5 font-bold">Rotina</th>
                      <th className="py-3.5 px-5 font-semibold">Hoje no improviso</th>
                      <th className="py-3.5 px-5 font-bold text-[#8A6427]">No MIRADO ERP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EADE]">
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.label} className="bg-white">
                        <td className="py-3.5 px-5 font-bold text-[#1F1C18] whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-3.5 px-5 text-[#8A7E70] line-through decoration-[#D9CBB5]">
                          {row.old}
                        </td>
                        <td className="py-3.5 px-5 font-semibold text-[#1F1C18]">
                          <span className="inline-flex items-center gap-2">
                            <Check size={14} className="text-[#B88E4A] shrink-0" />
                            <span>{row.next}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* Real Pricing Section — All 4 real project cycles synced with BillingService.ts & Stripe */}
        <section id="planos" className="py-16 sm:py-22 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[780px] h-[380px] rounded-full bg-[#EAD8B6]/28 blur-[120px]"
          />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="text-center max-w-2xl mx-auto space-y-2 mirada-reveal">
              <div className="flex items-center justify-center gap-3 text-[#C69E58]" aria-hidden="true">
                <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#D5BA87]" />
                <span className="w-2 h-2 rotate-45 bg-[#C69E58]" />
                <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#D5BA87]" />
              </div>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#1F1C18]">
                Escolha o ciclo ideal para o seu ateliê
              </h2>
              <p className="text-sm text-[#665B4E]">
                Um único <strong>Plano MIRADO Completo</strong> — mesmos recursos ilimitados em todos os ciclos. Economize até 30% no anual.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
              {REAL_PLAN_CYCLES.map((plan) => {
                const pricing = BillingService.getCyclePrice(plan.cycle);
                const monthlyWhole = Math.floor(pricing.monthlyEquivalent);
                const monthlyCents = Math.round((pricing.monthlyEquivalent - monthlyWhole) * 100)
                  .toString()
                  .padStart(2, '0');

                return (
                  <div
                    key={plan.cycle}
                    onMouseMove={handleFlashlightMove}
                    className={`mirada-flashlight mirada-badge-safe mirada-reveal relative flex flex-col justify-between rounded-3xl p-6 pt-7 transition-all duration-300 ${
                      plan.popular
                        ? 'bg-white border-2 border-[#B88E4A] shadow-[0_26px_54px_-22px_rgba(154,114,49,0.34)] lg:-translate-y-2'
                        : 'bg-white/95 border border-[#EAE0CF] shadow-[0_14px_34px_-20px_rgba(88,65,28,0.18)]'
                    }`}
                  >
                    {plan.badge && (
                      <span
                        className={`absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shadow-sm ${
                          plan.popular
                            ? 'bg-gradient-to-r from-[#C69E58] to-[#9E7531] text-white'
                            : 'bg-[#F1E5CE] text-[#7D5A20] border border-[#E2CFA8]'
                        }`}
                      >
                        {plan.badge}
                      </span>
                    )}

                    <div className="relative z-10 space-y-5">
                      <div className="flex items-center gap-3 pt-1">
                        <span
                          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                            plan.popular
                              ? 'bg-[#F4EAD8] text-[#9A7231]'
                              : 'bg-[#FAF5EB] text-[#A88240]'
                          }`}
                        >
                          {renderPlanIcon(plan.icon)}
                        </span>
                        <div>
                          <h3 className="text-[16px] font-bold text-[#1F1C18] leading-tight">
                            {plan.name}
                          </h3>
                          <p className="text-[11px] text-[#7A6E5F]">{plan.subtitle}</p>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-baseline gap-0.5">
                          <span className="text-xs font-bold text-[#6B5F50] mr-1">R$</span>
                          <span className="text-4xl font-bold tabular-nums tracking-[-0.035em] text-[#1F1C18]">
                            {monthlyWhole}
                          </span>
                          <span className="text-base font-bold tabular-nums text-[#1F1C18]">
                            ,{monthlyCents}
                          </span>
                          <span className="text-xs text-[#7A6E5F] ml-1">/mês</span>
                        </div>
                        <p className="text-[11px] text-[#7A6E5F] mt-1 tabular-nums">
                          {plan.durationLabel} · total {formatBRL(pricing.total)}
                        </p>
                        {plan.savings > 0 && (
                          <p className="text-[11px] font-semibold text-emerald-700 mt-0.5 tabular-nums">
                            Economia de {formatBRL(plan.savings)}
                          </p>
                        )}
                      </div>

                      <ul className="space-y-2.5 text-[12.5px] text-[#4A4136] border-t border-[#F2EADE] pt-4">
                        {plan.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2">
                            <Check size={14} className="text-[#B88E4A] shrink-0 mt-0.5" strokeWidth={2.5} />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => primaryAction(plan.cycle)}
                      className={`relative z-10 mt-6 w-full h-11 rounded-full text-[13px] font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                        plan.popular
                          ? 'bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white shadow-[0_12px_24px_-10px_rgba(158,117,49,0.65)]'
                          : 'bg-white border border-[#CEB68B] text-[#7D5A20] hover:bg-[#FAF4E8]'
                      }`}
                    >
                      <span>Começar Agora</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                );
              })}
            </div>

            <p className="text-center text-[11.5px] text-[#7A6E5F] inline-flex items-center justify-center gap-2 w-full">
              <CreditCard size={13} className="text-[#B88E4A]" />
              <span>
                Pagamento seguro via Stripe{stripeConfigured ? ' (ativo neste ambiente)' : ''}. Cancele antes do próximo ciclo sem multa.
              </span>
            </p>
          </div>
        </section>

        {/* Inline Quick-Start Signup Bridge (modocriador.com.br #assinar-form) */}
        <section id="assinar" className="py-14 bg-[#F4ECE0]/85 border-y border-[#E6D9C3]">
          <div className="max-w-xl mx-auto px-4 sm:px-6 mirada-reveal">
            <div className="text-center mb-6 space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#1F1C18]">
                Prepare seu ateliê em 1 minuto
              </h2>
              <p className="text-xs sm:text-sm text-[#63584B]">
                Escolha seu ciclo, informe seu e-mail e finalize a criação da conta com Stripe.
              </p>
            </div>

            <form
              onSubmit={handleLeadSubmit}
              className="rounded-3xl bg-white border border-[#E5D7BF] p-5 sm:p-7 shadow-[0_20px_48px_-22px_rgba(88,65,28,0.2)] space-y-4"
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {REAL_PLAN_CYCLES.map((plan) => {
                  const p = BillingService.getCyclePrice(plan.cycle);
                  const active = leadCycle === plan.cycle;
                  return (
                    <button
                      key={plan.cycle}
                      type="button"
                      onClick={() => setLeadCycle(plan.cycle)}
                      className={`rounded-xl border px-2 py-2.5 text-center transition-all cursor-pointer ${
                        active
                          ? 'border-[#B88E4A] bg-[#FAF3E6] text-[#1F1C18] shadow-[0_0_0_1px_rgba(184,142,74,0.35)]'
                          : 'border-[#E7DCC8] bg-[#FCFBF8] text-[#6A5F52] hover:border-[#CEB68B]'
                      }`}
                    >
                      <span className="block text-[11px] font-bold">{plan.name}</span>
                      <span className="block text-xs font-bold tabular-nums mt-0.5">
                        {formatBRL(p.monthlyEquivalent)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-[#756859]">
                    Nome do ateliê
                  </span>
                  <input
                    type="text"
                    value={leadAtelier}
                    onChange={(e) => setLeadAtelier(e.target.value)}
                    placeholder="Ateliê Santa Luzia"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#DFD4C2] text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-[#756859]">
                    Seu melhor e-mail
                  </span>
                  <input
                    type="email"
                    value={leadEmail}
                    onChange={(e) => setLeadEmail(e.target.value)}
                    placeholder="contato@atelie.com.br"
                    required
                    className="w-full h-11 px-3.5 rounded-xl border border-[#DFD4C2] text-sm"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white text-sm font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-2 shadow-[0_14px_28px_-12px_rgba(158,117,49,0.65)]"
              >
                <span>
                  Continuar — {leadPricing.label} ({formatBRL(leadPricing.total)})
                </span>
                <ArrowRight size={15} />
              </button>
            </form>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className="py-16 sm:py-20">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8 mirada-reveal">
            <div className="text-center space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9A7231]">
                Dúvidas frequentes
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em]">
                Perguntas sobre o funcionamento
              </h2>
            </div>

            <div className="rounded-3xl bg-white border border-[#EAE0CF] divide-y divide-[#F2EADE] px-5 sm:px-7 shadow-[0_12px_30px_-20px_rgba(88,65,28,0.18)]">
              {FAQ_ITEMS.map((item, idx) => {
                const open = expandedFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setExpandedFaq(open ? null : idx)}
                      className="w-full py-4.5 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-[13.5px] sm:text-sm font-bold text-[#1F1C18]">
                        {item.q}
                      </span>
                      <ChevronDown
                        size={17}
                        className={`text-[#B88E4A] shrink-0 transition-transform ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <p className="pb-4.5 text-[13px] text-[#5D5348] leading-relaxed">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom Warm Gold CTA Banner (uploaded MIRADA mockup) */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 mirada-reveal">
          <div className="rounded-3xl bg-[#F3ECE0] border border-[#E5D7BF] px-6 sm:px-10 py-8 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4 text-center md:text-left">
              <MiradoLogo
                variant="seal-badge"
                tone="gold"
                className="hidden sm:block w-16 h-16 shrink-0"
              />
              <p className="text-base sm:text-xl font-bold tracking-[-0.02em] text-[#1F1C18] max-w-2xl">
                Faça parte do MIRADO e descubra uma nova forma de administrar seu ateliê com tecnologia, fé e propósito.
              </p>
            </div>
            <button
              type="button"
              onClick={() => primaryAction('semiannual')}
              className="h-11 px-7 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white text-sm font-semibold transition-all shadow-[0_12px_24px_-10px_rgba(158,117,49,0.6)] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0"
            >
              <span>{isAuthenticated ? 'Abrir Painel' : 'Comece Agora'}</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </section>
      </main>

      {/* Footer Trust Bar (uploaded MIRADA mockup) */}
      <footer className="border-t border-[#EAE0CF] bg-white/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-medium text-[#5A5044]">
          <span className="inline-flex items-center gap-2">
            <Users size={15} className="text-[#B88E4A]" />
            Tecnologia a serviço da sua missão
          </span>
          <span className="hidden sm:inline text-[#DFD2BC]">|</span>
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={15} className="text-[#B88E4A]" />
            Dados seguros
          </span>
          <span className="hidden sm:inline text-[#DFD2BC]">|</span>
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={15} className="text-[#B88E4A]" />
            Conformidade LGPD
          </span>
          <span className="hidden sm:inline text-[#DFD2BC]">|</span>
          <span className="inline-flex items-center gap-2">
            <Heart size={15} className="text-[#B88E4A]" />
            Feito com fé
          </span>
        </div>
        <div className="border-t border-[#F2EADE] py-5">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-[#85796A]">
            <div className="flex items-center gap-3">
              <MiradoLogo variant="lockup" tone="dark" className="h-9 w-auto" />
              <span className="hidden md:inline text-[#DFD2BC]">|</span>
              <span className="hidden md:inline">© {new Date().getFullYear()} Todos os direitos reservados</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-5">
              <a href={isAuthenticated ? '/?view=subscription' : '/planos'} className="hover:text-[#1F1C18]">Planos e Assinaturas</a>
              <a href="/studio" className="hover:text-[#1F1C18]">Studio Virtual</a>
              <a href="/privacidade" className="hover:text-[#1F1C18]">Política de Privacidade</a>
              <a href="/termos" className="hover:text-[#1F1C18]">Termos de Uso</a>
              <button
                type="button"
                onClick={isAuthenticated ? onOpenApp : onLogin}
                className="hover:text-[#1F1C18] cursor-pointer"
              >
                Entrar
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
