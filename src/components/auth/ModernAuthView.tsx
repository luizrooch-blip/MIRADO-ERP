import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { toast } from '../Toast';
import { BrandMark } from '../ui/BrandMark';
import {
  BeamContainer,
  LiveStatusDot,
  KineticLoader,
  TiltCard3D,
} from '../ui/EffectsLibrary';
import { safeStorage } from '../../utils/storage';
import { applyThemeColors, applyThemeMode, DEFAULT_BRAND_COLORS } from '../../utils/theme';
import {
  KeyRound,
  User,
  Mail,
  Building2,
  Lock,
  ArrowRight,
  ArrowLeft,
  Sun,
  Moon,
  ShieldCheck,
  Check,
  Eye,
  EyeOff,
  Sparkles,
  Layers,
  Calculator,
} from 'lucide-react';
import { PlanId } from '../../domain/types/auth';

interface ModernAuthViewProps {
  onSuccess?: () => void;
  initialMode?: 'login' | 'register' | 'recover' | 'reset';
  initialPlanId?: PlanId;
  onBackToLanding?: () => void;
}

interface StoredBrandPreview {
  companyName: string;
  tagline: string;
  logo: string;
  brandIcon: string;
  theme: 'light' | 'dark';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export const ModernAuthView: React.FC<ModernAuthViewProps> = ({
  onSuccess,
  initialMode = 'login',
  initialPlanId = 'basic',
  onBackToLanding,
}) => {
  const { login, loginWithGoogle, register, recoverPassword, resetPassword, loading } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'recover' | 'reset'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);

  const [brand, setBrand] = useState<StoredBrandPreview>({
    companyName: 'MIRADO',
    tagline: 'ERP & Ateliê Católico',
    logo: '',
    brandIcon: 'compass',
    theme: 'light',
    primaryColor: DEFAULT_BRAND_COLORS.primaryColor,
    secondaryColor: DEFAULT_BRAND_COLORS.secondaryColor,
    accentColor: DEFAULT_BRAND_COLORS.accentColor,
  });

  useEffect(() => {
    try {
      const raw = safeStorage.getItem('as_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        const resolvedTheme = parsed?.theme === 'dark' ? 'dark' : 'light';
        const nextBrand: StoredBrandPreview = {
          companyName: parsed?.nomeFantasia || parsed?.companyName || 'MIRADO',
          tagline: parsed?.systemTagline || 'ERP & Ateliê Católico',
          logo: parsed?.logo || '',
          brandIcon: parsed?.brandIcon || 'compass',
          theme: resolvedTheme,
          primaryColor: parsed?.primaryColor || DEFAULT_BRAND_COLORS.primaryColor,
          secondaryColor: parsed?.secondaryColor || DEFAULT_BRAND_COLORS.secondaryColor,
          accentColor: parsed?.accentColor || DEFAULT_BRAND_COLORS.accentColor,
        };
        setBrand(nextBrand);
        applyThemeMode(resolvedTheme);
        applyThemeColors({
          primaryColor: nextBrand.primaryColor,
          secondaryColor: nextBrand.secondaryColor,
          accentColor: nextBrand.accentColor,
        });
      }
    } catch {}
  }, []);

