'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useDb } from '../../context/DbContext';
import { Users, MailPlus, Trash2, Copy, Clock, CheckCircle2, RefreshCw } from 'lucide-react';
import { Button, Badge, Card, EmptyState } from '../ui';
import { toast } from '../Toast';
import { formatDateBR } from '../../utils/date';
import { safeStorage } from '../../utils/storage';

interface InvitationRecord {
  id: string;
  tenant_id: string;
  atelier_id: string | null;
  email: string;
  role: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrador',
  manager: 'Gestor de Ateliê',
  seller: 'Comercial / Vendas',
  artisan: 'Artesão / Produção',
  stockist: 'Estoquista',
  viewer: 'Visualizador',
};

const inputClass =
  'w-full px-3.5 py-2.5 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] text-xs font-medium focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--focus-ring)]';

export const TeamInvitationsTab: React.FC = () => {
  const { users, currentTenant, ateliers, settings } = useDb();
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [source, setSource] = useState<string>('loading');
  const [loading, setLoading] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('artisan');
  const [inviteAtelierId, setInviteAtelierId] = useState('');
  const [sending, setSending] = useState(false);
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);

  const getAuthHeaders = useCallback((): Record<string, string> => {
    const token = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token');
    return {
      'Content-Type': 'application/json',
      'x-tenant-id': currentTenant?.id || 'tenant_atelie_sagrado',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [currentTenant?.id]);

  const loadInvitations = useCallback(async () => {
    if (!currentTenant?.id) return;
    setLoading(true);
    try {
      const res = await fetch('/api/invitations', {
        headers: getAuthHeaders(),
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok) {
        setInvitations(data.invitations || []);
        setSource(data.source || 'supabase');
      } else {
        setSource('error');
      }
    } catch {
      setSource('error');
    } finally {
      setLoading(false);
    }
  }, [currentTenant?.id, getAuthHeaders]);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !currentTenant?.id) return;
    setSending(true);
    setLastInviteLink(null);
    try {
      const res = await fetch('/api/invitations', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          atelierId: inviteAtelierId || null,
          email: inviteEmail.trim(),
          role: inviteRole,
          companyName: settings?.nomeFantasia || currentTenant.name || 'MIRADO',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error('Convite não enviado', data.error || 'Verifique a configuração do Supabase.');
        return;
      }
      setInviteEmail('');
      setLastInviteLink(data.inviteLink || null);
      toast.success('Convite enviado', 'Um link seguro válido por 7 dias foi gerado.');
      loadInvitations();
    } catch {
      toast.error('Erro de conexão', 'Não foi possível enviar o convite agora.');
    } finally {
      setSending(false);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      const res = await fetch(`/api/invitations?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        toast.error('Erro', 'Não foi possível revogar o convite.');
        return;
      }
      toast.success('Convite revogado', 'O link não poderá mais ser utilizado.');
      loadInvitations();
    } catch {
      toast.error('Erro', 'Falha ao comunicar com o servidor.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold text-[var(--fg)]">Equipe &amp; Convites</h3>
        <p className="text-xs text-[var(--fg-muted)] mt-0.5">
          Visualize os colaboradores ativos e envie convites seguros por e-mail com perfil de acesso definido.
        </p>
      </div>

      {/* Enviar Novo Convite */}
      <Card padding="md" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MailPlus size={16} className="text-[var(--primary)]" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg)]">
              Convidar Colaborador
            </h4>
          </div>
          {source === 'unconfigured' && (
            <Badge variant="warning">Supabase não configurado</Badge>
          )}
        </div>

        <form onSubmit={handleSendInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="email@exemplo.com.br"
              className={inputClass}
              required
            />
          </div>
          <div className="sm:col-span-3">
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className={inputClass}
            >
              {Object.entries(ROLE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <select
              value={inviteAtelierId}
              onChange={(e) => setInviteAtelierId(e.target.value)}
              className={inputClass}
            >
              <option value="">Todos</option>
              {ateliers.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              className="w-full h-full min-h-[38px]"
              disabled={sending}
            >
              {sending ? 'Enviando...' : 'Convidar'}
            </Button>
          </div>
        </form>

        {lastInviteLink && (
          <div className="p-3 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary-soft-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="truncate text-[var(--fg)] font-mono">{lastInviteLink}</span>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Copy size={12} />}
              onClick={() => {
                navigator.clipboard?.writeText(lastInviteLink);
                toast.success('Link copiado', 'Compartilhe o link com o colaborador.');
              }}
            >
              Copiar link
            </Button>
          </div>
        )}
      </Card>

      {/* Convites Pendentes / Histórico */}
      <Card padding="md" className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg)]">
            Convites Enviados ({invitations.length})
          </h4>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<RefreshCw size={12} className={loading ? 'animate-spin' : ''} />}
            onClick={loadInvitations}
          >
            Atualizar
          </Button>
        </div>

        {invitations.length === 0 ? (
          <p className="text-xs text-[var(--fg-muted)] py-4 text-center">
            {source === 'unconfigured'
              ? 'Configure SUPABASE_SERVICE_ROLE_KEY no servidor para persistir e disparar convites.'
              : 'Nenhum convite registrado para esta empresa ainda.'}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {invitations.map((inv) => {
              const accepted = Boolean(inv.accepted_at);
              return (
                <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--fg)] truncate">{inv.email}</p>
                    <p className="text-[11px] text-[var(--fg-muted)]">
                      {ROLE_LABELS[inv.role] || inv.role} · Expira em {formatDateBR(inv.expires_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {accepted ? (
                      <Badge variant="success">
                        <CheckCircle2 size={11} className="mr-1" /> Aceito
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        <Clock size={11} className="mr-1" /> Pendente
                      </Badge>
                    )}
                    {!accepted && (
                      <button
                        type="button"
                        onClick={() => handleRevoke(inv.id)}
                        className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title="Revogar convite"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Equipe Atual */}
      <Card padding="md" className="space-y-3">
        <div className="flex items-center gap-2">
          <Users size={16} className="text-[var(--primary)]" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg)]">
            Usuários da Organização ({users.length})
          </h4>
        </div>

        {users.length === 0 ? (
          <EmptyState
            icon={<Users size={22} />}
            title="Nenhum usuário listado"
            description="Os membros da equipe aparecerão aqui assim que forem cadastrados."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {users.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--fg)] truncate">{u.name}</p>
                  <p className="text-[11px] text-[var(--fg-muted)] truncate">{u.email}</p>
                </div>
                <Badge variant="neutral">{u.role || 'Operador'}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
