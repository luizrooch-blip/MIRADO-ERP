import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface PageHeaderProps {
  title: string;
  description?: string;
  kicker?: string;
  breadcrumbs?: Array<{ label: string; onClick?: () => void; active?: boolean }>;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  kicker,
  breadcrumbs,
  actions,
  children,
  className = '',
}) => {
  return (
    <div className={`relative space-y-3 pb-4 border-b border-[var(--border)] ${className}`}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px left-0 h-[1.5px] w-28 sm:w-40"
        style={{
          background: 'linear-gradient(to right, var(--primary), transparent)',
        }}
      />

      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumbs" className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--fg-muted)] uppercase tracking-wider">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <ChevronRight size={12} className="text-[var(--fg-subtle)] shrink-0" />}
              {crumb.onClick && !crumb.active ? (
                <button
                  type="button"
                  onClick={crumb.onClick}
                  className="hover:text-[var(--fg)] transition-colors cursor-pointer"
                >
                  {crumb.label}
                </button>
              ) : (
                <span className={crumb.active ? 'text-[var(--primary-ink)] font-bold' : ''}>
                  {crumb.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          {kicker && (
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--primary-ink)] block">
              {kicker}
            </span>
          )}
          <h1 className="text-xl sm:text-[22px] font-bold tracking-[-0.025em] text-[var(--fg)] leading-tight">
            {title}
          </h1>
          {description && (
            <p className="text-xs sm:text-[13px] text-[var(--fg-muted)] max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {actions}
          </div>
        )}
      </div>

      {children && (
        <div className="pt-1.5">
          {children}
        </div>
      )}
    </div>
  );
};
