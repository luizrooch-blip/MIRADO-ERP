'use client';

import React, { useState } from 'react';
import { Lock, Mail, Phone, User, X } from 'lucide-react';
import type { StudioClientAccount } from '../../types/studio';

interface StudioClientAuthModalProps {
  open: boolean;
  tenantId: string;
  atelierName: string;
  onClose: () => void;
  onAuthenticated: (token: string, client: StudioClientAccount) => void;
}

export function StudioClientAuthModal({
  open,
  tenantId,
  atelierName,
  onClose,
  onAuthenticated,
}: StudioClientAuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/studio/auth/login' : '/api/studio/auth/register';
      const payload =
        mode === 'login'
          ? { email, password, tenantId }
          : { name, email, phone, password, tenantId };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Não foi possível concluir a autenticação.');
        return;
      }
      onAuthenticated(data.token, data.client);
      onClose();
    } catch {
      setError('Falha de conexão com o servidor do ateliê.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[24px] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-elevated)] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border)]">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[var(--fg)]">
              {mode === 'login' ? 'Acessar Minha Conta' : 'Criar Conta no Studio'}
            </h2>
            <p className="text-xs text-[var(--fg-muted)]">{atelierName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-[var(--secondary)] text-[var(--secondary-foreground)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              Já tenho conta
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-[var(--secondary)] text-[var(--secondary-foreground)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              Novo cadastro
            </button>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">Nome completo</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Maria Clara"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-sm text-[var(--fg)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">WhatsApp / Telefone</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-sm text-[var(--fg)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">E-mail</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-sm text-[var(--fg)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">Senha</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-sm text-[var(--fg)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading
              ? 'Processando...'
              : mode === 'login'
              ? 'Entrar no Studio'
              : 'Criar Conta & Salvar Criações'}
          </button>
        </form>
      </div>
    </div>
  );
}
