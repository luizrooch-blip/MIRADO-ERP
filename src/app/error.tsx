'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function GlobalRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--fg)] p-6">
      <div className="w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-xl space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
          <AlertTriangle size={22} />
        </div>
        <h2 className="text-lg font-bold">Algo saiu do esperado</h2>
        <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
          Ocorreu uma instabilidade temporária ao renderizar esta página. Seus dados continuam seguros.
        </p>
        {error?.message && (
          <p className="text-[11px] font-mono text-rose-600 dark:text-rose-400 bg-[var(--surface-subtle)] p-2.5 rounded-xl break-words">
            {error.message}
          </p>
        )}
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
        >
          <RefreshCw size={14} />
          Tentar novamente
        </button>
      </div>
    </div>
  );
}
