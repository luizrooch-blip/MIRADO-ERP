'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Layers,
  Package,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  Settings,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useDb } from '../context/DbContext';
import { safeStorage } from '../utils/storage';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import type {
  RosaryTemplate,
  StudioBeadShape,
  StudioComponentRole,
  StudioMaterialConfig,
  StudioMaterialFinish,
  StudioRequest,
  StudioRulesConfig,
  StudioTenantConfig,
} from '../types/studio';
import {
  buildStudioCatalogMaterial,
  DEFAULT_ROSARY_TEMPLATES,
  DEFAULT_STUDIO_RULES,
} from '../lib/studio/catalogHelpers';
import { processInventoryImage, resolveCorsSafeImageUrl } from '../lib/studio/imageProcessor';
import { CircularPhotoEditorModal } from './studio/CircularPhotoEditorModal';
import { StudioColorPicker } from './studio/StudioColorPicker';
import { StudioRequestsAdminPanel } from './studio/StudioRequestsAdminPanel';
import { toast } from './Toast';
import { MotionReveal } from './ui/MotionPrimitives';
import { Card, Button, Badge, EmptyState } from './ui';

const ROLES: Array<{ id: StudioComponentRole; label: string }> = [
  { id: 'ave_maria', label: 'Conta Ave-Maria' },
  { id: 'pai_nosso', label: 'Conta Pai-Nosso' },
  { id: 'entremeio', label: 'Entremeio / Medalha' },
  { id: 'crucifixo', label: 'Crucifixo / Cruz' },
  { id: 'separador', label: 'Separador / Tulipa' },
  { id: 'fio_corrente', label: 'Fio / Corrente' },
  { id: 'embalagem', label: 'Embalagem' },
];

const FINISHES: Array<{ id: StudioMaterialFinish; label: string }> = [
  { id: 'perola', label: 'Pérola' },
  { id: 'cristal', label: 'Cristal' },
  { id: 'metal_dourado', label: 'Metal Dourado' },
  { id: 'metal_prata', label: 'Metal Prata / Níquel' },
  { id: 'metal_envelhecido', label: 'Ouro Velho / Bronze' },
  { id: 'madeira', label: 'Madeira Nobre' },
  { id: 'pedra_natural', label: 'Pedra Natural' },
  { id: 'resina', label: 'Resina' },
  { id: 'cordao', label: 'Cordão / Fio' },
  { id: 'corrente', label: 'Corrente Metálica' },
];

const SHAPES: Array<{ id: StudioBeadShape; label: string }> = [
  { id: 'sphere', label: 'Circular / Esfera' },
  { id: 'faceted', label: 'Facetada' },
  { id: 'baroque', label: 'Barroca' },
  { id: 'oval', label: 'Oval' },
  { id: 'cylinder', label: 'Cilíndrica' },
  { id: 'rondelle', label: 'Rondel / Tulipa' },
  { id: 'medal', label: 'Medalha / Entremeio' },
  { id: 'cross', label: 'Crucifixo' },
  { id: 'cord', label: 'Fio / Corrente' },
];

interface AdminInventoryRow {
  id: string;
  code: string;
  name: string;
  category: string;
  quantity: number;
  available: number;
  unit: string;
  status: string;
  imageUrl?: string;
  studioConfig: StudioMaterialConfig;
}

const inputCompactClass =
  'w-full px-2.5 py-1.5 rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] text-xs focus:outline-hidden focus:ring-2 focus:ring-[var(--focus-ring)] focus:border-[var(--primary)]';

