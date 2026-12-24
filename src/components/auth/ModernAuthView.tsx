import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { toast } from '../Toast';
import { BrandMark } from '../ui/BrandMark';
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
  Layers,
  Calculator,
  Hammer,
  Check,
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

  const [brand, setBrand] = useState<StoredBrandPreview>({
    companyName: 'Ateliê Sagrado',
    tagline: 'ERP Artesanal',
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
          companyName: parsed?.nomeFantasia || parsed?.companyName || 'Ateliê Sagrado',
          tagline: parsed?.systemTagline || 'ERP Artesanal',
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

  const authInputClass =
    'w-full px-4 py-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] focus:border-[var(--primary)] text-sm transition-all';

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[var(--bg-canvas)] text-[var(--fg)] font-sans transition-colors">
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-6 relative overflow-hidden bg-[#0B1228] text-white flex-col justify-between p-10 xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 architectural-grid-dark opacity-70"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -right-24 w-[460px] h-[460px] rounded-full bg-[#2D5BE3]/30 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 w-[380px] h-[380px] rounded-full bg-[#6D5BE3]/20 blur-[110px]"
        />

        <div className="relative z-10 flex items-center gap-3">
          <BrandMark
            logo={brand.logo}
            brandIcon={brand.brandIcon}
            name={brand.companyName}
            size="md"
            variant="solid"
          />
          <div className="min-w-0">
            <span className="block text-base font-bold tracking-[-0.015em] text-white truncate">
              {brand.companyName}
            </span>
            <span className="block text-[11px] font-medium text-blue-200/75 uppercase tracking-[0.1em]">
              {brand.tagline}
            </span>
          </div>
        </div>

        <div className="relative z-10 space-y-8 my-auto py-8 max-w-xl">
          <div className="space-y-4">
            <h2 className="text-3xl xl:text-[42px] font-bold tracking-[-0.03em] leading-[1.1] text-white">
              Gestão exata para cada peça que sai da sua bancada.
            </h2>
            <p className="text-sm xl:text-base text-slate-300 leading-relaxed max-w-lg">
              Controle estoque com saldo reservado, calcule custos com perda técnica real e acompanhe produção, orçamentos e caixa em um único painel.
            </p>
          </div>

          <div className="grid grid-cols-12 gap-3.5">
            <div className="col-span-12 rounded-[22px] bg-white/[0.06] border border-white/10 backdrop-blur-sm p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                  <span className="w-8 h-8 rounded-full bg-[#2D5BE3] text-white flex items-center justify-center">
                    <Layers size={15} />
                  </span>
                  <span>Resumo operacional integrado</span>
                </div>
                <span className="text-sm font-mono font-bold tabular-nums text-[#BEF264]">
                  68,2%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-[68.2%] rounded-full bg-gradient-to-r from-[#2D5BE3] to-[#BEF264]" />
              </div>
              <p className="text-xs text-slate-300/90">
                Margem média líquida preservada automaticamente em cada orçamento convertido.
              </p>
            </div>

            <div className="col-span-6 rounded-[22px] bg-[#EAE6FD] text-[#1C1642] p-5 space-y-2.5">
              <span className="w-8 h-8 rounded-full bg-white/80 text-[#4F46E5] flex items-center justify-center">
                <Calculator size={15} />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#1C1642]/75">Custo médio</p>
                <p className="text-xl font-bold font-mono tabular-nums tracking-[-0.02em]">
                  CMP Real
                </p>
              </div>
              <p className="text-[11px] text-[#1C1642]/75 leading-snug">
                3 unidades de medida entre compra, estoque e consumo.
              </p>
            </div>

            <div className="col-span-6 rounded-[22px] bg-[#E6F5C8] text-[#1B2C0A] p-5 space-y-2.5">
              <span className="w-8 h-8 rounded-full bg-white/80 text-[#4D7C0F] flex items-center justify-center">
                <Hammer size={15} />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#1B2C0A]/75">Bancada Kanban</p>
                <p className="text-xl font-bold font-mono tabular-nums tracking-[-0.02em]">
                  4 etapas
                </p>
              </div>
              <p className="text-[11px] text-[#1B2C0A]/75 leading-snug">
                Reserva automática de insumos sem duplicar baixas.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-5">
          <span>{brand.companyName} · Plataforma de Gestão Artesanal</span>
          <span className="font-mono">Studio 3D incluso</span>
        </div>
      </aside>

      <main className="lg:col-span-7 xl:col-span-6 flex flex-col justify-between p-5 sm:p-8 lg:p-12 xl:p-16 overflow-y-auto">
        <div className="flex items-center justify-between gap-3 mb-8 lg:mb-0">
          {onBackToLanding ? (
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft size={14} />
              <span>Apresentação</span>
            </button>
          ) : (
            <a
              href="?page=landing"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft size={14} />
              <span>Apresentação</span>
            </a>
          )}

          <button
            type="button"
            onClick={toggleLoginTheme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-xs font-semibold text-[var(--fg-secondary)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
            title={brand.theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
          >
            {brand.theme === 'dark' ? (
              <>
                <Sun size={13} className="text-[var(--primary)]" />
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

        <div className="w-full max-w-[460px] mx-auto my-auto py-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] rounded-[28px] p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="flex lg:hidden items-center gap-2.5 mb-4">
                <BrandMark
                  logo={brand.logo}
                  brandIcon={brand.brandIcon}
                  name={brand.companyName}
                  size="sm"
                  variant="soft"
                />
                <span className="font-bold text-sm text-[var(--fg)] tracking-[-0.015em]">
                  {brand.companyName}
                </span>
              </div>

              <h1 className="text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-[var(--fg)] leading-tight">
                {mode === 'login' && 'Acesse seu painel'}
                {mode === 'register' && 'Crie a conta do ateliê'}
                {mode === 'recover' && 'Recuperar acesso'}
                {mode === 'reset' && 'Definir nova senha'}
              </h1>
              <p className="text-sm text-[var(--fg-muted)] leading-relaxed">
                {mode === 'login' && 'Entre com suas credenciais para gerenciar produção, estoque e financeiro.'}
                {mode === 'register' && 'Comece com acesso completo a todos os módulos em menos de um minuto.'}
                {mode === 'recover' && 'Enviaremos um código de redefinição para o e-mail da sua conta.'}
                {mode === 'reset' && 'Informe o código recebido e escolha uma nova senha segura.'}
              </p>
            </div>

            {(mode === 'login' || mode === 'register') && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-2xl">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className={`py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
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
                  className={`py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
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
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-[var(--fg-secondary)] mb-1.5 flex items-center gap-1.5">
                    <User size={13} className="text-[var(--fg-subtle)]" /> E-mail ou Usuário
                  </label>
                  <input
                    type="text"
                    value={emailOrUsername}
                    onChange={(e) => setEmailOrUsername(e.target.value)}
                    placeholder="admin@atelie.com"
                    required
                    className={authInputClass}
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-semibold text-[var(--fg-secondary)] flex items-center gap-1.5">
                      <KeyRound size={13} className="text-[var(--fg-subtle)]" /> Senha
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoverEmail(emailOrUsername);
                        setMode('recover');
                      }}
                      className="text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      Esqueceu a senha?
                    </button>
                  </div>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className={authInputClass}
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--fg-muted)] font-medium pt-0.5">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[var(--border)]"
                  />
                  Manter conectado neste dispositivo
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-semibold rounded-xl shadow-[var(--shadow-xs)] transition-all flex items-center justify-center gap-2 cursor-pointer text-sm disabled:opacity-60"
                >
                  {loading ? (
                    <span className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Entrar no Sistema</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[var(--fg-secondary)] mb-1 flex items-center gap-1">
                      <User size={12} className="text-[var(--fg-subtle)]" /> Nome *
                    </label>
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Seu nome"
                      required
                      className={authInputClass}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--fg-secondary)] mb-1 flex items-center gap-1">
                      <Mail size={12} className="text-[var(--fg-subtle)]" /> E-mail *
                    </label>
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="seu@atelie.com"
                      required
                      className={authInputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[var(--fg-secondary)] mb-1 flex items-center gap-1">
                      <Lock size={12} className="text-[var(--fg-subtle)]" /> Senha *
                    </label>
                    <input
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Mín. 6 caracteres"
                      required
                      className={authInputClass}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--fg-secondary)] mb-1 flex items-center gap-1">
                      <Building2 size={12} className="text-[var(--fg-subtle)]" /> Ateliê
                    </label>
                    <input
                      type="text"
                      value={regCompany}
                      onChange={(e) => setRegCompany(e.target.value)}
                      placeholder="Nome do ateliê"
                      className={authInputClass}
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bento-sky border text-xs space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <Check size={14} className="text-[var(--primary)]" />
                      Plano Completo Ilimitado
                    </span>
                    <span className="font-mono tabular-nums text-[var(--primary)]">
                      R$ 49,90/mês
                    </span>
                  </div>
                  <p className="text-[11px] opacity-80 leading-relaxed">
                    Todos os módulos liberados sem limite de produtos, insumos ou pedidos.
                  </p>
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--fg-muted)] pt-0.5">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="rounded border-[var(--border)]"
                  />
                  Concordo com os Termos de Uso e Política de Privacidade.
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-semibold rounded-xl shadow-[var(--shadow-xs)] transition-all flex items-center justify-center gap-2 cursor-pointer text-sm disabled:opacity-60"
                >
                  {loading ? (
                    <span className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Criar Conta</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </form>
            )}

            {mode === 'recover' && (
              <form onSubmit={handleRecoverSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-[var(--fg-secondary)] mb-1.5 flex items-center gap-1.5">
                    <Mail size={13} className="text-[var(--fg-subtle)]" /> E-mail cadastrado
                  </label>
                  <input
                    type="email"
                    value={recoverEmail}
                    onChange={(e) => setRecoverEmail(e.target.value)}
                    placeholder="seu@atelie.com"
                    required
                    className={authInputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-[var(--secondary)] hover:bg-[var(--secondary-hover)] text-[var(--secondary-foreground)] font-semibold rounded-xl shadow-[var(--shadow-xs)] transition-all cursor-pointer text-sm disabled:opacity-60"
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
              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1.5">
                    Código de redefinição
                  </label>
                  <input
                    type="text"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="RST_ABC123"
                    required
                    className={`${authInputClass} font-mono uppercase`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1.5">
                    Nova senha
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className={authInputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-semibold rounded-xl shadow-[var(--shadow-xs)] transition-all cursor-pointer text-sm disabled:opacity-60"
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

            <div className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
              <p className="text-[11px] font-medium text-[var(--fg-muted)] text-center">
                Ou continue com sua conta Google
              </p>
              <button
                type="button"
                onClick={handleGoogleClick}
                className="w-full py-3 px-4 bg-[var(--surface-subtle)] border border-[var(--border)] hover:bg-[var(--surface-hover)] text-[var(--fg)] font-semibold rounded-xl transition-all flex items-center justify-center gap-2.5 cursor-pointer text-xs"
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
        </div>

        <p className="text-center text-[11px] text-[var(--fg-subtle)] mt-8 lg:mt-0">
          Dados isolados por ateliê com acesso seguro.
        </p>
      </main>
    </div>
  );
};
