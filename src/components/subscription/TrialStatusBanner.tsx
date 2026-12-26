'use client';

import React from 'react';
import { ArrowRight, Clock, Sparkles, AlertTriangle } from 'lucide-react';
import type { CanonicalSubscriptionStatus, TrialCommunicationStage } from '../../domain/billing/types';

export interface TrialStatusBannerProps {
  canonicalStatus: CanonicalSubscriptionStatus;
  daysRemaining: number;
  trialStage: TrialCommunicationStage;
  onOpenPlans: () => void;
  onOpenSubscription: () => void;
}

export const TrialStatusBanner: React.FC<TrialStatusBannerProps> = ({
  canonicalStatus,
  daysRemaining,
  trialStage,
  onOpenPlans,
  onOpenSubscription,
}) => {
  // Only show during active trial or billing alerts — never clutter active paid workspaces
  if (canonicalStatus === 'ACTIVE') return null;

  const isTrial = canonicalStatus === 'TRIAL';
  const isUrgent = isTrial && trialStage === 'urgent';
  const isApproaching = isTrial && trialStage === 'approaching';
  const isWelcome = isTrial && trialStage === 'welcome';
  const isProblem =
    canonicalStatus === 'TRIAL_EXPIRED' ||
    canonicalStatus === 'PAST_DUE' ||
    canonicalStatus === 'SUSPENDED' ||
    canonicalStatus === 'CANCELED';

  const daysLabel =
    daysRemaining === 1
      ? '1 dia'
      : `${daysRemaining} dias`;

  let containerClass =
    'bg-[#FAF4E8] dark:bg-[#221C14] border-[#E6D5B6] dark:border-[#634C26] text-[#4E3D22] dark:text-[#EAD7B2]';
  let Icon = Clock;
  let title = 'Seu período gratuito está ativo.';
  let description = `Você tem ${daysLabel} para explorar o MIRADO.`;

  if (isWelcome) {
    Icon = Sparkles;
    title = 'Boas-vindas ao MIRADO!';
    description = `Seu período gratuito de 20 dias está ativo. Você tem ${daysLabel} para explorar o sistema.`;
  } else if (isApproaching) {
    containerClass =
      'bg-[#FDF6E7] dark:bg-[#2A2011] border-[#E0BE7B] dark:border-[#7B5B23] text-[#664514] dark:text-[#F0D39A]';
    title = `Restam ${daysLabel} do seu período gratuito.`;
    description = 'Continue mantendo seu ateliê organizado escolhendo um plano quando desejar.';
  } else if (isUrgent) {
    Icon = AlertTriangle;
    containerClass =
      'bg-[#FFF5E8] dark:bg-[#2E1E10] border-amber-400/70 dark:border-amber-500/45 text-amber-950 dark:text-amber-100';
    title = `Últimos ${daysLabel} do seu período gratuito.`;
    description = 'Escolha um plano agora para continuar operando sem interrupções. Seus dados seguem seguros.';
  } else if (canonicalStatus === 'TRIAL_EXPIRED') {
    Icon = AlertTriangle;
    containerClass =
      'bg-[#FFF2F0] dark:bg-rose-950/50 border-rose-300 dark:border-rose-800/60 text-rose-900 dark:text-rose-100';
    title = 'Seu período gratuito chegou ao fim.';
    description = 'Seus dados estão 100% preservados. Escolha um plano para reativar seu ateliê.';
  } else if (isProblem) {
    Icon = AlertTriangle;
    containerClass =
      'bg-[#FFF5E8] dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-950 dark:text-amber-100';
    title =
      canonicalStatus === 'PAST_DUE'
        ? 'Pagamento pendente na sua assinatura.'
        : canonicalStatus === 'CANCELED'
          ? 'Sua assinatura foi cancelada.'
          : 'Acesso operacional temporariamente suspenso.';
    description = 'Seus dados continuam preservados. Regularize ou reative na área de assinatura.';
  }

  return (
    <div
      className={`border-b px-3 sm:px-5 py-2.5 transition-colors print:hidden ${containerClass}`}
      role="status"
    >
      <div className="max-w-[1480px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <Icon size={15} className="shrink-0 mt-0.5 sm:mt-0 text-[#9E7531] dark:text-[#DFC186]" />
          <p className="leading-snug">
            <strong className="font-bold">{title}</strong>{' '}
            <span className="opacity-90">{description}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={isProblem ? onOpenSubscription : onOpenPlans}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white text-[11.5px] font-semibold transition-all cursor-pointer whitespace-nowrap shadow-xs"
          >
            <span>{isProblem ? 'Ver assinatura' : 'Conhecer planos e assinar'}</span>
            <ArrowRight size={12} />
          </button>
        </div>
      </div>
    </div>
  );
};
