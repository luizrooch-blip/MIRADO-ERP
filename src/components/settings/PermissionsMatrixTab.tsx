'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Shield, Lock, Save, UserX, UserCheck, RefreshCw } from 'lucide-react';
import {
  RBAC_ACTIONS,
  RBAC_MODULES,
  RBAC_PRESET_LABELS,
  buildRbacPresetMatrix,
  type RbacActionId,
  type RbacMatrix,
  type RbacModuleId,
  type RbacPresetId,
} from '../../domain/types/rbac';
import { safeStorage } from '../../utils/storage';
import { useDb } from '../../context/DbContext';
import { useAuth } from '../../hooks/useAuth';
import { Badge, Button, Card, EmptyState } from '../ui';
import { toast } from '../Toast';

interface TeamMemberRow {
  id: string;
  name: string;
  email: string;
  role: string;
  isOwner: boolean;
  isActive: boolean;
  rbacPreset: RbacPresetId;
  rbacMatrix: RbacMatrix;
}

export const PermissionsMatrixTab: React.FC = () => {
  const { currentTenant, users } = useDb();
  const { user: authUser, session: authSession } = useAuth();
  const [members, setMembers] = useState<TeamMemberRow[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const hasLoadedMembersRef = useRef(false);

  const activeTenantId =
    authUser?.activeTenantId ||
    authUser?.tenantId ||
    currentTenant?.id ||
    safeStorage.getItem('as_active_tenant_id') ||
    '';

  const getHeaders = useCallback(() => {
    const token =
      authSession?.accessToken ||
      safeStorage.getItem('as_jwt') ||
      safeStorage.getItem('as_access_token');
    return {
      'Content-Type': 'application/json',
      ...(activeTenantId ? { 'x-tenant-id': activeTenantId } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [authSession?.accessToken, activeTenantId]);

  const loadMembers = useCallback(async () => {
    if (!hasLoadedMembersRef.current) setLoading(true);
    try {
      const res = await fetch('/api/team/permissions', {
        headers: getHeaders(),
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        const list: TeamMemberRow[] = Array.isArray(data.members) ? data.members : [];
        setMembers(list);
        setSelectedId((curr) => (curr && list.some((m) => m.id === curr) ? curr : list[0]?.id || ''));
      } else {
        // Fallback read-only projection if server session is absent
        const fallback: TeamMemberRow[] = users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          isOwner: Boolean(u.isOwner),
          isActive: u.isActive !== false,
          rbacPreset: u.isOwner ? 'admin' : 'commercial',
          rbacMatrix: buildRbacPresetMatrix(u.isOwner ? 'admin' : 'commercial'),
        }));
        setMembers(fallback);
        setSelectedId((curr) => curr || fallback[0]?.id || '');
      }
    } catch {
      // keep existing state
    } finally {
      hasLoadedMembersRef.current = true;
      setLoading(false);
    }
  }, [activeTenantId, users]);

  useEffect(() => {
    loadMembers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTenantId]);

  const active = members.find((m) => m.id === selectedId) || null;

  const toggleCell = (mod: RbacModuleId, action: RbacActionId) => {
    if (!active || active.isOwner) return;
    setMembers((prev) =>
      prev.map((m) => {
        if (m.id !== active.id) return m;
        return {
          ...m,
          rbacPreset: 'custom',
          rbacMatrix: {
            ...m.rbacMatrix,
            [mod]: {
              ...m.rbacMatrix[mod],
              [action]: !m.rbacMatrix[mod][action],
            },
          },
        };
      })
    );
  };

  const applyPreset = (preset: RbacPresetId) => {
    if (!active || active.isOwner) return;
    setMembers((prev) =>
      prev.map((m) =>
        m.id === active.id
          ? { ...m, rbacPreset: preset, rbacMatrix: buildRbacPresetMatrix(preset) }
          : m
      )
    );
  };

  const handleSave = async () => {
    if (!active) return;
    setSaving(true);
    try {
      const res = await fetch('/api/team/permissions', {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({
          userId: active.id,
          rbacPreset: active.rbacPreset,
          rbacMatrix: active.rbacMatrix,
          isActive: active.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error('Permissão negada', data.message || 'Não foi possível salvar.');
        return;
      }
      toast.success('Permissões salvas', `Acessos atualizados para ${active.name}.`);
    } catch {
      toast.error('Erro', 'Falha de conexão ao salvar permissões.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (member: TeamMemberRow) => {
    if (member.isOwner) return;
    try {
      const res = await fetch('/api/team/permissions', {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ userId: member.id, isActive: !member.isActive }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error('Ação bloqueada', d.message || 'Erro ao alterar status.');
        return;
      }
      toast.success(
        member.isActive ? 'Acesso suspenso' : 'Acesso reativado',
        `${member.name} atualizado. Histórico preservado.`
      );
      loadMembers();
    } catch {
      toast.error('Erro', 'Falha ao atualizar membro.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--fg)]">Permissões &amp; Perfis (RBAC)</h3>
          <p className="text-xs text-[var(--fg-muted)] mt-0.5">
            Defina permissões individuais por módulo e ação. O administrador principal é protegido contra exclusão ou rebaixamento.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RefreshCw size={13} className={loading ? 'animate-spin' : ''} />}
          onClick={loadMembers}
        >
          Atualizar
        </Button>
      </div>

      {members.length === 0 ? (
        <EmptyState
          icon={<Shield size={24} />}
          title="Nenhum membro cadastrado"
          description="Convide colaboradores na aba Equipe para gerenciar suas permissões."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Member list */}
          <Card padding="sm" className="lg:col-span-4 space-y-1.5">
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className={`w-full text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                  m.id === selectedId
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                    : 'border-transparent hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--fg)] truncate">{m.name}</p>
                  <p className="text-[11px] text-[var(--fg-muted)] truncate">{m.email}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {m.isOwner && (
                    <Badge variant="primary" size="xs">
                      <Lock size={10} className="mr-0.5" /> Titular
                    </Badge>
                  )}
                  {!m.isActive && <Badge variant="danger" size="xs">Suspenso</Badge>}
                </div>
              </button>
            ))}
          </Card>

          {/* Granular Matrix */}
          {active && (
            <Card padding="md" className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
                <div>
                  <h4 className="text-sm font-bold text-[var(--fg)]">{active.name}</h4>
                  <p className="text-xs text-[var(--fg-muted)]">{active.email}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {!active.isOwner && (
                    <>
                      <select
                        value={active.rbacPreset}
                        onChange={(e) => applyPreset(e.target.value as RbacPresetId)}
                        className="h-9 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-xs font-semibold"
                      >
                        {Object.entries(RBAC_PRESET_LABELS).map(([id, label]) => (
                          <option key={id} value={id}>
                            Perfil: {label}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={active.isActive ? <UserX size={13} /> : <UserCheck size={13} />}
                        onClick={() => handleToggleActive(active)}
                      >
                        {active.isActive ? 'Suspender' : 'Reativar'}
                      </Button>
                    </>
                  )}
                  {active.isOwner && (
                    <Badge variant="primary">Administrador Principal Protegido</Badge>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--fg-muted)]">
                      <th className="text-left py-2.5 px-2 font-semibold">Módulo</th>
                      {RBAC_ACTIONS.map((a) => (
                        <th key={a.id} className="text-center py-2.5 px-2 font-semibold">
                          {a.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {RBAC_MODULES.map((mod) => (
                      <tr key={mod.id} className="hover:bg-[var(--table-hover)]">
                        <td className="py-2.5 px-2 font-semibold text-[var(--fg)]">{mod.label}</td>
                        {RBAC_ACTIONS.map((action) => (
                          <td key={action.id} className="text-center py-2.5 px-2">
                            <input
                              type="checkbox"
                              disabled={active.isOwner}
                              checked={Boolean(active.rbacMatrix?.[mod.id]?.[action.id])}
                              onChange={() => toggleCell(mod.id, action.id)}
                              className="w-4 h-4 rounded accent-[var(--primary)] cursor-pointer disabled:cursor-not-allowed"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!active.isOwner && (
                <div className="flex justify-end pt-2 border-t border-[var(--border)]">
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={saving}
                    leftIcon={<Save size={13} />}
                    onClick={handleSave}
                  >
                    Salvar Permissões
                  </Button>
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
};
