import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Package,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { Card } from '../ui/Card';

export interface OnboardingCounts {
  inventoryCount: number;
  productsCount: number;
  clientsCount: number;
  quotesOrOrdersCount: number;
}

export interface OnboardingStepState {
  id: 'inventory' | 'products' | 'clients' | 'first_quote';
  step: string;
  title: string;
  desc: string;
  cta: string;
  view: string;
  completed: boolean;
  isRecommendedNext: boolean;
}

export interface OnboardingProgressSummary {
  steps: OnboardingStepState[];
  completedCount: number;
  totalCount: number;
  percent: number;
  allCompleted: boolean;
  nextStep: OnboardingStepState | null;
}

/**
 * Pure helper computing onboarding progress toward the first meaningful win
 * (issuing the first real quote or order). Preserves 0 counts explicitly.
 */
export function computeOnboardingProgress(counts: OnboardingCounts): OnboardingProgressSummary {
  const rawSteps: Array<Omit<OnboardingStepState, 'isRecommendedNext'>> = [
    {
      id: 'inventory',
      step: '01',
      title: 'Cadastrar Insumos',
      desc: 'Pérolas, fios, metais, cruzes e materiais base para estoque.',
      cta: 'Ir para Estoque',
      view: 'inventory',
      completed: counts.inventoryCount > 0,
    },
    {
      id: 'products',
      step: '02',
      title: 'Cadastrar Produtos',
      desc: 'Defina composição de insumos, mão de obra e preço de venda.',
      cta: 'Ir para Produtos',
      view: 'products',
      completed: counts.productsCount > 0,
    },
    {
      id: 'clients',
      step: '03',
      title: 'Cadastrar Clientes',
      desc: 'Pessoas físicas, noivas, paróquias ou lojistas parceiros.',
      cta: 'Ir para Clientes',
      view: 'clients',
      completed: counts.clientsCount > 0,
    },
    {
      id: 'first_quote',
      step: '04',
      title: 'Emitir Primeiro Orçamento',
      desc: 'Sua primeira conquista: crie uma proposta real e converta em pedido.',
      cta: 'Criar Orçamento',
      view: 'quotes',
      completed: counts.quotesOrOrdersCount > 0,
    },
  ];

  const firstPendingIndex = rawSteps.findIndex((s) => !s.completed);
  const steps: OnboardingStepState[] = rawSteps.map((step, index) => ({
    ...step,
    isRecommendedNext: firstPendingIndex === index,
  }));

  const completedCount = steps.filter((s) => s.completed).length;
  const totalCount = steps.length;
  const percent = Math.round((completedCount / totalCount) * 100);

  return {
    steps,
    completedCount,
    totalCount,
    percent,
    allCompleted: completedCount === totalCount,
    nextStep: firstPendingIndex >= 0 ? steps[firstPendingIndex] : null,
  };
}

export interface AtelierOnboardingChecklistProps {
  /** Display name of the atelier */
  brandName: string;
  /** Current live entity counts for the active tenant */
  counts: OnboardingCounts;
  /** Navigate to a target ERP module */
  onViewChange: (view: string) => void;
  /** Optional handler allowing the user to dismiss the guide voluntarily */
  onDismiss?: () => void;
}

const STEP_ICONS: Record<OnboardingStepState['id'], React.ReactNode> = {
  inventory: <Package size={17} aria-hidden="true" />,
  products: <ShoppingBag size={17} aria-hidden="true" />,
  clients: <Users size={17} aria-hidden="true" />,
  first_quote: <FileText size={17} aria-hidden="true" />,
};

export const AtelierOnboardingChecklist: React.FC<AtelierOnboardingChecklistProps> = ({
  brandName,
  counts,
  onViewChange,
  onDismiss,
}) => {
  const progress = computeOnboardingProgress(counts);

  return (
    <section aria-labelledby="onboarding-checklist-title">
      <Card padding="lg" className="space-y-4">
        <div className="border-b border-[var(--border-subtle)] pb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--primary)]">
                Configuração Inicial do Ateliê
              </span>
              <span className="text-xs font-mono font-semibold text-[var(--fg-muted)] tabular-nums">
                {progress.completedCount}/{progress.totalCount} concluídos
              </span>
            </div>
            <h2 id="onboarding-checklist-title" className="text-lg sm:text-xl font-bold text-[var(--fg)]">
              {progress.allCompleted
                ? `Seu ateliê ${brandName} está pronto para operar`
                : progress.completedCount === 0
                ? `Boas-vindas ao ${brandName}`
                : `Próximo passo para o seu primeiro orçamento`}
            </h2>
            <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
              {progress.allCompleted
                ? 'Você concluiu o ciclo inicial real do ateliê. Oculte este guia quando desejar.'
                : progress.nextStep
                ? `Continue pelo passo ${progress.nextStep.step} (${progress.nextStep.title}) para alcançar seu primeiro pedido real sem dados de demonstração.`
                : 'Siga os passos abaixo no seu ritmo para iniciar a operação.'}
            </p>
          </div>

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Ocultar guia de configuração inicial"
              className="self-start shrink-0 inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
              <span>Ocultar guia</span>
            </button>
          )}
        </div>

        {/* Accessible Progress Bar */}
        <div className="space-y-1.5">
          <div
            role="progressbar"
            aria-label="Progresso da configuração inicial do ateliê"
            aria-valuemin={0}
            aria-valuemax={progress.totalCount}
            aria-valuenow={progress.completedCount}
            className="h-2 w-full rounded-full bg-[var(--surface-subtle)] border border-[var(--border-subtle)] overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {progress.steps.map((item) => {
            const stateClasses = item.completed
              ? 'bg-emerald-500/8 border-emerald-500/30 hover:border-emerald-500/50'
              : item.isRecommendedNext
              ? 'bg-[var(--primary-soft)] border-[var(--primary)] ring-1 ring-[var(--primary-soft-border)] shadow-xs'
              : 'bg-[var(--surface-subtle)] border-[var(--border)] hover:border-[var(--primary)]';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onViewChange(item.view)}
                className={`p-4 rounded-xl border transition-all text-left flex flex-col justify-between group cursor-pointer erp-card-hover min-h-[132px] ${stateClasses}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                        item.completed
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                          : item.isRecommendedNext
                          ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-foreground)]'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--fg-secondary)]'
                      }`}
                    >
                      {item.completed ? (
                        <CheckCircle2 size={17} aria-hidden="true" />
                      ) : (
                        STEP_ICONS[item.id]
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.isRecommendedNext && !item.completed && (
                        <span className="text-[11px] font-bold text-[var(--primary)]">
                          Próximo
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold text-[var(--fg-subtle)] tabular-nums">
                        {item.step}
                      </span>
                    </div>
                  </div>

                  <h3 className="font-bold text-sm text-[var(--fg)]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--fg-muted)] mt-1 leading-relaxed">
                    {item.desc}
                  </p>
                </div>

                <div
                  className={`mt-3 flex items-center gap-1 text-xs font-semibold ${
                    item.completed
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[var(--primary)]'
                  }`}
                >
                  <span>{item.completed ? 'Revisar etapa' : item.cta}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </Card>
    </section>
  );
};
