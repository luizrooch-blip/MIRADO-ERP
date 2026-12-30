import React from 'react';
import { cn } from '../../lib/utils';
import { AnimatedMetric } from './MotionPrimitives';
import { CornerBrackets, StatusRibbon } from './EffectsLibrary';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
  flashlight?: boolean;
  corners?: boolean;
  pattern?: 'none' | 'dots' | 'grid' | 'hatch' | 'hex' | 'circuit' | 'mesh';
  ribbon?: string;
  glow?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tone?: 'default' | 'lavender' | 'lime' | 'sky' | 'obsidian' | 'amber' | 'rose' | 'glass';
}

const patternClasses: Record<NonNullable<CardProps['pattern']>, string> = {
  none: '',
  dots: 'pattern-dots',
  grid: 'pattern-grid-onyx',
  hatch: 'pattern-hatch',
  hex: 'pattern-hex',
  circuit: 'pattern-circuit',
  mesh: 'pattern-mesh',
};

const paddingStyles = {
  none: '',
  sm: 'p-3.5',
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

const INNER_LAYOUT_TOKEN_RE =
  /^(?:[a-z0-9-]+:)*(?:space-[xy]-|divide-|gap-|flex$|inline-flex$|flex-(?:col|row|wrap|nowrap|col-reverse|row-reverse)$|grid$|grid-cols-|grid-rows-|auto-(?:rows|cols)-|items-|justify-|content-)/;

function splitCardClasses(className?: string): { outer: string; inner: string } {
  if (!className) return { outer: '', inner: '' };
  const outerTokens: string[] = [];
  const innerTokens: string[] = [];
  for (const raw of className.split(/\s+/)) {
    if (!raw) continue;
    if (INNER_LAYOUT_TOKEN_RE.test(raw)) {
      innerTokens.push(raw);
    } else {
      outerTokens.push(raw);
    }
  }
  return { outer: outerTokens.join(' '), inner: innerTokens.join(' ') };
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(({
  children,
  hoverable = false,
  flashlight = false,
  corners = false,
  pattern = 'none',
  ribbon,
  glow = false,
  padding = 'md',
  tone = 'default',
  className = '',
  ...props
}, ref) => {
  const hasDecor = Boolean(
    pattern !== 'none' || glow || flashlight || corners || ribbon
  );
  const { outer, inner } = hasDecor
    ? splitCardClasses(className)
    : { outer: className, inner: '' };

  return (
    <div
      ref={ref}
      className={cn(
        'rounded-[22px] border shadow-[var(--shadow-card)] relative transition-colors',
        cardToneStyles[tone],
        hasDecor && 'group overflow-hidden',
        flashlight && 'flashlight-card',
        hoverable && 'erp-card-hover',
        glow && 'hover:shadow-[var(--glow-primary-md)]',
        paddingStyles[padding],
        outer
      )}
      {...props}
    >
      {pattern !== 'none' && (
        <div
          aria-hidden="true"
          className={cn('pointer-events-none absolute inset-0 opacity-60', patternClasses[pattern])}
        />
      )}
      {glow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 w-36 h-36 rounded-full bg-[var(--primary)]/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
        />
      )}
      {flashlight && <div className="flashlight-border" />}
      {corners && <CornerBrackets />}
      {ribbon && <StatusRibbon label={ribbon} />}
      {hasDecor ? (
        <div className={cn('relative z-10 h-full', inner)}>
          {children}
        </div>
      ) : (
        children
      )}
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
  <h3 className={`text-[15px] sm:text-base font-bold tracking-tight flex items-center gap-2 ${className}`} {...props}>
    {children}
  </h3>
);

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <p className={`text-[13px] text-[var(--fg-muted)] mt-0.5 leading-relaxed ${className}`} {...props}>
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
  variant?: 'default' | 'gold' | 'emerald' | 'rose' | 'sky' | 'warning' | 'lavender' | 'lime' | 'obsidian' | 'amber';
  onClick?: () => void;
  className?: string;
}

const statVariantStyles = {
  default: 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]',
  gold: 'bento-amber',
  warning: 'bento-amber',
  amber: 'bento-amber',
  emerald: 'bento-lime',
  rose: 'bento-rose',
  sky: 'bento-sky',
  lavender: 'bento-lavender',
  lime: 'bento-lime',
  obsidian: 'bento-obsidian',
};

const statIconStyles = {
  default: 'bg-[var(--surface-subtle)] text-[var(--fg-secondary)] border border-[var(--border-subtle)]',
  gold: 'bg-[var(--primary-soft)] text-[var(--primary)]',
  warning: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  emerald: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  rose: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  sky: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  lavender: 'bg-[var(--primary-soft)] text-[var(--primary)]',
  lime: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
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
        'flashlight-card group rounded-[22px] border p-4 sm:p-5 shadow-[var(--shadow-card)] relative overflow-hidden flex flex-col justify-between transition-all duration-180',
        onClick ? 'cursor-pointer erp-card-hover' : '',
        statVariantStyles[variant] || statVariantStyles.default,
        className
      )}
    >
      <div className="flashlight-border" />
      <div className="flex items-center justify-between gap-2 mb-3 relative z-10">
        <p className={cn('text-xs font-semibold truncate', isObsidian ? 'text-[var(--bento-obsidian-muted)]' : 'opacity-75')}>
          {title}
        </p>
        {icon && (
          <div className={cn('w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105', statIconStyles[variant] || statIconStyles.default)}>
            {icon}
          </div>
        )}
      </div>

      <div className="min-w-0">
        <div className={cn('text-lg sm:text-[22px] font-bold tracking-[-0.025em] font-sans tabular-nums truncate', isObsidian ? 'text-white' : '')}>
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
