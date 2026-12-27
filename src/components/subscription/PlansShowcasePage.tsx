'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CreditCard,
  Crown,
  Diamond,
  Layers,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import type { BillingCycle, BillingCyclePricing, BillingPlan } from '../../domain/billing/types';
import { DEFAULT_CYCLE_PRICING, BILLING_PLANS, TRIAL_DURATION_DAYS } from '../../domain/billing/plans';
import { safeStorage } from '../../utils/storage';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '../../lib/supabase/client';
import { MiradoLogo } from '../ui/MiradoLogo';

export interface PlansShowcasePageProps {
  stripeConfigured?: boolean;
}

const formatBRL = (value: number) =>
  `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PLAN_FAQ = [
  {
    q: 'Como funciona o período gratuito de 20 dias?',
    a: 'Ao criar sua conta e seu ambiente de trabalho, os 20 dias corridos começam automaticamente, sem necessidade de cartão ou cobrança imediata. Você pode testar os módulos disponíveis e contratar quando decidir.',
  },
  {
    q: 'Os recursos mudam entre os ciclos Mensal, Trimestral, Semestral e Anual?',
    a: 'Não. Todos os ciclos oferecem acesso integral ao Plano MIRADO Completo (11 módulos, Studio Virtual, estoque em 3 unidades, precificação CMP, Kanban, financeiro e equipe). Muda apenas a periodicidade e o desconto.',
  },
  {
    q: 'Como funciona a cobrança via Stripe?',
    a: 'Ao clicar para contratar, identificamos sua conta e ambiente e direcionamos para o checkout seguro da Stripe. A ativação ocorre exclusivamente após a confirmação via webhook seguro.',
  },
  {
    q: 'O que acontece se os 20 dias terminarem antes de eu contratar?',
    a: 'O acesso operacional é pausado (somente leitura / contratação), mas todos os seus produtos, clientes, pedidos, configurações e histórico permanecem 100% preservados. Basta contratar um plano para reativar imediatamente.',
  },
  {
    q: 'Colaboradores da equipe podem contratar ou cancelar a assinatura?',
    a: 'Não. Apenas o administrador principal / proprietário do ambiente pode contratar, alterar ou cancelar o plano. Os acessos da equipe respeitam automaticamente o status da assinatura.',
  },
];

export const PlansShowcasePage: React.FC<PlansShowcasePageProps> = ({
  stripeConfigured = false,
}) => {
  const [plan, setPlan] = useState<BillingPlan>(BILLING_PLANS[0]);
  const [cycles, setCycles] = useState<BillingCyclePricing[]>(DEFAULT_CYCLE_PRICING);
  const [trialDays, setTrialDays] = useState<number>(TRIAL_DURATION_DAYS);
  const [loadingPlan, setLoadingPlan] = useState<BillingCycle | null>(null);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/billing/plans', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.plans) && data.plans[0]) setPlan(data.plans[0]);
        if (Array.isArray(data.cycles) && data.cycles.length > 0) setCycles(data.cycles);
        if (typeof data.trialDays === 'number' && data.trialDays > 0) setTrialDays(data.trialDays);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSelectCycle = async (cycle: BillingCycle) => {
    let jwt = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token');
    let activeTenantId = safeStorage.getItem('as_active_tenant_id') || '';
    let customerEmail: string | undefined;
    let customerName: string | undefined;

    // Resolve live Supabase Auth session if localStorage token is missing/expired
    if (isSupabaseConfigured()) {
      try {
        const supabase = createSupabaseBrowserClient();
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          if (data.session?.access_token) {
            jwt = data.session.access_token;
            safeStorage.setItem('as_jwt', jwt);
            safeStorage.setItem('as_access_token', jwt);
            customerEmail = data.session.user.email || undefined;
            customerName =
              (data.session.user.user_metadata?.name as string) ||
              (data.session.user.user_metadata?.full_name as string) ||
              undefined;
            if (!activeTenantId) {
              const { data: prof } = await supabase
                .from('profiles')
                .select('tenant_id')
                .eq('id', data.session.user.id)
                .maybeSingle();
              if (prof?.tenant_id) {
                activeTenantId = prof.tenant_id;
                safeStorage.setItem('as_active_tenant_id', activeTenantId);
              }
            }
          }
        }
      } catch {
        // continue with local fallback token if any
      }
    }

    // Visitors go straight to registration with the chosen cycle
    if (!jwt) {
      window.location.assign(`/auth?mode=register&cycle=${cycle}`);
      return;
    }

    setLoadingPlan(cycle);
    setStatusMessage(null);
    try {
      const origin = window.location.origin;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
      };
      if (activeTenantId) headers['x-tenant-id'] = activeTenantId;

      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: 'subscription',
          billingCycle: cycle,
          tenantId: activeTenantId || undefined,
          customerEmail,
          customerName,
          successUrl: `${origin}/?checkout=success&cycle=${cycle}&session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: `${origin}/planos?checkout=cancelled&cycle=${cycle}`,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          window.location.assign(`/auth?mode=login&cycle=${cycle}`);
          return;
        }
        setStatusMessage(
          data.message ||
            data.error ||
            'Apenas o administrador principal pode contratar ou alterar a assinatura.'
        );
        return;
      }

      if (data?.provider === 'stripe' && data?.url) {
        window.location.assign(data.url);
        return;
      }

      if (stripeConfigured) {
        setStatusMessage(
          data?.error || 'Não foi possível abrir o checkout da Stripe agora. Tente novamente.'
        );
        return;
      }

      // Sandbox fallback notice — directs user to Settings -> Assinatura
      window.location.assign('/?view=subscription');
    } catch {
      setStatusMessage('Não foi possível iniciar o checkout agora. Tente novamente.');
    } finally {
      setLoadingPlan(null);
    }
  };

  const renderIcon = (cycle: BillingCycle) => {
    if (cycle === 'monthly') return <Diamond size={18} />;
    if (cycle === 'quarterly') return <Layers size={18} />;
    if (cycle === 'semiannual') return <Crown size={18} />;
    return <Star size={18} />;
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1F1C18] font-sans antialiased">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#FAF7F2]/85 backdrop-blur-xl border-b border-[#E9DEC9] px-4 sm:px-6">
        <div className="max-w-6xl mx-auto h-16 flex items-center justify-between gap-4">
          <a href="/landing" className="inline-flex items-center gap-2.5 shrink-0" aria-label="MIRADO — ERP & Ateliê Católico">
            <MiradoLogo variant="icon" tone="dark" className="w-8 h-8 rounded-lg shadow-sm" />
            <MiradoLogo variant="wordmark" tone="dark" className="h-[17px] w-auto" />
          </a>

          <div className="flex items-center gap-3">
            <a
              href="/landing"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A5146] hover:text-[#1F1C18]"
            >
              <ArrowLeft size={13} />
              <span className="hidden sm:inline">Voltar ao site</span>
            </a>
            <a
              href="/auth?mode=login"
              className="px-3.5 py-2 rounded-full border border-[#DECFAF] bg-white hover:bg-[#FAF5EB] text-xs font-semibold text-[#1F1C18]"
            >
              Entrar
            </a>
            <a
              href="/auth?mode=register"
              className="px-4 py-2 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] text-white text-xs font-semibold shadow-sm whitespace-nowrap"
            >
              Testar {trialDays} dias
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-16">
        {/* 1. Proposta do MIRADO */}
        <section className="text-center max-w-3xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F4EAD8] border border-[#E2CFA8] text-[#846026] text-[11px] font-bold">
            <Sparkles size={12} />
            {trialDays} dias gratuitos · Sem cobrança durante o período experimental
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.08]">
            Um plano completo, sem travas ocultas.
          </h1>
          <p className="text-sm sm:text-base text-[#5D5348] leading-relaxed">
            {plan.description} Escolha a periodicidade que faz sentido para o momento do seu ateliê e contrate quando desejar.
          </p>
        </section>

        {statusMessage && (
          <div className="max-w-xl mx-auto p-4 rounded-2xl bg-[#FFF3F2] border border-rose-200 text-rose-700 text-xs font-semibold text-center">
            {statusMessage}
          </div>
        )}

        {/* 2. Comparativo de ciclos / contratação */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {cycles.map((opt) => {
            const whole = Math.floor(opt.monthlyEquivalent);
            const cents = Math.round((opt.monthlyEquivalent - whole) * 100)
              .toString()
              .padStart(2, '0');
            return (
              <div
                key={opt.cycle}
                className={`relative flex flex-col justify-between rounded-3xl p-6 transition-all ${
                  opt.popular
                    ? 'bg-white border-2 border-[#B88E4A] shadow-[0_26px_54px_-22px_rgba(154,114,49,0.34)] lg:-translate-y-2'
                    : 'bg-white/95 border border-[#EAE0CF] shadow-[0_14px_34px_-20px_rgba(88,65,28,0.18)]'
                }`}
              >
                {opt.badge && (
                  <span
                    className={`absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap shadow-sm ${
                      opt.popular
                        ? 'bg-gradient-to-r from-[#C69E58] to-[#9E7531] text-white'
                        : 'bg-[#F1E5CE] text-[#7D5A20]'
                    }`}
                  >
                    {opt.badge}
                  </span>
                )}

                <div className="space-y-4">
                  <div className="flex items-center gap-3 pt-1">
                    <span className="w-10 h-10 rounded-full bg-[#F4EAD8] text-[#9A7231] flex items-center justify-center shrink-0">
                      {renderIcon(opt.cycle)}
                    </span>
                    <div>
                      <h2 className="text-base font-bold">{opt.label}</h2>
                      <p className="text-[11px] text-[#7A6E5F]">{opt.durationDays} dias de acesso</p>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline gap-0.5">
                      <span className="text-xs font-bold text-[#6B5F50] mr-1">R$</span>
                      <span className="text-4xl font-bold tabular-nums tracking-[-0.035em]">{whole}</span>
                      <span className="text-base font-bold tabular-nums">,{cents}</span>
                      <span className="text-xs text-[#7A6E5F] ml-1">/mês</span>
                    </div>
                    <p className="text-[11px] text-[#7A6E5F] mt-1 tabular-nums">
                      Cobrança de {formatBRL(opt.total)} por ciclo
                    </p>
                    {opt.savings > 0 && (
                      <p className="text-[11px] font-semibold text-emerald-700 mt-0.5 tabular-nums">
                        Economia de {formatBRL(opt.savings)}
                      </p>
                    )}
                  </div>

                  <ul className="space-y-2 text-[12px] text-[#4A4136] border-t border-[#F2EADE] pt-4">
                    <li className="flex items-start gap-2">
                      <Check size={14} className="text-[#B88E4A] shrink-0 mt-0.5" strokeWidth={2.5} />
                      <span>Todos os 11 módulos + Studio Virtual</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check size={14} className="text-[#B88E4A] shrink-0 mt-0.5" strokeWidth={2.5} />
                      <span>Colaboradores e cadastros ilimitados</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check size={14} className="text-[#B88E4A] shrink-0 mt-0.5" strokeWidth={2.5} />
                      <span>Cancele antes da renovação sem multa</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={loadingPlan !== null}
                  onClick={() => handleSelectCycle(opt.cycle)}
                  className={`mt-6 w-full h-11 rounded-full text-[13px] font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-60 ${
                    opt.popular
                      ? 'bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white shadow-[0_12px_24px_-10px_rgba(158,117,49,0.65)]'
                      : 'bg-white border border-[#CEB68B] text-[#7D5A20] hover:bg-[#FAF4E8]'
                  }`}
                >
                  <span>
                    {loadingPlan === opt.cycle ? 'Abrindo checkout...' : `Escolher ${opt.label}`}
                  </span>
                  <ArrowRight size={14} />
                </button>
              </div>
            );
          })}
        </section>

        {/* 3, 4, 5, 6. Recursos incluídos, Limites, Colaboradores & Personalização */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-3xl bg-white border border-[#EAE0CF] p-6 sm:p-8 space-y-5">
            <h2 className="text-xl font-bold tracking-[-0.02em]">
              Tudo o que está incluído no {plan.name}
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] text-[#4A4136]">
              {plan.featureBulletPoints.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#F4EAD8] text-[#9A7231] flex items-center justify-center shrink-0 mt-0.5">
                    <Check size={12} strokeWidth={2.75} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 rounded-3xl bg-[#1D1813] text-[#FAF5EC] p-6 sm:p-8 space-y-5">
            <h2 className="text-xl font-bold tracking-[-0.02em]">
              Limites, equipe e cobrança
            </h2>
            <div className="space-y-3.5 text-xs sm:text-[13px]">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="text-[#D6C8B4] inline-flex items-center gap-2">
                  <Users size={14} className="text-[#DFC186]" />
                  Colaboradores permitidos
                </span>
                <strong className="text-white">
                  {plan.limits.maxUsers === -1 ? 'Ilimitados' : plan.limits.maxUsers}
                </strong>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="text-[#D6C8B4]">Produtos, pedidos e orçamentos</span>
                <strong className="text-white">Ilimitados</strong>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="text-[#D6C8B4]">Período gratuito (Trial)</span>
                <strong className="text-[#E8C98E]">{trialDays} dias corridos</strong>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="text-[#D6C8B4] inline-flex items-center gap-2">
                  <CreditCard size={14} className="text-[#DFC186]" />
                  Provedor de pagamento
                </span>
                <strong className="text-white">
                  Stripe{stripeConfigured ? ' (ativo)' : ' (checkout)'}
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#D6C8B4] inline-flex items-center gap-2">
                  <ShieldCheck size={14} className="text-[#DFC186]" />
                  Segurança e dados
                </span>
                <strong className="text-white">Isolado (LGPD)</strong>
              </div>
            </div>
            <p className="text-[11.5px] text-[#BFB2A0] leading-relaxed">
              Não realizamos cobrança durante os {trialDays} dias gratuitos. Ao contratar, a ativação depende da confirmação segura do webhook do Stripe.
            </p>
          </div>
        </section>

        {/* 8. FAQ */}
        <section className="max-w-3xl mx-auto space-y-6">
          <h2 className="text-2xl font-bold text-center tracking-[-0.02em]">
            Perguntas frequentes sobre planos e trial
          </h2>
          <div className="rounded-3xl bg-white border border-[#EAE0CF] divide-y divide-[#F2EADE] px-6">
            {PLAN_FAQ.map((item, idx) => {
              const open = expandedFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setExpandedFaq(open ? null : idx)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm font-bold text-[#1F1C18]">{item.q}</span>
                    <ChevronDown
                      size={16}
                      className={`text-[#B88E4A] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {open && (
                    <p className="pb-4 text-[13px] text-[#5D5348] leading-relaxed">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
