import React from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';
import { MiradoLogo } from './MiradoLogo';

interface Props {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = {
    hasError: false,
    error: null,
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('ErrorBoundary capturou uma falha:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetStorage = () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const keysToRemove = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key && key.startsWith('as_')) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(k => window.localStorage.removeItem(k));
      }
    } catch (e) {
      console.warn('Could not clear localStorage:', e);
    }
    window.location.href = window.location.pathname;
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--fg)] p-6 font-sans select-none">
          <div className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border)] shadow-2xl rounded-3xl p-8 text-center">
            <div className="flex justify-center mb-4">
              <MiradoLogo variant="lockup" tone="dark" className="h-12 w-auto dark:hidden" />
              <MiradoLogo variant="lockup" tone="light" className="h-12 w-auto hidden dark:block" />
            </div>
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 mb-3 shadow-sm">
              <AlertTriangle size={24} />
            </div>

            <h2 className="sr-only">
              MIRADO — ERP &amp; Ateliê Católico
            </h2>
            <p className="text-xs uppercase tracking-wider text-amber-700 dark:text-amber-400 font-bold mb-4 font-mono">
              Recuperação de Inicialização
            </p>

            <p className="text-sm text-[var(--fg-muted)] mb-6 leading-relaxed">
              O sistema encontrou uma instabilidade ao inicializar componentes locais. Você pode recarregar a página ou restaurar os dados iniciais.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center mb-6">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-5 py-2.5 bg-[var(--primary)] hover:opacity-90 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <RefreshCw size={14} />
                <span>Recarregar Página</span>
              </button>

              <button
                type="button"
                onClick={this.handleResetStorage}
                className="px-5 py-2.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 size={14} />
                <span>Restaurar Dados e Iniciar</span>
              </button>
            </div>

            {this.state.error && (
              <details className="text-left bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl p-3 text-[11px] font-mono text-[var(--fg-muted)] overflow-auto max-h-40">
                <summary className="font-bold cursor-pointer text-[var(--fg)]">
                  Detalhes Técnicos do Erro
                </summary>
                <div className="mt-2 text-rose-600 dark:text-rose-400 whitespace-pre-wrap">
                  {this.state.error.toString()}
                </div>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
