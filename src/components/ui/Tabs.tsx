import React, { useId } from 'react';
import { motion } from 'motion/react';

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
  badgeVariant?: 'neutral' | 'gold' | 'rose' | 'emerald';
  disabled?: boolean;
}

export interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  variant?: 'pills' | 'underline';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  tabs,
  activeTab,
  onChange,
  variant = 'pills',
  size = 'md',
  fullWidth = false,
  className = '',
}) => {
  const layoutGroupId = useId();

  if (variant === 'underline') {
    return (
      <div className={`border-b border-[var(--border)] overflow-x-auto no-scrollbar ${className}`}>
        <nav className="flex space-x-6 min-w-max">
          {tabs.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={tab.disabled}
                onClick={() => onChange(tab.id)}
                className={`
                  relative flex items-center gap-2 py-3 font-medium text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer
                  disabled:opacity-40 disabled:cursor-not-allowed
                  ${isActive
                    ? 'text-[var(--fg)] font-bold'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'}
                `}
              >
                {tab.icon && <span className={`shrink-0 transition-colors ${isActive ? 'text-[var(--primary)]' : ''}`}>{tab.icon}</span>}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className={`text-[11px] font-bold font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                    isActive
                      ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--fg-muted)] border border-[var(--border-subtle)]'
                  }`}>
                    {tab.badge}
                  </span>
                )}
                {isActive && (
                  <motion.span
                    layoutId={`tab-underline-${layoutGroupId}`}
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[var(--primary)] mirado-glow-primary"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    );
  }

  return (
    <div className={`overflow-x-auto pb-1 no-scrollbar ${className}`}>
      <div className={`flex bg-[var(--surface-subtle)] p-1 rounded-2xl border border-[var(--border)] gap-1 min-w-max ${fullWidth ? 'w-full' : ''}`}>
        {tabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              disabled={tab.disabled}
              onClick={() => onChange(tab.id)}
              className={`
                relative flex items-center justify-center gap-1.5 rounded-xl transition-colors duration-150 cursor-pointer whitespace-nowrap select-none
                ${size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs sm:text-sm'}
                ${fullWidth ? 'flex-1' : ''}
                disabled:opacity-40 disabled:cursor-not-allowed
                ${isActive
                  ? 'text-[var(--secondary-foreground)] font-semibold'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)] font-medium'}
              `}
            >
              {isActive && (
                <motion.span
                  layoutId={`tab-pill-${layoutGroupId}`}
                  transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-[var(--secondary)] shadow-xs"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                {tab.icon && <span className="shrink-0">{tab.icon}</span>}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className={`text-[11px] font-bold font-mono tabular-nums px-1.5 py-0.5 rounded-md leading-none ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--surface)] text-[var(--fg-muted)] border border-[var(--border-subtle)]'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