export function StudioAdminView({ onNavigate }: { onNavigate?: (view: string) => void }) {
  const { currentTenant, inventory, settings } = useDb();
  const currentTenantId = currentTenant?.id || 'tenant_atelie_sagrado';

  const [tab, setTab] = useState<'requests' | 'models' | 'materials' | 'rules' | 'share'>('requests');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processingBatch, setProcessingBatch] = useState(false);
  const [photoEditRow, setPhotoEditRow] = useState<AdminInventoryRow | null>(null);

  const [config, setConfig] = useState<StudioTenantConfig>({
    materials: {},
    templates: DEFAULT_ROSARY_TEMPLATES,
    rules: DEFAULT_STUDIO_RULES,
  });
  const [adminInventory, setAdminInventory] = useState<AdminInventoryRow[]>([]);
  const [requests, setRequests] = useState<StudioRequest[]>([]);
  const [requestCounts, setRequestCounts] = useState<Record<string, number>>({});
  const [copiedLink, setCopiedLink] = useState(false);
  const [dirtyMaterialIds, setDirtyMaterialIds] = useState<string[]>([]);
  const saveTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const timers = saveTimersRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const getHeaders = useCallback(() => {
    const rawJwt = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token') || '';
    const isJwt = rawJwt.split('.').length === 3;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-tenant-id': currentTenantId,
    };
    if (isJwt) headers.Authorization = `Bearer ${rawJwt}`;
    return headers;
  }, [currentTenantId]);

  const buildAuthHeaders = useCallback(async () => {
    const headers = getHeaders();
    if (headers.Authorization) return headers;
    try {
      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        const token = data?.session?.access_token;
        if (token) headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Cookie fallback handled server-side by authenticateRequestAsync
    }
    return headers;
  }, [getHeaders]);

  const buildLocalRows = useCallback(
    (sourceConfig: StudioTenantConfig): AdminInventoryRow[] =>
      inventory
        .filter((item) => item && !item.isDeleted && (!item.tenantId || item.tenantId === currentTenantId))
        .map((item) => {
          const available = Math.max(0, Number(item.quantity ?? 0) - Number(item.reserved ?? 0));
          const cfg = sourceConfig.materials[item.id];
          const preview = buildStudioCatalogMaterial(
            item,
            cfg,
            available,
            { ...sourceConfig.rules, showPrices: false },
            settings
          );
          return {
            id: item.id,
            code: item.code || '',
            name: item.name,
            category: item.category || '',
            quantity: Number(item.quantity ?? 0),
            available,
            unit: item.stockUnit || item.unit || 'un',
            status: item.status || 'active',
            imageUrl: item.imageUrl,
            studioConfig: cfg || {
              inventoryId: item.id,
              enabled: item.status !== 'inactive',
              role: preview.role,
              displayName: preview.displayName,
              colorName: preview.colorName,
              hexColor: preview.hexColor,
              finish: preview.finish,
              beadSizeMm: preview.beadSizeMm,
              shape: preview.shape,
              updatedAt: new Date().toISOString(),
            },
          };
        }),
    [inventory, currentTenantId, settings]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await buildAuthHeaders();
      const localActive = inventory.filter(
        (i) => i && !i.isDeleted && (!i.tenantId || i.tenantId === currentTenantId)
      );
      if (localActive.length > 0) {
        await fetch('/api/studio/admin/sync', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify({ inventory: localActive, settings }),
        }).catch(() => {});
      }

      const [adminRes, reqRes] = await Promise.all([
        fetch('/api/studio/admin', { headers, credentials: 'include', cache: 'no-store' }),
        fetch('/api/studio/requests', { headers, credentials: 'include', cache: 'no-store' }),
      ]);

      if (adminRes.ok) {
        const data = await adminRes.json();
        const nextCfg: StudioTenantConfig = data.config || {
          materials: {},
          templates: DEFAULT_ROSARY_TEMPLATES,
          rules: DEFAULT_STUDIO_RULES,
        };
        setConfig(nextCfg);
        setAdminInventory(
          Array.isArray(data.inventory) && data.inventory.length > 0
            ? data.inventory
            : buildLocalRows(nextCfg)
        );
      } else {
        setAdminInventory(buildLocalRows(config));
      }

      if (reqRes.ok) {
        const rData = await reqRes.json();
        setRequests(Array.isArray(rData.requests) ? rData.requests : []);
        setRequestCounts(rData.counts || {});
      }
    } catch {
      setAdminInventory(buildLocalRows(config));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getHeaders, currentTenantId, inventory.length]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUpdateMaterial = async (
    row: AdminInventoryRow,
    patch: Partial<StudioMaterialConfig>,
    options?: { stageOnly?: boolean; silent?: boolean }
  ) => {
    const existingRow = adminInventory.find((item) => item.id === row.id) || row;
    const updatedCfg: StudioMaterialConfig = {
      ...existingRow.studioConfig,
      ...patch,
      inventoryId: row.id,
      updatedAt: new Date().toISOString(),
    };
    setAdminInventory((prev) =>
      prev.map((item) => (item.id === row.id ? { ...item, studioConfig: updatedCfg } : item))
    );
    setDirtyMaterialIds((prev) => (prev.includes(row.id) ? prev : [...prev, row.id]));

    if (options?.stageOnly) {
      return;
    }

    try {
      const headers = await buildAuthHeaders();
      const res = await fetch('/api/studio/admin', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({ materialUpdate: updatedCfg }),
      });
      if (res.ok) {
        setDirtyMaterialIds((prev) => prev.filter((id) => id !== row.id));
        if (!options?.silent) {
          toast.success('Material salvo', `${row.name} atualizado no Studio 2D.`);
        }
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error('Erro ao salvar', err.message || err.error || 'Não foi possível atualizar o material.');
      }
    } catch {
      toast.error('Erro', 'Não foi possível atualizar o material.');
    }
  };

  const syncInventoryWithServer = useCallback(async () => {
    const headers = await buildAuthHeaders();
    const localActive = inventory.filter(
      (i) => i && !i.isDeleted && (!i.tenantId || i.tenantId === currentTenantId)
    );
    if (localActive.length > 0) {
      await fetch('/api/studio/admin/sync', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ inventory: localActive, settings }),
      }).catch(() => {});
    }
  }, [inventory, currentTenantId, buildAuthHeaders, settings]);

  const handleSaveAndSyncMaterials = async () => {
    Object.values(saveTimersRef.current).forEach((id) => window.clearTimeout(id));
    saveTimersRef.current = {};

    setSaving(true);
    try {
      const headers = await buildAuthHeaders();
      const nextMaterials: Record<string, StudioMaterialConfig> = { ...config.materials };
      const nowIso = new Date().toISOString();
      adminInventory.forEach((row) => {
        nextMaterials[row.id] = {
          ...row.studioConfig,
          inventoryId: row.id,
          updatedAt: nowIso,
        };
      });

      const res = await fetch('/api/studio/admin', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({ materials: nextMaterials }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(
          'Erro ao salvar',
          err.message || err.error || 'Não foi possível gravar as alterações dos materiais.'
        );
        return;
      }

      const data = await res.json();
      if (data.config) {
        setConfig(data.config);
      }

      await syncInventoryWithServer();
      setDirtyMaterialIds([]);
      toast.success(
        'Salvo e sincronizado',
        `${adminInventory.length} material(is) salvos e publicados no Studio 2D.`
      );
    } catch {
      toast.error('Erro', 'Falha de conexão ao salvar e sincronizar.');
    } finally {
      setSaving(false);
    }
  };

  const handleBatchCircular = async () => {
    const targets = adminInventory.filter(
      (r) => r.imageUrl && !r.studioConfig.useSolidColor && !r.studioConfig.cutoutDataUrl
    );
    if (targets.length === 0) {
      toast.info('Tudo atualizado', 'Todos os insumos com foto já possuem versão ajustada.');
      return;
    }
    setProcessingBatch(true);
    let ok = 0;
    for (const row of targets) {
      const isBead = row.studioConfig.role === 'ave_maria' || row.studioConfig.role === 'pai_nosso';
      try {
        const res = await processInventoryImage(row.imageUrl!, {
          maxSize: isBead ? 256 : 360,
          circularForBead: isBead,
        });
        await handleUpdateMaterial(row, {
          cutoutDataUrl: res.cutoutDataUrl,
          hexColor: row.studioConfig.hexColor || res.dominantHex,
        });
        ok++;
      } catch {
        // continue
      }
    }
    setProcessingBatch(false);
    toast.success('Fotos processadas', `${ok} fotografia(s) ajustada(s) proporcionalmente.`);
  };

  const handleSaveRulesAndTemplates = async (
    nextTemplates: RosaryTemplate[],
    nextRules: StudioRulesConfig
  ) => {
    setSaving(true);
    try {
      const ordered = nextTemplates.map((t, i) => ({
        ...t,
        sortOrder: i + 1,
        updatedAt: new Date().toISOString(),
      }));
      const headers = await buildAuthHeaders();
      const res = await fetch('/api/studio/admin', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({ templates: ordered, rules: { ...nextRules, showPrices: false } }),
      });
      if (res.ok) {
        const data = await res.json();
        setConfig(data.config);
        await syncInventoryWithServer();
        toast.success('Salvo e sincronizado', 'Modelos, regras e catálogo do Studio 2D atualizados.');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error('Erro ao salvar', err.message || err.error || 'Não foi possível salvar configurações.');
      }
    } catch {
      toast.error('Erro', 'Não foi possível salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  const moveTemplate = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= config.templates.length) return;
    const copy = [...config.templates];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setConfig((prev) => ({ ...prev, templates: copy }));
  };

  const duplicateTemplate = (tpl: RosaryTemplate) => {
    const dup: RosaryTemplate = {
      ...tpl,
      id: 'tpl_' + Date.now(),
      name: `${tpl.name} (Cópia)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setConfig((prev) => ({ ...prev, templates: [...prev.templates, dup] }));
  };

  const deleteTemplate = (id: string) => {
    if (config.templates.length <= 1) {
      toast.warning('Atenção', 'Mantenha ao menos 1 modelo estrutural cadastrado.');
      return;
    }
    setConfig((prev) => ({ ...prev, templates: prev.templates.filter((t) => t.id !== id) }));
  };

  const pendingCount = requestCounts.pendente_avaliacao || 0;
  const studioUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/studio?tenant=${encodeURIComponent(currentTenantId)}`
      : `/studio?tenant=${encodeURIComponent(currentTenantId)}`;

  return (
    <div className="space-y-6 pb-12 font-sans">
      <MotionReveal blur>
        <Card padding="lg" className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary-soft-border)] text-[var(--primary)] flex items-center justify-center shrink-0">
                <Wand2 className="w-4 h-4" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--fg)]">
                Studio 2D · Central Comercial &amp; Modelos
              </h1>
            </div>
            <p className="text-[13px] text-[var(--fg-muted)]">
              Receba propostas dos clientes, avalie custos reais, converta em orçamentos e gerencie modelos estruturais e fotos circulares.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Button variant="outline" size="sm" onClick={loadAll} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
              Atualizar
            </Button>
            <a
              href={`/studio?tenant=${encodeURIComponent(currentTenantId)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Abrir Studio do Cliente
            </a>
          </div>
        </Card>
      </MotionReveal>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-[var(--surface-subtle)] border border-[var(--border)] p-1.5 rounded-2xl">
        {[
          { id: 'requests', label: `Solicitações`, icon: FileText, badge: pendingCount },
          { id: 'models', label: `Modelos (${config.templates.length})`, icon: Layers },
          { id: 'materials', label: 'Materiais & Fotos', icon: Package },
          { id: 'rules', label: 'Regras', icon: Settings },
          { id: 'share', label: 'Link Externo', icon: ExternalLink },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`shrink-0 whitespace-nowrap h-9 inline-flex items-center gap-2 px-3.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold leading-none ${
                    active ? 'bg-white text-[var(--primary)]' : 'bg-amber-500 text-white'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card padding="lg" className="text-center text-xs text-[var(--fg-muted)] py-12">
          Carregando dados do Studio 2D…
        </Card>
      ) : tab === 'requests' ? (
        <StudioRequestsAdminPanel
          requests={requests}
          counts={requestCounts}
          inventory={inventory}
          settings={settings}
          getHeaders={getHeaders}
          onReload={loadAll}
          onNavigate={onNavigate}
        />
      ) : tab === 'models' ? (
        <div className="space-y-4">
          <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--fg-muted)]">
              Crie, edite, duplique, reordene ou desative modelos sem mexer em código.
            </p>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => {
                const novo: RosaryTemplate = {
                  id: 'tpl_' + Date.now(),
                  name: 'Novo Modelo',
                  subtitle: '5 Mistérios · Personalizável',
                  category: 'Terços',
                  description: '',
                  decadesCount: 5,
                  avePerDecade: 10,
                  stemAveCount: 3,
                  stemPaiCount: 2,
                  includeSpacers: false,
                  cordMetersPerUnit: 1.8,
                  estimatedMinutes: 45,
                  constructionMode: 'chain',
                  lossPercent: 3,
                  allowClientPhoto: true,
                  enabled: true,
                  createdAt: new Date().toISOString(),
                };
                setConfig((prev) => ({ ...prev, templates: [...prev.templates, novo] }));
              }}
            >
              Novo Modelo
            </Button>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {config.templates.map((tpl, idx) => (
              <Card key={tpl.id} padding="md" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={tpl.name}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        templates: prev.templates.map((t) => (t.id === tpl.id ? { ...t, name: e.target.value } : t)),
                      }))
                    }
                    className="font-bold text-sm text-[var(--fg)] bg-transparent border-b border-transparent focus:border-[var(--primary)] focus:outline-none flex-1"
                  />
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => moveTemplate(idx, -1)} className="p-1 rounded hover:bg-[var(--surface-hover)]" title="Subir">
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => moveTemplate(idx, 1)} className="p-1 rounded hover:bg-[var(--surface-hover)]" title="Descer">
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => duplicateTemplate(tpl)} className="p-1 rounded hover:bg-[var(--surface-hover)]" title="Duplicar">
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => deleteTemplate(tpl.id)} className="p-1 rounded text-rose-500 hover:bg-rose-50" title="Excluir">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[11px] text-[var(--fg-muted)] mb-1">Categoria</label>
                    <input
                      type="text"
                      value={tpl.category || 'Terços'}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          templates: prev.templates.map((t) => (t.id === tpl.id ? { ...t, category: e.target.value } : t)),
                        }))
                      }
                      className={inputCompactClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--fg-muted)] mb-1">Montagem padrão</label>
                    <select
                      value={tpl.constructionMode || 'chain'}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          templates: prev.templates.map((t) =>
                            t.id === tpl.id ? { ...t, constructionMode: e.target.value as 'wired' | 'chain' | 'cord' } : t
                          ),
                        }))
                      }
                      className={inputCompactClass}
                    >
                      <option value="chain">Corrente</option>
                      <option value="wired">Aramado</option>
                      <option value="cord">Cordão</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <label className="block text-[11px] text-[var(--fg-muted)] mb-1">Dezenas</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={tpl.decadesCount}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          templates: prev.templates.map((t) =>
                            t.id === tpl.id ? { ...t, decadesCount: Number(e.target.value) || 5 } : t
                          ),
                        }))
                      }
                      className={`${inputCompactClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--fg-muted)] mb-1">Fio (m)</label>
                    <input
                      type="number"
                      step={0.1}
                      min={0.2}
                      value={tpl.cordMetersPerUnit}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          templates: prev.templates.map((t) =>
                            t.id === tpl.id ? { ...t, cordMetersPerUnit: Number(e.target.value) || 1.8 } : t
                          ),
                        }))
                      }
                      className={`${inputCompactClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--fg-muted)] mb-1">Perda (%)</label>
                    <input
                      type="number"
                      step={0.5}
                      min={0}
                      max={40}
                      value={tpl.lossPercent ?? 3}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          templates: prev.templates.map((t) =>
                            t.id === tpl.id ? { ...t, lossPercent: Number(e.target.value) || 0 } : t
                          ),
                        }))
                      }
                      className={`${inputCompactClass} font-mono`}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tpl.enabled !== false}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          templates: prev.templates.map((t) => (t.id === tpl.id ? { ...t, enabled: e.target.checked } : t)),
                        }))
                      }
                    />
                    Publicar no Studio
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tpl.allowClientPhoto !== false}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          templates: prev.templates.map((t) => (t.id === tpl.id ? { ...t, allowClientPhoto: e.target.checked } : t)),
                        }))
                      }
                    />
                    Permitir foto do cliente
                  </label>
                </div>
              </Card>
            ))}
          </div>

          <div className="flex justify-end">
            <Button
              variant="primary"
              isLoading={saving}
              leftIcon={<Save className="w-3.5 h-3.5" />}
              onClick={() => handleSaveRulesAndTemplates(config.templates, config.rules)}
            >
              Salvar e Sincronizar Modelos
            </Button>
          </div>
        </div>
      ) : tab === 'materials' ? (
        <div className="space-y-4">
          <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--fg-muted)]">
              <span>
                <strong className="text-[var(--fg)] font-mono">{adminInventory.length}</strong> materiais vinculados diretamente ao Estoque de Insumos (sem cadastro duplicado).
              </span>
              {dirtyMaterialIds.length > 0 && (
                <Badge variant="warning" size="sm">
                  {dirtyMaterialIds.length} alteração(ões) não salva(s)
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="subtle"
                size="sm"
                isLoading={processingBatch}
                leftIcon={<Scissors className="w-3.5 h-3.5" />}
                onClick={handleBatchCircular}
              >
                Ajustar Fotos em Lote
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={saving}
                leftIcon={<Save className="w-3.5 h-3.5" />}
                onClick={handleSaveAndSyncMaterials}
              >
                {dirtyMaterialIds.length > 0
                  ? `Salvar e Sincronizar (${dirtyMaterialIds.length})`
                  : 'Salvar e Sincronizar'}
              </Button>
            </div>
          </Card>

          {adminInventory.length === 0 ? (
            <EmptyState
              icon={<Package size={26} />}
              title="Nenhum insumo cadastrado"
              description="Cadastre materiais no módulo Estoque para publicá-los no Studio 2D."
            />
          ) : (
            <div className="space-y-3">
              {adminInventory.map((row) => {
                const cfg = row.studioConfig;
                const isBead = cfg.role === 'ave_maria' || cfg.role === 'pai_nosso';
                const useSolid = Boolean(cfg.useSolidColor || !row.imageUrl);
                const isDirty = dirtyMaterialIds.includes(row.id);
                const solidHex = cfg.hexColor || '#D4A039';
                const thumb = useSolid
                  ? ''
                  : cfg.cutoutDataUrl || resolveCorsSafeImageUrl(row.imageUrl || '');
                return (
                  <Card
                    key={row.id}
                    padding="sm"
                    className={`space-y-3 transition-shadow ${
                      isDirty ? 'ring-1 ring-[var(--primary)]/50' : ''
                    }`}
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                      <div className="lg:col-span-4 flex items-center gap-3 min-w-0">
                        <div
                          className={`w-14 h-14 bg-[#F8F9FB] border border-[var(--border)] shrink-0 overflow-hidden flex items-center justify-center ${
                            isBead ? 'rounded-full p-0.5' : 'rounded-xl p-1'
                          }`}
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={row.name}
                              className={`w-full h-full ${isBead ? 'object-cover rounded-full' : 'object-contain'}`}
                            />
                          ) : (
                            <span
                              className={`border border-black/15 shadow-inner ${
                                cfg.role === 'fio_corrente'
                                  ? 'w-10 h-2.5 rounded-full'
                                  : isBead
                                  ? 'w-11 h-11 rounded-full'
                                  : 'w-9 h-9 rounded-lg'
                              }`}
                              style={{
                                background: `radial-gradient(circle at 32% 30%, #FFFFFF55, ${solidHex} 45%, #00000044 100%)`,
                                backgroundColor: solidHex,
                              }}
                              title={cfg.colorName || solidHex}
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[var(--fg)] truncate">{row.name}</p>
                          <p className="text-[11px] text-[var(--fg-muted)] font-mono">
                            {row.code} · Disp: {row.available} {row.unit}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-1.5">
                            <label className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cfg.enabled !== false}
                                onChange={(e) => handleUpdateMaterial(row, { enabled: e.target.checked }, { stageOnly: true })}
                              />
                              Publicar
                            </label>

                            {/* Visual representation selector: Photo vs Solid Color */}
                            <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[10.5px] font-semibold">
                              <button
                                type="button"
                                disabled={!row.imageUrl}
                                onClick={() => handleUpdateMaterial(row, { useSolidColor: false }, { stageOnly: true })}
                                title={row.imageUrl ? 'Usar foto do insumo' : 'Adicione uma foto no Estoque para usar esta opção'}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors ${
                                  !useSolid
                                    ? 'bg-[var(--surface)] text-[var(--fg)] shadow-2xs'
                                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-40'
                                } cursor-pointer disabled:cursor-not-allowed`}
                              >
                                <ImageIcon className="w-3 h-3" />
                                Foto
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateMaterial(
                                    row,
                                    {
                                      useSolidColor: true,
                                      hexColor: solidHex,
                                    },
                                    { stageOnly: true }
                                  )
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                  useSolid
                                    ? 'bg-[var(--surface)] text-[var(--fg)] shadow-2xs'
                                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                                }`}
                              >
                                <Palette className="w-3 h-3" />
                                Cor
                              </button>
                            </div>

                            {row.imageUrl && !useSolid && (
                              <button
                                type="button"
                                onClick={() => setPhotoEditRow(row)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--primary)] hover:underline cursor-pointer"
                              >
                                <Scissors className="w-3 h-3" />
                                Ajustar foto
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <select
                          value={cfg.role}
                          onChange={(e) => handleUpdateMaterial(row, { role: e.target.value as StudioComponentRole }, { stageOnly: true })}
                          className={inputCompactClass}
                        >
                          {ROLES.map((r) => (
                            <option key={r.id} value={r.id}>{r.label}</option>
                          ))}
                        </select>
                        <select
                          value={cfg.finish}
                          onChange={(e) => handleUpdateMaterial(row, { finish: e.target.value as StudioMaterialFinish }, { stageOnly: true })}
                          className={inputCompactClass}
                        >
                          {FINISHES.map((f) => (
                            <option key={f.id} value={f.id}>{f.label}</option>
                          ))}
                        </select>
                        <select
                          value={cfg.shape || 'sphere'}
                          onChange={(e) => handleUpdateMaterial(row, { shape: e.target.value as StudioBeadShape }, { stageOnly: true })}
                          className={inputCompactClass}
                        >
                          {SHAPES.map((s) => (
                            <option key={s.id} value={s.id}>{s.label}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={2}
                          max={80}
                          value={cfg.beadSizeMm || 8}
                          onChange={(e) => handleUpdateMaterial(row, { beadSizeMm: Number(e.target.value) || 8 }, { stageOnly: true })}
                          className={`${inputCompactClass} font-mono`}
                        />
                      </div>
                    </div>

                    {useSolid && (
                      <div className="pt-2.5 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 -mx-3 -mb-3 px-3 py-2.5 rounded-b-xl">
                        <StudioColorPicker
                          compact
                          label="Cor sólida (código hex, canetinha ou puxar da foto cadastrada)"
                          value={solidHex}
                          colorName={cfg.colorName}
                          sampleImageUrl={row.imageUrl}
                          onChange={(hex) =>
                            handleUpdateMaterial(
                              row,
                              {
                                useSolidColor: true,
                                hexColor: hex,
                              },
                              { stageOnly: true }
                            )
                          }
                          onColorNameChange={(name) =>
                            handleUpdateMaterial(row, { colorName: name }, { stageOnly: true })
                          }
                        />
                      </div>
                    )}
                  </Card>
                );
              })}

              {/* Sticky bottom Save & Sync bar when edits are staged */}
              {dirtyMaterialIds.length > 0 && (
                <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--primary-soft-border)] bg-[var(--surface)]/95 backdrop-blur-md px-4 py-3 shadow-[var(--shadow-elevated)]">
                  <span className="text-xs font-semibold text-[var(--fg)]">
                    {dirtyMaterialIds.length} material(is) com alterações pendentes
                  </span>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={saving}
                    leftIcon={<Save className="w-3.5 h-3.5" />}
                    onClick={handleSaveAndSyncMaterials}
                  >
                    Salvar e Sincronizar ({dirtyMaterialIds.length})
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : tab === 'rules' ? (
        <Card padding="lg" className="max-w-2xl space-y-4">
          <h2 className="text-base font-bold text-[var(--fg)]">Regras do Studio 2D</h2>
          <p className="text-xs text-[var(--fg-muted)]">
            Por diretriz comercial, o Studio 2D nunca exibe preços, custos ou fornecedores ao cliente final.
          </p>
          <div className="space-y-2.5 text-xs">
            {[
              { key: 'enabled', label: 'Studio 2D ativo para recebimento de propostas' },
              { key: 'allowCustomEngraving', label: 'Permitir campo de gravação / identificação' },
              { key: 'allowPerDecadeCustomization', label: 'Permitir personalizar contas individuais' },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2.5 p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean((config.rules as unknown as Record<string, unknown>)[item.key])}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      rules: { ...prev.rules, [item.key]: e.target.checked },
                    }))
                  }
                />
                <span className="font-medium text-[var(--fg-secondary)]">{item.label}</span>
              </label>
            ))}
          </div>
          <Button
            variant="primary"
            isLoading={saving}
            leftIcon={<Save className="w-3.5 h-3.5" />}
            onClick={() => handleSaveRulesAndTemplates(config.templates, config.rules)}
          >
            Salvar e Sincronizar Regras
          </Button>
        </Card>
      ) : (
        <Card padding="lg" className="max-w-2xl space-y-4">
          <h2 className="text-base font-bold text-[var(--fg)]">Link Público do Studio 2D</h2>
          <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
            Compartilhe este link com seus clientes. Eles personalizam o produto em 2D sem login e enviam a proposta com nome e WhatsApp direto para a aba <strong>Solicitações</strong>.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              readOnly
              value={studioUrl}
              className="flex-1 h-10 px-3.5 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono text-xs"
            />
            <Button
              variant="primary"
              leftIcon={copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              onClick={async () => {
                await navigator.clipboard.writeText(studioUrl).catch(() => {});
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2000);
              }}
            >
              {copiedLink ? 'Copiado' : 'Copiar Link'}
            </Button>
          </div>
        </Card>
      )}

      {photoEditRow?.imageUrl && (
        <CircularPhotoEditorModal
          open={Boolean(photoEditRow)}
          title={photoEditRow.name}
          imageUrl={photoEditRow.imageUrl}
          defaultCircular={
            photoEditRow.studioConfig.role === 'ave_maria' ||
            photoEditRow.studioConfig.role === 'pai_nosso'
          }
          onClose={() => setPhotoEditRow(null)}
          onSave={async (processedUrl, dominantHex) => {
            const target = photoEditRow;
            setPhotoEditRow(null);
            await handleUpdateMaterial(target, {
              cutoutDataUrl: processedUrl,
              useSolidColor: false,
              hexColor: target.studioConfig.hexColor || dominantHex,
            });
          }}
        />
      )}
    </div>
  );
}
