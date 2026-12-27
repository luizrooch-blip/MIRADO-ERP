'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { safeStorage } from '../../utils/storage';
import { applyThemeMode } from '../../utils/theme';
import type { BillingCycle, PlanId } from '../../domain/types/auth';
import { BillingService } from '../../domain/billing/BillingService';
import { MiradoLogo } from '../ui/MiradoLogo';

export type AuthViewMode = 'login' | 'register' | 'recover' | 'verify' | 'reset';

export interface ModernAuthViewProps {
  onSuccess?: () => void;
  initialMode?: AuthViewMode;
  initialPlanId?: PlanId;
  initialBillingCycle?: BillingCycle;
  initialEmail?: string;
  initialAtelierName?: string;
  stripeConfigured?: boolean;
  supabaseConfigured?: boolean;
  resendConfigured?: boolean;
  onBackToLanding?: () => void;
}

interface PillNotice {
  type: 'error' | 'success' | 'info';
  message: string;
}

const BILLING_CYCLES: {
  id: BillingCycle;
  label: string;
  short: string;
  days: number;
  badge?: string;
}[] = [
  { id: 'monthly', label: 'Mensal', short: '30 dias', days: 30 },
  { id: 'quarterly', label: 'Trimestral', short: '90 dias', days: 90, badge: '-10%' },
  { id: 'semiannual', label: 'Semestral', short: '180 dias', days: 180, badge: 'Popular' },
  { id: 'annual', label: 'Anual', short: '365 dias', days: 365, badge: '-30%' },
];

