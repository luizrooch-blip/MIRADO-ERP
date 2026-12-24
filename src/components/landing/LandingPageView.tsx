import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Calculator,
  Check,
  ChevronDown,
  Compass,
  DollarSign,
  FileText,
  Hammer,
  Layers,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Users,
  Wand2,
  X,
} from 'lucide-react';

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
    q: 'O Studio Virtual 3D está incluído na assinatura?',
    a: 'Sim. O configurador 3D utiliza os materiais reais ativos no seu estoque para que seus clientes visualizem e solicitem orçamentos de terços personalizados.',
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
    { href: '#studio', label: 'Studio 3D' },
    { href: '#plano', label: 'Plano' },
    { href: '#faq', label: 'FAQ' },
  ];

  return (
    <div className="min-h-screen bg-[#F4F5F8] text-[#111318] font-sans antialiased">
      <header className="sticky top-0 z-40 h-16 bg-white/90 backdrop-blur-md border-b border-[#111318]/[0.07]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <a
            href="#topo"
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap"
          >
            <span className="w-8 h-8 rounded-xl bg-[#2D5BE3] text-white flex items-center justify-center shrink-0">
              <Compass size={17} />
            </span>
            <span className="text-[15px] font-bold tracking-[-0.02em] text-[#111318] whitespace-nowrap">
              MIRADO
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7" aria-label="Navegação principal">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-[#4B5563] hover:text-[#111318] transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={isAuthenticated ? onOpenApp : onLogin}
              className="text-sm font-semibold text-[#374151] hover:text-[#111318] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? (userName ? `Olá, ${userName.split(' ')[0]}` : 'Meu painel') : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={primaryAction}
              className="px-4 py-2 rounded-xl bg-[#2D5BE3] hover:bg-[#2349BD] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
            >
              <span>{isAuthenticated ? 'Abrir painel' : 'Começar agora'}</span>
              <ArrowRight size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden w-10 h-10 rounded-xl border border-[#111318]/10 bg-white flex items-center justify-center text-[#111318] cursor-pointer shrink-0"
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-[#111318]/10 px-4 py-4 space-y-3 shadow-lg">
            <div className="flex flex-col space-y-2">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2 text-sm font-medium text-[#374151] hover:text-[#111318]"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="pt-3 border-t border-[#111318]/8 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (isAuthenticated) onOpenApp();
                  else onLogin();
                }}
                className="w-full py-2.5 rounded-xl border border-[#111318]/12 text-sm font-semibold text-[#111318] cursor-pointer"
              >
                {isAuthenticated ? 'Abrir painel' : 'Entrar'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  primaryAction();
                }}
                className="w-full py-2.5 rounded-xl bg-[#2D5BE3] text-white text-sm font-semibold cursor-pointer"
              >
                {isAuthenticated ? 'Ir para o ERP' : 'Começar agora'}
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="topo">
        <section className="relative overflow-hidden architectural-grid pt-14 sm:pt-20 pb-16 sm:pb-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 right-1/4 w-[520px] h-[360px] rounded-full bg-[#2D5BE3]/[0.07] blur-[100px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-20 left-8 w-[340px] h-[280px] rounded-full bg-[#7C6FF0]/[0.07] blur-[100px]"
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="max-w-3xl mx-auto text-center space-y-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2D5BE3]">
                ERP especializado em arte sacra e ateliês
              </p>
              <h1 className="text-4xl sm:text-5xl lg:text-[62px] font-bold tracking-[-0.035em] leading-[1.06] text-[#111318]">
                A precisão do ERP para quem produz com{' '}
                <span className="text-[#2D5BE3]">excelência artesanal</span>.
              </h1>
              <p className="text-base sm:text-lg text-[#4B5563] leading-relaxed max-w-2xl mx-auto">
                Controle saldo físico e reservado em três unidades de medida, calcule preços com perdas reais e acompanhe cada encomenda da proposta à entrega.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={primaryAction}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-[#2D5BE3] hover:bg-[#2349BD] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shadow-[0_12px_28px_-10px_rgba(45,91,227,0.45)]"
                >
                  <span>{isAuthenticated ? 'Abrir o ERP' : 'Acessar o ERP'}</span>
                  <ArrowRight size={16} />
                </button>
                <a
                  href="#simulador"
                  className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-white hover:bg-[#F7F8FB] border border-[#111318]/12 text-[#111318] text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <span>Explorar simulador</span>
                </a>
                <a
                  href="/studio"
                  className="text-sm font-semibold text-[#374151] hover:text-[#2D5BE3] transition-colors inline-flex items-center gap-1 px-3 py-2 whitespace-nowrap"
                >
                  <span>Studio 3D</span>
                  <ArrowUpRight size={15} />
                </a>
              </div>
            </div>

            <div className="mt-12 sm:mt-16 rounded-[28px] bg-white border border-[#111318]/[0.08] shadow-[0_32px_70px_-24px_rgba(17,19,24,0.16)] overflow-hidden">
              <div className="h-12 bg-[#F7F8FB] border-b border-[#111318]/[0.06] px-4 sm:px-6 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E5E7EB]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E5E7EB]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E5E7EB]" />
                  <span className="ml-2 text-xs font-medium text-[#647084] hidden sm:inline">
                    app.ateliesagrado.com.br / dashboard
                  </span>
                </div>
                <span className="text-[11px] font-mono font-semibold text-[#647084]">
                  Outubro · Visão consolidada
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
                <div className="hidden lg:flex lg:col-span-3 xl:col-span-2 bg-white border-r border-[#111318]/[0.06] p-4 flex-col justify-between">
                  <div className="space-y-1">
                    {[
                      { label: 'Dashboard', icon: LayoutDashboard, active: true },
                      { label: 'Pedidos', icon: ShoppingCart },
                      { label: 'Produção', icon: Hammer },
                      { label: 'Orçamentos', icon: FileText },
                      { label: 'Estoque', icon: Package },
                      { label: 'Precificação', icon: DollarSign },
                      { label: 'Financeiro', icon: TrendingUp },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.label}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs ${
                            item.active
                              ? 'bg-[#EAE6FD] text-[#1C1642] font-semibold'
                              : 'text-[#647084] font-medium'
                          }`}
                        >
                          <Icon size={15} />
                          <span>{item.label}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2.5 pt-4 border-t border-[#111318]/[0.06]">
                    <span className="w-8 h-8 rounded-full bg-[#EAE6FD] text-[#1C1642] text-[11px] font-bold flex items-center justify-center shrink-0">
                      MC
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111318] truncate">Irmã Clara</p>
                      <p className="text-[11px] text-[#647084] truncate">Gestora</p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-9 xl:col-span-10 bg-[#F4F5F8] p-4 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#647084]">Ateliê Mater Dei</p>
                      <h2 className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#111318]">
                        Painel executivo da produção
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#111318]/[0.08] text-xs text-[#647084]">
                        <Search size={13} />
                        <span>Buscar pedidos...</span>
                        <span className="font-mono text-[10px] text-[#94A0B2]">⌘K</span>
                      </span>
                      <button
                        type="button"
                        onClick={primaryAction}
                        className="px-3.5 py-2 rounded-xl bg-[#111318] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        + Novo pedido
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                    <div className="rounded-[20px] bg-[#EAE6FD] border border-[#6D5BE3]/15 p-4 space-y-3 text-[#1C1642]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold opacity-75">Faturamento mensal</span>
                        <ArrowUpRight size={14} className="opacity-60" />
                      </div>
                      <p className="text-2xl font-bold font-mono tabular-nums tracking-[-0.02em]">
                        R$ 14.850
                      </p>
                      <p className="text-[11px] font-semibold text-emerald-800">+24,5% vs mês anterior</p>
                    </div>

                    <div className="rounded-[20px] bg-white border border-[#111318]/[0.07] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#647084]">Pedidos contratados</span>
                        <ArrowUpRight size={14} className="text-[#94A0B2]" />
                      </div>
                      <p className="text-2xl font-bold font-mono tabular-nums tracking-[-0.02em] text-[#111318]">
                        54 peças
                      </p>
                      <p className="text-[11px] font-medium text-[#647084]">18 ordens ativas no mês</p>
                    </div>

                    <div className="rounded-[20px] bg-[#E6F5C8] border border-[#5E9422]/15 p-4 space-y-3 text-[#1B2C0A]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold opacity-75">Lucro líquido</span>
                        <ArrowUpRight size={14} className="opacity-60" />
                      </div>
                      <p className="text-2xl font-bold font-mono tabular-nums tracking-[-0.02em]">
                        R$ 9.640
                      </p>
                      <p className="text-[11px] font-semibold text-emerald-900">64,9% de margem real</p>
                    </div>

                    <div className="rounded-[20px] bg-[#111318] border border-white/10 p-4 space-y-3 text-white">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#A1A9B8]">Em produção</span>
                        <ArrowUpRight size={14} className="text-[#A1A9B8]" />
                      </div>
                      <p className="text-2xl font-bold font-mono tabular-nums tracking-[-0.02em]">
                        12 ordens
                      </p>
                      <p className="text-[11px] font-semibold text-[#BEF264]">4 entregas previstas hoje</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                    <div className="xl:col-span-8 rounded-[20px] bg-white border border-[#111318]/[0.07] overflow-hidden">
                      <div className="px-4 py-3 border-b border-[#111318]/[0.06] flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[#111318]">Ordens recentes na bancada</h3>
                        <span className="text-[11px] text-[#647084] font-medium">Atualizado hoje</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#F7F8FB] text-[#647084] border-b border-[#111318]/[0.06]">
                            <tr>
                              <th className="py-2.5 px-4 font-semibold">Ordem</th>
                              <th className="py-2.5 px-4 font-semibold">Cliente</th>
                              <th className="py-2.5 px-4 font-semibold">Peça</th>
                              <th className="py-2.5 px-4 font-semibold text-right">Valor</th>
                              <th className="py-2.5 px-4 font-semibold text-right">Etapa</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#111318]/[0.05]">
                            <tr className="hover:bg-[#F7F8FB]">
                              <td className="py-3 px-4 font-mono font-semibold text-[#2D5BE3] whitespace-nowrap">#PED-104</td>
                              <td className="py-3 px-4 font-medium text-[#111318] whitespace-nowrap">Maria Eduarda</td>
                              <td className="py-3 px-4 text-[#4B5563]">Terço Noiva Cristal 10mm</td>
                              <td className="py-3 px-4 font-mono tabular-nums text-right text-[#111318] whitespace-nowrap">R$ 380,00</td>
                              <td className="py-3 px-4 text-right font-semibold text-[#2D5BE3] whitespace-nowrap">Montagem</td>
                            </tr>
                            <tr className="hover:bg-[#F7F8FB]">
                              <td className="py-3 px-4 font-mono font-semibold text-[#2D5BE3] whitespace-nowrap">#PED-105</td>
                              <td className="py-3 px-4 font-medium text-[#111318] whitespace-nowrap">Paróquia do Carmo</td>
                              <td className="py-3 px-4 text-[#4B5563]">25 Dezenas Crisma Imbuia</td>
                              <td className="py-3 px-4 font-mono tabular-nums text-right text-[#111318] whitespace-nowrap">R$ 625,00</td>
                              <td className="py-3 px-4 text-right font-semibold text-amber-700 whitespace-nowrap">Separação</td>
                            </tr>
                            <tr className="hover:bg-[#F7F8FB]">
                              <td className="py-3 px-4 font-mono font-semibold text-[#2D5BE3] whitespace-nowrap">#PED-106</td>
                              <td className="py-3 px-4 font-medium text-[#111318] whitespace-nowrap">Pe. Gabriel Rezende</td>
                              <td className="py-3 px-4 text-[#4B5563]">Terço Hematita Cruz Prata</td>
                              <td className="py-3 px-4 font-mono tabular-nums text-right text-[#111318] whitespace-nowrap">R$ 290,00</td>
                              <td className="py-3 px-4 text-right font-semibold text-emerald-700 whitespace-nowrap">Finalizado</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="xl:col-span-4 rounded-[20px] bg-white border border-[#111318]/[0.07] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[#111318]">Disponibilidade de estoque</h3>
                        <span className="text-[11px] font-mono text-[#647084]">3 alertas</span>
                      </div>
                      <div className="space-y-2.5 text-xs">
                        <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/70 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111318] truncate">Cristal Checo 8mm</p>
                            <p className="text-[11px] text-[#647084] font-mono tabular-nums">Fís. 240 · Res. 180</p>
                          </div>
                          <span className="font-mono font-bold text-rose-700 whitespace-nowrap">60 un</span>
                        </div>
                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111318] truncate">Fio Cordone 210</p>
                            <p className="text-[11px] text-[#647084] font-mono tabular-nums">Fís. 120 · Res. 45</p>
                          </div>
                          <span className="font-mono font-bold text-amber-800 whitespace-nowrap">75 m</span>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111318] truncate">Crucifixo Barroco 18k</p>
                            <p className="text-[11px] text-[#647084] font-mono tabular-nums">Fís. 32 · Res. 8</p>
                          </div>
                          <span className="font-mono font-bold text-emerald-800 whitespace-nowrap">24 un</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-white border-y border-[#111318]/[0.07]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#111318]/[0.07]">
            {[
              { value: '+28.400', label: 'Peças organizadas em fichas técnicas' },
              { value: '100%', label: 'Cálculo com custo médio ponderado' },
              { value: 'R$ 1,8M+', label: 'Em pedidos acompanhados com margem' },
              { value: '15 seg', label: 'Para emitir proposta com reserva' },
            ].map((metric) => (
              <div key={metric.label} className="py-8 sm:py-10 px-4 sm:px-6 text-center space-y-1.5">
                <p className="text-3xl sm:text-4xl font-bold font-mono tabular-nums tracking-[-0.03em] text-[#111318]">
                  {metric.value}
                </p>
                <p className="text-xs sm:text-sm text-[#647084]">{metric.label}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="recursos" className="py-20 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2D5BE3]">
              Arquitetura operacional
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[#111318]">
              Tudo o que o seu ateliê precisa conectado em um só fluxo.
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-[26px] bg-[#2D5BE3] text-white p-8 flex flex-col justify-between min-h-[340px] shadow-[0_24px_48px_-20px_rgba(45,91,227,0.55)]">
              <div className="space-y-4">
                <span className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center">
                  <Boxes size={22} />
                </span>
                <h3 className="text-2xl sm:text-[26px] font-bold tracking-[-0.02em] leading-tight">
                  Estoque inteligente com 3 unidades de medida
                </h3>
                <p className="text-sm text-blue-100 leading-relaxed">
                  Compre em fios, rolos ou pacotes. O sistema converte automaticamente para a unidade de consumo da receita e separa o saldo reservado de orçamentos ativos.
                </p>
              </div>
              <div className="pt-8 border-t border-white/15 flex items-center justify-between text-xs font-semibold">
                <span>Custo Médio Ponderado automático</span>
                <ArrowUpRight size={16} />
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                {
                  icon: Calculator,
                  title: 'Motor de Precificação',
                  desc: 'Some insumos, perdas técnicas, mão de obra, taxas de cartão e margem líquida desejada em segundos.',
                  tone: 'bg-white',
                },
                {
                  icon: Hammer,
                  title: 'Chão de Fábrica Kanban',
                  desc: 'Acompanhe cada ordem por etapas — Separação, Montagem, Acabamento e Envio — sem perder prazos.',
                  tone: 'bg-[#EAE6FD]/75 border-[#6D5BE3]/15',
                },
                {
                  icon: FileText,
                  title: 'Orçamentos em PDF',
                  desc: 'Gere propostas profissionais e converta em pedido de venda com um clique mantendo as reservas.',
                  tone: 'bg-[#E6F5C8]/75 border-[#5E9422]/15',
                },
                {
                  icon: TrendingUp,
                  title: 'Financeiro & DRE',
                  desc: 'Fluxo de caixa, contas a pagar e a receber e visão clara da rentabilidade real do período.',
                  tone: 'bg-white',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className={`rounded-[24px] border border-[#111318]/[0.08] p-6 space-y-4 flex flex-col justify-between ${card.tone}`}
                  >
                    <span className="w-10 h-10 rounded-full bg-white border border-[#111318]/[0.08] text-[#111318] flex items-center justify-center">
                      <Icon size={18} />
                    </span>
                    <div className="space-y-1.5">
                      <h3 className="text-base font-bold tracking-[-0.015em] text-[#111318]">
                        {card.title}
                      </h3>
                      <p className="text-sm text-[#4B5563] leading-relaxed">{card.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="simulador" className="py-20 sm:py-24 bg-white border-y border-[#111318]/[0.07]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2D5BE3]">
                  Demonstração interativa
                </p>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#111318]">
                  Teste os módulos principais agora mesmo.
                </h2>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F4F5F8] border border-[#111318]/[0.08] overflow-x-auto no-scrollbar max-w-full">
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
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#111318] text-white shadow-xs'
                          : 'text-[#4B5563] hover:text-[#111318]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[26px] bg-[#F4F5F8] border border-[#111318]/[0.08] p-5 sm:p-7">
              {activeTab === 'resumo' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-[22px] bg-[#EAE6FD] border border-[#6D5BE3]/15 p-6 space-y-2 text-[#1C1642]">
                    <span className="text-xs font-semibold opacity-75">Insumos monitorados</span>
                    <p className="text-3xl font-bold font-mono tabular-nums">{stockItems.length}</p>
                    <p className="text-xs opacity-75">
                      {stockItems.filter((i) => i.status === 'critical').length} com saldo crítico aguardando reposição.
                    </p>
                  </div>
                  <div className="rounded-[22px] bg-white border border-[#111318]/[0.08] p-6 space-y-2">
                    <span className="text-xs font-semibold text-[#647084]">Ordens no Kanban</span>
                    <p className="text-3xl font-bold font-mono tabular-nums text-[#111318]">
                      {kanbanItems.length}
                    </p>
                    <p className="text-xs text-[#647084]">
                      Valor total em fila:{' '}
                      <strong className="font-mono text-[#111318]">
                        {formatBRL(kanbanItems.reduce((sum, i) => sum + i.price, 0))}
                      </strong>
                    </p>
                  </div>
                  <div className="rounded-[22px] bg-[#E6F5C8] border border-[#5E9422]/15 p-6 space-y-2 text-[#1B2C0A]">
                    <span className="text-xs font-semibold opacity-75">Preço sugerido atual</span>
                    <p className="text-3xl font-bold font-mono tabular-nums">
                      {formatBRL(pricingResult.suggestedPrice)}
                    </p>
                    <p className="text-xs opacity-75">
                      Lucro líquido estimado de {formatBRL(pricingResult.netProfit)} por peça.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'estoque' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#647084]" />
                      <input
                        type="text"
                        value={stockSearch}
                        onChange={(e) => setStockSearch(e.target.value)}
                        placeholder="Filtrar por nome, código ou categoria..."
                        className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-[#111318]/12 bg-white text-sm text-[#111318]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddSupply((prev) => !prev)}
                      className="px-4 py-2.5 rounded-xl bg-[#2D5BE3] hover:bg-[#2349BD] text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Plus size={14} />
                      <span>Adicionar insumo</span>
                    </button>
                  </div>

                  {showAddSupply && (
                    <form
                      onSubmit={handleAddSupply}
                      className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-white border border-[#111318]/[0.08]"
                    >
                      <input
                        type="text"
                        value={newSupplyName}
                        onChange={(e) => setNewSupplyName(e.target.value)}
                        placeholder="Nome do insumo"
                        required
                        className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#111318]/12 text-xs"
                      />
                      <input
                        type="number"
                        value={newSupplyQty}
                        onChange={(e) => setNewSupplyQty(e.target.value)}
                        placeholder="Qtd"
                        min={1}
                        className="px-3 py-2 rounded-xl border border-[#111318]/12 text-xs font-mono"
                      />
                      <div className="flex gap-2">
                        <input
                          type="number"
                          step="0.01"
                          value={newSupplyCost}
                          onChange={(e) => setNewSupplyCost(e.target.value)}
                          placeholder="Custo"
                          min={0.01}
                          className="w-full px-3 py-2 rounded-xl border border-[#111318]/12 text-xs font-mono"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-[#111318] text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Salvar
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="rounded-[20px] bg-white border border-[#111318]/[0.07] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="bg-[#F7F8FB] text-[#647084] border-b border-[#111318]/[0.07]">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Código</th>
                            <th className="py-3 px-4 font-semibold">Insumo</th>
                            <th className="py-3 px-4 font-semibold">Unidades</th>
                            <th className="py-3 px-4 font-semibold text-right">Físico</th>
                            <th className="py-3 px-4 font-semibold text-right">Reservado</th>
                            <th className="py-3 px-4 font-semibold text-right">Disponível</th>
                            <th className="py-3 px-4 font-semibold text-right">CMP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#111318]/[0.05]">
                          {filteredStock.map((item) => (
                            <tr key={item.code} className="hover:bg-[#F7F8FB]">
                              <td className="py-3 px-4 font-mono text-xs font-semibold text-[#2D5BE3] whitespace-nowrap">
                                {item.code}
                              </td>
                              <td className="py-3 px-4 font-medium text-[#111318]">{item.name}</td>
                              <td className="py-3 px-4 text-xs text-[#647084] whitespace-nowrap">
                                {item.unitBuy} → {item.unitConsume}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">{item.physicalQty}</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-[#647084]">
                                {item.reservedQty}
                              </td>
                              <td
                                className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                                  item.status === 'critical'
                                    ? 'text-rose-600'
                                    : item.status === 'warning'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {item.availableQty} {item.unitStock}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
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
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7 bg-white rounded-[22px] border border-[#111318]/[0.07] p-5 sm:p-6 space-y-5">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-[#374151] block">Modelo base</label>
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
                            className={`py-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition-all ${
                              calcModel === opt.id
                                ? 'bg-[#111318] text-white border-[#111318]'
                                : 'bg-[#F7F8FB] text-[#374151] border-[#111318]/10'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="space-y-1.5 text-xs font-semibold text-[#374151]">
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
                      <label className="space-y-1.5 text-xs font-semibold text-[#374151]">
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
                      <label className="space-y-1.5 text-xs font-semibold text-[#374151]">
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
                      <label className="space-y-1.5 text-xs font-semibold text-[#374151]">
                        <span>Taxas ({calcTaxPct}%) · Margem ({calcMargin}%)</span>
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

                  <div className="lg:col-span-5 rounded-[22px] bg-[#111318] text-white p-6 flex flex-col justify-between space-y-6">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#A1A9B8]">Preço de venda sugerido</p>
                      <p className="text-4xl font-bold font-mono tabular-nums tracking-[-0.03em] text-white">
                        {formatBRL(pricingResult.suggestedPrice)}
                      </p>
                    </div>
                    <div className="space-y-2.5 text-xs border-t border-white/10 pt-4">
                      <div className="flex justify-between text-[#CBD2DF]">
                        <span>Materiais + perda ({calcLossPct}%)</span>
                        <span className="font-mono tabular-nums">{formatBRL(pricingResult.materialWithLoss)}</span>
                      </div>
                      <div className="flex justify-between text-[#CBD2DF]">
                        <span>Mão de obra ({calcHours}h)</span>
                        <span className="font-mono tabular-nums">{formatBRL(pricingResult.laborCost)}</span>
                      </div>
                      <div className="flex justify-between text-[#CBD2DF]">
                        <span>Custo total da peça</span>
                        <span className="font-mono tabular-nums font-semibold text-white">
                          {formatBRL(pricingResult.totalCost)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-white/10 text-[#BEF264] font-bold">
                        <span>Lucro líquido preservado</span>
                        <span className="font-mono tabular-nums">{formatBRL(pricingResult.netProfit)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'kanban' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-[#4B5563]">
                      Clique em qualquer cartão para avançar a ordem pela linha de produção.
                    </p>
                    <button
                      type="button"
                      onClick={handleAddKanbanOrder}
                      className="px-3.5 py-2 rounded-xl bg-[#2D5BE3] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Plus size={14} />
                      <span>Nova ordem</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                    {[
                      { step: 1, title: 'Separação', accent: 'bg-[#EAE6FD] text-[#1C1642]' },
                      { step: 2, title: 'Montagem', accent: 'bg-[#EBF2FF] text-[#0F2357]' },
                      { step: 3, title: 'Acabamento', accent: 'bg-[#FEF3C7] text-[#78350F]' },
                      { step: 4, title: 'Pronto p/ envio', accent: 'bg-[#E6F5C8] text-[#1B2C0A]' },
                    ].map((col) => {
                      const items = kanbanItems.filter((item) => item.step === col.step);
                      return (
                        <div key={col.step} className="space-y-2.5">
                          <div className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-between ${col.accent}`}>
                            <span>{col.title}</span>
                            <span className="font-mono tabular-nums">{items.length}</span>
                          </div>
                          <div className="space-y-2.5">
                            {items.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleAdvanceKanban(item.id)}
                                className="w-full text-left p-4 rounded-[18px] bg-white border border-[#111318]/[0.07] hover:border-[#2D5BE3]/40 transition-all cursor-pointer space-y-2"
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-mono font-bold text-[#2D5BE3]">{item.code}</span>
                                  <span className="font-mono tabular-nums font-semibold text-[#111318]">
                                    {formatBRL(item.price)}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-[#111318] leading-snug">{item.title}</p>
                                <div className="flex items-center justify-between text-[11px] text-[#647084]">
                                  <span className="truncate">{item.client}</span>
                                  <span className="font-semibold text-[#2D5BE3] shrink-0">Avançar →</span>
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
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 bg-white rounded-[22px] border border-[#111318]/[0.07] p-5 space-y-3.5">
                    <label className="block space-y-1 text-xs font-semibold text-[#374151]">
                      <span>Cliente</span>
                      <input
                        type="text"
                        value={quoteClient}
                        onChange={(e) => setQuoteClient(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#111318]/12 text-sm"
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold text-[#374151]">
                      <span>Descrição da peça</span>
                      <input
                        type="text"
                        value={quoteItem}
                        onChange={(e) => setQuoteItem(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#111318]/12 text-sm"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1 text-xs font-semibold text-[#374151]">
                        <span>Valor (R$)</span>
                        <input
                          type="number"
                          value={quotePrice}
                          onChange={(e) => setQuotePrice(Number(e.target.value) || 0)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#111318]/12 text-sm font-mono"
                        />
                      </label>
                      <label className="block space-y-1 text-xs font-semibold text-[#374151]">
                        <span>Frete (R$)</span>
                        <input
                          type="number"
                          value={quoteFreight}
                          onChange={(e) => setQuoteFreight(Number(e.target.value) || 0)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#111318]/12 text-sm font-mono"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="lg:col-span-7 bg-white rounded-[22px] border border-[#111318]/[0.09] p-6 sm:p-8 flex flex-col justify-between space-y-6">
                    <div className="flex items-start justify-between gap-4 border-b border-[#111318]/[0.07] pb-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#2D5BE3]">
                          Proposta comercial
                        </p>
                        <h3 className="text-lg font-bold text-[#111318] mt-1">{quoteClient || 'Cliente'}</h3>
                      </div>
                      <span className="font-mono text-xs text-[#647084]">#ORC-2026-041</span>
                    </div>

                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span className="text-[#374151]">{quoteItem || 'Item artesanal'}</span>
                      <span className="font-mono tabular-nums font-semibold text-[#111318] whitespace-nowrap">
                        {formatBRL(quotePrice)}
                      </span>
                    </div>

                    <div className="pt-4 border-t border-[#111318]/[0.07] space-y-2 text-xs">
                      <div className="flex justify-between text-[#647084]">
                        <span>Frete estimado</span>
                        <span className="font-mono tabular-nums">{formatBRL(quoteFreight)}</span>
                      </div>
                      <div className="flex justify-between text-base font-bold text-[#111318] pt-1">
                        <span>Total da proposta</span>
                        <span className="font-mono tabular-nums text-[#2D5BE3]">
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

        <section id="studio" className="relative overflow-hidden bg-[#0B1228] text-white py-20 sm:py-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 architectural-grid-dark opacity-60"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-10 w-[440px] h-[340px] rounded-full bg-[#2D5BE3]/30 blur-[120px]"
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#93B4FF]">
                Studio Virtual 3D
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12]">
                Seu cliente monta o terço em 3D usando o seu estoque real.
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                Cada conta, entremeio e crucifixo habilitado no ERP aparece automaticamente no configurador interativo com preço calculado na hora.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="/studio"
                  className="px-5 py-3 rounded-2xl bg-[#2D5BE3] hover:bg-[#2349BD] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Wand2 size={16} />
                  <span>Abrir Studio Virtual 3D</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { icon: Layers, title: 'Catálogo sincronizado', desc: 'Apenas materiais ativos e disponíveis no estoque.' },
                { icon: Users, title: 'Solicitação direta', desc: 'O cliente envia o modelo direto para seus orçamentos.' },
                { icon: ShieldCheck, title: 'Precificação segura', desc: 'Fórmulas e margens protegidas no painel interno.' },
                { icon: Compass, title: 'Identidade própria', desc: 'Cores, nome e logotipo do seu ateliê em destaque.' },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-[22px] bg-white/[0.06] border border-white/10 p-5 space-y-2.5"
                  >
                    <Icon size={18} className="text-[#BEF264]" />
                    <h3 className="text-sm font-bold text-white">{item.title}</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="plano" className="py-20 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2D5BE3]">
                Plano único transparente
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[#111318]">
                Acesso completo sem surpresas ou módulos bloqueados.
              </h2>
              <p className="text-sm sm:text-base text-[#4B5563] leading-relaxed max-w-xl">
                Um único valor mensal com todos os recursos de gestão, precificação, Kanban, financeiro e Studio Virtual 3D liberados desde o primeiro dia.
              </p>
              <ul className="space-y-3 pt-2">
                {[
                  'Produtos, insumos e fichas técnicas ilimitadas',
                  'Controle físico, reservado e custo médio ponderado',
                  'Motor de precificação com taxas e margem líquida',
                  'Orçamentos em PDF, Kanban e Studio Virtual 3D',
                  'Contas a pagar, receber e fluxo de caixa',
                ].map((benefit) => (
                  <li key={benefit} className="flex items-center gap-2.5 text-sm text-[#374151]">
                    <span className="w-5 h-5 rounded-full bg-[#E6F5C8] text-[#1B2C0A] flex items-center justify-center shrink-0">
                      <Check size={12} strokeWidth={2.5} />
                    </span>
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6 lg:pl-8">
              <div className="rounded-[28px] bg-[#111318] text-white p-8 sm:p-10 space-y-7 shadow-[0_32px_64px_-24px_rgba(17,19,24,0.45)]">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#BEF264]">
                    Plano Completo Ilimitado
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-[-0.03em]">
                      R$ 49,90
                    </span>
                    <span className="text-sm text-[#A1A9B8]">/ mês</span>
                  </div>
                  <p className="text-xs text-[#A1A9B8]">
                    Cancele quando quiser, sem fidelidade ou taxa de adesão.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={primaryAction}
                  className="w-full py-4 rounded-2xl bg-[#2D5BE3] hover:bg-[#2349BD] text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <span>{isAuthenticated ? 'Voltar ao painel' : 'Criar conta e começar'}</span>
                  <ArrowRight size={16} />
                </button>

                <p className="text-[11px] text-[#9AA5BA] text-center">
                  Configuração imediata com dados isolados por ateliê.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="py-16 sm:py-20 bg-white border-t border-[#111318]/[0.07]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="text-center space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2D5BE3]">
                Dúvidas frequentes
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#111318]">
                Perguntas sobre o funcionamento
              </h2>
            </div>

            <div className="divide-y divide-[#111318]/[0.08] border-y border-[#111318]/[0.08]">
              {FAQ_ITEMS.map((item, idx) => {
                const open = expandedFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setExpandedFaq(open ? null : idx)}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-semibold text-[#111318]">{item.q}</span>
                      <ChevronDown
                        size={18}
                        className={`text-[#647084] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {open && (
                      <p className="pb-5 text-sm text-[#4B5563] leading-relaxed">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-[28px] bg-[#EAE6FD] border border-[#6D5BE3]/15 p-8 sm:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[#1C1642]">
                Pronto para organizar o seu ateliê com clareza?
              </h2>
              <p className="text-sm sm:text-base text-[#1C1642]/75">
                Acesse agora o painel completo ou entre no Studio Virtual 3D para ver a experiência de personalização.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={primaryAction}
                className="px-6 py-3.5 rounded-2xl bg-[#111318] hover:bg-[#222733] text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>{isAuthenticated ? 'Abrir painel' : 'Começar agora'}</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#111318]/[0.07] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#647084]">
          <div className="flex items-center gap-2">
            <Compass size={15} className="text-[#2D5BE3]" />
            <span className="font-semibold text-[#111318]">Ateliê Sagrado</span>
            <span>· Gestão Artesanal</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#recursos" className="hover:text-[#111318]">Recursos</a>
            <a href="#simulador" className="hover:text-[#111318]">Simulador</a>
            <a href="/studio" className="hover:text-[#111318]">Studio 3D</a>
            <button
              type="button"
              onClick={isAuthenticated ? onOpenApp : onLogin}
              className="hover:text-[#111318] cursor-pointer"
            >
              Entrar
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
