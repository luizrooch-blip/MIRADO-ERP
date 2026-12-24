import React from 'react';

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
    <div className={`space-y-2.5 pb-3 border-b border-[var(--border)] ${className}`}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumbs" className="flex items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="text-[var(--fg-subtle)]">/</span>}
              {crumb.onClick && !crumb.active ? (
                <button
                  type="button"
                  onClick={crumb.onClick}
                  className="hover:text-[var(--fg)] transition-colors cursor-pointer"
                >
                  {crumb.label}
                </button>
              ) : (
                <span className={crumb.active ? 'text-[var(--fg)] font-semibold' : ''}>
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
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--primary)] block">
              {kicker}
            </span>
          )}
          <h1 className="text-xl sm:text-[24px] font-bold tracking-[-0.025em] text-[var(--fg)] leading-tight truncate">
            {title}
          </h1>
          {description && (
            <p className="text-xs text-[var(--fg-muted)] max-w-2xl leading-relaxed">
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
