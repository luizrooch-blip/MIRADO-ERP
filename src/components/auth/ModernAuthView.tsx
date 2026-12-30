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
import { createSupabaseBrowserClient, isSupabaseConfigured } from '../../lib/supabase/client';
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
  if (pwd.length >= 8) score++;
  if (pwd.length >= 10) score++;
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
  supabaseConfigured = false,
  onBackToLanding,
}) => {
  const { login, register, recoverPassword, resetPassword, logout, loading } = useAuth();
  const usesSupabaseAuth = supabaseConfigured || isSupabaseConfigured();

  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [recoverySessionState, setRecoverySessionState] = useState<'checking' | 'ready' | 'missing'>(
    usesSupabaseAuth && initialMode === 'reset' ? 'checking' : 'ready'
  );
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
  const [signupAction, setSignupAction] = useState<'trial' | 'checkout'>('trial');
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

    // Display OAuth / password recovery errors from query string or URL hash fragment
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const rawHash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
      const hashParams = new URLSearchParams(rawHash);
      const authError = params.get('auth_error');
      const supaError = params.get('error') || hashParams.get('error');
      const supaErrorCode = params.get('error_code') || hashParams.get('error_code');
      const supaErrorDesc = params.get('error_description') || hashParams.get('error_description');
      const emailParam = params.get('email');
      if (emailParam) {
        setEmailOrUsername(emailParam);
        setRegEmail(emailParam);
      }
      if (supaError || supaErrorCode) {
        const msg =
          supaErrorCode === 'otp_expired'
            ? 'O link de recuperação expirou ou já foi utilizado. Solicite um novo link abaixo.'
            : supaErrorDesc
              ? decodeURIComponent(supaErrorDesc.replace(/\+/g, ' '))
              : 'Não foi possível validar o link de acesso. Solicite um novo link.';
        pushNotice('error', msg, 8000);
        setMode('recover');
        params.delete('error');
        params.delete('error_code');
        params.delete('error_description');
        const nextQuery = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`
        );
      } else if (authError === 'google_email_not_registered') {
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
          'Não foi possível concluir a autenticação. Tente novamente.',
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

  // Verify or establish Supabase recovery session when arriving at the reset-password screen
  useEffect(() => {
    if (!usesSupabaseAuth || mode !== 'reset') {
      setRecoverySessionState('ready');
      return;
    }
    const client = createSupabaseBrowserClient();
    if (!client) {
      setRecoverySessionState('missing');
      return;
    }

    let cancelled = false;
    setRecoverySessionState('checking');

    const { data: listener } = client.auth.onAuthStateChange((event, supaSession) => {
      if (cancelled) return;
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && supaSession) {
        setRecoverySessionState('ready');
      }
    });

    const resolveSession = async () => {
      try {
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const rawHash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
          const hashParams = new URLSearchParams(rawHash);
          const code = params.get('code');
          const tokenHash = params.get('token_hash');
          const otpType = params.get('type');
          const hashAccessToken = hashParams.get('access_token');
          const hashRefreshToken = hashParams.get('refresh_token');

          if (code) {
            const { data, error } = await client.auth.exchangeCodeForSession(code);
            params.delete('code');
            const nextQuery = params.toString();
            window.history.replaceState(
              {},
              '',
              `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`
            );
            if (!cancelled) {
              if (!error && data?.session) {
                setRecoverySessionState('ready');
                return;
              }
              pushNotice(
                'error',
                'O link de recuperação expirou ou já foi utilizado. Solicite um novo link abaixo.',
                7500
              );
              setRecoverySessionState('missing');
              return;
            }
          }

          if (tokenHash && otpType) {
            const { data, error } = await client.auth.verifyOtp({
              token_hash: tokenHash,
              type: otpType as 'recovery' | 'email' | 'signup' | 'invite' | 'magiclink',
            });
            params.delete('token_hash');
            params.delete('type');
            const nextQuery = params.toString();
            window.history.replaceState(
              {},
              '',
              `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`
            );
            if (!cancelled) {
              if (!error && data?.session) {
                setRecoverySessionState('ready');
                return;
              }
              pushNotice(
                'error',
                'O link de recuperação expirou ou já foi utilizado. Solicite um novo link abaixo.',
                7500
              );
              setRecoverySessionState('missing');
              return;
            }
          }

          if (hashAccessToken && hashRefreshToken) {
            const { data, error } = await client.auth.setSession({
              access_token: hashAccessToken,
              refresh_token: hashRefreshToken,
            });
            window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
            if (!cancelled && !error && data?.session) {
              setRecoverySessionState('ready');
              return;
            }
          }
        }
        const { data } = await client.auth.getSession();
        if (!cancelled) {
          setRecoverySessionState(data?.session ? 'ready' : 'missing');
        }
      } catch {
        if (!cancelled) {
          setRecoverySessionState('missing');
        }
      }
    };

    void resolveSession();
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [usesSupabaseAuth, mode]);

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
      const wantsCheckout = signupAction === 'checkout';
      const res = await register({
        name: regName.trim(),
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
        companyName: regAtelier.trim() || `${regName.trim()} Ateliê`,
        planId: initialPlanId,
        billingCycle: selectedCycle,
        startCheckout: wantsCheckout,
        acceptTerms: true,
      });

      if (!res.success) {
        pushNotice('error', res.error || 'Não foi possível criar sua conta.');
        return;
      }

      // If Stripe already had an active subscription bound to this e-mail, it was claimed automatically!
      if (res.stripeClaimed) {
        pushNotice(
          'success',
          'Conta criada e assinatura Stripe vinculada automaticamente ao seu e-mail!',
          3200
        );
        window.setTimeout(() => {
          if (onSuccess) onSuccess();
        }, 650);
        return;
      }

      // If user chose direct Stripe Checkout (or already used trial before), redirect to Stripe
      if (res.checkoutUrl) {
        pushNotice('info', 'Conta criada! Redirecionando para o checkout seguro da Stripe...', 4000);
        window.location.href = res.checkoutUrl;
        return;
      }

      if (wantsCheckout && !stripeConfigured) {
        pushNotice(
          'info',
          'Conta criada! Checkout Stripe ainda não está configurado neste ambiente — acesso liberado no painel.',
          3600
        );
      } else if (res.trialAlreadyUsed) {
        pushNotice(
          'info',
          'Conta criada! Este e-mail já utilizou o período gratuito. Finalize sua assinatura em Assinatura & Plano.',
          3800
        );
      } else {
        pushNotice(
          'success',
          'Conta criada! Seus 20 dias gratuitos começaram agora.',
          2800
        );
      }
      window.setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 520);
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
        pushNotice(
          'success',
          usesSupabaseAuth
            ? 'Link de recuperação enviado! Verifique sua caixa de entrada e spam.'
            : 'Código enviado! Verifique sua caixa de entrada.'
        );
        setOtpChars(['', '', '', '', '', '']);
        setRawCodeOverride('');
        setResendCooldown(30);
        setMode('verify');
        if (!usesSupabaseAuth) {
          window.setTimeout(() => otpRefs.current[0]?.focus(), 220);
        }
      } else {
        pushNotice('error', res.message || 'Não foi possível enviar as instruções de recuperação.');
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
        pushNotice(
          'success',
          usesSupabaseAuth
            ? 'Novo link de recuperação enviado para seu e-mail.'
            : 'Novo código enviado para seu e-mail.'
        );
      } else {
        pushNotice('error', res.message || 'Erro ao reenviar instruções.');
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
    if (usesSupabaseAuth && recoverySessionState !== 'ready') {
      pushNotice(
        'error',
        'Abra o link de recuperação enviado ao seu e-mail ou solicite um novo link.',
        6000
      );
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
        if (usesSupabaseAuth) {
          await logout();
          if (onSuccess) onSuccess();
        }
        window.setTimeout(() => setMode('login'), 900);
      } else {
        pushNotice('error', res.message || 'Link ou código inválido ou expirado.');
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
            mode === 'register' ? 'max-w-[540px]' : 'max-w-[412px]'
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
                    {mode === 'verify' && (usesSupabaseAuth ? 'Verifique seu e-mail' : 'Inserir código')}
                    {mode === 'reset' && 'Definir nova senha'}
                  </h1>
                  <p
                    className={`text-[12.5px] leading-relaxed ${
                      isDark ? 'text-[#B4A796]' : 'text-[#6D6357]'
                    }`}
                  >
                    {mode === 'login' && 'Entre com suas credenciais para acessar o painel MIRADO.'}
                    {mode === 'register' && 'Comece gratuitamente. Você tem 20 dias para experimentar o MIRADO.'}
                    {mode === 'recover' &&
                      (usesSupabaseAuth
                        ? 'Informe seu e-mail para receber o link de redefinição de senha.'
                        : 'Informe seu e-mail para receber o código de verificação.')}
                    {mode === 'verify' &&
                      (usesSupabaseAuth
                        ? `Enviamos um link de recuperação para ${recoverEmail || 'seu e-mail'}.`
                        : `Enviamos um código para ${recoverEmail || 'seu e-mail'}.`)}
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
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                        placeholder="Mínimo 8 caracteres"
                        minLength={8}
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

                  {/* Plan & Billing Cycle Selector + Stripe Checkout Option */}
                  <div className="space-y-2 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        className={`text-[10.5px] font-bold uppercase tracking-[0.09em] ${
                          isDark ? 'text-[#BFB2A0]' : 'text-[#6D6357]'
                        }`}
                      >
                        Escolha seu plano
                      </label>
                      <a
                        href="/planos"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10.5px] font-bold text-[#9A7231] dark:text-[#DFC186] hover:underline"
                      >
                        Comparar benefícios
                      </a>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {BILLING_CYCLES.map((c) => {
                        const pricing = BillingService.getCyclePrice(c.id);
                        const isSelected = selectedCycle === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedCycle(c.id)}
                            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer relative ${
                              isSelected
                                ? isDark
                                  ? 'bg-[#261F14] border-[#C69E58] ring-1 ring-[#C69E58]/50 text-[#F5E8CE]'
                                  : 'bg-[#FAF3E6] border-[#B88E4A] ring-1 ring-[#B88E4A]/40 text-[#2E2416]'
                                : isDark
                                  ? 'bg-white/[0.03] border-white/10 text-[#CBBCA6] hover:border-white/25'
                                  : 'bg-white border-[#E5DAC8] text-[#5B4F40] hover:border-[#CBB692]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11.5px] font-bold">{c.label}</span>
                              {c.badge && (
                                <span
                                  className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${
                                    c.id === 'semiannual'
                                      ? 'bg-[#B88E4A] text-white'
                                      : isDark
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : 'bg-emerald-500/12 text-emerald-700'
                                  }`}
                                >
                                  {c.badge}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex items-baseline gap-1">
                              <span className="text-[13px] font-bold font-mono tabular-nums">
                                {formatBRL(pricing.monthlyEquivalent)}
                              </span>
                              <span className="text-[10px] opacity-70">/mês</span>
                            </div>
                            <div className="text-[10px] opacity-70 font-mono tabular-nums">
                              {c.id === 'monthly'
                                ? 'Cobrança mensal'
                                : `Total: ${formatBRL(pricing.total)}`}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Choice: 20-day free trial vs direct Stripe Checkout */}
                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setSignupAction('trial')}
                        className={`min-h-[34px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          signupAction === 'trial'
                            ? isDark
                              ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                              : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-800'
                            : isDark
                              ? 'bg-white/[0.02] border-white/10 text-[#9F9281]'
                              : 'bg-white border-[#E5DAC8] text-[#7A6E5E]'
                        }`}
                      >
                        <Check size={12} strokeWidth={2.5} />
                        <span>Testar 20 dias grátis</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSignupAction('checkout')}
                        className={`min-h-[34px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          signupAction === 'checkout'
                            ? isDark
                              ? 'bg-[#261F14] border-[#C69E58] text-[#F1D499]'
                              : 'bg-[#FAF3E6] border-[#B88E4A] text-[#7A5820]'
                            : isDark
                              ? 'bg-white/[0.02] border-white/10 text-[#9F9281]'
                              : 'bg-white border-[#E5DAC8] text-[#7A6E5E]'
                        }`}
                      >
                        <CreditCard size={12} />
                        <span>Assinar via Stripe</span>
                      </button>
                    </div>

                    <p
                      className={`text-[10.5px] leading-snug ${
                        isDark ? 'text-[#9F9281]' : 'text-[#7A6E5E]'
                      }`}
                    >
                      Já assinou com este e-mail? Sua assinatura será vinculada automaticamente ao concluir o cadastro.
                    </p>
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
                      Concordo com os{' '}
                      <a
                        href="/termos"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2 hover:text-[#B88E4A]"
                      >
                        Termos de Uso
                      </a>{' '}
                      e{' '}
                      <a
                        href="/privacidade"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2 hover:text-[#B88E4A]"
                      >
                        Política de Privacidade
                      </a>{' '}
                      (LGPD).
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
                          <span>
                            {signupAction === 'checkout'
                              ? `Criar conta e ir para Stripe (${BillingService.getCyclePrice(selectedCycle).label})`
                              : 'Criar minha conta gratuitamente'}
                          </span>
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
                    {signupAction === 'checkout'
                      ? 'Pagamento seguro processado pela Stripe. Cancele quando quiser.'
                      : 'Sem cobrança durante os 20 dias gratuitos.'}
                  </p>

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
                      <span>{usesSupabaseAuth ? 'Enviar link de recuperação' : 'Enviar código'}</span>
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

              {/* STATE 4: VERIFY CODE / CHECK EMAIL */}
              {mode === 'verify' && usesSupabaseAuth && (
                <motion.div
                  key="form-verify-link"
                  initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <div
                    className={`rounded-2xl border p-4 text-center space-y-2 ${
                      isDark
                        ? 'bg-white/[0.04] border-white/12 text-[#E5DAC8]'
                        : 'bg-[#FAF5EB] border-[#E8DACA] text-[#4E4438]'
                    }`}
                  >
                    <p className="text-[12.5px] leading-relaxed">
                      Abra o e-mail recebido e clique no botão de redefinição para criar sua nova senha.
                    </p>
                    <p
                      className={`text-[11px] ${
                        isDark ? 'text-[#A89B89]' : 'text-[#7A6E5F]'
                      }`}
                    >
                      Não encontrou? Confira também a pasta de <strong>Spam</strong> ou <strong>Lixo Eletrônico</strong>.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleResendCode}
                    disabled={resendCooldown > 0 || isBusy}
                    className="w-full h-11 rounded-full bg-gradient-to-r from-[#241E17] to-[#1B1611] dark:from-[#C9A361] dark:to-[#9A7231] hover:brightness-110 text-white text-[13px] font-semibold transition-all cursor-pointer disabled:opacity-60"
                  >
                    {resendCooldown > 0 ? `Reenviar link em ${resendCooldown}s` : 'Reenviar link'}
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
                      onClick={() => setMode('login')}
                      className="font-bold text-[#9A7231] dark:text-[#DFC186] hover:underline cursor-pointer"
                    >
                      Voltar ao login
                    </button>
                  </div>
                </motion.div>
              )}

              {mode === 'verify' && !usesSupabaseAuth && (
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
                  {usesSupabaseAuth && recoverySessionState === 'missing' && (
                    <div className="rounded-xl border border-amber-300/70 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-500/40 px-3.5 py-2.5 text-[12px] text-amber-900 dark:text-amber-200 space-y-1.5">
                      <p>
                        Link de recuperação ausente ou expirado. Solicite um novo link para redefinir sua senha.
                      </p>
                      <button
                        type="button"
                        onClick={() => setMode('recover')}
                        className="font-bold underline cursor-pointer"
                      >
                        Solicitar novo link
                      </button>
                    </div>
                  )}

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
                        placeholder="Mínimo 8 caracteres"
                        minLength={8}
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
                    disabled={isBusy || (usesSupabaseAuth && recoverySessionState !== 'ready')}
                    className="w-full h-11 rounded-full bg-gradient-to-r from-[#241E17] to-[#1B1611] dark:from-[#C9A361] dark:to-[#9A7231] hover:brightness-110 text-white text-[13px] font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isBusy || (usesSupabaseAuth && recoverySessionState === 'checking') ? (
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
        className={`relative z-20 pb-5 px-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[11px] ${
          isDark ? 'text-[#7E7263]' : 'text-[#8C8070]'
        }`}
      >
        <span>© {new Date().getFullYear()} MIRADO — ERP &amp; Ateliê Católico</span>
        <span aria-hidden="true">·</span>
        <a href="/privacidade" target="_blank" rel="noopener noreferrer" className="hover:underline">
          Política de Privacidade
        </a>
        <span aria-hidden="true">·</span>
        <a href="/termos" target="_blank" rel="noopener noreferrer" className="hover:underline">
          Termos de Uso
        </a>
      </footer>
    </div>
  );
};