const formatBRL = (value: number) =>
  `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const getPasswordStrength = (pwd: string): { score: number; label: string; color: string } => {
  if (!pwd) return { score: 0, label: '', color: 'bg-[#E7DEC9]' };
  let score = 0;
  if (pwd.length >= 6) score++;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd) && /[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  if (score <= 1) return { score: 1, label: 'Fraca', color: 'bg-rose-400' };
  if (score === 2) return { score: 2, label: 'Razoável', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Boa', color: 'bg-[#B88E4A]' };
  return { score: 4, label: 'Forte', color: 'bg-emerald-500' };
};

export const ModernAuthView: React.FC<ModernAuthViewProps> = ({
  onSuccess,
  initialMode = 'login',
  initialPlanId = 'basic',
  initialBillingCycle = 'semiannual',
  initialEmail = '',
  initialAtelierName = '',
  stripeConfigured = false,
  onBackToLanding,
}) => {
  const { login, loginWithGoogle, register, recoverPassword, resetPassword, loading } = useAuth();

  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [notice, setNotice] = useState<PillNotice | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Login fields
  const [emailOrUsername, setEmailOrUsername] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Register fields (automatic 20-day free trial — no immediate payment required)
  const [regName, setRegName] = useState('');
  const [regAtelier, setRegAtelier] = useState(initialAtelierName);
  const [regEmail, setRegEmail] = useState(initialEmail);
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>(initialBillingCycle);
  const [acceptTerms, setAcceptTerms] = useState(true);

  // Recover / Verify / Reset fields (video-inspired 3-step flow)
  const [recoverEmail, setRecoverEmail] = useState(initialEmail);
  const [otpChars, setOtpChars] = useState<string[]>(['', '', '', '', '', '']);
  const [rawCodeOverride, setRawCodeOverride] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const noticeTimerRef = useRef<number | null>(null);

  const pushNotice = (type: PillNotice['type'], message: string, duration = 4500) => {
    setNotice({ type, message });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), duration);
  };

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setSelectedCycle(initialBillingCycle);
  }, [initialBillingCycle]);

  useEffect(() => {
    if (initialEmail) {
      setEmailOrUsername(initialEmail);
      setRegEmail(initialEmail);
      setRecoverEmail(initialEmail);
    }
    if (initialAtelierName) {
      setRegAtelier(initialAtelierName);
    }
  }, [initialEmail, initialAtelierName]);

  useEffect(() => {
    try {
      const raw = safeStorage.getItem('as_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        const resolved = parsed?.theme === 'dark' ? 'dark' : 'light';
        setTheme(resolved);
        applyThemeMode(resolved);
      }
    } catch {}

    // Display OAuth callback errors (e.g. Google email not registered or suspended)
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const authError = params.get('auth_error');
      const emailParam = params.get('email');
      if (emailParam) {
        setEmailOrUsername(emailParam);
        setRegEmail(emailParam);
      }
      if (authError === 'google_email_not_registered') {
        pushNotice(
          'error',
          emailParam
            ? `O e-mail ${emailParam} não está cadastrado nem possui convite ativo. Solicite um convite ao administrador ou crie uma conta.`
            : 'Este e-mail Google não está cadastrado nem possui convite ativo.',
          7500
        );
      } else if (authError === 'account_suspended') {
        pushNotice(
          'error',
          'Seu acesso a este ambiente está suspenso. Procure o administrador.',
          6500
        );
      } else if (authError === 'callback_failed') {
        pushNotice(
          'error',
          'Não foi possível concluir a autenticação com o Google. Tente novamente.',
          6000
        );
      }
      if (authError) {
        params.delete('auth_error');
        params.delete('email');
        const nextQuery = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`
        );
      }
    }

    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyThemeMode(next);
    try {
      const raw = safeStorage.getItem('as_settings');
      const parsed = raw ? JSON.parse(raw) : {};
      safeStorage.setItem('as_settings', JSON.stringify({ ...parsed, theme: next }));
    } catch {}
  };

  const activePricing = useMemo(
    () => BillingService.getCyclePrice(selectedCycle),
    [selectedCycle]
  );

  const pwdStrength = useMemo(() => getPasswordStrength(regPassword), [regPassword]);
  const fullResetCode = (rawCodeOverride || otpChars.join('')).trim().toUpperCase();

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOrUsername.trim() || !password) {
      pushNotice('error', 'Informe seu e-mail e senha para entrar.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await login({ emailOrUsername: emailOrUsername.trim(), password, rememberMe });
      if (res.success) {
        pushNotice('success', 'Bem-vindo de volta ao MIRADO! Redirecionando...', 2200);
        window.setTimeout(() => {
          if (onSuccess) onSuccess();
        }, 420);
      } else {
        pushNotice('error', res.error || 'E-mail ou senha inválidos.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regEmail.trim() || !regPassword) {
      pushNotice('error', 'Preencha nome completo, e-mail e senha.');
      return;
    }
    if (regPassword.length < 8) {
      pushNotice('error', 'A senha precisa ter pelo menos 8 caracteres.');
      return;
    }
    if (!acceptTerms) {
      pushNotice('error', 'Aceite os Termos de Uso para criar sua conta.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register({
        name: regName.trim(),
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
        companyName: regAtelier.trim() || `${regName.trim()} Ateliê`,
        planId: initialPlanId,
        acceptTerms: true,
      });

      if (!res.success) {
        pushNotice('error', res.error || 'Não foi possível criar sua conta.');
        return;
      }

      // Automatic 20-day free trial begins immediately upon account + workspace creation (no charge during trial)
      pushNotice(
        'success',
        'Conta criada! Seus 20 dias gratuitos começaram agora.',
        2800
      );
      window.setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 480);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoverEmail.trim()) {
      pushNotice('error', 'Informe o e-mail cadastrado.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await recoverPassword(recoverEmail.trim().toLowerCase());
      if (res.success) {
        pushNotice('success', 'Código enviado! Verifique sua caixa de entrada.');
        setOtpChars(['', '', '', '', '', '']);
        setRawCodeOverride('');
        setResendCooldown(30);
        setMode('verify');
        window.setTimeout(() => otpRefs.current[0]?.focus(), 220);
      } else {
        pushNotice('error', res.message || 'Não foi possível enviar o código.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || !recoverEmail.trim()) return;
    setSubmitting(true);
    try {
      const res = await recoverPassword(recoverEmail.trim().toLowerCase());
      if (res.success) {
        setResendCooldown(30);
        pushNotice('success', 'Novo código enviado para seu e-mail.');
      } else {
        pushNotice('error', res.message || 'Erro ao reenviar código.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (clean.length > 1) {
      // User pasted full code (e.g. REC-ABC123 or 6-digit code)
      setRawCodeOverride(clean);
      const compact = clean.replace(/[^A-Z0-9]/g, '').slice(-6);
      const next = ['', '', '', '', '', ''];
      for (let i = 0; i < compact.length; i++) next[i] = compact[i];
      setOtpChars(next);
      otpRefs.current[Math.min(5, compact.length)]?.focus();
      return;
    }
    setRawCodeOverride('');
    const next = [...otpChars];
    next[index] = clean;
    setOtpChars(next);
    if (clean && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpChars[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (fullResetCode.length < 4) {
      pushNotice('error', 'Informe o código completo recebido por e-mail.');
      return;
    }
    setMode('reset');
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      pushNotice('error', 'A nova senha deve ter no mínimo 8 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      pushNotice('error', 'As senhas não coincidem. Confira e tente novamente.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await resetPassword(fullResetCode, newPassword);
      if (res.success) {
        pushNotice('success', 'Senha atualizada! Redirecionando para o login...', 3000);
        setPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setEmailOrUsername(recoverEmail);
        window.setTimeout(() => setMode('login'), 900);
      } else {
        pushNotice('error', res.message || 'Código inválido ou expirado.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async (intent: 'login' | 'register' = 'login') => {
    setSubmitting(true);
    try {
      const res = await loginWithGoogle(intent);
      if (res.success) {
        pushNotice('info', 'Redirecionando para o Google...');
        window.setTimeout(() => {
          if (onSuccess) onSuccess();
        }, 380);
      } else {
        pushNotice('error', res.error || 'Falha ao conectar com a conta Google.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isBusy = loading || submitting;
  const isDark = theme === 'dark';

  const inputClass = isDark
    ? 'w-full h-11 rounded-xl border border-white/12 bg-white/[0.04] text-[#F5EFE6] placeholder:text-[#8E8272] focus:outline-none focus:border-[#D4B47B] focus:ring-3 focus:ring-[#B88E4A]/20 text-[13px] transition-all'
    : 'w-full h-11 rounded-xl border border-[#DFD5C5] bg-white text-[#1F1C18] placeholder:text-[#9A8F80] focus:outline-none focus:border-[#B88E4A] focus:ring-3 focus:ring-[#B88E4A]/18 text-[13px] transition-all';

  return (
    <div
      className={`relative min-h-screen w-full flex flex-col justify-between overflow-hidden font-sans transition-colors duration-300 ${
        isDark ? 'bg-[#0E0C0A] text-[#F5EFE6]' : 'bg-[#FAF7F2] text-[#1F1C18]'
      }`}
    >
      {/* Animated Organic Silk / Aura Glowing Background (video reference adapted to warm ivory & sacred gold) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className={`mirada-aura-ribbon-1 absolute -top-[22%] -right-[10%] w-[68vw] h-[68vw] max-w-[920px] max-h-[920px] rounded-full blur-[95px] ${
            isDark
              ? 'bg-[radial-gradient(circle_at_35%_45%,rgba(184,142,74,0.34),rgba(122,88,38,0.12)_52%,transparent_72%)]'
              : 'bg-[radial-gradient(circle_at_35%_45%,rgba(222,188,128,0.62),rgba(244,228,196,0.42)_48%,transparent_72%)]'
          }`}
        />
        <div
          className={`mirada-aura-ribbon-2 absolute -bottom-[24%] -left-[12%] w-[64vw] h-[64vw] max-w-[840px] max-h-[840px] rounded-full blur-[100px] ${
            isDark
              ? 'bg-[radial-gradient(circle_at_60%_40%,rgba(212,180,123,0.22),rgba(90,68,36,0.08)_55%,transparent_75%)]'
              : 'bg-[radial-gradient(circle_at_60%_40%,rgba(232,205,156,0.58),rgba(250,242,228,0.45)_52%,transparent_74%)]'
          }`}
        />
        <div
          className={`mirada-aura-ribbon-3 absolute top-[24%] left-[22%] w-[46vw] h-[46vw] max-w-[620px] max-h-[620px] rounded-full blur-[90px] ${
            isDark
              ? 'bg-[radial-gradient(circle,rgba(168,126,60,0.16),transparent_68%)]'
              : 'bg-[radial-gradient(circle,rgba(255,252,245,0.92),rgba(228,199,145,0.24)_56%,transparent_74%)]'
          }`}
        />

        {/* Delicate golden curved silk line accent */}
        <svg
          viewBox="0 0 1440 900"
          fill="none"
          className="absolute inset-0 w-full h-full opacity-[0.28]"
          preserveAspectRatio="xMidYMid slice"
        >
          <path
            d="M-120 680C220 520 420 790 760 610C1080 440 1240 140 1560 220"
            stroke={isDark ? 'rgba(212,180,123,0.35)' : 'rgba(184,142,74,0.42)'}
            strokeWidth="1.2"
          />
          <path
            d="M-80 220C280 80 520 340 860 190C1140 65 1300 420 1560 360"
            stroke={isDark ? 'rgba(212,180,123,0.18)' : 'rgba(184,142,74,0.26)'}
            strokeWidth="1"
          />
        </svg>
      </div>

      {/* Floating Top-Center Toast Notification Pill (matches reference video) */}
      <div className="fixed top-5 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
        <AnimatePresence>
          {notice && (
            <motion.div
              key={notice.message}
              initial={{ opacity: 0, y: -18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, scale: 0.95 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className={`pointer-events-auto inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold shadow-[0_14px_34px_-10px_rgba(31,28,24,0.18)] border backdrop-blur-xl ${
                notice.type === 'error'
                  ? 'bg-[#FFF3F2]/95 border-rose-200 text-rose-700 dark:bg-rose-950/90 dark:border-rose-800/60 dark:text-rose-200'
                  : notice.type === 'success'
                  ? 'bg-[#F0FAF3]/95 border-emerald-200 text-emerald-800 dark:bg-emerald-950/90 dark:border-emerald-800/60 dark:text-emerald-200'
                  : 'bg-[#FAF5EB]/95 border-[#DFCFAF] text-[#6B4F20] dark:bg-[#241D13]/90 dark:border-[#6E5325] dark:text-[#F0D7A6]'
              }`}
              role="status"
            >
              {notice.type === 'error' ? (
                <AlertCircle size={14} className="shrink-0" />
              ) : (
                <CheckCircle2 size={14} className="shrink-0" />
              )}
              <span>{notice.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-20 flex items-center justify-between px-5 sm:px-8 pt-5 sm:pt-6">
        {onBackToLanding ? (
          <button
            type="button"
            onClick={onBackToLanding}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold backdrop-blur-md transition-all cursor-pointer ${
              isDark
                ? 'bg-white/[0.06] border-white/12 text-[#E5DAC8] hover:bg-white/[0.12]'
                : 'bg-white/75 border-[#E2D6C2] text-[#4A433A] hover:bg-white hover:border-[#B88E4A]/45'
            }`}
          >
            <ArrowLeft size={13} />
            <span>Voltar ao início</span>
          </button>
        ) : (
          <a
            href="/landing"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold backdrop-blur-md transition-all ${
              isDark
                ? 'bg-white/[0.06] border-white/12 text-[#E5DAC8] hover:bg-white/[0.12]'
                : 'bg-white/75 border-[#E2D6C2] text-[#4A433A] hover:bg-white hover:border-[#B88E4A]/45'
            }`}
          >
            <ArrowLeft size={13} />
            <span>Voltar ao início</span>
          </a>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold backdrop-blur-md transition-all cursor-pointer ${
            isDark
              ? 'bg-white/[0.06] border-white/12 text-[#E5DAC8] hover:bg-white/[0.12]'
              : 'bg-white/75 border-[#E2D6C2] text-[#4A433A] hover:bg-white hover:border-[#B88E4A]/45'
          }`}
          aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
        >
          {isDark ? <Sun size={13} className="text-[#E2C285]" /> : <Moon size={13} />}
          <span>{isDark ? 'Claro' : 'Escuro'}</span>
        </button>
      </header>

      {/* Centered Floating Auth Card (video reference structure) */}
      <main className="relative z-20 flex-1 flex items-center justify-center px-4 py-8 sm:py-10">
        <div
          className={`w-full transition-all duration-300 ${
            mode === 'register' ? 'max-w-[468px]' : 'max-w-[412px]'
          }`}
        >
          <div
            className={`rounded-[28px] border backdrop-blur-2xl p-6 sm:p-8 shadow-[0_30px_70px_-24px_rgba(62,45,18,0.18)] ${
              isDark
                ? 'bg-[#171310]/86 border-[#D4B47B]/18 shadow-[0_30px_70px_-24px_rgba(0,0,0,0.75)]'
                : 'bg-white/88 border-[#E8DDCC] shadow-[0_30px_70px_-24px_rgba(88,65,28,0.16),inset_0_1px_0_rgba(255,255,255,0.95)]'
            }`}
          >
            {/* Official MIRADO Brand Header (SaaS identity before atelier registration) */}
            <div className="flex flex-col items-center text-center mb-5">
              <div className="mb-3.5 flex flex-col items-center gap-2">
                <MiradoLogo
                  variant="lockup"
                  tone={isDark ? 'light' : 'dark'}
                  className="h-12 w-auto"
                />
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`head-${mode}`}
                  initial={{ opacity: 0, y: 6, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                  transition={{ duration: 0.2 }}
                  className="space-y-1"
                >
                  <h1 className="text-[22px] sm:text-[24px] font-bold tracking-[-0.025em]">
                    {mode === 'login' && 'Bem-vindo de volta'}
                    {mode === 'register' && 'Crie a conta do ateliê'}
                    {mode === 'recover' && 'Recuperar senha'}
                    {mode === 'verify' && 'Inserir código'}
                    {mode === 'reset' && 'Definir nova senha'}
                  </h1>
                  <p
                    className={`text-[12.5px] leading-relaxed ${
                      isDark ? 'text-[#B4A796]' : 'text-[#6D6357]'
                    }`}
                  >
                    {mode === 'login' && 'Entre com suas credenciais para acessar o painel MIRADO.'}
                    {mode === 'register' && 'Comece gratuitamente. Você tem 20 dias para experimentar o MIRADO.'}
                    {mode === 'recover' && 'Informe seu e-mail para receber o código de verificação.'}
                    {mode === 'verify' &&
                      `Enviamos um código para ${recoverEmail || 'seu e-mail'}.`}
                    {mode === 'reset' && 'Crie uma senha forte e confirme abaixo.'}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Smooth Animated State Views */}
            <AnimatePresence mode="wait">
              {/* STATE 1: LOGIN */}
              {mode === 'login' && (
                <motion.form
                  key="form-login"
                  initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleLoginSubmit}
                  className="space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <label
                      className={`block text-[10.5px] font-bold uppercase tracking-[0.1em] ${
                        isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                      }`}
                    >
                      E-mail ou usuário
                    </label>
                    <div className="relative flex items-center">
                      <Mail
                        size={15}
                        className="absolute left-3.5 text-[#9A8F80] pointer-events-none"
                      />
                      <input
                        type="text"
                        value={emailOrUsername}
                        onChange={(e) => setEmailOrUsername(e.target.value)}
                        placeholder="seu@atelie.com"
                        autoComplete="username"
                        required
                        className={`${inputClass} pl-10 pr-3.5`}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        className={`text-[10.5px] font-bold uppercase tracking-[0.1em] ${
                          isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                        }`}
                      >
                        Senha
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoverEmail(emailOrUsername);
                          setMode('recover');
                        }}
                        className="text-[11.5px] font-semibold text-[#9A7231] dark:text-[#DFC186] hover:underline cursor-pointer"
                      >
                        Esqueceu a senha?
                      </button>
                    </div>
                    <div className="relative flex items-center">
                      <KeyRound
                        size={15}
                        className="absolute left-3.5 text-[#9A8F80] pointer-events-none"
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        autoComplete="current-password"
                        required
                        className={`${inputClass} pl-10 pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 p-1 text-[#9A8F80] hover:text-[#1F1C18] dark:hover:text-white cursor-pointer"
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <label
                    className={`flex items-center gap-2 text-[11.5px] font-medium cursor-pointer select-none ${
                      isDark ? 'text-[#B4A796]' : 'text-[#6D6357]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded border-[#CBBBA0] accent-[#B88E4A]"
                    />
                    Manter conectado neste dispositivo
                  </label>

                  <div className="mirada-beam-wrap w-full pt-0.5">
                    <span className="mirada-beam-ring" aria-hidden="true" />
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="w-full h-11 rounded-full bg-gradient-to-r from-[#241E17] via-[#1B1611] to-[#2B2219] dark:from-[#C9A361] dark:to-[#9A7231] hover:brightness-110 text-white text-[13px] font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-[0.985]"
                    >
                      {isBusy ? (
                        <RefreshCw size={15} className="animate-spin" />
                      ) : (
                        <>
                          <span>Entrar</span>
                          <ArrowRight size={15} />
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-3 py-1 text-[11px] text-[#9A8F80]">
                    <span className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-[#EAE0D0]'}`} />
                    <span>Ou continue com</span>
                    <span className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-[#EAE0D0]'}`} />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleGoogleClick('login')}
                    disabled={isBusy}
                    className={`w-full h-11 rounded-xl border text-[12.5px] font-semibold transition-all inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 ${
                      isDark
                        ? 'bg-white/[0.04] border-white/12 text-[#F5EFE6] hover:bg-white/[0.08]'
                        : 'bg-white border-[#DFD5C5] text-[#1F1C18] hover:bg-[#FAF7F2] hover:border-[#C5B08C]'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>Google</span>
                  </button>

                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 text-center space-y-1.5 ${
                      isDark
                        ? 'bg-white/[0.03] border-white/10 text-[#CBBCA6]'
                        : 'bg-[#FAF5EB] border-[#E8DACA] text-[#5B4F40]'
                    }`}
                  >
                    <p className="text-[11.5px] leading-snug">
                      Ainda não conhece o MIRADO? Experimente gratuitamente por <strong>20 dias</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => setMode('register')}
                      className="text-[12px] font-bold text-[#9A7231] dark:text-[#DFC186] hover:underline cursor-pointer"
                    >
                      Começar meu período gratuito
                    </button>
                  </div>
                </motion.form>
              )}

              {/* STATE 2: CREATE ACCOUNT + STRIPE CYCLE HOOK */}
              {mode === 'register' && (
                <motion.form
                  key="form-register"
                  initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleRegisterSubmit}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label
                        className={`block text-[10.5px] font-bold uppercase tracking-[0.09em] ${
                          isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                        }`}
                      >
                        Nome completo *
                      </label>
                      <div className="relative flex items-center">
                        <User
                          size={14}
                          className="absolute left-3 text-[#9A8F80] pointer-events-none"
                        />
                        <input
                          type="text"
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder="Ana Paula Mendes"
                          required
                          className={`${inputClass} pl-9 pr-3`}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        className={`block text-[10.5px] font-bold uppercase tracking-[0.09em] ${
                          isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                        }`}
                      >
                        Nome do seu ateliê
                      </label>
                      <div className="relative flex items-center">
                        <Building2
                          size={14}
                          className="absolute left-3 text-[#9A8F80] pointer-events-none"
                        />
                        <input
                          type="text"
                          value={regAtelier}
                          onChange={(e) => setRegAtelier(e.target.value)}
                          placeholder="Ex.: Ateliê Maria de Nazaré"
                          className={`${inputClass} pl-9 pr-3`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      className={`block text-[10.5px] font-bold uppercase tracking-[0.09em] ${
                        isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                      }`}
                    >
                      E-mail *
                    </label>
                    <div className="relative flex items-center">
                      <Mail
                        size={14}
                        className="absolute left-3.5 text-[#9A8F80] pointer-events-none"
                      />
                      <input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="contato@seuatelie.com.br"
                        autoComplete="email"
                        required
                        className={`${inputClass} pl-10 pr-3.5`}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        className={`text-[10.5px] font-bold uppercase tracking-[0.09em] ${
                          isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                        }`}
                      >
                        Criar senha *
                      </label>
                      {pwdStrength.label && (
                        <span className="text-[10.5px] font-semibold text-[#6D6357] dark:text-[#BFB2A0]">
                          {pwdStrength.label}
                        </span>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <Lock
                        size={14}
                        className="absolute left-3.5 text-[#9A8F80] pointer-events-none"
                      />
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        autoComplete="new-password"
                        required
                        className={`${inputClass} pl-10 pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        className="absolute right-3 p-1 text-[#9A8F80] hover:text-[#1F1C18] dark:hover:text-white cursor-pointer"
                        aria-label={showRegPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {showRegPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                    {regPassword && (
                      <div className="grid grid-cols-4 gap-1 pt-0.5">
                        {[1, 2, 3, 4].map((step) => (
                          <span
                            key={step}
                            className={`h-1 rounded-full transition-colors ${
                              pwdStrength.score >= step
                                ? pwdStrength.color
                                : isDark
                                ? 'bg-white/10'
                                : 'bg-[#EAE0D0]'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 20-Day Free Trial Summary (no charge during trial) */}
                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 text-[11.5px] flex items-center justify-between gap-2 ${
                      isDark
                        ? 'bg-[#211B13] border-[#634C26] text-[#EAD7B2]'
                        : 'bg-[#FAF4E8] border-[#E6D5B6] text-[#5A4421]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Check size={13} className="text-[#B88E4A] shrink-0" strokeWidth={2.5} />
                      20 dias gratuitos · Acesso completo
                    </span>
                    <a
                      href="/planos"
                      className="text-[11px] font-bold text-[#9A7231] dark:text-[#DFC186] hover:underline whitespace-nowrap shrink-0"
                    >
                      Ver planos
                    </a>
                  </div>

                  <label
                    className={`flex items-start gap-2 text-[11px] cursor-pointer select-none pt-0.5 ${
                      isDark ? 'text-[#B4A796]' : 'text-[#6D6357]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={acceptTerms}
                      onChange={(e) => setAcceptTerms(e.target.checked)}
                      className="mt-0.5 rounded border-[#CBBBA0] accent-[#B88E4A]"
                    />
                    <span>
                      Concordo com os Termos de Uso e Política de Privacidade (LGPD).
                    </span>
                  </label>

                  <div className="mirada-beam-wrap w-full">
                    <span className="mirada-beam-ring" aria-hidden="true" />
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="w-full h-11 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white text-[13px] font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-[0.985]"
                    >
                      {isBusy ? (
                        <RefreshCw size={15} className="animate-spin" />
                      ) : (
                        <>
                          <span>Criar minha conta gratuitamente</span>
                          <ArrowRight size={15} />
                        </>
                      )}
                    </button>
                  </div>

                  <p
                    className={`text-center text-[11px] font-medium ${
                      isDark ? 'text-[#B4A796]' : 'text-[#716454]'
                    }`}
                  >
                    Sem cobrança durante o período experimental.
                  </p>

                  <div className="flex items-center gap-3 py-0.5 text-[11px] text-[#9A8F80]">
                    <span className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-[#EAE0D0]'}`} />
                    <span>Ou cadastre-se com</span>
                    <span className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-[#EAE0D0]'}`} />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleGoogleClick('register')}
                    disabled={isBusy}
                    className={`w-full h-10 rounded-xl border text-[12px] font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                      isDark
                        ? 'bg-white/[0.04] border-white/12 text-[#F5EFE6] hover:bg-white/[0.08]'
                        : 'bg-white border-[#DFD5C5] text-[#1F1C18] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>Google</span>
                  </button>

                  <p
                    className={`text-center text-[12px] pt-0.5 ${
                      isDark ? 'text-[#B4A796]' : 'text-[#6D6357]'
                    }`}
                  >
                    Já possui uma conta?{' '}
                    <button
                      type="button"
                      onClick={() => setMode('login')}
                      className="font-bold text-[#9A7231] dark:text-[#DFC186] hover:underline cursor-pointer"
                    >
                      Entrar
                    </button>
                  </p>
                </motion.form>
              )}

              {/* STATE 3: RECOVER PASSWORD */}
              {mode === 'recover' && (
                <motion.form
                  key="form-recover"
                  initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleRecoverSubmit}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <label
                      className={`block text-[10.5px] font-bold uppercase tracking-[0.1em] ${
                        isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                      }`}
                    >
                      E-mail cadastrado
                    </label>
                    <div className="relative flex items-center">
                      <Mail
                        size={15}
                        className="absolute left-3.5 text-[#9A8F80] pointer-events-none"
                      />
                      <input
                        type="email"
                        value={recoverEmail}
                        onChange={(e) => setRecoverEmail(e.target.value)}
                        placeholder="seu@atelie.com"
                        required
                        className={`${inputClass} pl-10 pr-3.5`}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full h-11 rounded-full bg-gradient-to-r from-[#241E17] to-[#1B1611] dark:from-[#C9A361] dark:to-[#9A7231] hover:brightness-110 text-white text-[13px] font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isBusy ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" />
                        <span>Enviando...</span>
                      </>
                    ) : (
                      <span>Enviar código</span>
                    )}
                  </button>

                  <p
                    className={`text-center text-[12px] ${
                      isDark ? 'text-[#B4A796]' : 'text-[#6D6357]'
                    }`}
                  >
                    Lembrou sua senha?{' '}
                    <button
                      type="button"
                      onClick={() => setMode('login')}
                      className="font-bold text-[#9A7231] dark:text-[#DFC186] hover:underline cursor-pointer"
                    >
                      Voltar ao login
                    </button>
                  </p>
                </motion.form>
              )}

              {/* STATE 4: VERIFY CODE (video-inspired OTP input slots + full paste support) */}
              {mode === 'verify' && (
                <motion.form
                  key="form-verify"
                  initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleVerifySubmit}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <label
                      className={`block text-[10.5px] font-bold uppercase tracking-[0.1em] text-center ${
                        isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                      }`}
                    >
                      Código de verificação
                    </label>
                    <div className="grid grid-cols-6 gap-2">
                      {otpChars.map((ch, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            otpRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="text"
                          maxLength={12}
                          value={ch}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          className={`h-12 w-full rounded-xl border text-center font-mono text-base font-bold uppercase focus:outline-none focus:border-[#B88E4A] focus:ring-3 focus:ring-[#B88E4A]/20 transition-all ${
                            isDark
                              ? 'border-white/15 bg-white/[0.04] text-[#F5EFE6]'
                              : 'border-[#DFD5C5] bg-white text-[#1F1C18]'
                          }`}
                          aria-label={`Dígito ${idx + 1} do código`}
                        />
                      ))}
                    </div>
                    <p
                      className={`text-[11px] text-center ${
                        isDark ? 'text-[#9B8E7C]' : 'text-[#877B6C]'
                      }`}
                    >
                      Você pode colar o código completo (ex.: REC-A1B2C3).
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="w-full h-11 rounded-full bg-gradient-to-r from-[#241E17] to-[#1B1611] dark:from-[#C9A361] dark:to-[#9A7231] hover:brightness-110 text-white text-[13px] font-semibold transition-all cursor-pointer"
                  >
                    Verificar código
                  </button>

                  <div className="flex items-center justify-between text-[12px] pt-1">
                    <button
                      type="button"
                      onClick={() => setMode('recover')}
                      className={`hover:underline cursor-pointer ${
                        isDark ? 'text-[#B4A796]' : 'text-[#6D6357]'
                      }`}
                    >
                      Alterar e-mail
                    </button>
                    <button
                      type="button"
                      onClick={handleResendCode}
                      disabled={resendCooldown > 0 || isBusy}
                      className="font-bold text-[#9A7231] dark:text-[#DFC186] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {resendCooldown > 0 ? `Reenviar em ${resendCooldown}s` : 'Reenviar código'}
                    </button>
                  </div>
                </motion.form>
              )}

              {/* STATE 5: SET NEW PASSWORD */}
              {mode === 'reset' && (
                <motion.form
                  key="form-reset"
                  initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleResetSubmit}
                  className="space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <label
                      className={`block text-[10.5px] font-bold uppercase tracking-[0.1em] ${
                        isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                      }`}
                    >
                      Nova senha
                    </label>
                    <div className="relative flex items-center">
                      <Lock
                        size={14}
                        className="absolute left-3.5 text-[#9A8F80] pointer-events-none"
                      />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        required
                        className={`${inputClass} pl-10 pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        className="absolute right-3 p-1 text-[#9A8F80] hover:text-[#1F1C18] dark:hover:text-white cursor-pointer"
                        aria-label={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {showNewPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      className={`block text-[10.5px] font-bold uppercase tracking-[0.1em] ${
                        isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                      }`}
                    >
                      Confirmar nova senha
                    </label>
                    <div className="relative flex items-center">
                      <Lock
                        size={14}
                        className="absolute left-3.5 text-[#9A8F80] pointer-events-none"
                      />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Repita a nova senha"
                        required
                        className={`${inputClass} pl-10 pr-3.5`}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full h-11 rounded-full bg-gradient-to-r from-[#241E17] to-[#1B1611] dark:from-[#C9A361] dark:to-[#9A7231] hover:brightness-110 text-white text-[13px] font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isBusy ? (
                      <RefreshCw size={15} className="animate-spin" />
                    ) : (
                      <span>Atualizar senha</span>
                    )}
                  </button>

                  <p className="text-center text-[12px]">
                    <button
                      type="button"
                      onClick={() => setMode('login')}
                      className="font-bold text-[#9A7231] dark:text-[#DFC186] hover:underline cursor-pointer"
                    >
                      Voltar ao login
                    </button>
                  </p>
                </motion.form>
              )}
            </AnimatePresence>
          </div>

          {/* Subtle Trust Micro-Row */}
          <div
            className={`mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] ${
              isDark ? 'text-[#9B8E7C]' : 'text-[#766B5E]'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <ShieldCheck size={12} className="text-[#B88E4A]" />
              Dados isolados (LGPD)
            </span>
            <span className="inline-flex items-center gap-1">
              <Check size={12} className="text-emerald-600 dark:text-emerald-400" />
              Sem fidelidade
            </span>
            <span className="inline-flex items-center gap-1">
              <CreditCard size={12} className="text-[#B88E4A]" />
              Checkout seguro Stripe
            </span>
          </div>
        </div>
      </main>

      <footer
        className={`relative z-20 pb-5 text-center text-[11px] ${
          isDark ? 'text-[#7E7263]' : 'text-[#8C8070]'
        }`}
      >
        © {new Date().getFullYear()} MIRADO — ERP &amp; Ateliê Católico · Tecnologia, fé e propósito
      </footer>
    </div>
  );
};
