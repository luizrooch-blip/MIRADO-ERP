'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

export interface HelpHintProps {
  title: string;
  description: string;
  howToCalculate?: string;
  impact?: string;
  label?: string;
}

/**
 * Accessible inline help hint (works with click/tap on mobile AND hover/focus on desktop).
 * Designed for non-accountants to clearly understand costing, margin, and pricing fields.
 */
export const HelpHint: React.FC<HelpHintProps> = ({
  title,
  description,
  howToCalculate,
  impact,
  label,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <span
      ref={containerRef}
      className="relative inline-flex items-center align-middle ml-1"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={label || `Ajuda sobre ${title}`}
        aria-expanded={open}
        className="w-4 h-4 rounded-full inline-flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] cursor-pointer transition-colors"
      >
        <HelpCircle size={13} />
      </button>

      {open && (
        <div
          role="tooltip"
          className="fixed sm:absolute left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 bottom-20 sm:bottom-full sm:mb-2 z-50 w-auto sm:w-72 max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--fg)] p-3.5 shadow-[var(--shadow-elevated)] text-left font-normal normal-case tracking-normal space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-[var(--fg)] leading-snug">{title}</span>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
              }}
              aria-label="Fechar ajuda"
              className="sm:hidden p-0.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
          <p className="text-[11.5px] leading-relaxed text-[var(--fg-secondary)]">{description}</p>
          {howToCalculate && (
            <div className="pt-1.5 border-t border-[var(--border-subtle)] text-[11px] leading-relaxed text-[var(--fg-muted)]">
              <strong className="text-[var(--fg)]">Como calcular: </strong>
              {howToCalculate}
            </div>
          )}
          {impact && (
            <div className="text-[11px] leading-relaxed text-[var(--fg-muted)]">
              <strong className="text-[var(--primary)]">Impacto no preço: </strong>
              {impact}
            </div>
          )}
        </div>
      )}
    </span>
  );
};
