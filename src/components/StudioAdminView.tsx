'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Layers,
  Package,
  RefreshCw,
  Save,
  Settings,
  Wand2,
} from 'lucide-react';
import { useDb } from '../context/DbContext';
import { safeStorage } from '../utils/storage';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import type {
  RosaryTemplate,
  StudioMaterialConfig,
  StudioRequest,
  StudioRulesConfig,
  StudioTenantConfig,
} from '../types/studio';
import {
  buildStudioCatalogMaterial,
  DEFAULT_ROSARY_TEMPLATES,
  DEFAULT_STUDIO_RULES,
} from '../lib/studio/catalogHelpers';
import { processInventoryImage } from '../lib/studio/imageProcessor';
import { broadcastStudioCatalogUpdated } from '../lib/studio/workflow';
import { CircularPhotoEditorModal } from './studio/CircularPhotoEditorModal';
import { StudioRequestsAdminPanel } from './studio/StudioRequestsAdminPanel';
import { StudioAdminModelsTab } from './studio/StudioAdminModelsTab';
import {
  StudioAdminMaterialsTab,
  type AdminInventoryRow,
} from './studio/StudioAdminMaterialsTab';
import { toast } from './Toast';
import { MotionReveal } from './ui/MotionPrimitives';
import { Button, Card } from './ui';

