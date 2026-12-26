import React from 'react';
import { AlertCircle, CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error' | 'danger';

export interface AlertProps {
  variant?: AlertVariant;
  title?: React.ReactNode;
  children: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
  compact?: boolean;
  className?: string;
}

const errorStyle = {
  bg: 'bg-rose-500/10',
  border: 'border-rose-500/25',
  text: 'text-[var(--fg)]',
  defaultIcon: <AlertCircle size={18} className="text-rose-600 dark:text-rose-400" />,
};

const variantStyles: Record<AlertVariant, { bg: string; border: string; accent: string; text: string; defaultIcon: React.ReactNode }> = {
  info: {
    bg: 'bg-sky-500/10',
    border: 'border-sky-500/25',
    accent: 'border-l-4 border-l-sky-500',
    text: 'text-[var(--fg)]',
    defaultIcon: <Info size={18} className="text-sky-600 dark:text-sky-400" />,
  },
  success: {
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/25',
    accent: 'border-l-4 border-l-emerald-500',
    text: 'text-[var(--fg)]',
    defaultIcon: <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />,
  },
  warning: {
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/25',
    accent: 'border-l-4 border-l-amber-500',
    text: 'text-[var(--fg)]',
    defaultIcon: <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400" />,
  },
  error: {
    ...errorStyle,
    accent: 'border-l-4 border-l-rose-500',
  },
  danger: {
    ...errorStyle,
    accent: 'border-l-4 border-l-rose-500',
  },
};

export const Alert: React.FC<AlertProps> = ({
  variant = 'info',
  title,
  children,
  icon,
  action,
  onDismiss,
  compact = false,
  className = '',
}) => {
  const styles = (variant && variantStyles[variant]) || variantStyles.info;

  return (
    <div
      role="alert"
      className={`
        rounded-2xl border ${styles.bg} ${styles.border} ${styles.accent} ${styles.text}
        ${compact ? 'p-3 text-xs' : 'p-4 text-xs sm:text-sm'}
        flex flex-col sm:flex-row sm:items-start gap-3 relative shadow-2xs animate-fade-in ${className}
      `}
    >
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <div className="shrink-0 mt-0.5">
          {icon || styles.defaultIcon}
        </div>

        <div className="flex-1 min-w-0 pr-2">
          {title && (
            <h4 className="font-bold tracking-tight mb-0.5 leading-snug text-[var(--fg)]">
              {title}
            </h4>
          )}
          <div className="text-[var(--fg-secondary)] leading-relaxed">
            {children}
          </div>
        </div>
      </div>

      {action && (
        <div className="shrink-0 flex items-center sm:self-center">
          {action}
        </div>
      )}

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 p-1 rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          aria-label="Dispensar aviso"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
};
