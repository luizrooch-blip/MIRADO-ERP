'use client';

import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Clock, Sparkles, AlertTriangle } from 'lucide-react';
import type { CanonicalSubscriptionStatus, TrialCommunicationStage } from '../../domain/billing/types';
import { TRIAL_DURATION_DAYS } from '../../domain/billing/plans';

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

  const safeDays = Math.max(0, daysRemaining);
  const daysLabel = safeDays === 1 ? '1 dia' : `${safeDays} dias`;
  const trialPercent = Math.max(0, Math.min(100, Math.round((safeDays / TRIAL_DURATION_DAYS) * 100)));

  let containerClass =
    'bg-[#FAF4E8] dark:bg-[#221C14] border-[#E6D5B6] dark:border-[#634C26] text-[#4E3D22] dark:text-[#EAD7B2]';
  let barFillClass = 'bg-gradient-to-r from-[#C69E58] to-[#9E7531]';
  let Icon = Clock;
  let title = 'Seu período gratuito está ativo.';
  let description = `Você tem ${daysLabel} para explorar o MIRADO.`;

  if (isWelcome) {
    Icon = Sparkles;
    title = 'Boas-vindas ao MIRADO!';
    description = `Período gratuito de ${TRIAL_DURATION_DAYS} dias ativo — restam ${daysLabel}.`;
    barFillClass = 'bg-gradient-to-r from-emerald-500 to-[#B88E4A]';
  } else if (isApproaching) {
    containerClass =
      'bg-[#FDF6E7] dark:bg-[#2A2011] border-[#E0BE7B] dark:border-[#7B5B23] text-[#664514] dark:text-[#F0D39A]';
    title = `Restam ${daysLabel} do seu período gratuito.`;
    description = 'Escolha um plano quando desejar para manter seu ateliê em movimento.';
    barFillClass = 'bg-gradient-to-r from-amber-500 to-[#B88E4A]';
  } else if (isUrgent) {
    Icon = AlertTriangle;
    containerClass =
      'bg-[#FFF5E8] dark:bg-[#2E1E10] border-amber-400/70 dark:border-amber-500/45 text-amber-950 dark:text-amber-100';
    title = `Últimos ${daysLabel} do seu período gratuito.`;
    description = 'Assine agora para continuar sem interrupções. Seus dados seguem seguros.';
    barFillClass = 'bg-gradient-to-r from-rose-500 to-amber-500';
  } else if (canonicalStatus === 'TRIAL_EXPIRED') {
    Icon = AlertTriangle;
    containerClass =
      'bg-[#FFF2F0] dark:bg-rose-950/50 border-rose-300 dark:border-rose-800/60 text-rose-900 dark:text-rose-100';
    title = 'Seu período gratuito chegou ao fim.';
    description = 'Seus dados estão 100% preservados. Escolha um plano para reativar seu ateliê.';
    barFillClass = 'bg-rose-500';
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
    barFillClass = 'bg-rose-500';
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={`border-b px-3 sm:px-5 py-2.5 transition-colors print:hidden ${containerClass}`}
      role="status"
    >
      <div className="max-w-[1480px] mx-auto flex flex-col gap-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/10 flex items-center justify-center shrink-0">
              <Icon size={14} className={isProblem ? 'text-rose-600 dark:text-rose-400' : 'text-[#9E7531] dark:text-[#DFC186]'} />
            </span>
            <p className="leading-snug">
              <strong className="font-bold">{title}</strong>{' '}
              <span className="opacity-90">{description}</span>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-start sm:self-auto">
            {isTrial && (
              <div className="hidden md:flex items-center gap-2 text-[11px] font-mono tabular-nums">
                <div className="w-28 h-2 rounded-full bg-black/10 dark:bg-white/12 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${trialPercent}%` }}
                    transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                    className={`h-full rounded-full ${barFillClass}`}
                  />
                </div>
                <span className="font-bold opacity-85 whitespace-nowrap">
                  {safeDays}/{TRIAL_DURATION_DAYS}d
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={isProblem ? onOpenSubscription : onOpenPlans}
              className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 active:scale-[0.98] text-white text-[11.5px] font-semibold transition-all cursor-pointer whitespace-nowrap shadow-xs"
            >
              <span>{isProblem ? 'Ver assinatura' : 'Conhecer planos e assinar'}</span>
              <ArrowRight size={12} className="transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>

        {/* Mobile countdown bar */}
        {isTrial && (
          <div className="flex md:hidden items-center gap-2 text-[10.5px] font-mono tabular-nums">
            <div className="flex-1 h-1.5 rounded-full bg-black/10 dark:bg-white/12 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${trialPercent}%` }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                className={`h-full rounded-full ${barFillClass}`}
              />
            </div>
            <span className="font-bold opacity-80 shrink-0">
              {safeDays}/{TRIAL_DURATION_DAYS} dias
            </span>
          </div>
        )}
      </div>
    </motion.div>
  );
};
