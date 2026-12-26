import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Calculator,
  Check,
  ChevronDown,
  Compass,
  FileText,
  Hammer,
  Layers,
  Menu,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { LiveStatusDot, TiltCard3D } from '../ui/EffectsLibrary';

export interface LandingPageViewProps {
  onLogin: () => void;
  onRegister: (planId?: string) => void;
  onOpenApp: () => void;
  isAuthenticated?: boolean;
  userName?: string;
}

interface KanbanItem {
  id: string;
  code: string;
  title: string;
  client: string;
  price: number;
  step: number;
  tag: string;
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
    name: 'Cristal Checo 8mm Aurora Boreal',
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
  { id: '1', code: '#PED-108', title: 'Terço Crisma Prata 925', client: 'Helena Ramos', price: 240, step: 1, tag: 'Separando cruz' },
  { id: '2', code: '#PED-109', title: '10 Dezenas Batizado Imbuia', client: 'Família Souza', price: 190, step: 1, tag: 'Fio separado' },
  { id: '3', code: '#PED-104', title: 'Terço Noiva Cristal Checo 10mm', client: 'Maria Eduarda', price: 380, step: 2, tag: 'Prioridade' },
  { id: '4', code: '#PED-105', title: 'Terço Sacerdotal Hematita 8mm', client: 'Pe. Gabriel', price: 175, step: 2, tag: 'Nó franciscano' },
  { id: '5', code: '#PED-102', title: 'Terço São Bento Madeira Nobre', client: 'Diácono Tiago', price: 150, step: 3, tag: 'Estojo veludo' },
  { id: '6', code: '#PED-100', title: 'Terço Família Folheado 18k', client: 'Teresa Vasconcelos', price: 290, step: 4, tag: 'Pronto p/ envio' },
];