export function StudioAdminView({
  onNavigate,
  initialTab,
  initialSelectedRequestId,
  initialRefreshToken,
}: {
  onNavigate?: (view: string, params?: Record<string, any>) => void;
  initialTab?: 'requests' | 'models' | 'materials' | 'rules' | 'share';
  initialSelectedRequestId?: string;
  initialRefreshToken?: number;
}) {
  const { currentTenant, inventory, settings, updateInventoryItem } = useDb();
  const currentTenantId = currentTenant?.id || 'tenant_atelie_sagrado';

  const [tab, setTab] = useState<'requests' | 'models' | 'materials' | 'rules' | 'share'>(
    initialTab || 'requests'
  );
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  // Fingerprint tracks photo/name/status/qty changes (length + head + tail for data URLs!)
  const inventoryFingerprint = React.useMemo(
    () =>
      inventory
        .filter((i) => i && !i.isDeleted && (!i.tenantId || i.tenantId === currentTenantId))
        .map((i) => {
          const img = i.imageUrl || '';
          return `${i.id}:${i.quantity}:${i.status}:${i.name}:${img.length}:${img.slice(0, 24)}:${img.slice(-24)}`;
        })
        .join('|'),
    [inventory, currentTenantId]
  );
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const hasLoadedOnceRef = useRef(false);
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
  const adminInventoryRef = useRef<AdminInventoryRow[]>([]);
  const configRef = useRef<StudioTenantConfig>(config);
  const dirtyIdsRef = useRef<string[]>([]);

  useEffect(() => {
    adminInventoryRef.current = adminInventory;
  }, [adminInventory]);
  useEffect(() => {
    configRef.current = config;
  }, [config]);
  useEffect(() => {
    dirtyIdsRef.current = dirtyMaterialIds;
  }, [dirtyMaterialIds]);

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
    if (!hasLoadedOnceRef.current) {
      setLoading(true);
    } else {
      setIsRefreshing(true);
    }
    try {
      const headers = await buildAuthHeaders();
      const localActive = inventory.filter(
        (i) => i && !i.isDeleted && (!i.tenantId || i.tenantId === currentTenantId)
      );
      const localById = new Map(localActive.map((i) => [i.id, i]));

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
        const serverRows: AdminInventoryRow[] = Array.isArray(data.inventory) ? data.inventory : [];
        const serverById = new Map(serverRows.map((r) => [r.id, r]));

        // Merge fresh photos from ERP Inventory into Central Studio and sync only missing/changed items
        const itemsToSync = localActive.filter((localItem) => {
          const srv = serverById.get(localItem.id);
          if (!srv) return true;
          const localImg = (localItem.imageUrl || '').trim();
          const srvImg = (srv.imageUrl || '').trim();
          if (localImg && localImg !== srvImg) return true;
          if (localItem.name !== srv.name || Number(localItem.quantity) !== Number(srv.quantity)) return true;
          return false;
        });

        if (itemsToSync.length > 0) {
          let syncFailures = 0;
          // Send one item at a time to avoid 413 payload errors with base64 images
          for (const item of itemsToSync) {
            const syncRes = await fetch('/api/studio/admin/sync', {
              method: 'POST',
              headers,
              credentials: 'include',
              body: JSON.stringify({ inventory: [item] }),
            }).catch(() => null);
            if (!syncRes || !syncRes.ok) syncFailures++;
          }
          if (syncFailures > 0) {
            toast.warning(
              'Aviso de sincronização',
              `Não foi possível enviar ${syncFailures} insumo(s) ao servidor. Tente novamente.`
            );
          }
        }

        const mergedBaseRows: AdminInventoryRow[] =
          serverRows.length > 0
            ? serverRows.map((srv) => {
                const localItem = localById.get(srv.id);
                const localImg = (localItem?.imageUrl || '').trim();
                const srvImg = (srv.imageUrl || '').trim();
                if (localItem && localImg && localImg !== srvImg) {
                  return {
                    ...srv,
                    name: localItem.name,
                    imageUrl: localImg,
                    studioConfig: {
                      ...srv.studioConfig,
                      // Photo changed in Estoque: discard stale cutout so new photo displays immediately
                      cutoutDataUrl: undefined,
                    },
                  };
                }
                return srv;
              })
            : buildLocalRows(nextCfg);

        // Append any newly created local items not yet returned by server
        const seenIds = new Set(mergedBaseRows.map((r) => r.id));
        const localOnlyRows = buildLocalRows(nextCfg).filter((r) => !seenIds.has(r.id));
        const incomingRows = [...localOnlyRows, ...mergedBaseRows];

        const currentDirty = new Set(dirtyIdsRef.current);
        if (currentDirty.size > 0) {
          const prevLocalById = new Map(adminInventoryRef.current.map((r) => [r.id, r]));
          setAdminInventory(
            incomingRows.map((row) =>
              currentDirty.has(row.id) && prevLocalById.has(row.id)
                ? { ...row, studioConfig: prevLocalById.get(row.id)!.studioConfig }
                : row
            )
          );
        } else {
          setAdminInventory(incomingRows);
        }
      } else {
        setAdminInventory(buildLocalRows(configRef.current));
      }

      if (reqRes.ok) {
        const rData = await reqRes.json();
        setRequests(Array.isArray(rData.requests) ? rData.requests : []);
        setRequestCounts(rData.counts || {});
      }
    } catch {
      setAdminInventory(buildLocalRows(configRef.current));
    } finally {
      hasLoadedOnceRef.current = true;
      setLoading(false);
      setIsRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getHeaders, currentTenantId, inventoryFingerprint, initialRefreshToken]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const persistMaterialConfig = useCallback(
    async (invId: string, label: string, cfgToSave: StudioMaterialConfig, silent?: boolean) => {
      try {
        const headers = await buildAuthHeaders();
        const res = await fetch('/api/studio/admin', {
          method: 'PATCH',
          headers,
          credentials: 'include',
          body: JSON.stringify({ materialUpdate: cfgToSave }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data.config) setConfig(data.config);
          setDirtyMaterialIds((prev) => prev.filter((id) => id !== invId));
          broadcastStudioCatalogUpdated(currentTenantId);
          if (!silent) {
            toast.success('Material salvo', `${label} atualizado no Studio 2D.`);
          }
        } else {
          const err = await res.json().catch(() => ({}));
          toast.error('Erro ao salvar', err.message || err.error || 'Não foi possível atualizar o material.');
        }
      } catch {
        toast.error('Erro', 'Não foi possível atualizar o material.');
      }
    },
    [buildAuthHeaders, currentTenantId]
  );

  const handleUpdateMaterial = async (
    row: AdminInventoryRow,
    patch: Partial<StudioMaterialConfig>,
    options?: { stageOnly?: boolean; debounceMs?: number; silent?: boolean }
  ) => {
    const existingRow = adminInventoryRef.current.find((item) => item.id === row.id) || row;
    const updatedCfg: StudioMaterialConfig = {
      ...existingRow.studioConfig,
      ...patch,
      inventoryId: row.id,
      updatedAt: new Date().toISOString(),
    };
    adminInventoryRef.current = adminInventoryRef.current.map((item) =>
      item.id === row.id ? { ...item, studioConfig: updatedCfg } : item
    );
    setAdminInventory((prev) =>
      prev.map((item) => (item.id === row.id ? { ...item, studioConfig: updatedCfg } : item))
    );
    setConfig((prev) => ({
      ...prev,
      materials: { ...prev.materials, [row.id]: updatedCfg },
    }));
    setDirtyMaterialIds((prev) => (prev.includes(row.id) ? prev : [...prev, row.id]));

    if (options?.stageOnly) return;

    if (saveTimersRef.current[row.id]) {
      window.clearTimeout(saveTimersRef.current[row.id]);
      delete saveTimersRef.current[row.id];
    }

    if (options?.debounceMs && options.debounceMs > 0) {
      saveTimersRef.current[row.id] = window.setTimeout(() => {
        delete saveTimersRef.current[row.id];
        const latest =
          adminInventoryRef.current.find((item) => item.id === row.id)?.studioConfig || updatedCfg;
        void persistMaterialConfig(row.id, row.name, latest, options.silent);
      }, options.debounceMs);
      return;
    }

    await persistMaterialConfig(row.id, row.name, updatedCfg, options?.silent);
  };

  const syncInventoryWithServer = useCallback(async () => {
    const headers = await buildAuthHeaders();
    const localActive = inventory.filter(
      (i) => i && !i.isDeleted && (!i.tenantId || i.tenantId === currentTenantId)
    );
    for (const item of localActive) {
      await fetch('/api/studio/admin/sync', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ inventory: [item] }),
      }).catch(() => {});
    }
    if (settings) {
      await fetch('/api/studio/admin/sync', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ settings }),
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
      adminInventoryRef.current.forEach((row) => {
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
      if (data.config) setConfig(data.config);
      await syncInventoryWithServer();
      broadcastStudioCatalogUpdated(currentTenantId);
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
        await handleUpdateMaterial(
          row,
          {
            cutoutDataUrl: res.cutoutDataUrl,
            hexColor: row.studioConfig.hexColor || res.dominantHex,
          },
          { silent: true }
        );
        ok++;
      } catch {
        // continue
      }
    }
    setProcessingBatch(false);
    toast.success('Fotos processadas', `${ok} fotografia(s) ajustada(s) proporcionalmente.`);
  };

  const handleUploadPhoto = async (row: AdminInventoryRow, dataUrl: string) => {
    const isBead = row.studioConfig.role === 'ave_maria' || row.studioConfig.role === 'pai_nosso';
    let cutoutDataUrl = '';
    let dominantHex = row.studioConfig.hexColor;
    try {
      const processed = await processInventoryImage(dataUrl, {
        maxSize: isBead ? 256 : 360,
        circularForBead: isBead,
      });
      cutoutDataUrl = processed.cutoutDataUrl;
      if (!dominantHex && processed.dominantHex) dominantHex = processed.dominantHex;
    } catch {
      // Fallback to raw uploaded photo if auto-cutout fails
    }

    // Update ERP Inventory single source of truth + local admin state immediately
    updateInventoryItem(row.id, { imageUrl: dataUrl });
    setAdminInventory((prev) =>
      prev.map((item) =>
        item.id === row.id
          ? {
              ...item,
              imageUrl: dataUrl,
              studioConfig: {
                ...item.studioConfig,
                useSolidColor: false,
                cutoutDataUrl: cutoutDataUrl || undefined,
                hexColor: dominantHex || item.studioConfig.hexColor,
                updatedAt: new Date().toISOString(),
              },
            }
          : item
      )
    );

    try {
      const headers = await buildAuthHeaders();
      const targetItem = inventory.find((i) => i.id === row.id);
      if (targetItem) {
        await fetch('/api/studio/admin/sync', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify({
            inventory: [{ ...targetItem, imageUrl: dataUrl }],
          }),
        });
      }
      const latestRow = adminInventoryRef.current.find((item) => item.id === row.id) || row;
      const nextCfg: StudioMaterialConfig = {
        ...latestRow.studioConfig,
        inventoryId: row.id,
        useSolidColor: false,
        cutoutDataUrl: cutoutDataUrl || undefined,
        hexColor: dominantHex || latestRow.studioConfig.hexColor,
        updatedAt: new Date().toISOString(),
      };
      const res = await fetch('/api/studio/admin', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({ materialUpdate: nextCfg }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.config) setConfig(data.config);
        setDirtyMaterialIds((prev) => prev.filter((id) => id !== row.id));
        broadcastStudioCatalogUpdated(currentTenantId);
        toast.success(
          'Foto atualizada!',
          `A fotografia de ${row.name} foi salva e sincronizada com o Estúdio do Cliente.`
        );
      } else {
        toast.error('Aviso', 'Foto salva localmente, mas não foi possível confirmar sincronização no servidor.');
      }
    } catch {
      toast.error('Erro', 'Não foi possível enviar a foto para o servidor.');
    }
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
        broadcastStudioCatalogUpdated(currentTenantId);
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

  const pendingCount = requestCounts.pendente_avaliacao || 0;
  const publishedMaterialsCount = adminInventory.filter((r) => r.studioConfig.enabled !== false).length;
  const studioUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/studio?tenant=${encodeURIComponent(currentTenantId)}`
      : `/studio?tenant=${encodeURIComponent(currentTenantId)}`;

  return (
    <div className="space-y-5 sm:space-y-6 pb-12 font-sans">
      <MotionReveal blur>
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary-soft-border)] text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Wand2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--fg)] truncate">
                    Studio 2D · Central do Ateliê
                  </h1>
                  <p className="text-xs sm:text-[13px] text-[var(--fg-muted)]">
                    Propostas de clientes, modelos estruturais, insumos vinculados ao estoque e regras comerciais.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={loadAll}
                isLoading={isRefreshing}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                className="min-h-[40px]"
              >
                Atualizar
              </Button>
              <a
                href={`/studio?tenant=${encodeURIComponent(currentTenantId)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={async (e) => {
                  if (dirtyIdsRef.current.length > 0) {
                    e.preventDefault();
                    await handleSaveAndSyncMaterials();
                    window.open(
                      `/studio?tenant=${encodeURIComponent(currentTenantId)}`,
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir Studio do Cliente
              </a>
            </div>
          </div>

          {/* Quick Operational Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-[var(--border-subtle)] text-xs">
            <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-3 py-2.5">
              <span className="block text-[10.5px] font-semibold text-[var(--fg-muted)] uppercase tracking-wider">Pendentes</span>
              <span className="block text-lg font-bold font-mono tabular-nums text-amber-600">{pendingCount}</span>
            </div>
            <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-3 py-2.5">
              <span className="block text-[10.5px] font-semibold text-[var(--fg-muted)] uppercase tracking-wider">Modelos</span>
              <span className="block text-lg font-bold font-mono tabular-nums text-[var(--fg)]">{config.templates.length}</span>
            </div>
            <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-3 py-2.5">
              <span className="block text-[10.5px] font-semibold text-[var(--fg-muted)] uppercase tracking-wider">Publicados</span>
              <span className="block text-lg font-bold font-mono tabular-nums text-emerald-600">{publishedMaterialsCount}</span>
            </div>
            <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-3 py-2.5">
              <span className="block text-[10.5px] font-semibold text-[var(--fg-muted)] uppercase tracking-wider">Status</span>
              <span className={`block text-sm font-bold mt-0.5 ${config.rules.enabled !== false ? 'text-emerald-600' : 'text-rose-600'}`}>
                {config.rules.enabled !== false ? 'Studio Ativo' : 'Manutenção'}
              </span>
            </div>
          </div>
        </Card>
      </MotionReveal>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-[var(--surface-subtle)] border border-[var(--border)] p-1.5 rounded-2xl">
        {[
          { id: 'requests', label: 'Solicitações', icon: FileText, badge: pendingCount },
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
              className={`shrink-0 whitespace-nowrap min-h-[40px] inline-flex items-center gap-2 px-3.5 sm:px-4 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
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
          templates={config.templates}
          initialSelectedRequestId={initialSelectedRequestId}
          getHeaders={buildAuthHeaders}
          onReload={loadAll}
          onNavigate={onNavigate}
        />
      ) : tab === 'models' ? (
        <StudioAdminModelsTab
          templates={config.templates}
          inventory={adminInventory}
          saving={saving}
          onChangeTemplates={(next) => setConfig((prev) => ({ ...prev, templates: next }))}
          onSave={() => handleSaveRulesAndTemplates(config.templates, config.rules)}
        />
      ) : tab === 'materials' ? (
        <StudioAdminMaterialsTab
          rows={adminInventory}
          dirtyIds={dirtyMaterialIds}
          saving={saving}
          processingBatch={processingBatch}
          onUpdateRow={handleUpdateMaterial}
          onBatchCircular={handleBatchCircular}
          onSaveAndSync={handleSaveAndSyncMaterials}
          onEditPhoto={setPhotoEditRow}
          onUploadPhoto={handleUploadPhoto}
        />
      ) : tab === 'rules' ? (
        <Card padding="lg" className="max-w-2xl space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--fg)]">Regras do Studio 2D</h2>
            <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
              Por diretriz comercial, o Studio 2D nunca exibe preços, custos ou fornecedores ao cliente final.
            </p>
          </div>
          <div className="space-y-2.5 text-xs">
            {[
              { key: 'enabled', label: 'Studio 2D ativo para recebimento de propostas' },
              { key: 'allowCustomEngraving', label: 'Permitir campo de gravação / identificação' },
              { key: 'allowPerDecadeCustomization', label: 'Permitir personalizar contas individuais' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-3 min-h-[48px] p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] cursor-pointer"
              >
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

            <label className="block space-y-1.5 pt-2">
              <span className="font-semibold text-[var(--fg-secondary)]">
                Limite de caracteres para gravação
              </span>
              <input
                type="number"
                min={6}
                max={80}
                value={config.rules.maxEngravingChars || 36}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    rules: {
                      ...prev.rules,
                      maxEngravingChars: Math.max(6, Math.min(80, Number(e.target.value) || 36)),
                    },
                  }))
                }
                className="w-32 h-10 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono text-xs"
              />
            </label>
          </div>
          <Button
            variant="primary"
            isLoading={saving}
            leftIcon={<Save className="w-3.5 h-3.5" />}
            onClick={() => handleSaveRulesAndTemplates(config.templates, config.rules)}
            className="min-h-[44px]"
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
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              readOnly
              value={studioUrl}
              className="flex-1 h-11 px-3.5 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] font-mono text-xs"
            />
            <Button
              variant="primary"
              className="min-h-[44px]"
              leftIcon={copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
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
