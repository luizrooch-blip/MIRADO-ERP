'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useDb } from '../../context/DbContext';
import { useAuth } from '../../hooks/useAuth';
import { Users, MailPlus, Trash2, Copy, Clock, CheckCircle2, RefreshCw, Building2 } from 'lucide-react';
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

interface TeamMemberRecord {
  id: string;
  name: string;
  email: string;
  role: string;
  roleLabel?: string;
  isOwner?: boolean;
  isActive?: boolean;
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
  const { users, currentTenant, settings } = useDb();
  const { user: authUser, session: authSession } = useAuth();
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [serverMembers, setServerMembers] = useState<TeamMemberRecord[] | null>(null);
  const [source, setSource] = useState<string>('loading');
  const hasLoadedInvitesRef = useRef(false);
  const [loading, setLoading] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('artisan');
  const [sending, setSending] = useState(false);
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);
  const [lastInviteNotice, setLastInviteNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const activeTenantId =
    authUser?.activeTenantId ||
    authUser?.tenantId ||
    currentTenant?.id ||
    safeStorage.getItem('as_active_tenant_id') ||
    'tenant_atelie_sagrado';

  const registeredCompanyName =
    settings?.nomeFantasia ||
    settings?.companyName ||
    currentTenant?.nomeFantasia ||
    currentTenant?.name ||
    'Meu Ateliê';

  const getAuthHeaders = useCallback((): Record<string, string> => {
    const token =
      authSession?.accessToken ||
      safeStorage.getItem('as_jwt') ||
      safeStorage.getItem('as_access_token');
    return {
      'Content-Type': 'application/json',
      'x-tenant-id': activeTenantId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [authSession?.accessToken, activeTenantId]);

  const loadInvitations = useCallback(async () => {
    if (!activeTenantId) return;
    if (!hasLoadedInvitesRef.current) setLoading(true);
    try {
      const res = await fetch('/api/invitations', {
        headers: getAuthHeaders(),
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok) {
        setInvitations(data.invitations || []);
        if (Array.isArray(data.members)) {
          setServerMembers(data.members);
        }
        setSource(data.source || 'supabase');
      } else {
        setSource('error');
      }
    } catch {
      setSource('error');
    } finally {
      hasLoadedInvitesRef.current = true;
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTenantId]);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !activeTenantId) return;
    setSending(true);
    setLastInviteLink(null);
    setLastInviteNotice(null);
    try {
      const res = await fetch('/api/invitations', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
          companyName: registeredCompanyName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error('Convite não enviado', data.error || data.message || 'Verifique a configuração do Supabase.');
        return;
      }
      setInviteEmail('');
      setLastInviteLink(data.inviteLink || null);

      if (data.emailDelivered) {
        const via =
          data.emailProvider === 'supabase'
            ? 'via Supabase Auth (padrão)'
            : data.emailProvider === 'resend'
              ? 'por e-mail (Resend)'
              : '';
        setLastInviteNotice({
          ok: true,
          text: `E-mail de convite enviado ${via}. O link também pode ser copiado abaixo.`,
        });
        toast.success('Convite enviado', `E-mail disparado ${via} com link válido por 7 dias.`);
      } else {
        const reason = data.emailError
          ? data.emailError
          : 'No modo de e-mail padrão da Supabase (sem SMTP customizado), envie o link seguro abaixo ao colaborador.';
        setLastInviteNotice({
          ok: false,
          text: `Convite gravado com sucesso! ${reason} Copie e compartilhe o link seguro abaixo.`,
        });
        toast.info('Convite criado — compartilhe o link', reason);
      }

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

  const displayMembers: TeamMemberRecord[] =
    serverMembers && serverMembers.length > 0
      ? serverMembers
      : users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: String(u.role || 'viewer').toLowerCase(),
          roleLabel: u.role,
          isActive: u.isActive !== false,
        }));

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold text-[var(--fg)]">Equipe &amp; Convites</h3>
        <p className="text-xs text-[var(--fg-muted)] mt-0.5">
          Gerencie os colaboradores de <strong>{registeredCompanyName}</strong> e envie convites seguros por e-mail.
        </p>
      </div>

      {/* Enviar Novo Convite */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MailPlus size={16} className="text-[var(--primary)]" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg)]">
              Convidar Colaborador
            </h4>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] text-[11px] font-semibold text-[var(--fg-secondary)]">
            <Building2 size={12} className="text-[var(--primary)]" />
            <span>{registeredCompanyName}</span>
          </div>
        </div>

        <form onSubmit={handleSendInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="email@exemplo.com.br"
              className={inputClass}
              required
            />
          </div>
          <div className="sm:col-span-4">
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

        {lastInviteNotice && (
          <p
            className={`text-xs font-medium px-3 py-2 rounded-xl border ${
              lastInviteNotice.ok
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
            }`}
          >
            {lastInviteNotice.text}
          </p>
        )}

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
            {source === 'error'
              ? 'Não foi possível carregar os convites agora. Verifique sua sessão.'
              : `Nenhum convite registrado para ${registeredCompanyName} ainda.`}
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
            Colaboradores de {registeredCompanyName} ({displayMembers.length})
          </h4>
        </div>

        {displayMembers.length === 0 ? (
          <EmptyState
            icon={<Users size={22} />}
            title="Nenhum colaborador listado"
            description="Os membros da equipe aparecerão aqui assim que aceitarem o convite."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {displayMembers.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--fg)] truncate">{u.name}</p>
                  <p className="text-[11px] text-[var(--fg-muted)] truncate">{u.email}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {u.isActive === false && <Badge variant="warning">Suspenso</Badge>}
                  <Badge variant="neutral">
                    {u.roleLabel || ROLE_LABELS[u.role] || u.role || 'Operador'}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