const FAQ_ITEMS = [
  {
    q: 'Como funciona o controle de 3 unidades de medida no estoque?',
    a: 'Você compra em rolo, fio ou pacote, controla no estoque em metros ou unidades e consome em centímetros ou peças individuais nas fichas técnicas. A conversão e o custo médio ponderado acontecem automaticamente.',
  },
  {
    q: 'O orçamento realmente reserva os insumos antes de virar pedido?',
    a: 'Sim. Ao emitir uma proposta, o sistema separa o saldo reservado do físico disponível, evitando prometer peças sem material na bancada. Quando o cliente aprova, o orçamento vira pedido sem redigitar nada.',
  },
  {
    q: 'O Studio Virtual está incluído na assinatura?',
    a: 'Sim. O configurador utiliza os materiais reais ativos no seu estoque para que seus clientes visualizem e solicitem orçamentos de terços personalizados.',
  },
  {
    q: 'Existe limite de produtos, clientes ou pedidos no plano?',
    a: 'Não. O plano completo inclui usuários, cadastros, fichas técnicas, orçamentos e ordens de produção ilimitados por um valor mensal fixo.',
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
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'resumo' | 'estoque' | 'precificacao' | 'kanban' | 'orcamento'>('resumo');
  const [stockItems, setStockItems] = useState<StockItem[]>(INITIAL_STOCK);
  const [stockSearch, setStockSearch] = useState('');
  const [showAddSupply, setShowAddSupply] = useState(false);
  const [newSupplyName, setNewSupplyName] = useState('');
  const [newSupplyQty, setNewSupplyQty] = useState('120');
  const [newSupplyCost, setNewSupplyCost] = useState('0.65');

  const [kanbanItems, setKanbanItems] = useState<KanbanItem[]>(INITIAL_KANBAN);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);

  const [calcModel, setCalcModel] = useState<'noiva' | 'tradicional' | 'dezena'>('noiva');
  const [calcHours, setCalcHours] = useState(1.5);
  const [calcHourRate, setCalcHourRate] = useState(32);
  const [calcLossPct, setCalcLossPct] = useState(3);
  const [calcTaxPct, setCalcTaxPct] = useState(8);
  const [calcMargin, setCalcMargin] = useState(45);

  const [quoteClient, setQuoteClient] = useState('Maria Eduarda de Alencar');
  const [quoteItem, setQuoteItem] = useState('Terço de Noiva Cristal Checo 10mm — Ouro 18k');
  const [quotePrice, setQuotePrice] = useState(380);
  const [quoteFreight, setQuoteFreight] = useState(32);

  const primaryAction = isAuthenticated ? onOpenApp : () => onRegister('basic');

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
    const divisor = Math.max(0.15, 1 - (calcTaxPct + calcMargin) / 100);
    const suggestedPrice = totalCost / divisor;
    const netProfit = suggestedPrice - totalCost - suggestedPrice * (calcTaxPct / 100);
    return {
      materialWithLoss,
      laborCost,
      totalCost,
      suggestedPrice,
      netProfit,
    };
  }, [calcModel, calcHours, calcHourRate, calcLossPct, calcTaxPct, calcMargin]);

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
    setNewSupplyQty('120');
    setNewSupplyCost('0.65');
    setShowAddSupply(false);
  };

  const handleAdvanceKanban = (id: string) => {
    setKanbanItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, step: item.step < 4 ? item.step + 1 : 1 } : item
      )
    );
  };

  const handleAddKanbanOrder = () => {
    const nextNum = 110 + kanbanItems.length;
    setKanbanItems((prev) => [
      {
        id: String(Date.now()),
        code: `#PED-${nextNum}`,
        title: 'Terço Personalizado N. Sra. Aparecida',
        client: 'Paróquia São José',
        price: 265,
        step: 1,
        tag: 'Novo',
      },
      ...prev,
    ]);
  };

  const navLinks = [
    { href: '#recursos', label: 'Recursos' },
    { href: '#simulador', label: 'Simulador' },
    { href: '#studio', label: 'Studio Virtual' },
    { href: '#plano', label: 'Plano' },
    { href: '#faq', label: 'FAQ' },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FC] text-[#111522] font-sans antialiased overflow-x-clip">
      {/* Minimal Glass Sticky Navbar — Nexora style */}
      <header className="sticky top-0 z-40 h-15 bg-white/82 backdrop-blur-xl border-b border-[#111522]/[0.06]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <a href="#topo" className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
            <span className="w-8 h-8 rounded-xl bg-[#2D5BE3] text-white flex items-center justify-center shadow-[0_6px_16px_-6px_rgba(45,91,227,0.6)]">
              <Compass size={16} />
            </span>
            <span className="text-[14.5px] font-bold tracking-[-0.02em] text-[#111522]">
              MIRADO
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7" aria-label="Navegação principal">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[13px] font-medium text-[#4A5568] hover:text-[#111522] transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={isAuthenticated ? onOpenApp : onLogin}
              className="text-[13px] font-semibold text-[#334155] hover:text-[#111522] px-3 py-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              {isAuthenticated ? (userName ? `Olá, ${userName.split(' ')[0]}` : 'Meu painel') : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={primaryAction}
              className="px-4 py-2 rounded-full bg-[#2D5BE3] hover:bg-[#2349BD] text-white text-[13px] font-semibold transition-all shadow-[0_8px_20px_-8px_rgba(45,91,227,0.55)] whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
            >
              <span>{isAuthenticated ? 'Abrir painel' : 'Começar agora'}</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden w-10 h-10 rounded-full border border-[#111522]/10 bg-white flex items-center justify-center text-[#111522] cursor-pointer shrink-0"
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white/98 backdrop-blur-xl border-b border-[#111522]/10 px-4 py-4 space-y-3 shadow-xl">
            <div className="flex flex-col space-y-1">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 px-2 text-sm font-medium text-[#334155] hover:text-[#111522] rounded-xl hover:bg-[#F5F7FC]"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="pt-3 border-t border-[#111522]/8 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (isAuthenticated) onOpenApp();
                  else onLogin();
                }}
                className="w-full py-2.5 rounded-full border border-[#111522]/12 text-sm font-semibold text-[#111522] cursor-pointer"
              >
                {isAuthenticated ? 'Abrir painel' : 'Entrar'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  primaryAction();
                }}
                className="w-full py-2.5 rounded-full bg-[#2D5BE3] text-white text-sm font-semibold cursor-pointer"
              >
                {isAuthenticated ? 'Ir para o ERP' : 'Começar agora'}
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="topo">
        {/* HERO — Nexora #2 Split Editorial Layout with 3D Frosted Glass Panels */}
        <section className="relative overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#F4F7FE] to-[#EEF3FC] pt-10 sm:pt-14 lg:pt-16 pb-14 sm:pb-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 w-[560px] h-[460px] rounded-full bg-[#2D5BE3]/[0.09] blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-32 -left-24 w-[380px] h-[340px] rounded-full bg-[#7C6FF0]/[0.08] blur-[100px]"
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Copy Column */}
            <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-[#2D5BE3]/18 shadow-[0_4px_14px_-6px_rgba(45,91,227,0.25)] text-[11px] font-semibold text-[#1E3A8A]">
                <LiveStatusDot tone="primary" size="sm" />
                <span>Plataforma ERP + Studio Virtual para Ateliês</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.035em] leading-[1.06] text-[#0F172A]">
                Ferramentas precisas para{' '}
                <span className="text-[#2D5BE3]">gestão sagrada</span>.
              </h1>

              <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-xl mx-auto lg:mx-0">
                Controle saldo físico e reservado em três unidades de medida, calcule preços com perdas reais e acompanhe cada terço da proposta à entrega final.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
                <button
                  type="button"
                  onClick={primaryAction}
                  className="w-full sm:w-auto h-11 px-6 rounded-full bg-[#2D5BE3] hover:bg-[#2349BD] text-white text-[13.5px] font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer shadow-[0_14px_28px_-10px_rgba(45,91,227,0.55)] whitespace-nowrap"
                >
                  <span>{isAuthenticated ? 'Abrir o ERP' : 'Começar agora'}</span>
                  <ArrowRight size={15} />
                </button>
                <a
                  href="#simulador"
                  className="w-full sm:w-auto h-11 px-6 rounded-full bg-white hover:bg-[#F8FAFC] border border-[#111522]/12 text-[#111522] text-[13.5px] font-semibold transition-all inline-flex items-center justify-center gap-2 shadow-[var(--shadow-xs)] whitespace-nowrap"
                >
                  <span>Ver simulador</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 pt-2 text-[12px] text-[#475569]">
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-[#2D5BE3]" />
                  Sem limite de peças
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-[#2D5BE3]" />
                  CMP automático
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-[#2D5BE3]" />
                  Studio incluso
                </span>
              </div>
            </div>

            {/* Right 3D Glass Visual Column */}
            <div className="lg:col-span-6 relative">
              <TiltCard3D intensity={4}>
                <div className="relative mx-auto max-w-[540px]">
                  <div className="rounded-[28px] overflow-hidden border border-white/80 bg-white/60 shadow-[0_32px_70px_-24px_rgba(30,58,138,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-md">
                    <img
                      src="/images/mirado-hero-glass.jpg"
                      alt="Painéis translúcidos de vidro e pérolas representando o sistema MIRADO"
                      className="w-full h-auto block object-cover aspect-[4/3]"
                    />
                  </div>

                  {/* Floating glass chip 1 — top-left */}
                  <div className="hidden sm:flex items-center gap-2.5 absolute -left-4 top-8 px-3.5 py-2.5 rounded-2xl bg-white/88 backdrop-blur-xl border border-white shadow-[0_14px_30px_-14px_rgba(15,23,42,0.22)] mirado-float-subtle">
                    <span className="w-8 h-8 rounded-xl bg-[#EFEBFF] text-[#4F46E5] flex items-center justify-center shrink-0">
                      <TrendingUp size={15} />
                    </span>
                    <div className="leading-tight">
                      <p className="text-[10.5px] font-medium text-[#64748B]">Margem líquida</p>
                      <p className="text-[13px] font-bold text-[#0F172A] tabular-nums">64,9% real</p>
                    </div>
                  </div>

                  {/* Floating glass chip 2 — bottom-right */}
                  <div
                    className="hidden sm:flex items-center gap-2.5 absolute -right-3 bottom-8 px-3.5 py-2.5 rounded-2xl bg-[#111522]/92 text-white backdrop-blur-xl border border-white/15 shadow-[0_18px_36px_-14px_rgba(15,23,42,0.48)] mirado-float-subtle"
                    style={{ animationDelay: '1.6s' }}
                  >
                    <span className="w-8 h-8 rounded-xl bg-[#2D5BE3] text-white flex items-center justify-center shrink-0">
                      <Boxes size={15} />
                    </span>
                    <div className="leading-tight">
                      <p className="text-[10.5px] text-slate-300">Reserva automática</p>
                      <p className="text-[13px] font-bold text-[#BEF264] tabular-nums">CMP · 3 unid.</p>
                    </div>
                  </div>
                </div>
              </TiltCard3D>
            </div>
          </div>
        </section>

        {/* Crisp Metrics Strip — Nexora #2 */}
        <section className="bg-white border-y border-[#111522]/[0.07]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#111522]/[0.06]">
            {[
              { value: '+28.400', label: 'Peças em fichas técnicas' },
              { value: '100%', label: 'Custo médio ponderado' },
              { value: 'R$ 1,8M+', label: 'Em pedidos monitorados' },
              { value: '15 seg', label: 'Para emitir proposta PDF' },
            ].map((metric) => (
              <div key={metric.label} className="py-7 sm:py-9 px-4 text-center space-y-1">
                <p className="text-2xl sm:text-3xl font-bold font-sans tabular-nums tracking-[-0.03em] text-[#0F172A]">
                  {metric.value}
                </p>
                <p className="text-xs text-[#5B6679]">{metric.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* INTERACTIVE SIMULATOR BAND — AirLume Deep Fluted Indigo Stage */}
        <section
          id="simulador"
          className="relative overflow-hidden bg-[#0A122C] text-white py-16 sm:py-22"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 1px, transparent 1px, transparent 44px)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 left-1/4 w-[520px] h-[360px] rounded-full bg-[#2D5BE3]/32 blur-[120px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 right-10 w-[380px] h-[300px] rounded-full bg-[#6D5BE3]/25 blur-[110px]"
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#93B4FF]">
                  Demonstração interativa
                </p>
                <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12]">
                  Experimente o MIRADO antes de entrar.
                </h2>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.08] border border-white/15 backdrop-blur-md overflow-x-auto no-scrollbar max-w-full">
                {(
                  [
                    { id: 'resumo', label: 'Resumo' },
                    { id: 'estoque', label: 'Estoque' },
                    { id: 'precificacao', label: 'Precificação' },
                    { id: 'kanban', label: 'Kanban' },
                    { id: 'orcamento', label: 'Orçamento' },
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
                          ? 'bg-white text-[#0F172A] shadow-sm'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* White Glass Floating App Frame */}
            <div className="rounded-[26px] bg-white text-[#111522] p-4 sm:p-6 shadow-[0_32px_70px_-20px_rgba(0,0,0,0.55)] border border-white/25">
              {activeTab === 'resumo' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="rounded-[20px] bg-[#EFEBFF] border border-[#6352E8]/20 p-4 space-y-2 text-[#1E1947]">
                      <span className="text-[11.5px] font-semibold opacity-75">Faturamento mensal</span>
                      <p className="text-2xl font-bold font-sans tabular-nums tracking-[-0.03em]">
                        R$ 14.850
                      </p>
                      <p className="text-[11px] font-semibold text-emerald-800">+24,5% vs mês anterior</p>
                    </div>
                    <div className="rounded-[20px] bg-[#F5F7FC] border border-[#111522]/[0.07] p-4 space-y-2">
                      <span className="text-[11.5px] font-semibold text-[#5B6679]">Insumos monitorados</span>
                      <p className="text-2xl font-bold font-sans tabular-nums tracking-[-0.03em] text-[#0F172A]">
                        {stockItems.length} itens
                      </p>
                      <p className="text-[11px] text-[#5B6679]">
                        {stockItems.filter((i) => i.status === 'critical').length} em alerta crítico
                      </p>
                    </div>
                    <div className="rounded-[20px] bg-[#ECF8E2] border border-[#4D7C0F]/18 p-4 space-y-2 text-[#1A3309]">
                      <span className="text-[11.5px] font-semibold opacity-75">Preço sugerido atual</span>
                      <p className="text-2xl font-bold font-sans tabular-nums tracking-[-0.03em]">
                        {formatBRL(pricingResult.suggestedPrice)}
                      </p>
                      <p className="text-[11px] font-semibold text-emerald-900">
                        Lucro: {formatBRL(pricingResult.netProfit)}
                      </p>
                    </div>
                    <div className="rounded-[20px] bg-gradient-to-br from-[#1E2436] to-[#10141F] border border-white/10 p-4 space-y-2 text-white">
                      <span className="text-[11.5px] font-semibold text-slate-300">Em produção ativa</span>
                      <p className="text-2xl font-bold font-sans tabular-nums tracking-[-0.03em]">
                        {kanbanItems.length} ordens
                      </p>
                      <p className="text-[11px] font-semibold text-[#BEF264]">
                        {formatBRL(kanbanItems.reduce((sum, i) => sum + i.price, 0))} na fila
                      </p>
                    </div>
                  </div>

                  <div className="rounded-[18px] border border-[#111522]/[0.07] overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#F5F7FC] border-b border-[#111522]/[0.06] flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0F172A]">Ordens recentes na bancada</span>
                      <span className="text-[11px] text-[#5B6679]">Clique nas abas acima para testar</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <tbody className="divide-y divide-[#111522]/[0.05]">
                          {kanbanItems.slice(0, 3).map((order) => (
                            <tr key={order.id} className="hover:bg-[#F5F7FC]">
                              <td className="py-2.5 px-4 font-mono font-semibold text-[#2349BD] whitespace-nowrap">{order.code}</td>
                              <td className="py-2.5 px-4 font-semibold text-[#0F172A] whitespace-nowrap">{order.client}</td>
                              <td className="py-2.5 px-4 text-[#475569]">{order.title}</td>
                              <td className="py-2.5 px-4 font-sans tabular-nums font-semibold text-right whitespace-nowrap">{formatBRL(order.price)}</td>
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
                      <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
                      <input
                        type="text"
                        value={stockSearch}
                        onChange={(e) => setStockSearch(e.target.value)}
                        placeholder="Filtrar por nome, código ou categoria..."
                        className="w-full pl-9 pr-4 py-2 rounded-full border border-[#111522]/12 bg-[#F8FAFC] text-xs text-[#111522]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddSupply((prev) => !prev)}
                      className="px-4 py-2 rounded-full bg-[#2D5BE3] hover:bg-[#2349BD] text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Plus size={14} />
                      <span>Adicionar insumo</span>
                    </button>
                  </div>

                  {showAddSupply && (
                    <form
                      onSubmit={handleAddSupply}
                      className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 rounded-2xl bg-[#F5F7FC] border border-[#111522]/[0.08]"
                    >
                      <input
                        type="text"
                        value={newSupplyName}
                        onChange={(e) => setNewSupplyName(e.target.value)}
                        placeholder="Nome do insumo"
                        required
                        className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#111522]/12 bg-white text-xs"
                      />
                      <input
                        type="number"
                        value={newSupplyQty}
                        onChange={(e) => setNewSupplyQty(e.target.value)}
                        placeholder="Qtd"
                        min={1}
                        className="px-3 py-2 rounded-xl border border-[#111522]/12 bg-white text-xs tabular-nums"
                      />
                      <div className="flex gap-2">
                        <input
                          type="number"
                          step="0.01"
                          value={newSupplyCost}
                          onChange={(e) => setNewSupplyCost(e.target.value)}
                          placeholder="Custo"
                          min={0.01}
                          className="w-full px-3 py-2 rounded-xl border border-[#111522]/12 bg-white text-xs tabular-nums"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-[#111522] text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Salvar
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="rounded-[18px] border border-[#111522]/[0.07] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F5F7FC] text-[#5B6679] border-b border-[#111522]/[0.07]">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Código</th>
                            <th className="py-2.5 px-4 font-semibold">Insumo</th>
                            <th className="py-2.5 px-4 font-semibold">Unidades</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Físico</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Reservado</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Disponível</th>
                            <th className="py-2.5 px-4 font-semibold text-right">CMP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#111522]/[0.05]">
                          {filteredStock.map((item) => (
                            <tr key={item.code} className="hover:bg-[#F5F7FC]">
                              <td className="py-2.5 px-4 font-mono font-semibold text-[#2349BD] whitespace-nowrap">
                                {item.code}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-[#0F172A]">{item.name}</td>
                              <td className="py-2.5 px-4 text-[#5B6679] whitespace-nowrap">
                                {item.unitBuy} → {item.unitConsume}
                              </td>
                              <td className="py-2.5 px-4 text-right tabular-nums">{item.physicalQty}</td>
                              <td className="py-2.5 px-4 text-right tabular-nums text-[#5B6679]">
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
                  <div className="lg:col-span-7 bg-[#F5F7FC] rounded-[20px] border border-[#111522]/[0.07] p-5 space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#334155] block">Modelo base</label>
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
                                ? 'bg-[#111522] text-white border-[#111522]'
                                : 'bg-white text-[#334155] border-[#111522]/10'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
                        <span>Tempo de bancada ({calcHours.toFixed(1)}h)</span>
                        <input
                          type="range"
                          min={0.5}
                          max={6}
                          step={0.5}
                          value={calcHours}
                          onChange={(e) => setCalcHours(Number(e.target.value))}
                          className="w-full accent-[#2D5BE3]"
                        />
                      </label>
                      <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
                        <span>Valor hora (R$ {calcHourRate})</span>
                        <input
                          type="range"
                          min={15}
                          max={90}
                          step={1}
                          value={calcHourRate}
                          onChange={(e) => setCalcHourRate(Number(e.target.value))}
                          className="w-full accent-[#2D5BE3]"
                        />
                      </label>
                      <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
                        <span>Perda técnica ({calcLossPct}%)</span>
                        <input
                          type="range"
                          min={0}
                          max={15}
                          step={1}
                          value={calcLossPct}
                          onChange={(e) => setCalcLossPct(Number(e.target.value))}
                          className="w-full accent-[#2D5BE3]"
                        />
                      </label>
                      <label className="space-y-1.5 text-xs font-semibold text-[#334155]">
                        <span>Margem ({calcMargin}%) · Taxas ({calcTaxPct}%)</span>
                        <input
                          type="range"
                          min={15}
                          max={70}
                          step={1}
                          value={calcMargin}
                          onChange={(e) => {
                            setCalcMargin(Number(e.target.value));
                            setCalcTaxPct(8);
                          }}
                          className="w-full accent-[#2D5BE3]"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-[20px] bg-gradient-to-br from-[#1E2436] to-[#10141F] text-white p-5 flex flex-col justify-between space-y-5">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-300">Preço de venda sugerido</p>
                      <p className="text-3xl sm:text-4xl font-bold font-sans tabular-nums tracking-[-0.03em] text-white">
                        {formatBRL(pricingResult.suggestedPrice)}
                      </p>
                    </div>
                    <div className="space-y-2 text-xs border-t border-white/12 pt-3.5">
                      <div className="flex justify-between text-slate-300">
                        <span>Materiais + perda ({calcLossPct}%)</span>
                        <span className="tabular-nums">{formatBRL(pricingResult.materialWithLoss)}</span>
                      </div>
                      <div className="flex justify-between text-slate-300">
                        <span>Mão de obra ({calcHours}h)</span>
                        <span className="tabular-nums">{formatBRL(pricingResult.laborCost)}</span>
                      </div>
                      <div className="flex justify-between text-slate-200 font-semibold">
                        <span>Custo total da peça</span>
                        <span className="tabular-nums">{formatBRL(pricingResult.totalCost)}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-white/12 text-[#BEF264] font-bold">
                        <span>Lucro líquido preservado</span>
                        <span className="tabular-nums">{formatBRL(pricingResult.netProfit)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'kanban' && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-[#475569]">
                      Clique em qualquer cartão para avançar a ordem pela linha de produção.
                    </p>
                    <button
                      type="button"
                      onClick={handleAddKanbanOrder}
                      className="px-3.5 py-1.5 rounded-full bg-[#2D5BE3] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Plus size={13} />
                      <span>Nova ordem</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    {[
                      { step: 1, title: 'Separação', accent: 'bg-[#EFEBFF] text-[#1E1947]' },
                      { step: 2, title: 'Montagem', accent: 'bg-[#EEF4FF] text-[#142B6E]' },
                      { step: 3, title: 'Acabamento', accent: 'bg-[#FEF6DC] text-[#78350F]' },
                      { step: 4, title: 'Pronto p/ envio', accent: 'bg-[#ECF8E2] text-[#1A3309]' },
                    ].map((col) => {
                      const items = kanbanItems.filter((item) => item.step === col.step);
                      return (
                        <div key={col.step} className="space-y-2">
                          <div className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-between ${col.accent}`}>
                            <span>{col.title}</span>
                            <span className="tabular-nums">{items.length}</span>
                          </div>
                          <div className="space-y-2">
                            {items.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleAdvanceKanban(item.id)}
                                className="w-full text-left p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#111522]/[0.07] hover:border-[#2D5BE3]/45 hover:bg-white transition-all cursor-pointer space-y-1.5"
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-mono font-bold text-[#2349BD]">{item.code}</span>
                                  <span className="tabular-nums font-semibold text-[#0F172A]">
                                    {formatBRL(item.price)}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-[#0F172A] leading-snug">{item.title}</p>
                                <div className="flex items-center justify-between text-[11px] text-[#5B6679]">
                                  <span className="truncate">{item.client}</span>
                                  <span className="font-semibold text-[#2349BD] shrink-0">Avançar →</span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'orcamento' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 bg-[#F5F7FC] rounded-[20px] border border-[#111522]/[0.07] p-4 space-y-3">
                    <label className="block space-y-1 text-xs font-semibold text-[#334155]">
                      <span>Cliente</span>
                      <input
                        type="text"
                        value={quoteClient}
                        onChange={(e) => setQuoteClient(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#111522]/12 bg-white text-xs"
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold text-[#334155]">
                      <span>Descrição da peça</span>
                      <input
                        type="text"
                        value={quoteItem}
                        onChange={(e) => setQuoteItem(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#111522]/12 bg-white text-xs"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block space-y-1 text-xs font-semibold text-[#334155]">
                        <span>Valor (R$)</span>
                        <input
                          type="number"
                          value={quotePrice}
                          onChange={(e) => setQuotePrice(Number(e.target.value) || 0)}
                          className="w-full px-3 py-2 rounded-xl border border-[#111522]/12 bg-white text-xs tabular-nums"
                        />
                      </label>
                      <label className="block space-y-1 text-xs font-semibold text-[#334155]">
                        <span>Frete (R$)</span>
                        <input
                          type="number"
                          value={quoteFreight}
                          onChange={(e) => setQuoteFreight(Number(e.target.value) || 0)}
                          className="w-full px-3 py-2 rounded-xl border border-[#111522]/12 bg-white text-xs tabular-nums"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="lg:col-span-7 bg-white rounded-[20px] border border-[#111522]/[0.09] p-5 sm:p-6 flex flex-col justify-between space-y-5 shadow-[var(--shadow-xs)]">
                    <div className="flex items-start justify-between gap-4 border-b border-[#111522]/[0.07] pb-3.5">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#2349BD]">
                          Proposta comercial
                        </p>
                        <h3 className="text-base font-bold text-[#0F172A] mt-0.5">{quoteClient || 'Cliente'}</h3>
                      </div>
                      <span className="font-mono text-xs text-[#5B6679]">#ORC-2026-041</span>
                    </div>

                    <div className="flex items-center justify-between gap-4 text-xs sm:text-sm">
                      <span className="text-[#334155]">{quoteItem || 'Item artesanal'}</span>
                      <span className="tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                        {formatBRL(quotePrice)}
                      </span>
                    </div>

                    <div className="pt-3.5 border-t border-[#111522]/[0.07] space-y-1.5 text-xs">
                      <div className="flex justify-between text-[#5B6679]">
                        <span>Frete estimado</span>
                        <span className="tabular-nums">{formatBRL(quoteFreight)}</span>
                      </div>
                      <div className="flex justify-between text-sm sm:text-base font-bold text-[#0F172A] pt-1">
                        <span>Total da proposta</span>
                        <span className="tabular-nums text-[#2349BD]">
                          {formatBRL(quotePrice + quoteFreight)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* FEATURES 3x2 GRID — AirLume / Nexora #1 style */}
        <section id="recursos" className="py-18 sm:py-22 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl mx-auto text-center space-y-2.5">
            <span className="inline-block px-3 py-1 rounded-full bg-[#EEF4FF] text-[#2349BD] text-[11px] font-semibold uppercase tracking-[0.12em]">
              Recursos
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[#0F172A]">
              Tudo o que seu ateliê precisa para <span className="text-[#2D5BE3]">crescer com ordem</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {[
              {
                featured: true,
                icon: Boxes,
                title: 'Estoque em 3 Unidades',
                desc: 'Compre em fios, rolos ou pacotes e consuma em centímetros ou unidades com conversão automática e saldo reservado.',
              },
              {
                featured: false,
                icon: Calculator,
                title: 'Precificação Científica',
                desc: 'Some materiais, perdas técnicas, hora trabalhada, taxas de cartão e margem líquida desejada em segundos.',
              },
              {
                featured: false,
                icon: Hammer,
                title: 'Chão de Fábrica Kanban',
                desc: 'Organize cada encomenda em 7 etapas do pedido recebido à entrega com cronograma e status ao vivo.',
              },
              {
                featured: false,
                icon: FileText,
                title: 'Orçamentos em PDF',
                desc: 'Emita propostas personalizadas com sua marca e converta em pedido mantendo a reserva de insumos.',
              },
              {
                featured: false,
                icon: TrendingUp,
                title: 'Financeiro & DRE',
                desc: 'Acompanhe receitas, despesas, contas a pagar, a receber e lucratividade real do período em tempo real.',
              },
              {
                featured: false,
                icon: ShieldCheck,
                title: 'Multi-tenant & Equipe',
                desc: 'Perfis de acesso por função, auditoria completa de ações e isolamento seguro de dados por ateliê.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className={`rounded-[22px] p-6 border transition-all duration-200 flex flex-col justify-between gap-5 ${
                    feat.featured
                      ? 'bg-[#2D5BE3] text-white border-transparent shadow-[0_22px_44px_-16px_rgba(45,91,227,0.58)]'
                      : 'bg-white text-[#111522] border-[#111522]/[0.075] shadow-[var(--shadow-card)] hover:border-[#2D5BE3]/30 hover:-translate-y-0.5'
                  }`}
                >
                  <div className="space-y-4">
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        feat.featured
                          ? 'bg-white/18 text-white'
                          : 'bg-[#EEF4FF] text-[#2349BD]'
                      }`}
                    >
                      <Icon size={19} />
                    </span>
                    <div className="space-y-1.5">
                      <h3 className="text-[15px] font-bold tracking-[-0.015em]">{feat.title}</h3>
                      <p
                        className={`text-[13px] leading-relaxed ${
                          feat.featured ? 'text-blue-100' : 'text-[#5B6679]'
                        }`}
                      >
                        {feat.desc}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={primaryAction}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer self-start ${
                      feat.featured ? 'text-white hover:opacity-85' : 'text-[#2349BD] hover:underline'
                    }`}
                  >
                    <span>Explorar recurso</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* STUDIO VIRTUAL SPLIT SHOWCASE — FinSuite style */}
        <section id="studio" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20">
          <div className="rounded-[28px] bg-white border border-[#111522]/[0.075] shadow-[var(--shadow-card)] p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFEBFF] text-[#4F46E5] text-[11px] font-semibold">
                <Sparkles size={12} />
                Studio Virtual Integrado
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[#0F172A]">
                Seu cliente personaliza o terço com o <span className="text-[#2D5BE3]">estoque real</span>.
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed max-w-lg">
                Cada conta, entremeio e crucifixo habilitado no ERP aparece automaticamente no configurador interativo com cálculo de valor na hora e envio direto para seus orçamentos.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {[
                  { icon: Layers, label: 'Catálogo sincronizado' },
                  { icon: Users, label: 'Pedidos direto do link' },
                  { icon: ShieldCheck, label: 'Margem protegida' },
                  { icon: Compass, label: 'Identidade do ateliê' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="flex items-center gap-2.5 text-[13px] font-medium text-[#334155]">
                      <span className="w-7 h-7 rounded-lg bg-[#EEF4FF] text-[#2349BD] flex items-center justify-center shrink-0">
                        <Icon size={14} />
                      </span>
                      <span>{item.label}</span>
                    </div>
                  );
                })}
              </div>
              <div className="pt-2">
                <a
                  href="/studio"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111522] hover:bg-[#1E2436] text-white text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap"
                >
                  <Wand2 size={15} />
                  <span>Abrir Studio Virtual</span>
                  <ArrowUpRight size={14} />
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-[24px] overflow-hidden relative bg-[#0A1128] aspect-[4/3] border border-[#111522]/10 shadow-[0_24px_48px_-18px_rgba(15,23,42,0.3)]">
                <img
                  src="/images/mirado-auth-sculpture.jpg"
                  alt="Configurador artesanal de terços MIRADO"
                  className="w-full h-full object-cover opacity-90"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A1128]/80 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="px-3.5 py-2 rounded-2xl bg-white/12 backdrop-blur-xl border border-white/20 text-white">
                    <p className="text-[10.5px] text-blue-100">Link compartilhável</p>
                    <p className="text-xs font-semibold">/studio · Ativo em tempo real</p>
                  </div>
                  <span className="px-3 py-1.5 rounded-full bg-[#ECF8E2] text-[#1A3309] text-xs font-bold">
                    Incluso no plano
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* PRICING — Plano Único Transparente */}
        <section id="plano" className="py-16 sm:py-20 bg-white border-y border-[#111522]/[0.07]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-4">
              <span className="inline-block px-3 py-1 rounded-full bg-[#ECF8E2] text-[#1A3309] text-[11px] font-semibold uppercase tracking-[0.12em]">
                Plano único
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[#0F172A]">
                Acesso completo sem módulos bloqueados.
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed max-w-lg">
                Um único valor mensal com todos os recursos de gestão, precificação, Kanban, financeiro e Studio Virtual liberados desde o primeiro dia.
              </p>
              <ul className="space-y-2.5 pt-1">
                {[
                  'Produtos, insumos e fichas técnicas ilimitadas',
                  'Controle físico, reservado e custo médio ponderado',
                  'Motor de precificação com taxas e margem líquida',
                  'Orçamentos em PDF, Kanban e Studio Virtual',
                  'Contas a pagar, receber e fluxo de caixa',
                ].map((benefit) => (
                  <li key={benefit} className="flex items-center gap-2.5 text-[13px] text-[#334155]">
                    <span className="w-5 h-5 rounded-full bg-[#ECF8E2] text-[#1A3309] flex items-center justify-center shrink-0">
                      <Check size={12} strokeWidth={2.5} />
                    </span>
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6 lg:pl-8">
              <div className="rounded-[26px] bg-gradient-to-br from-[#1E2436] to-[#0F131F] text-white p-7 sm:p-9 space-y-6 shadow-[0_28px_56px_-22px_rgba(15,23,42,0.5)]">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#BEF264]">
                    Plano Completo Ilimitado
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl sm:text-5xl font-bold font-sans tabular-nums tracking-[-0.03em]">
                      R$ 49,90
                    </span>
                    <span className="text-sm text-slate-300">/ mês</span>
                  </div>
                  <p className="text-xs text-slate-300/85">
                    Cancele quando quiser, sem fidelidade ou taxa de adesão.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={primaryAction}
                  className="w-full h-12 rounded-full bg-[#2D5BE3] hover:bg-[#2349BD] text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <span>{isAuthenticated ? 'Voltar ao painel' : 'Criar conta e começar'}</span>
                  <ArrowRight size={15} />
                </button>

                <p className="text-[11px] text-slate-400 text-center">
                  Configuração imediata com dados isolados por ateliê.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* DUAL VIBRANT CTA CARDS — FinSuite style */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 sm:pt-20">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            <div className="rounded-[26px] bg-gradient-to-br from-[#6D5BE3] to-[#4F46E5] text-white p-7 sm:p-9 space-y-4 shadow-[0_24px_48px_-20px_rgba(79,70,229,0.5)]">
              <span className="w-10 h-10 rounded-full bg-white text-[#4F46E5] flex items-center justify-center">
                <Compass size={19} />
              </span>
              <div className="space-y-1.5">
                <h3 className="text-2xl font-bold tracking-[-0.025em]">Começar no ERP</h3>
                <p className="text-sm text-indigo-100 max-w-sm">
                  Crie seu ambiente em menos de um minuto e organize estoque, custos e entregas hoje.
                </p>
              </div>
              <button
                type="button"
                onClick={primaryAction}
                className="px-5 py-2.5 rounded-full border border-white/45 hover:bg-white hover:text-[#4F46E5] text-white text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <span>{isAuthenticated ? 'Abrir painel' : 'Criar conta grátis'}</span>
                <ArrowRight size={14} />
              </button>
            </div>

            <div className="rounded-[26px] bg-gradient-to-br from-[#D6F599] to-[#B7E866] text-[#1A3309] p-7 sm:p-9 space-y-4 shadow-[0_24px_48px_-20px_rgba(132,204,22,0.38)]">
              <span className="w-10 h-10 rounded-full bg-[#111522] text-white flex items-center justify-center">
                <Wand2 size={18} />
              </span>
              <div className="space-y-1.5">
                <h3 className="text-2xl font-bold tracking-[-0.025em]">Testar Studio Virtual</h3>
                <p className="text-sm text-[#1A3309]/80 max-w-sm">
                  Veja como seus clientes montam e personalizam peças devocionais usando o seu catálogo real.
                </p>
              </div>
              <a
                href="/studio"
                className="px-5 py-2.5 rounded-full border border-[#1A3309]/40 hover:bg-[#111522] hover:text-white hover:border-transparent text-[#1A3309] text-xs font-semibold transition-all inline-flex items-center gap-1.5"
              >
                <span>Abrir Studio</span>
                <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-16 sm:py-20">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-7">
            <div className="text-center space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2349BD]">
                Dúvidas frequentes
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0F172A]">
                Perguntas sobre o funcionamento
              </h2>
            </div>

            <div className="divide-y divide-[#111522]/[0.08] border-y border-[#111522]/[0.08] bg-white rounded-2xl px-5 sm:px-6 shadow-[var(--shadow-xs)]">
              {FAQ_ITEMS.map((item, idx) => {
                const open = expandedFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setExpandedFaq(open ? null : idx)}
                      className="w-full py-4.5 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-[#0F172A]">{item.q}</span>
                      <ChevronDown
                        size={17}
                        className={`text-[#5B6679] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {open && (
                      <p className="pb-4.5 text-[13px] text-[#475569] leading-relaxed">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Structured Footer — FinSuite style */}
      <footer className="border-t border-[#111522]/[0.07] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 md:grid-cols-12 gap-8 text-xs text-[#5B6679]">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#2D5BE3] text-white flex items-center justify-center">
                <Compass size={14} />
              </span>
              <span className="text-sm font-bold text-[#0F172A]">MIRADO</span>
            </div>
            <p className="max-w-xs leading-relaxed">
              ERP especializado em gestão de produção artesanal, custeio real e Studio Virtual para ateliês católicos.
            </p>
          </div>

          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6">
            <div className="space-y-2.5">
              <p className="font-bold text-[#0F172A]">Produto</p>
              <div className="flex flex-col space-y-2">
                <a href="#recursos" className="hover:text-[#0F172A]">Recursos</a>
                <a href="#simulador" className="hover:text-[#0F172A]">Simulador</a>
                <a href="#plano" className="hover:text-[#0F172A]">Plano</a>
              </div>
            </div>
            <div className="space-y-2.5">
              <p className="font-bold text-[#0F172A]">Acesso</p>
              <div className="flex flex-col space-y-2">
                <button
                  type="button"
                  onClick={isAuthenticated ? onOpenApp : onLogin}
                  className="text-left hover:text-[#0F172A] cursor-pointer"
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={primaryAction}
                  className="text-left hover:text-[#0F172A] cursor-pointer"
                >
                  Criar conta
                </button>
                <a href="/studio" className="hover:text-[#0F172A]">Studio Virtual</a>
              </div>
            </div>
            <div className="space-y-2.5">
              <p className="font-bold text-[#0F172A]">Ajuda</p>
              <div className="flex flex-col space-y-2">
                <a href="#faq" className="hover:text-[#0F172A]">Perguntas frequentes</a>
                <a href="#topo" className="hover:text-[#0F172A]">Voltar ao topo</a>
              </div>
            </div>
          </div>
        </div>
        <div className="border-t border-[#111522]/[0.06] py-4">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <span>© {new Date().getFullYear()} MIRADO · Todos os direitos reservados</span>
            <span>ERP & Ateliê Católico</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
