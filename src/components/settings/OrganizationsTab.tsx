'use client';

import React, { useState } from 'react';
import { useDb } from '../../context/DbContext';
import { Building2, Store, Plus, CheckCircle2, ArrowRightLeft } from 'lucide-react';
import { Button, Badge, Card, EmptyState } from '../ui';
import { toast } from '../Toast';

const inputClass =
  'w-full px-3.5 py-2.5 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] text-xs font-medium focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--focus-ring)]';

export const OrganizationsTab: React.FC = () => {
  const {
    tenants,
    currentTenant,
    switchTenant,
    createTenant,
    ateliers,
    currentAtelier,
    setCurrentAtelier,
    addAtelier,
  } = useDb();

  const [newTenantName, setNewTenantName] = useState('');
  const [newTenantDoc, setNewTenantDoc] = useState('');
  const [creatingTenant, setCreatingTenant] = useState(false);

  const [newAtelierName, setNewAtelierName] = useState('');
  const [newAtelierCity, setNewAtelierCity] = useState('');
  const [creatingAtelier, setCreatingAtelier] = useState(false);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenantName.trim()) return;
    setCreatingTenant(true);
    try {
      const slug = newTenantName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      await createTenant({
        name: newTenantName.trim(),
        slug: slug || `empresa-${Date.now()}`,
        document: newTenantDoc.trim() || undefined,
        status: 'active',
        plan: 'pro',
      } as any);
      setNewTenantName('');
      setNewTenantDoc('');
      toast.success('Empresa criada', 'A nova organização está pronta para uso.');
    } catch (err) {
      toast.error(
        'Erro ao criar empresa',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setCreatingTenant(false);
    }
  };

  const handleCreateAtelier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAtelierName.trim()) return;
    setCreatingAtelier(true);
    try {
      const res = await addAtelier({
        organizationId: currentTenant?.id || '',
        name: newAtelierName.trim(),
        code: `ATL-${String(ateliers.length + 1).padStart(2, '0')}`,
        address: newAtelierCity.trim() || undefined,
        operatorIds: [],
        isActive: true,
      });
      if (res.success) {
        setNewAtelierName('');
        setNewAtelierCity('');
        toast.success('Ateliê criado', 'Nova unidade operacional vinculada à empresa.');
      } else {
        toast.error('Erro ao criar ateliê', res.error || 'Verifique os dados e tente novamente.');
      }
    } finally {
      setCreatingAtelier(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold text-[var(--fg)]">Empresas &amp; Ateliês</h3>
        <p className="text-xs text-[var(--fg-muted)] mt-0.5">
          Gerencie múltiplas organizações, unidades produtivas e alterne o contexto operacional ativo.
        </p>
      </div>

      {/* Empresas */}
      <Card padding="md" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 size={16} className="text-[var(--primary)]" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg)]">
              Empresas ({tenants.length})
            </h4>
          </div>
          <Badge variant="info">Ativa: {currentTenant?.name || 'Padrão'}</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {tenants.map((tenant) => {
            const isActive = tenant.id === currentTenant?.id;
            return (
              <div
                key={tenant.id}
                className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                  isActive
                    ? 'bg-[var(--primary-soft)] border-[var(--primary-soft-border)]'
                    : 'bg-[var(--surface-subtle)] border-[var(--border)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--fg)] truncate">{tenant.name}</p>
                  <p className="text-[11px] text-[var(--fg-muted)] truncate">
                    {tenant.document || tenant.slug}
                  </p>
                </div>
                {isActive ? (
                  <Badge variant="success" className="shrink-0">
                    <CheckCircle2 size={11} className="mr-1" /> Ativa
                  </Badge>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<ArrowRightLeft size={12} />}
                    onClick={() => {
                      switchTenant(tenant.id);
                      toast.success('Empresa alternada', `Contexto alterado para ${tenant.name}.`);
                    }}
                  >
                    Alternar
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        <form onSubmit={handleCreateTenant} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="sm:col-span-5">
            <input
              type="text"
              value={newTenantName}
              onChange={(e) => setNewTenantName(e.target.value)}
              placeholder="Nome da nova empresa"
              className={inputClass}
              required
            />
          </div>
          <div className="sm:col-span-4">
            <input
              type="text"
              value={newTenantDoc}
              onChange={(e) => setNewTenantDoc(e.target.value)}
              placeholder="CNPJ / CPF (opcional)"
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-3">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              className="w-full h-full min-h-[38px]"
              leftIcon={<Plus size={14} />}
              disabled={creatingTenant}
            >
              {creatingTenant ? 'Criando...' : 'Nova Empresa'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Ateliês */}
      <Card padding="md" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Store size={16} className="text-[var(--primary)]" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fg)]">
              Ateliês &amp; Unidades ({ateliers.length})
            </h4>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCurrentAtelier(null)}
            disabled={!currentAtelier}
          >
            Visão Consolidada
          </Button>
        </div>

        {ateliers.length === 0 ? (
          <EmptyState
            icon={<Store size={22} />}
            title="Nenhum ateliê cadastrado ainda"
            description="Crie sua primeira unidade operacional para separar estoque, equipes e produção."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ateliers.map((atelier) => {
              const isSelected = currentAtelier?.id === atelier.id;
              return (
                <div
                  key={atelier.id}
                  className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-[var(--primary-soft)] border-[var(--primary-soft-border)]'
                      : 'bg-[var(--surface-subtle)] border-[var(--border)]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--fg)] truncate">{atelier.name}</p>
                    <p className="text-[11px] text-[var(--fg-muted)] truncate">
                      {atelier.address || atelier.code || 'Unidade operacional'}
                    </p>
                  </div>
                  <Button
                    variant={isSelected ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => {
                      setCurrentAtelier(isSelected ? null : atelier);
                      toast.info(
                        isSelected ? 'Visão Consolidada' : 'Ateliê Selecionado',
                        isSelected
                          ? 'Exibindo dados consolidados da empresa.'
                          : `Foco ativo: ${atelier.name}`
                      );
                    }}
                  >
                    {isSelected ? 'Em foco' : 'Selecionar'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={handleCreateAtelier} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="sm:col-span-5">
            <input
              type="text"
              value={newAtelierName}
              onChange={(e) => setNewAtelierName(e.target.value)}
              placeholder="Nome do novo ateliê / filial"
              className={inputClass}
              required
            />
          </div>
          <div className="sm:col-span-4">
            <input
              type="text"
              value={newAtelierCity}
              onChange={(e) => setNewAtelierCity(e.target.value)}
              placeholder="Cidade / UF (opcional)"
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-3">
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              className="w-full h-full min-h-[38px]"
              leftIcon={<Plus size={14} />}
              disabled={creatingAtelier}
            >
              {creatingAtelier ? 'Criando...' : 'Novo Ateliê'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
