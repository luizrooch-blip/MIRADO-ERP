import React from 'react';
import { cn } from '../../lib/utils';
import { AnimatedMetric } from './MotionPrimitives';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
  flashlight?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tone?: 'default' | 'lavender' | 'lime' | 'sky' | 'obsidian' | 'amber' | 'rose' | 'glass';
}

const paddingStyles = {
  none: '',
  sm: 'p-3.5 sm:p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

const cardToneStyles = {
  default: 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]',
  lavender: 'bento-lavender border',
  lime: 'bento-lime border',
  sky: 'bento-sky border',
  obsidian: 'bento-obsidian border',
  amber: 'bento-amber border',
  rose: 'bento-rose border',
  glass: 'mirado-glass text-[var(--fg)]',
};

export const Card = React.forwardRef<HTMLDivElement, CardProps>(({
  children,
  hoverable = false,
  flashlight = false,
  padding = 'md',
  tone = 'default',
  className = '',
  ...props
}, ref) => {
  return (
    <div
      ref={ref}
      className={cn(
        'rounded-[22px] border shadow-[var(--shadow-card)] relative transition-colors',
        cardToneStyles[tone],
        flashlight && 'flashlight-card group',
        hoverable && !flashlight && 'erp-card-hover',
        paddingStyles[padding],
        className
      )}
      {...props}
    >
      {flashlight && <div className="flashlight-border" />}
      {children}
    </div>
  );
});

Card.displayName = 'Card';

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <div className={`flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[var(--border-subtle)] mb-4 ${className}`} {...props}>
    {children}
  </div>
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <h3 className={`text-sm sm:text-base font-bold tracking-tight flex items-center gap-2 ${className}`} {...props}>
    {children}
  </h3>
);

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <p className={`text-xs text-[var(--fg-muted)] mt-0.5 ${className}`} {...props}>
    {children}
  </p>
);

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <div className={`space-y-4 ${className}`} {...props}>
    {children}
  </div>
);

export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <div className={`pt-3.5 border-t border-[var(--border-subtle)] mt-4 flex flex-wrap items-center justify-end gap-2.5 ${className}`} {...props}>
    {children}
  </div>
);

export interface StatCardProps {
  title: string;
  value: React.ReactNode;
  subtitle?: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  trend?: {
    value: string | number;
    positive?: boolean;
    label?: string;
  };
  variant?: 'default' | 'gold' | 'emerald' | 'rose' | 'sky' | 'warning' | 'lavender' | 'lime' | 'obsidian';
  onClick?: () => void;
  className?: string;
}

const statVariantStyles = {
  default: 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]',
  gold: 'border-[var(--primary-soft-border)] bg-[var(--surface)] text-[var(--fg)]',
  warning: 'border-amber-500/20 bg-[var(--surface)] text-[var(--fg)]',
  emerald: 'border-emerald-500/20 bg-[var(--surface)] text-[var(--fg)]',
  rose: 'border-rose-500/20 bg-[var(--surface)] text-[var(--fg)]',
  sky: 'bento-sky',
  lavender: 'bento-lavender',
  lime: 'bento-lime',
  obsidian: 'bento-obsidian',
};

const statIconStyles = {
  default: 'bg-[var(--surface-subtle)] text-[var(--fg-secondary)] border border-[var(--border-subtle)]',
  gold: 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary-soft-border)]',
  warning: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  emerald: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  rose: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
  sky: 'bg-white/80 dark:bg-white/10 text-[var(--primary)]',
  lavender: 'bg-white/80 dark:bg-white/10 text-violet-700 dark:text-violet-300',
  lime: 'bg-white/80 dark:bg-white/10 text-lime-800 dark:text-lime-300',
  obsidian: 'bg-white/12 text-white',
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  description,
  icon,
  trend,
  variant = 'default',
  onClick,
  className = '',
}) => {
  const effectiveSubtitle = subtitle || description;
  const isObsidian = variant === 'obsidian';
  const renderedValue =
    typeof value === 'string' || typeof value === 'number' ? (
      <AnimatedMetric value={value} />
    ) : (
      value
    );

  return (
    <div
      onClick={onClick}
      className={cn(
        'rounded-[22px] border p-4 sm:p-5 shadow-[var(--shadow-card)] relative overflow-hidden flex flex-col justify-between transition-all duration-180',
        onClick ? 'cursor-pointer erp-card-hover' : '',
        statVariantStyles[variant] || statVariantStyles.default,
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className={cn('text-xs font-semibold truncate', isObsidian ? 'text-[var(--bento-obsidian-muted)]' : 'opacity-75')}>
          {title}
        </p>
        {icon && (
          <div className={cn('w-9 h-9 rounded-full flex items-center justify-center shrink-0', statIconStyles[variant] || statIconStyles.default)}>
            {icon}
          </div>
        )}
      </div>

      <div className="min-w-0">
        <div className={cn('text-xl sm:text-2xl font-bold tracking-tight font-mono tabular-nums truncate', isObsidian ? 'text-white' : '')}>
          {renderedValue}
        </div>
        {effectiveSubtitle && (
          <p className={cn('text-xs font-medium mt-1 truncate', isObsidian ? 'text-[var(--bento-obsidian-muted)]' : 'opacity-70')}>
            {effectiveSubtitle}
          </p>
        )}
      </div>

      {trend && (
        <div className={cn('mt-3 pt-2.5 border-t flex items-center gap-1.5 text-xs', isObsidian ? 'border-white/10' : 'border-current/10')}>
          <span className={cn(
            'font-semibold font-mono tabular-nums',
            isObsidian
              ? (trend.positive ? 'text-lime-300' : 'text-rose-300')
              : (trend.positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')
          )}>
            {trend.value}
          </span>
          {trend.label && (
            <span className={cn('truncate', isObsidian ? 'text-[var(--bento-obsidian-muted)]' : 'opacity-65')}>{trend.label}</span>
          )}
        </div>
      )}
    </div>
  );
};
