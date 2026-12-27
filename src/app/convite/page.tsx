'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { MiradoLogo } from '../../components/ui/MiradoLogo';

interface InvitePreview {
  email: string;
  role: string;
  companyName: string;
  expiresAt: string;
  expired: boolean;
  accepted: boolean;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrador',
  manager: 'Gerente',
  seller: 'Comercial / Vendas',
  artisan: 'Produção / Artesão',
  stockist: 'Estoquista',
  viewer: 'Visualizador',
};

function AcceptInviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Link de convite ausente ou inválido.');
      setLoading(false);
      return;
    }
    fetch(`/api/invitations/accept?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Convite inválido.');
        setInvite(data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao validar convite.'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('A senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/invitations/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, name: name.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível aceitar o convite.');
        return;
      }
      setDone(true);
    } catch {
      setError('Falha de conexão ao aceitar o convite.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#14161F] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <MiradoLogo variant="icon" tone="dark" className="w-10 h-10 rounded-xl shadow-sm" />
            <div>
              <MiradoLogo variant="wordmark" tone="dark" className="h-4 w-auto mb-0.5" />
              <p className="text-xs text-[#6B7280]">Convite de acesso seguro ao ambiente</p>
            </div>
          </div>
        </div>

        {loading && (
          <div className="py-10 flex flex-col items-center gap-2 text-sm text-[#6B7280]">
            <Loader2 size={22} className="animate-spin text-[#2D5BE3]" />
            <span>Validando convite...</span>
          </div>
        )}

        {!loading && error && !invite && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-start gap-2.5">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!loading && invite && (invite.expired || invite.accepted) && !done && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-1">
            <p className="font-semibold">
              {invite.accepted ? 'Convite já utilizado' : 'Convite expirado'}
            </p>
            <p className="text-xs">
              {invite.accepted
                ? 'Este convite já foi aceito anteriormente. Acesse a tela de login para entrar.'
                : 'Solicite um novo link de convite ao administrador do ambiente.'}
            </p>
          </div>
        )}

        {done && (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Acesso ativado com sucesso!</p>
                <p className="text-xs mt-1">
                  Sua conta foi vinculada a <strong>{invite?.companyName}</strong>.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                router.push(
                  invite?.email
                    ? `/auth?mode=login&email=${encodeURIComponent(invite.email)}`
                    : '/auth?mode=login'
                )
              }
              className="w-full py-2.5 rounded-xl bg-[#B88E4A] text-white text-sm font-semibold hover:brightness-105 transition-all cursor-pointer"
            >
              Ir para o login
            </button>
          </div>
        )}

        {!loading && invite && !invite.expired && !invite.accepted && !done && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-xl bg-[#F8F9FB] border border-[#E5E7EB] p-3.5 text-xs space-y-1">
              <p>
                <span className="text-[#6B7280]">Ambiente:</span>{' '}
                <strong className="text-[#14161F]">{invite.companyName}</strong>
              </p>
              <p>
                <span className="text-[#6B7280]">E-mail:</span>{' '}
                <strong className="text-[#14161F]">{invite.email}</strong>
              </p>
              <p>
                <span className="text-[#6B7280]">Perfil:</span>{' '}
                <strong className="text-[#14161F]">{ROLE_LABELS[invite.role] || invite.role}</strong>
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#374151]">Seu nome completo</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ex.: Maria Oliveira"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#2D5BE3]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#374151]">Crie sua senha</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Mínimo de 8 caracteres"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#2D5BE3]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#374151]">Confirme sua senha</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Repita sua senha"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D1D5DB] text-sm focus:outline-none focus:border-[#2D5BE3]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-[#2D5BE3] text-white text-sm font-semibold hover:bg-[#2349bd] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Ativando acesso...' : 'Aceitar convite e criar acesso'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ConvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center text-sm text-[#6B7280]">
          Carregando convite...
        </div>
      }
    >
      <AcceptInviteContent />
    </Suspense>
  );
}