  const toggleLoginTheme = () => {
    const nextTheme = brand.theme === 'dark' ? 'light' : 'dark';
    setBrand((prev) => ({ ...prev, theme: nextTheme }));
    applyThemeMode(nextTheme);
    try {
      const raw = safeStorage.getItem('as_settings');
      const parsed = raw ? JSON.parse(raw) : {};
      safeStorage.setItem('as_settings', JSON.stringify({ ...parsed, theme: nextTheme }));
    } catch {}
  };

  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regCompany, setRegCompany] = useState('');
  const [regPhone] = useState('');
  const [regPlanId] = useState<PlanId>(initialPlanId);
  const [acceptTerms, setAcceptTerms] = useState(true);

  const [recoverEmail, setRecoverEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOrUsername) {
      toast.error('Erro', 'Por favor, informe o e-mail ou usuário.');
      return;
    }
    const res = await login({ emailOrUsername, password, rememberMe });
    if (res.success) {
      toast.success('Acesso Autorizado', `Bem-vindo de volta ao ${brand.companyName}!`);
      if (onSuccess) onSuccess();
    } else {
      toast.error('Falha de Autenticação', res.error || 'Credenciais inválidas.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName || !regEmail || !regPassword) {
      toast.error('Erro', 'Preencha os campos obrigatórios (Nome, E-mail e Senha).');
      return;
    }
    if (!acceptTerms) {
      toast.error('Erro', 'Você precisa aceitar os termos para continuar.');
      return;
    }

    const res = await register({
      name: regName,
      email: regEmail,
      password: regPassword,
      companyName: regCompany,
      phone: regPhone,
      planId: regPlanId,
      acceptTerms: true,
    });

    if (res.success) {
      toast.success('Conta Criada!', 'Sua conta foi criada e o seu plano está ativado.');
      if (onSuccess) onSuccess();
    } else {
      toast.error('Erro no Cadastro', res.error || 'Não foi possível cadastrar.');
    }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoverEmail) {
      toast.error('Erro', 'Informe o seu e-mail cadastrado.');
      return;
    }
    const res = await recoverPassword(recoverEmail);
    if (res.success) {
      toast.success('Código Enviado', res.message);
      setMode('reset');
    } else {
      toast.error('Atenção', res.message);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetCode || !newPassword) {
      toast.error('Erro', 'Informe o código de redefinição e a nova senha.');
      return;
    }
    const res = await resetPassword(resetCode, newPassword);
    if (res.success) {
      toast.success('Senha Redefinida', res.message);
      setMode('login');
      setPassword(newPassword);
    } else {
      toast.error('Erro na Redefinição', res.message);
    }
  };

  const handleGoogleClick = async () => {
    const res = await loginWithGoogle();
    if (res.success) {
      toast.success('Login com Google', 'Acesso realizado com sucesso!');
      if (onSuccess) onSuccess();
    } else {
      toast.error('Erro', res.error || 'Falha ao conectar via Google');
    }
  };

  const inputWrap =
    'relative flex items-center group';
  const inputBase =
    'w-full h-11 rounded-xl border border-[var(--input-border)] bg-[var(--surface)] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:ring-3 focus:ring-[var(--focus-ring)] focus:border-[var(--primary)] text-[13px] transition-all shadow-[var(--shadow-xs)]';

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[var(--bg-canvas)] text-[var(--fg)] font-sans transition-colors overflow-x-clip">
      {/* Left Editorial Studio Panel — AirLume Fluted Indigo + Dashboard White Sculpture */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-6 relative overflow-hidden bg-[#0A1128] text-white flex-col justify-between p-8 xl:p-12">
        {/* Seamless 3D generated sculpture backdrop */}
        <img
          src="/images/mirado-auth-sculpture.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-75 scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0A1128]/82 via-[#0A1128]/35 to-[#060A18]/92"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A1128]/55 via-transparent to-[#0A1128]/65"
        />

        {/* Brand top row */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark
              logo={brand.logo}
              brandIcon={brand.brandIcon}
              name={brand.companyName}
              size="sm"
              variant="solid"
            />
            <div className="min-w-0">
              <span className="block text-sm font-bold tracking-[-0.015em] text-white truncate">
                {brand.companyName}
              </span>
              <span className="block text-[10.5px] font-medium text-blue-200/80 uppercase tracking-[0.12em]">
                {brand.tagline}
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.1] border border-white/15 backdrop-blur-md text-[11px] font-medium text-blue-100">
            <LiveStatusDot tone="success" size="sm" />
            Studio & ERP
          </span>
        </div>

        {/* Center editorial message & floating glass chips */}
        <div className="relative z-10 my-auto py-8 max-w-lg space-y-6">
          <div className="space-y-3">
            <h2 className="text-3xl xl:text-[38px] font-bold tracking-[-0.03em] leading-[1.1] text-white">
              Precisão artesanal do{' '}
              <span className="text-[#8DB2FF]">estoque à entrega</span>.
            </h2>
            <p className="text-[13.5px] xl:text-sm text-slate-200/85 leading-relaxed max-w-md">
              Reúna fichas técnicas, custo médio ponderado, chão de fábrica Kanban, financeiro e Studio Virtual em um ambiente pensado para ateliês católicos.
            </p>
          </div>

          <TiltCard3D intensity={4}>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl bg-white/[0.09] border border-white/16 backdrop-blur-xl p-4 space-y-2 shadow-[0_18px_36px_-18px_rgba(0,0,0,0.65)]">
                <div className="flex items-center justify-between">
                  <span className="w-7 h-7 rounded-lg bg-[#2D5BE3]/85 text-white flex items-center justify-center">
                    <Calculator size={14} />
                  </span>
                  <span className="text-[11px] font-semibold text-[#BEF264] tabular-nums">
                    CMP Real
                  </span>
                </div>
                <p className="text-xs font-semibold text-white">3 unidades de medida</p>
                <p className="text-[11px] text-slate-300/85 leading-snug">
                  Compra, estoque e consumo convertidos automaticamente.
                </p>
              </div>

              <div className="rounded-2xl bg-white/[0.09] border border-white/16 backdrop-blur-xl p-4 space-y-2 shadow-[0_18px_36px_-18px_rgba(0,0,0,0.65)]">
                <div className="flex items-center justify-between">
                  <span className="w-7 h-7 rounded-lg bg-white/15 text-blue-100 flex items-center justify-center">
                    <Layers size={14} />
                  </span>
                  <span className="text-[11px] font-semibold text-blue-200 tabular-nums">
                    7 etapas
                  </span>
                </div>
                <p className="text-xs font-semibold text-white">Produção integrada</p>
                <p className="text-[11px] text-slate-300/85 leading-snug">
                  Reserva automática sem duplicar baixas de materiais.
                </p>
              </div>
            </div>
          </TiltCard3D>
        </div>

        {/* Footer trust bar */}
        <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-300/80 border-t border-white/12 pt-4">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[#8DB2FF]" />
            Dados isolados por ateliê (Multi-tenant)
          </span>
          <span className="font-medium text-blue-200/80">Configurador incluso</span>
        </div>
      </aside>

      {/* Right Auth Form Column — Clean Light/Dark Glass Surface */}
      <main className="lg:col-span-6 xl:col-span-6 flex flex-col justify-between p-5 sm:p-8 lg:p-10 xl:p-14 relative overflow-y-auto">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[var(--primary)]/10 blur-3xl"
        />

        {/* Top navigation row */}
        <div className="relative z-10 flex items-center justify-between gap-3 mb-6 lg:mb-0">
          {onBackToLanding ? (
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/85 hover:bg-[var(--surface)] text-xs font-semibold text-[var(--fg-secondary)] hover:text-[var(--fg)] transition-all cursor-pointer shadow-[var(--shadow-xs)]"
            >
              <ArrowLeft size={13} />
              <span>Voltar à apresentação</span>
            </button>
          ) : (
            <a
              href="?page=landing"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/85 hover:bg-[var(--surface)] text-xs font-semibold text-[var(--fg-secondary)] hover:text-[var(--fg)] transition-all cursor-pointer shadow-[var(--shadow-xs)]"
            >
              <ArrowLeft size={13} />
              <span>Voltar à apresentação</span>
            </a>
          )}

          <button
            type="button"
            onClick={toggleLoginTheme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/85 hover:bg-[var(--surface)] text-xs font-semibold text-[var(--fg-secondary)] hover:text-[var(--fg)] cursor-pointer transition-all shadow-[var(--shadow-xs)]"
            title={brand.theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
          >
            {brand.theme === 'dark' ? (
              <>
                <Sun size={13} className="text-[var(--primary-ink)]" />
                <span>Claro</span>
              </>
            ) : (
              <>
                <Moon size={13} />
                <span>Escuro</span>
              </>
            )}
          </button>
        </div>

        {/* Form card */}
        <div className="relative z-10 w-full max-w-[420px] mx-auto my-auto py-4">
          <div className="bg-[var(--surface)]/92 backdrop-blur-xl border border-[var(--border)] shadow-[var(--shadow-card-hover)] rounded-[26px] p-6 sm:p-7 space-y-5">
            {/* Mobile Brand Header */}
            <div className="flex lg:hidden items-center gap-2.5 pb-1">
              <BrandMark
                logo={brand.logo}
                brandIcon={brand.brandIcon}
                name={brand.companyName}
                size="sm"
                variant="solid"
              />
              <div>
                <span className="block font-bold text-sm text-[var(--fg)] leading-tight">
                  {brand.companyName}
                </span>
                <span className="block text-[10.5px] uppercase tracking-[0.1em] text-[var(--fg-muted)]">
                  {brand.tagline}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <h1 className="text-xl sm:text-[24px] font-bold tracking-[-0.025em] text-[var(--fg)] leading-tight">
                {mode === 'login' && 'Acesse seu painel'}
                {mode === 'register' && 'Crie a conta do ateliê'}
                {mode === 'recover' && 'Recuperar acesso'}
                {mode === 'reset' && 'Definir nova senha'}
              </h1>
              <p className="text-[12.5px] text-[var(--fg-muted)] leading-relaxed">
                {mode === 'login' && 'Entre com suas credenciais para gerenciar produção, estoque e financeiro.'}
                {mode === 'register' && 'Acesso completo a todos os módulos em menos de um minuto.'}
                {mode === 'recover' && 'Enviaremos um código de redefinição para o e-mail cadastrado.'}
                {mode === 'reset' && 'Informe o código recebido e escolha uma nova senha segura.'}
              </p>
            </div>

            {(mode === 'login' || mode === 'register') && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-full">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className={`py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                    mode === 'login'
                      ? 'bg-[var(--secondary)] text-[var(--secondary-foreground)] shadow-[var(--shadow-xs)]'
                      : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className={`py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                    mode === 'register'
                      ? 'bg-[var(--secondary)] text-[var(--secondary-foreground)] shadow-[var(--shadow-xs)]'
                      : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  Criar conta
                </button>
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-semibold text-[var(--fg-secondary)] block">
                    E-mail ou Usuário
                  </label>
                  <div className={inputWrap}>
                    <Mail size={15} className="absolute left-3.5 text-[var(--fg-subtle)] group-focus-within:text-[var(--primary-ink)] pointer-events-none" />
                    <input
                      type="text"
                      value={emailOrUsername}
                      onChange={(e) => setEmailOrUsername(e.target.value)}
                      placeholder="admin@atelie.com"
                      required
                      className={`${inputBase} pl-10 pr-3.5`}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between items-center">
                    <label className="text-[11.5px] font-semibold text-[var(--fg-secondary)]">
                      Senha
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoverEmail(emailOrUsername);
                        setMode('recover');
                      }}
                      className="text-[11.5px] font-semibold text-[var(--primary-ink)] hover:underline cursor-pointer"
                    >
                      Esqueceu a senha?
                    </button>
                  </div>
                  <div className={inputWrap}>
                    <KeyRound size={15} className="absolute left-3.5 text-[var(--fg-subtle)] group-focus-within:text-[var(--primary-ink)] pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className={`${inputBase} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer p-1"
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-[11.5px] text-[var(--fg-muted)] font-medium pt-0.5 select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[var(--border)]"
                  />
                  Manter conectado neste dispositivo
                </label>

                <BeamContainer rounded="full" className="w-full flex">
                  <button
                    type="submit"
                    disabled={loading}
                    className="group w-full h-11 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-semibold rounded-full shadow-[var(--shadow-xs)] transition-all flex items-center justify-center gap-2 cursor-pointer text-[13px] disabled:opacity-60 active:scale-[0.985]"
                  >
                    {loading ? (
                      <KineticLoader variant="ring" size={18} colorClass="text-current" />
                    ) : (
                      <>
                        <span>Entrar no Sistema</span>
                        <ArrowRight size={15} className="kinetic-arrow-shift" />
                      </>
                    )}
                  </button>
                </BeamContainer>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11.5px] font-semibold text-[var(--fg-secondary)] block">
                      Nome *
                    </label>
                    <div className={inputWrap}>
                      <User size={14} className="absolute left-3 text-[var(--fg-subtle)] pointer-events-none" />
                      <input
                        type="text"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Seu nome"
                        required
                        className={`${inputBase} pl-9 pr-3`}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11.5px] font-semibold text-[var(--fg-secondary)] block">
                      E-mail *
                    </label>
                    <div className={inputWrap}>
                      <Mail size={14} className="absolute left-3 text-[var(--fg-subtle)] pointer-events-none" />
                      <input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="seu@atelie.com"
                        required
                        className={`${inputBase} pl-9 pr-3`}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11.5px] font-semibold text-[var(--fg-secondary)] block">
                      Senha *
                    </label>
                    <div className={inputWrap}>
                      <Lock size={14} className="absolute left-3 text-[var(--fg-subtle)] pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Mín. 6 caracteres"
                        required
                        className={`${inputBase} pl-9 pr-3`}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11.5px] font-semibold text-[var(--fg-secondary)] block">
                      Ateliê
                    </label>
                    <div className={inputWrap}>
                      <Building2 size={14} className="absolute left-3 text-[var(--fg-subtle)] pointer-events-none" />
                      <input
                        type="text"
                        value={regCompany}
                        onChange={(e) => setRegCompany(e.target.value)}
                        placeholder="Nome do ateliê"
                        className={`${inputBase} pl-9 pr-3`}
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bento-lavender border text-xs space-y-0.5">
                  <div className="flex items-center justify-between font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles size={13} className="text-[#4F46E5] dark:text-[#C4B5FD]" />
                      Plano Completo Ilimitado
                    </span>
                    <span className="tabular-nums font-bold text-[#3730A3] dark:text-[#DDD6FE]">
                      R$ 49,90/mês
                    </span>
                  </div>
                  <p className="text-[11px] opacity-80 leading-snug">
                    Todos os módulos liberados sem limite de produtos, insumos ou pedidos.
                  </p>
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-[11.5px] text-[var(--fg-muted)] pt-0.5 select-none">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="rounded border-[var(--border)]"
                  />
                  Concordo com os Termos de Uso e Política de Privacidade.
                </label>

                <BeamContainer rounded="full" className="w-full flex">
                  <button
                    type="submit"
                    disabled={loading}
                    className="group w-full h-11 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-semibold rounded-full shadow-[var(--shadow-xs)] transition-all flex items-center justify-center gap-2 cursor-pointer text-[13px] disabled:opacity-60 active:scale-[0.985]"
                  >
                    {loading ? (
                      <KineticLoader variant="ring" size={18} colorClass="text-current" />
                    ) : (
                      <>
                        <span>Criar Conta & Começar</span>
                        <ArrowRight size={15} className="kinetic-arrow-shift" />
                      </>
                    )}
                  </button>
                </BeamContainer>
              </form>
            )}

            {mode === 'recover' && (
              <form onSubmit={handleRecoverSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-semibold text-[var(--fg-secondary)] block">
                    E-mail cadastrado
                  </label>
                  <div className={inputWrap}>
                    <Mail size={15} className="absolute left-3.5 text-[var(--fg-subtle)] pointer-events-none" />
                    <input
                      type="email"
                      value={recoverEmail}
                      onChange={(e) => setRecoverEmail(e.target.value)}
                      placeholder="seu@atelie.com"
                      required
                      className={`${inputBase} pl-10 pr-3.5`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 bg-[var(--secondary)] hover:bg-[var(--secondary-hover)] text-[var(--secondary-foreground)] font-semibold rounded-full shadow-[var(--shadow-xs)] transition-all cursor-pointer text-[13px] disabled:opacity-60"
                >
                  {loading ? 'Enviando...' : 'Enviar código de recuperação'}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                  >
                    Voltar para entrar
                  </button>
                </div>
              </form>
            )}

            {mode === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-[11.5px] font-semibold text-[var(--fg-secondary)]">
                    Código de redefinição
                  </label>
                  <input
                    type="text"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="RST_ABC123"
                    required
                    className={`${inputBase} px-3.5 font-mono uppercase`}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11.5px] font-semibold text-[var(--fg-secondary)]">
                    Nova senha
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className={`${inputBase} px-3.5`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-semibold rounded-full shadow-[var(--shadow-xs)] transition-all cursor-pointer text-[13px] disabled:opacity-60"
                >
                  Redefinir senha
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                  >
                    Voltar para entrar
                  </button>
                </div>
              </form>
            )}

            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="flex items-center gap-3 text-[11px] text-[var(--fg-subtle)]">
                <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                <span>ou continue com</span>
                <span className="h-px flex-1 bg-[var(--border-subtle)]" />
              </div>

              <button
                type="button"
                onClick={handleGoogleClick}
                className="w-full h-10 px-4 bg-[var(--surface-subtle)] border border-[var(--border)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] text-[var(--fg)] font-semibold rounded-full transition-all flex items-center justify-center gap-2.5 cursor-pointer text-xs shadow-[var(--shadow-xs)]"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Entrar com Google</span>
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-center gap-4 text-[11px] text-[var(--fg-muted)]">
            <span className="inline-flex items-center gap-1">
              <Check size={12} className="text-emerald-600 dark:text-emerald-400" />
              Sem fidelidade
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck size={12} className="text-[var(--primary-ink)]" />
              Acesso criptografado
            </span>
          </div>
        </div>

        <p className="relative z-10 text-center text-[11px] text-[var(--fg-subtle)] mt-6 lg:mt-0">
          © {new Date().getFullYear()} {brand.companyName} · Plataforma de Gestão Artesanal
        </p>
      </main>
    </div>
  );
};
