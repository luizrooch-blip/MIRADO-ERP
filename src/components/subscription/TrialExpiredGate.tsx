'use client';

import React from 'react';
import { ArrowRight, Check, CreditCard, Lock, ShieldCheck } from 'lucide-react';
import type { CanonicalSubscriptionStatus } from '../../domain/billing/types';

export interface TrialExpiredGateProps {
  canonicalStatus: CanonicalSubscriptionStatus;
  canManageSubscription: boolean;
  onGoToSubscription: () => void;
  onGoToPlans: () => void;
}

export const TrialExpiredGate: React.FC<TrialExpiredGateProps> = ({
  canonicalStatus,
  canManageSubscription,
  onGoToSubscription,
  onGoToPlans,
}) => {
  const isTrialEnded = canonicalStatus === 'TRIAL_EXPIRED';
  const title = isTrialEnded
    ? 'Seu período gratuito chegou ao fim.'
    : canonicalStatus === 'PAST_DUE'
      ? 'Pagamento pendente na assinatura.'
      : canonicalStatus === 'CANCELED'
        ? 'Sua assinatura foi encerrada.'
        : 'Acesso operacional temporariamente suspenso.';

  const subtitle = isTrialEnded
    ? 'Continue utilizando o MIRADO escolhendo um plano para o seu negócio.'
    : 'Todos os dados do seu ateliê continuam preservados. Reative sua assinatura para voltar a operar.';

  return (
    <div className="max-w-2xl mx-auto my-8 sm:my-14 px-4">
      <div className="rounded-[28px] bg-white dark:bg-[#171310] border border-[#E5D7BF] dark:border-[#D4B47B]/20 shadow-[0_28px_64px_-24px_rgba(88,65,28,0.22)] p-7 sm:p-10 text-center space-y-6">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FAF2E2] dark:bg-[#2A2114] border border-[#E5CFA3] dark:border-[#6A5026] flex items-center justify-center text-[#9E7531] dark:text-[#E2C285]">
          <Lock size={24} />
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#1F1C18] dark:text-[#F5EFE6]">
            {title}
          </h2>
          <p className="text-sm text-[#61574B] dark:text-[#B9AC9A] max-w-md mx-auto leading-relaxed">
            {subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left text-xs pt-1">
          {[
            'Dados e histórico 100% preservados',
            'Configurações e equipe mantidas',
            'Reativação automática após confirmação',
          ].map((item) => (
            <div
              key={item}
              className="flex items-start gap-2 p-3 rounded-2xl bg-[#FAF7F2] dark:bg-white/[0.04] border border-[#EAE0CF] dark:border-white/10 text-[#4A4136] dark:text-[#DDD0BE]"
            >
              <Check size={14} className="text-[#B88E4A] shrink-0 mt-0.5" strokeWidth={2.5} />
              <span>{item}</span>
            </div>
          ))}
        </div>

        {canManageSubscription ? (
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onGoToPlans}
              className="w-full sm:w-auto h-12 px-7 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white text-sm font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer shadow-[0_12px_26px_-10px_rgba(158,117,49,0.6)]"
            >
              <span>Conhecer planos e continuar</span>
              <ArrowRight size={15} />
            </button>

            <button
              type="button"
              onClick={onGoToSubscription}
              className="w-full sm:w-auto h-12 px-6 rounded-full border border-[#D9CBB2] dark:border-white/15 bg-white dark:bg-transparent hover:bg-[#FAF5EB] dark:hover:bg-white/[0.06] text-[#1F1C18] dark:text-[#F5EFE6] text-sm font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CreditCard size={15} className="text-[#B88E4A]" />
              <span>Ir para Assinatura</span>
            </button>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-[#FAF5EB] dark:bg-white/[0.04] border border-[#E6D7BE] dark:border-white/12 text-xs text-[#5E5346] dark:text-[#C5B8A6] flex items-center justify-center gap-2">
            <ShieldCheck size={15} className="text-[#B88E4A] shrink-0" />
            <span>
              Solicite ao administrador principal do ateliê que escolha um plano e reative o ambiente.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
