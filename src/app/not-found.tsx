import Link from 'next/link';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--fg)] p-6">
      <div className="w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-xl space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center mx-auto">
          <Compass size={22} />
        </div>
        <h1 className="text-xl font-bold">Página não encontrada</h1>
        <p className="text-xs text-[var(--fg-muted)]">
          O endereço acessado não existe ou foi movido. Retorne ao painel do MIRADO para continuar.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90"
        >
          Voltar ao MIRADO
        </Link>
      </div>
    </div>
  );
}
