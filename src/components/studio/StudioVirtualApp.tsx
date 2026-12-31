'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Layers,
  Link2,
  ListChecks,
  Maximize2,
  Minimize2,
  Redo2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  RosaryTemplate,
  StudioAtelierPublicInfo,
  StudioCatalogMaterial,
  StudioComponentRole,
  StudioConstructionMode,
  StudioPersonalization,
  StudioRosarySlots,
  StudioRulesConfig,
} from '../../types/studio';
import type { InventoryItem } from '../../types/erp';
import {
  buildStudioCatalogMaterial,
  calculateCreationBom,
  DEFAULT_ROSARY_TEMPLATES,
  DEFAULT_STUDIO_RULES,
  DEMO_SHOWCASE_MATERIALS,
  isBeadRole,
  materialSupportsRole,
} from '../../lib/studio/catalogHelpers';
import { processInventoryImage } from '../../lib/studio/imageProcessor';
import {
  decodeStudioConfigLink,
  encodeStudioConfigLink,
  reconcileSlotsWithTemplate,
} from '../../lib/studio/shareConfig';
import {
  detectDuplicateSlotSelection,
  formatRoleLabel,
  validateStudioComposition,
} from '../../lib/studio/compositionValidator';
import { CircularPhotoEditorModal } from './CircularPhotoEditorModal';
import {
  RosaryVisualAssembler,
  type RosaryVisualAssemblerHandle,
} from './RosaryVisualAssembler';
import { StudioMaterialCard } from './StudioMaterialCard';
import { StudioMaterialLightbox } from './StudioMaterialLightbox';
import { StudioShowcaseView } from './StudioShowcaseView';
import { StudioSummarySheet } from './StudioSummarySheet';

type WizardStepId = 'model' | 'beads' | 'crucifix' | 'centerpiece' | 'extras' | 'personalize';

interface WizardStepDef {
  id: WizardStepId;
  label: string;
  shortLabel: string;
  title: string;
  hint: string;
  optional?: boolean;
  focusRole?: StudioComponentRole | 'all';
}

const ROLE_LABELS: Record<string, string> = {
  ave_maria: 'Ave-Maria',
  pai_nosso: 'Pai-Nosso',
  entremeio: 'Entremeio',
  crucifixo: 'Crucifixo',
  separador: 'Separador',
  tulipa: 'Tulipa',
  passante: 'Passante',
  contra_pino: 'Contra pino',
  fio_corrente: 'Fio / Corrente',
  embalagem: 'Embalagem',
};

const CONSTRUCTION_MODES: Array<{
  id: StudioConstructionMode;
  label: string;
  desc: string;
}> = [
  { id: 'chain', label: 'Corrente', desc: 'Elos metálicos articulados' },
  { id: 'wired', label: 'Aramado', desc: 'Transpasse manual reforçado' },
  { id: 'cord', label: 'Cordão', desc: 'Trama artesanal resistente' },
];

function pickFirstByRole(
  list: StudioCatalogMaterial[],
  role: StudioComponentRole,
  preferredFinish?: string
): StudioCatalogMaterial | undefined {
  if (preferredFinish) {
    const match = list.find(
      (m) => m.role === role && m.availableStock > 0 && m.finish === preferredFinish
    );
    if (match) return match;
  }
  const inStock = list.filter((m) => m.role === role && m.availableStock > 0);
  if (inStock.length > 0) return inStock[0];
  return list.find((m) => m.role === role);
}

function stepForRole(role: StudioComponentRole): WizardStepId {
  if (role === 'ave_maria' || role === 'pai_nosso') return 'beads';
  if (role === 'crucifixo') return 'crucifix';
  if (role === 'entremeio') return 'centerpiece';
  return 'extras';
}

export function StudioVirtualApp({
  initialTenantId = 'tenant_atelie_sagrado',
}: {
  initialTenantId?: string;
  initialShareSlug?: string;
}) {
  const assembler2dRef = useRef<RosaryVisualAssemblerHandle | null>(null);
  const draftStorageKey = `mirado_studio2d:draft:${initialTenantId}`;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [atelier, setAtelier] = useState<StudioAtelierPublicInfo>({
    tenantId: initialTenantId,
    companyName: 'MIRADO',
    logo: '📿',
    slogan: 'Personalização Artesanal 2D',
    primaryColor: '#2D5BE3',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
  });
  const [rules, setRules] = useState<StudioRulesConfig>(DEFAULT_STUDIO_RULES);
  const [templates, setTemplates] = useState<RosaryTemplate[]>(DEFAULT_ROSARY_TEMPLATES);
  const [rawMaterials, setRawMaterials] = useState<StudioCatalogMaterial[]>([]);
  const [processedCutouts, setProcessedCutouts] = useState<Record<string, string>>({});

  // Core editor state (strictly 2D, no login, zero public prices)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(DEFAULT_ROSARY_TEMPLATES[0].id);
  const [slots, setSlots] = useState<StudioRosarySlots>({});
  const [pastSlots, setPastSlots] = useState<StudioRosarySlots[]>([]);
  const [futureSlots, setFutureSlots] = useState<StudioRosarySlots[]>([]);
  const [creationName, setCreationName] = useState('Minha Personalização');
  const [personalization, setPersonalization] = useState<StudioPersonalization>({
    engravingText: '',
    occasion: '',
    dedicationNote: '',
  });

  // Wizard UI state
  const [activeStep, setActiveStep] = useState<WizardStepId>('model');
  const [beadTarget, setBeadTarget] = useState<'ave_maria' | 'pai_nosso'>('ave_maria');
  const [beadScope, setBeadScope] = useState<'global' | 'decade' | 'single'>('global');
  const [selectedDecadeIdx, setSelectedDecadeIdx] = useState<number>(0);
  const [extraTarget, setExtraTarget] = useState<
    'fio_corrente' | 'tulipa' | 'passante' | 'contra_pino' | 'separador' | 'embalagem'
  >('fio_corrente');
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>('ave_maria');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [activeColorFilter, setActiveColorFilter] = useState<string>('all');
  const [inspectMaterial, setInspectMaterial] = useState<StudioCatalogMaterial | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [duplicateConfirm, setDuplicateConfirm] = useState<{
    slotKey: string;
    role: StudioComponentRole;
    materialId: string;
    materialName: string;
    otherRolesLabel: string;
  } | null>(null);
  const confirmedDuplicatesRef = useRef<Set<string>>(new Set());
  const [mobilePreviewExpanded, setMobilePreviewExpanded] = useState(false);
  const [mobilePreviewCollapsed, setMobilePreviewCollapsed] = useState(false);
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [linkRestored, setLinkRestored] = useState(false);

  // Client optional photo (circular crop previewed live inside centerpiece medal!)
  const [clientPhotoOriginalUrl, setClientPhotoOriginalUrl] = useState<string>('');
  const [clientPhotoProcessedUrl, setClientPhotoProcessedUrl] = useState<string>('');
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState('');

  // Proposal Review screen
  const [screenMode, setScreenMode] = useState<'editor' | 'review'>('editor');
  const [snapshotUrl, setSnapshotUrl] = useState('');

  const commitSlots = useCallback((updater: (prev: StudioRosarySlots) => StudioRosarySlots) => {
    setSlots((prev) => {
      const next = updater(prev);
      setPastSlots((h) => [...h.slice(-14), prev]);
      setFutureSlots([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setPastSlots((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFutureSlots((f) => [slots, ...f.slice(0, 14)]);
      setSlots(previous);
      return prevPast.slice(0, -1);
    });
  }, [slots]);

  const handleRedo = useCallback(() => {
    setFutureSlots((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setPastSlots((p) => [...p.slice(-14), slots]);
      setSlots(next);
      return prevFuture.slice(1);
    });
  }, [slots]);

  const fetchCatalog = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setLoading(true);
    setLoadError('');
    try {
      const res = await fetch(
        `/api/studio/catalog?tenantId=${encodeURIComponent(initialTenantId)}&_t=${Date.now()}`,
        {
          cache: 'no-store',
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setLoadError(data.message || 'Não foi possível carregar o catálogo do ateliê.');
        return;
      }
      setAtelier(data.atelier);
      setRules({ ...(data.rules || DEFAULT_STUDIO_RULES), showPrices: false });
      const loadedTemplates: RosaryTemplate[] =
        Array.isArray(data.templates) && data.templates.length > 0
          ? data.templates
          : DEFAULT_ROSARY_TEMPLATES;
      setTemplates(loadedTemplates);

      let mats: StudioCatalogMaterial[] = Array.isArray(data.materials) ? data.materials : [];
      if (mats.length === 0 && typeof window !== 'undefined') {
        try {
          const rawLocal = window.localStorage.getItem('as_inventory');
          if (rawLocal) {
            const parsed = JSON.parse(rawLocal) as InventoryItem[];
            const activeLocal = Array.isArray(parsed)
              ? parsed.filter(
                  (item) =>
                    item &&
                    item.isDeleted !== true &&
                    item.status !== 'inactive' &&
                    (!item.tenantId || item.tenantId === initialTenantId)
                )
              : [];
            if (activeLocal.length > 0) {
              const cfgMap =
                data.materialConfigs && typeof data.materialConfigs === 'object'
                  ? data.materialConfigs
                  : {};
              mats = activeLocal
                .filter((item) => cfgMap[item.id]?.enabled !== false)
                .map((item) =>
                  buildStudioCatalogMaterial(
                    item,
                    cfgMap[item.id],
                    Math.max(0, Number(item.quantity ?? 0)),
                    { ...(data.rules || DEFAULT_STUDIO_RULES), showPrices: false },
                    {}
                  )
                );
            }
          }
        } catch {
          // ignore
        }
      }
      if (mats.length === 0) {
        mats = DEMO_SHOWCASE_MATERIALS.map((m) => ({ ...m, estimatedUnitPrice: undefined }));
      }
      setRawMaterials(mats);
      setProcessedCutouts((prev) => {
        if (options?.silent) return {};
        const next: Record<string, string> = {};
        for (const m of mats) {
          if (!m.useSolidColor && prev[m.id]) next[m.id] = prev[m.id];
        }
        return next;
      });

      // Priority: ?cfg= shareable URL token, then local draft
      let sharedCfg: ReturnType<typeof decodeStudioConfigLink> = null;
      if (typeof window !== 'undefined') {
        const cfgToken = new URLSearchParams(window.location.search).get('cfg');
        if (cfgToken) sharedCfg = decodeStudioConfigLink(cfgToken);
      }

      let restored: {
        templateId?: string;
        slots?: StudioRosarySlots;
        creationName?: string;
        personalization?: StudioPersonalization;
      } | null = null;
      if (!sharedCfg && typeof window !== 'undefined') {
        try {
          const raw = window.localStorage.getItem(draftStorageKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && parsed.slots) restored = parsed;
          }
        } catch {
          // ignore
        }
      }
      if (restored?.creationName) setCreationName(restored.creationName);
      if (restored?.personalization) setPersonalization(restored.personalization);

      const resolvedTemplate =
        (sharedCfg?.templateId && loadedTemplates.find((t) => t.id === sharedCfg!.templateId)) ||
        (restored?.templateId && loadedTemplates.find((t) => t.id === restored!.templateId)) ||
        loadedTemplates[0];

      setSlots((prev) => {
        if (prev.aveMaria?.materialId || prev.crucifixo?.materialId) return prev;
        if (sharedCfg?.slots) {
          const reconciled = resolvedTemplate
            ? reconcileSlotsWithTemplate(resolvedTemplate, sharedCfg.slots, mats)
            : { slots: sharedCfg.slots };
          setLinkRestored(true);
          return reconciled.slots;
        }
        if (restored?.slots) {
          const reconciled = resolvedTemplate
            ? reconcileSlotsWithTemplate(resolvedTemplate, restored.slots, mats)
            : { slots: restored.slots };
          setDraftRestored(true);
          return reconciled.slots;
        }
        const ave = pickFirstByRole(mats, 'ave_maria');
        const pai = pickFirstByRole(mats, 'pai_nosso') || ave;
        const ent = pickFirstByRole(mats, 'entremeio');
        const cruz = pickFirstByRole(mats, 'crucifixo');
        const sep = pickFirstByRole(mats, 'separador');
        const fio = pickFirstByRole(mats, 'fio_corrente');
        const baseSlots: StudioRosarySlots = {
          aveMaria: ave ? { materialId: ave.id, scale: 1 } : undefined,
          paiNosso: pai ? { materialId: pai.id, scale: 1 } : undefined,
          entremeio: ent ? { materialId: ent.id, scale: 1 } : undefined,
          crucifixo: cruz ? { materialId: cruz.id, scale: 1 } : undefined,
          separador: sep ? { materialId: sep.id, scale: 1 } : null,
          fioCorrente: fio ? { materialId: fio.id } : undefined,
          constructionMode: resolvedTemplate?.constructionMode || 'chain',
        };
        return resolvedTemplate
          ? reconcileSlotsWithTemplate(resolvedTemplate, baseSlots, mats).slots
          : baseSlots;
      });

      if (loadedTemplates.length > 0) {
        setSelectedTemplateId((curr) =>
          resolvedTemplate
            ? resolvedTemplate.id
            : loadedTemplates.some((t) => t.id === curr)
            ? curr
            : loadedTemplates[0].id
        );
      }
    } catch {
      if (!options?.silent) {
        setLoadError('Erro de conexão ao consultar o catálogo do ateliê.');
      }
    } finally {
      if (!options?.silent) setLoading(false);
    }
  }, [initialTenantId, draftStorageKey]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  // Live synchronization when Central do Ateliê updates photos, colors, beads, or rules
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let bc: BroadcastChannel | null = null;
    let lastSilentSyncAt = 0;
    const handleSilentSync = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSilentSyncAt < 800) return;
      lastSilentSyncAt = now;
      fetchCatalog({ silent: true });
    };
    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel('mirado_studio_sync');
        bc.onmessage = (event) => {
          if (!event.data?.tenantId || event.data.tenantId === initialTenantId) {
            handleSilentSync(true);
          }
        };
      }
    } catch {}
    const onStorage = (e: StorageEvent) => {
      if (e.key === `mirado_studio_sync:${initialTenantId}`) {
        handleSilentSync(true);
      }
    };
    const onFocus = () => {
      handleSilentSync(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') handleSilentSync(false);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      bc?.close();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [initialTenantId, fetchCatalog]);

  // Persist unfinished draft locally (no reservation, no stock deduction)
  useEffect(() => {
    if (loading || typeof window === 'undefined') return;
    if (!slots.aveMaria?.materialId && !slots.crucifixo?.materialId) return;
    try {
      window.localStorage.setItem(
        draftStorageKey,
        JSON.stringify({ templateId: selectedTemplateId, slots, creationName, personalization })
      );
    } catch {
      // ignore
    }
  }, [loading, draftStorageKey, selectedTemplateId, slots, creationName, personalization]);

  // Auto-process circular cutouts for real photos without saved cutout
  useEffect(() => {
    let cancelled = false;
    const pending = rawMaterials.filter(
      (m) => m.imageUrl && !m.useSolidColor && !m.cutoutDataUrl && !processedCutouts[m.id]
    );
    if (pending.length === 0) return;

    (async () => {
      for (const mat of pending.slice(0, 12)) {
        if (cancelled) break;
        const isBead = mat.role === 'ave_maria' || mat.role === 'pai_nosso';
        try {
          const processed = await processInventoryImage(mat.imageUrl, {
            maxSize: isBead ? 192 : 320,
            circularForBead: isBead,
          });
          if (!cancelled && processed.cutoutDataUrl) {
            setProcessedCutouts((prev) => ({ ...prev, [mat.id]: processed.cutoutDataUrl }));
          }
        } catch {
          // ignore
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [rawMaterials, processedCutouts]);

  const materials: StudioCatalogMaterial[] = useMemo(
    () =>
      rawMaterials.map((m) => ({
        ...m,
        cutoutDataUrl: m.cutoutDataUrl || processedCutouts[m.id],
      })),
    [rawMaterials, processedCutouts]
  );

  const currentTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0] || DEFAULT_ROSARY_TEMPLATES[0],
    [templates, selectedTemplateId]
  );

  const compatibleMaterials = useMemo(() => {
    if (!currentTemplate.allowedMaterialIds || currentTemplate.allowedMaterialIds.length === 0) {
      return materials;
    }
    const allowed = new Set(currentTemplate.allowedMaterialIds);
    return materials.filter((m) => allowed.has(m.id));
  }, [materials, currentTemplate.allowedMaterialIds]);

  const editableRoleSet = useMemo(() => {
    if (!currentTemplate.editableRoles || currentTemplate.editableRoles.length === 0) return null;
    return new Set(currentTemplate.editableRoles);
  }, [currentTemplate.editableRoles]);

  const wizardSteps = useMemo<WizardStepDef[]>(() => {
    const canEdit = (role: StudioComponentRole) => !editableRoleSet || editableRoleSet.has(role);
    const list: WizardStepDef[] = [
      {
        id: 'model',
        label: 'Modelo & Montagem',
        shortLabel: 'Modelo',
        title: 'Escolha a estrutura da peça',
        hint: 'Defina o formato e a técnica de montagem. Suas demais escolhas são preservadas ao trocar.',
        focusRole: 'all',
      },
    ];
    if (canEdit('ave_maria') || canEdit('pai_nosso')) {
      list.push({
        id: 'beads',
        label: 'Contas',
        shortLabel: 'Contas',
        title: 'Selecione as contas',
        hint: 'Escolha as Ave-Marias e, se quiser destacar os mistérios, outra conta para os Pai-Nossos.',
        focusRole: 'ave_maria',
      });
    }
    if (canEdit('crucifixo')) {
      list.push({
        id: 'crucifix',
        label: 'Crucifixo',
        shortLabel: 'Crucifixo',
        title: 'Escolha o crucifixo',
        hint: 'Filtre pela cor ou toque na lupa para ver as dimensões e detalhes da peça.',
        focusRole: 'crucifixo',
      });
    }
    if (canEdit('entremeio')) {
      list.push({
        id: 'centerpiece',
        label: 'Entremeio',
        shortLabel: 'Entremeio',
        title: 'Escolha o entremeio central',
        hint: 'Peça que une as dezenas à haste. Você poderá aplicar uma foto circular na etapa final.',
        focusRole: 'entremeio',
      });
    }
    if (
      canEdit('fio_corrente') ||
      canEdit('tulipa') ||
      canEdit('passante') ||
      canEdit('contra_pino') ||
      canEdit('separador') ||
      canEdit('embalagem')
    ) {
      list.push({
        id: 'extras',
        label: 'Acabamentos',
        shortLabel: 'Extras',
        title: 'Fio, contra pino, tulipa e passante',
        hint: 'Etapa opcional para escolher fio encerado, torcido, corrente, tulipa, passante, contra pino e embalagem.',
        optional: true,
        focusRole: 'all',
      });
    }
    list.push({
      id: 'personalize',
      label: 'Personalização & Foto',
      shortLabel: 'Detalhes',
      title: 'Toques finais e fotografia',
      hint: 'Dê um nome à sua criação, adicione gravação ou aplique uma foto circular no entremeio.',
      optional: true,
      focusRole: clientPhotoProcessedUrl ? 'entremeio' : 'all',
    });
    return list;
  }, [editableRoleSet, clientPhotoProcessedUrl]);

  useEffect(() => {
    if (!wizardSteps.some((s) => s.id === activeStep)) {
      setActiveStep(wizardSteps[0].id);
    }
  }, [wizardSteps, activeStep]);

  const currentStepIndex = Math.max(0, wizardSteps.findIndex((s) => s.id === activeStep));
  const currentStepDef = wizardSteps[currentStepIndex] || wizardSteps[0];

  const activeRoleForCatalog: StudioComponentRole = useMemo(() => {
    if (activeStep === 'beads') {
      if (editableRoleSet) {
        if (beadTarget === 'ave_maria' && !editableRoleSet.has('ave_maria') && editableRoleSet.has('pai_nosso')) {
          return 'pai_nosso';
        }
        if (beadTarget === 'pai_nosso' && !editableRoleSet.has('pai_nosso') && editableRoleSet.has('ave_maria')) {
          return 'ave_maria';
        }
      }
      return beadTarget;
    }
    if (activeStep === 'crucifix') return 'crucifixo';
    if (activeStep === 'centerpiece') return 'entremeio';
    if (activeStep === 'extras') {
      if (editableRoleSet && !editableRoleSet.has(extraTarget)) {
        const fallback = (
          ['fio_corrente', 'tulipa', 'passante', 'contra_pino', 'separador', 'embalagem'] as const
        ).find((r) => editableRoleSet.has(r));
        return fallback || extraTarget;
      }
      return extraTarget;
    }
    return 'ave_maria';
  }, [activeStep, beadTarget, extraTarget, editableRoleSet]);

  useEffect(() => {
    setActiveColorFilter('all');
    setCatalogSearch('');
  }, [activeStep, activeRoleForCatalog, selectedTemplateId]);

  const bomCalc = useMemo(() => {
    const invMap = new Map<string, InventoryItem>();
    const availMap = new Map<string, number>();
    const cfgMap: Record<string, any> = {};
    materials.forEach((m) => {
      availMap.set(m.id, m.availableStock);
      invMap.set(m.id, {
        id: m.id,
        name: m.displayName,
        category: m.category,
        code: m.code,
        description: m.description,
        supplier: '',
        unit: m.unit,
        stockUnit: m.stockUnit,
        consumptionUnit: m.consumptionUnit,
        conversionFactor: m.conversionFactor,
        weightG: m.weightG,
        quantity: m.availableStock,
        minQuantity: 1,
        unitValue: 0,
        calcMethod: 'fixed',
        notes: '',
        status: 'active',
        createdAt: '',
        imageUrl: m.imageUrl,
      });
      cfgMap[m.id] = {
        inventoryId: m.id,
        enabled: true,
        role: m.role,
        allowedRoles: m.allowedRoles,
        displayName: m.displayName,
        colorName: m.colorName,
        hexColor: m.hexColor,
        finish: m.finish,
        cutoutDataUrl: m.cutoutDataUrl,
        useSolidColor: m.useSolidColor,
        updatedAt: '',
      };
    });
    return calculateCreationBom(
      currentTemplate,
      slots,
      invMap,
      availMap,
      cfgMap,
      { ...rules, showPrices: false },
      {}
    );
  }, [materials, currentTemplate, slots, rules]);

  const roleMaterialsInStock = useMemo(() => {
    if (activeStep === 'beads') {
      if (beadScope === 'single') {
        return compatibleMaterials.filter(
          (m) =>
            m.availableStock > 0 &&
            (isBeadRole(m.role) ||
              materialSupportsRole(m, 'ave_maria') ||
              materialSupportsRole(m, 'pai_nosso'))
        );
      }
      return compatibleMaterials.filter(
        (m) => m.availableStock > 0 && materialSupportsRole(m, activeRoleForCatalog)
      );
    }
    return compatibleMaterials.filter((m) => m.role === activeRoleForCatalog && m.availableStock > 0);
  }, [compatibleMaterials, activeRoleForCatalog, activeStep, beadScope]);

  const roleColorFilters = useMemo(() => {
    const names = Array.from(
      new Set(roleMaterialsInStock.map((m) => (m.colorName || '').trim()).filter(Boolean))
    );
    return names.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [roleMaterialsInStock]);

  const filteredRoleMaterials = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return roleMaterialsInStock.filter((m) => {
      if (activeColorFilter !== 'all' && (m.colorName || '').trim() !== activeColorFilter) return false;
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.colorName.toLowerCase().includes(q) ||
        m.materialType.toLowerCase().includes(q)
      );
    });
  }, [roleMaterialsInStock, activeColorFilter, catalogSearch]);

  // Real-stock-driven quick inspiration combos (never fake/hardcoded items!)
  const quickInspirations = useMemo(() => {
    const inStock = compatibleMaterials.filter((m) => m.availableStock > 0);
    const combos: Array<{
      id: string;
      label: string;
      subtitle: string;
      swatches: string[];
      mode: StudioConstructionMode;
      apply: Partial<StudioRosarySlots>;
    }> = [];

    const goldCruz = pickFirstByRole(inStock, 'crucifixo', 'metal_dourado');
    const goldEnt = pickFirstByRole(inStock, 'entremeio', 'metal_dourado');
    const goldPai = pickFirstByRole(inStock, 'pai_nosso', 'metal_dourado');
    const pearlAve = pickFirstByRole(inStock, 'ave_maria', 'perola');
    const goldChain = pickFirstByRole(inStock, 'fio_corrente', 'corrente');
    if (pearlAve && goldCruz && goldEnt) {
      combos.push({
        id: 'classic_gold',
        label: 'Clássico Dourado',
        subtitle: 'Pérola + metais dourados',
        swatches: [pearlAve.hexColor, goldCruz.hexColor],
        mode: 'chain',
        apply: {
          aveMaria: { materialId: pearlAve.id },
          paiNosso: goldPai ? { materialId: goldPai.id } : { materialId: pearlAve.id },
          entremeio: { materialId: goldEnt.id },
          crucifixo: { materialId: goldCruz.id },
          fioCorrente: goldChain ? { materialId: goldChain.id } : slots.fioCorrente,
          constructionMode: 'chain',
        },
      });
    }

    const silverCruz = pickFirstByRole(inStock, 'crucifixo', 'metal_prata') || pickFirstByRole(inStock, 'crucifixo');
    const silverEnt = pickFirstByRole(inStock, 'entremeio', 'metal_prata');
    const silverPai = pickFirstByRole(inStock, 'pai_nosso', 'metal_prata');
    const crystalAve = pickFirstByRole(inStock, 'ave_maria', 'cristal');
    if (crystalAve && silverEnt && silverCruz) {
      combos.push({
        id: 'luminous_silver',
        label: 'Cristal & Prata',
        subtitle: 'Brilho facetado aramado',
        swatches: [crystalAve.hexColor, silverEnt.hexColor],
        mode: 'wired',
        apply: {
          aveMaria: { materialId: crystalAve.id },
          paiNosso: silverPai ? { materialId: silverPai.id } : { materialId: crystalAve.id },
          entremeio: { materialId: silverEnt.id },
          crucifixo: { materialId: silverCruz.id },
          constructionMode: 'wired',
        },
      });
    }

    const woodAve = pickFirstByRole(inStock, 'ave_maria', 'madeira');
    const bronzeCruz = pickFirstByRole(inStock, 'crucifixo', 'metal_envelhecido');
    const cordItem = pickFirstByRole(inStock, 'fio_corrente', 'cordao');
    if (woodAve && (bronzeCruz || cordItem)) {
      combos.push({
        id: 'artisan_cord',
        label: 'Artesanal em Cordão',
        subtitle: 'Madeira e acabamento rústico',
        swatches: [woodAve.hexColor, (bronzeCruz || cordItem)!.hexColor],
        mode: 'cord',
        apply: {
          aveMaria: { materialId: woodAve.id },
          paiNosso: { materialId: woodAve.id },
          crucifixo: bronzeCruz ? { materialId: bronzeCruz.id } : slots.crucifixo,
          fioCorrente: cordItem ? { materialId: cordItem.id } : slots.fioCorrente,
          constructionMode: 'cord',
        },
      });
    }
    return combos;
  }, [compatibleMaterials, slots.crucifixo, slots.fioCorrente]);

  const compositionIssues = useMemo(
    () => validateStudioComposition(currentTemplate, slots, compatibleMaterials, bomCalc.missingMaterials),
    [currentTemplate, slots, compatibleMaterials, bomCalc.missingMaterials]
  );

  const applyAssignedMaterial = useCallback(
    (slotKey: string, role: StudioComponentRole, materialId: string) => {
      commitSlots((prev) => {
        const next: StudioRosarySlots = {
          ...prev,
          customBeadOverrides: prev.customBeadOverrides ? { ...prev.customBeadOverrides } : undefined,
        };
        if (slotKey === 'crucifixo' || role === 'crucifixo') next.crucifixo = { materialId };
        else if (slotKey === 'entremeio' || role === 'entremeio') next.entremeio = { materialId };
        else if (slotKey === 'separador' || role === 'separador') next.separador = { materialId };
        else if (slotKey === 'tulipa' || role === 'tulipa') next.tulipa = { materialId };
        else if (slotKey === 'passante' || role === 'passante') next.passante = { materialId };
        else if (slotKey === 'contra_pino' || role === 'contra_pino') next.contraPino = { materialId };
        else if (slotKey === 'fio_corrente' || role === 'fio_corrente') next.fioCorrente = { materialId };
        else if (slotKey === 'embalagem' || role === 'embalagem') next.embalagem = { materialId };
        else if (slotKey === 'ave_maria') next.aveMaria = { materialId };
        else if (slotKey === 'pai_nosso') next.paiNosso = { materialId };
        else if (slotKey.startsWith('decade-') || slotKey.startsWith('stem-')) {
          if (rules.allowPerDecadeCustomization !== false) {
            next.customBeadOverrides = { ...(next.customBeadOverrides || {}), [slotKey]: materialId };
          } else if (role === 'pai_nosso') next.paiNosso = { materialId };
          else next.aveMaria = { materialId };
        }
        return next;
      });
    },
    [commitSlots, rules.allowPerDecadeCustomization]
  );

  const handleAssignMaterialToSlot = useCallback(
    (slotKey: string, role: StudioComponentRole, materialId: string) => {
      const targetRole: StudioComponentRole =
        slotKey === 'crucifixo' ||
        slotKey === 'entremeio' ||
        slotKey === 'separador' ||
        slotKey === 'tulipa' ||
        slotKey === 'passante' ||
        slotKey === 'contra_pino' ||
        slotKey === 'fio_corrente' ||
        slotKey === 'embalagem' ||
        slotKey === 'ave_maria' ||
        slotKey === 'pai_nosso'
          ? slotKey
          : role;
      const dupCheck = detectDuplicateSlotSelection(slots, targetRole, materialId);
      const dupKey = `${targetRole}::${materialId}`;
      if (dupCheck.isSinglePieceWarning && !confirmedDuplicatesRef.current.has(dupKey)) {
        const mat = compatibleMaterials.find((m) => m.id === materialId);
        setDuplicateConfirm({
          slotKey,
          role,
          materialId,
          materialName: mat?.displayName || 'este componente',
          otherRolesLabel: dupCheck.otherRoles.map(formatRoleLabel).join(', '),
        });
        return;
      }
      applyAssignedMaterial(slotKey, role, materialId);
    },
    [slots, compatibleMaterials, applyAssignedMaterial]
  );

  const handleSelectSlotOnCanvas = useCallback((slotKey: string, role: StudioComponentRole) => {
    setSelectedSlotKey(slotKey);
    const targetStep = stepForRole(role);
    setActiveStep(targetStep);
    if (role === 'ave_maria' || role === 'pai_nosso') {
      setBeadTarget(role);
      if (slotKey.startsWith('decade-') || slotKey.startsWith('stem-')) {
        setBeadScope('single');
        const decMatch = slotKey.match(/^decade-(\d+)-/);
        if (decMatch) setSelectedDecadeIdx(Number(decMatch[1]));
      }
    }
    if (
      role === 'fio_corrente' ||
      role === 'tulipa' ||
      role === 'passante' ||
      role === 'contra_pino' ||
      role === 'separador' ||
      role === 'embalagem'
    ) {
      setExtraTarget(role);
    }
  }, []);

  const handleClientPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setPhotoUploadError('Formato não suportado. Envie JPEG, PNG, WebP ou GIF.');
      e.target.value = '';
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setPhotoUploadError('A imagem deve ter no máximo 4 MB.');
      e.target.value = '';
      return;
    }
    setPhotoUploadError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setClientPhotoOriginalUrl(reader.result);
        setPhotoModalOpen(true);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGoToReview = () => {
    const snap = assembler2dRef.current?.captureSnapshot() || '';
    if (snap) setSnapshotUrl(snap);
    setScreenMode('review');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    const token = encodeStudioConfigLink({ templateId: currentTemplate.id, slots });
    const url = new URL(window.location.href);
    url.searchParams.set('tenant', initialTenantId);
    url.searchParams.set('cfg', token);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedShareUrl(true);
      setTimeout(() => setCopiedShareUrl(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleClearDraft = () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
      }
    }
    const baseTpl = templates[0] || DEFAULT_ROSARY_TEMPLATES[0];
    setSelectedTemplateId(baseTpl.id);
    setCreationName('Minha Personalização');
    setPersonalization({ engravingText: '', occasion: '', dedicationNote: '' });
    setClientPhotoOriginalUrl('');
    setClientPhotoProcessedUrl('');
    setDraftRestored(false);
    setLinkRestored(false);
    setPastSlots([]);
    setFutureSlots([]);
    setActiveStep('model');
    const ave = pickFirstByRole(materials, 'ave_maria');
    const pai = pickFirstByRole(materials, 'pai_nosso') || ave;
    const ent = pickFirstByRole(materials, 'entremeio');
    const cruz = pickFirstByRole(materials, 'crucifixo');
    const fio = pickFirstByRole(materials, 'fio_corrente');
    setSlots(
      reconcileSlotsWithTemplate(
        baseTpl,
        {
          aveMaria: ave ? { materialId: ave.id, scale: 1 } : undefined,
          paiNosso: pai ? { materialId: pai.id, scale: 1 } : undefined,
          entremeio: ent ? { materialId: ent.id, scale: 1 } : undefined,
          crucifixo: cruz ? { materialId: cruz.id, scale: 1 } : undefined,
          separador: null,
          fioCorrente: fio ? { materialId: fio.id } : undefined,
          constructionMode: baseTpl.constructionMode || 'chain',
        },
        materials
      ).slots
    );
  };

  const activeAssignedId = useMemo(() => {
    if (activeStep === 'beads') {
      if (beadScope === 'single' && selectedSlotKey && (selectedSlotKey.startsWith('decade-') || selectedSlotKey.startsWith('stem-'))) {
        const direct = slots.customBeadOverrides?.[selectedSlotKey];
        if (direct) return direct;
        const decMatch = selectedSlotKey.match(/^decade-(\d+)-/);
        if (decMatch) {
          const decOv = slots.decadeOverrides?.[Number(decMatch[1])];
          if (selectedSlotKey.endsWith('-pai')) return decOv?.paiNossoMaterialId || slots.paiNosso?.materialId;
          return decOv?.aveMariaMaterialId || slots.aveMaria?.materialId;
        }
        return selectedSlotKey.startsWith('stem-pai') ? slots.paiNosso?.materialId : slots.aveMaria?.materialId;
      }
      if (beadScope === 'decade') {
        const decOv = slots.decadeOverrides?.[selectedDecadeIdx];
        return activeRoleForCatalog === 'pai_nosso'
          ? decOv?.paiNossoMaterialId || slots.paiNosso?.materialId
          : decOv?.aveMariaMaterialId || slots.aveMaria?.materialId;
      }
      return activeRoleForCatalog === 'pai_nosso'
        ? slots.paiNosso?.materialId
        : slots.aveMaria?.materialId;
    }
    if (activeRoleForCatalog === 'crucifixo') return slots.crucifixo?.materialId;
    if (activeRoleForCatalog === 'entremeio') return slots.entremeio?.materialId;
    if (activeRoleForCatalog === 'separador') return slots.separador?.materialId;
    if (activeRoleForCatalog === 'tulipa') return slots.tulipa?.materialId;
    if (activeRoleForCatalog === 'passante') return slots.passante?.materialId;
    if (activeRoleForCatalog === 'contra_pino') return slots.contraPino?.materialId;
    if (activeRoleForCatalog === 'fio_corrente') return slots.fioCorrente?.materialId;
    if (activeRoleForCatalog === 'embalagem') return slots.embalagem?.materialId;
    return undefined;
  }, [activeStep, activeRoleForCatalog, beadScope, selectedDecadeIdx, selectedSlotKey, slots]);

  const formatBeadSlotLabel = useCallback((slotKey: string | null): string => {
    if (!slotKey) return 'Nenhuma conta';
    const aveM = slotKey.match(/^decade-(\d+)-ave-(\d+)$/);
    if (aveM) return `${Number(aveM[1]) + 1}ª Dezena · Ave-Maria ${Number(aveM[2]) + 1}`;
    const paiM = slotKey.match(/^decade-(\d+)-pai$/);
    if (paiM) return `${Number(paiM[1]) + 1}º Mistério (Pai-Nosso)`;
    const stemAveM = slotKey.match(/^stem-ave-(\d+)$/);
    if (stemAveM) return `Haste · Ave-Maria ${Number(stemAveM[1]) + 1}`;
    if (slotKey === 'stem-pai-0') return 'Haste · Pai-Nosso Inicial';
    if (slotKey === 'stem-pai-1') return 'Haste · Pai-Nosso Final';
    if (slotKey === 'ave_maria') return 'Todas as Ave-Marias';
    if (slotKey === 'pai_nosso') return 'Todos os Pai-Nossos';
    return 'Conta selecionada';
  }, []);

  const customOverridesCount =
    Object.keys(slots.customBeadOverrides || {}).length +
    Object.keys(slots.decadeOverrides || {}).length;

  const activeModeId: StudioConstructionMode =
    slots.constructionMode || currentTemplate.constructionMode || 'chain';
  const activeModeLabel =
    CONSTRUCTION_MODES.find((m) => m.id === activeModeId)?.label || 'Corrente';

  const isStepCompleted = (stepId: WizardStepId): boolean => {
    if (stepId === 'model') return Boolean(currentTemplate.id);
    if (stepId === 'beads') return Boolean(slots.aveMaria?.materialId);
    if (stepId === 'crucifix') return Boolean(slots.crucifixo?.materialId);
    if (stepId === 'centerpiece') return Boolean(slots.entremeio?.materialId);
    if (stepId === 'extras') {
      return Boolean(
        slots.fioCorrente?.materialId ||
          slots.tulipa?.materialId ||
          slots.passante?.materialId ||
          slots.contraPino?.materialId ||
          slots.separador?.materialId ||
          slots.embalagem?.materialId
      );
    }
    if (stepId === 'personalize') {
      return Boolean(
        personalization.engravingText ||
          personalization.occasion ||
          personalization.dedicationNote ||
          clientPhotoProcessedUrl
      );
    }
    return false;
  };

  const selectMaterialCard = (mat: StudioCatalogMaterial) => {
    if (activeStep === 'beads') {
      if (beadScope === 'single') {
        const effectiveKey =
          selectedSlotKey &&
          (selectedSlotKey.startsWith('decade-') || selectedSlotKey.startsWith('stem-'))
            ? selectedSlotKey
            : 'decade-0-ave-0';
        const effectiveRole: StudioComponentRole =
          effectiveKey.endsWith('-pai') || effectiveKey.startsWith('stem-pai')
            ? 'pai_nosso'
            : 'ave_maria';
        commitSlots((prev) => ({
          ...prev,
          customBeadOverrides: { ...(prev.customBeadOverrides || {}), [effectiveKey]: mat.id },
        }));
        setSelectedSlotKey(effectiveKey);
        setBeadTarget(effectiveRole);
        return;
      }
      if (beadScope === 'decade') {
        commitSlots((prev) => {
          const prevDecs = { ...(prev.decadeOverrides || {}) };
          const cur = { ...(prevDecs[selectedDecadeIdx] || {}) };
          if (activeRoleForCatalog === 'pai_nosso') cur.paiNossoMaterialId = mat.id;
          else cur.aveMariaMaterialId = mat.id;
          prevDecs[selectedDecadeIdx] = cur;
          // Clear conflicting single-bead overrides in this decade for the targeted role
          const nextCustom = prev.customBeadOverrides ? { ...prev.customBeadOverrides } : undefined;
          if (nextCustom) {
            Object.keys(nextCustom).forEach((k) => {
              if (
                activeRoleForCatalog === 'pai_nosso'
                  ? k === `decade-${selectedDecadeIdx}-pai`
                  : k.startsWith(`decade-${selectedDecadeIdx}-ave-`)
              ) {
                delete nextCustom[k];
              }
            });
          }
          return {
            ...prev,
            decadeOverrides: prevDecs,
            customBeadOverrides: nextCustom && Object.keys(nextCustom).length > 0 ? nextCustom : undefined,
          };
        });
        return;
      }
      handleAssignMaterialToSlot(activeRoleForCatalog, activeRoleForCatalog, mat.id);
      setSelectedSlotKey(activeRoleForCatalog);
      return;
    }

    handleAssignMaterialToSlot(mat.role, mat.role, mat.id);
    setSelectedSlotKey(mat.role);
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#F3F5F9] flex flex-col items-center justify-center p-6 gap-4 font-sans">
        <div className="w-11 h-11 rounded-full border-4 border-[var(--primary)] border-t-transparent animate-spin" />
        <div className="text-center space-y-1">
          <p className="text-base font-bold text-[#12151E]">Preparando seu Studio 2D…</p>
          <p className="text-xs text-[#5B6679]">Sincronizando insumos reais disponíveis no ateliê</p>
        </div>
      </div>
    );
  }

  if (!rules.enabled) {
    return (
      <div className="min-h-[100dvh] bg-[#F3F5F9] flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full rounded-[24px] bg-white border border-[#E2E7F0] p-8 text-center space-y-3 shadow-[var(--shadow-card)]">
          <Sparkles className="w-9 h-9 text-[var(--primary)] mx-auto" />
          <h1 className="text-xl font-bold text-[#12151E]">{atelier.companyName}</h1>
          <p className="text-sm text-[#5B6679]">
            O Studio de Personalização está temporariamente em manutenção.
          </p>
        </div>
      </div>
    );
  }

  const isCatalogStep =
    activeStep === 'beads' ||
    activeStep === 'crucifix' ||
    activeStep === 'centerpiece' ||
    activeStep === 'extras';

  const isLastStep = currentStepIndex === wizardSteps.length - 1;
  const shareUrlForReview =
    typeof window !== 'undefined'
      ? (() => {
          const u = new URL(window.location.href);
          u.searchParams.set('tenant', initialTenantId);
          u.searchParams.set('cfg', encodeStudioConfigLink({ templateId: currentTemplate.id, slots }));
          return u.toString();
        })()
      : '';

  return (
    <div className="min-h-[100dvh] bg-[#F3F5F9] text-[#12151E] flex flex-col font-sans overflow-x-clip">
      {/* Top Architectural Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E7F0] px-3 sm:px-6 lg:px-8 h-16 flex items-center">
        <div className="max-w-[1640px] w-full mx-auto flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F4F6FA] border border-[#E2E7F0] flex items-center justify-center text-lg shrink-0 overflow-hidden">
              {atelier.logo && (atelier.logo.startsWith('http') || atelier.logo.startsWith('data:')) ? (
                <img src={atelier.logo} alt={atelier.companyName} className="w-7 h-7 object-contain" />
              ) : (
                <span>{atelier.logo || '📿'}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm sm:text-[15px] tracking-tight truncate">
                  {atelier.companyName}
                </span>
                <span className="text-[11px] font-semibold text-[var(--primary)] bg-[var(--primary-soft)] border border-[var(--primary-soft-border)] px-2 py-0.5 rounded-full hidden sm:inline">
                  Studio 2D
                </span>
              </div>
              <p className="text-[11.5px] text-[#5B6679] truncate hidden md:block">
                {atelier.slogan || 'Personalização artesanal com materiais reais'}
              </p>
            </div>
          </div>

          {screenMode === 'editor' && (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                disabled={pastSlots.length === 0}
                title="Desfazer última alteração"
                aria-label="Desfazer"
                className="hidden md:inline-flex w-9 h-9 rounded-full border border-[#E2E7F0] bg-[#F4F6FA] hover:bg-[#EAEEF5] text-[#334155] items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={futureSlots.length === 0}
                title="Refazer alteração"
                aria-label="Refazer"
                className="hidden md:inline-flex w-9 h-9 rounded-full border border-[#E2E7F0] bg-[#F4F6FA] hover:bg-[#EAEEF5] text-[#334155] items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <Redo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSummaryOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 rounded-full border border-[#E2E7F0] bg-[#F4F6FA] hover:bg-[#EAEEF5] text-[#12151E] text-xs font-semibold cursor-pointer"
              >
                <ListChecks className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                <span className="hidden sm:inline">Resumo</span>
                <span className="px-1.5 py-0.5 rounded-full bg-white border border-[#E2E7F0] text-[10.5px] font-mono tabular-nums">
                  {bomCalc.bom.length}
                </span>
              </button>
              <button
                type="button"
                onClick={handleCopyShareLink}
                title="Copiar link desta composição"
                className="hidden xl:inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-[#E2E7F0] bg-white hover:bg-[#F4F6FA] text-[#334155] text-xs font-semibold cursor-pointer"
              >
                {copiedShareUrl ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Link2 className="w-3.5 h-3.5 text-[var(--primary)]" />
                )}
                <span>{copiedShareUrl ? 'Copiado!' : 'Copiar link'}</span>
              </button>
              <button
                type="button"
                onClick={handleGoToReview}
                disabled={bomCalc.bom.length === 0}
                className="hidden sm:inline-flex items-center gap-2 min-h-[40px] px-5 rounded-full bg-[#12151E] hover:bg-[#232938] text-white text-[13px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                <span>Revisar Proposta</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      {loadError ? (
        <div className="max-w-md mx-auto my-14 p-6 rounded-2xl bg-white border border-rose-200 text-center space-y-3 mx-4">
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
          <p className="text-sm font-medium">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchCatalog()}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-5 rounded-full bg-[#12151E] text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tentar novamente
          </button>
        </div>
      ) : screenMode === 'review' ? (
        <StudioShowcaseView
          atelier={atelier}
          creationName={creationName}
          templateId={currentTemplate.id}
          templateName={currentTemplate.name}
          constructionModeLabel={activeModeLabel}
          slots={slots}
          personalization={personalization}
          previewImageUrl={snapshotUrl}
          shareUrl={shareUrlForReview}
          clientPhotoOriginalUrl={clientPhotoOriginalUrl || undefined}
          clientPhotoProcessedUrl={clientPhotoProcessedUrl || undefined}
          bom={bomCalc.bom}
          materials={materials}
          compositionDescription={bomCalc.compositionDescription}
          onBackToEditor={() => setScreenMode('editor')}
          onEditRole={(role) => {
            setScreenMode('editor');
            handleSelectSlotOnCanvas(role, role);
          }}
          onRequestSubmitted={() => {
            try {
              window.localStorage.removeItem(draftStorageKey);
            } catch {
              // ignore
            }
          }}
        />
      ) : (
        <main className="flex-1 max-w-[1640px] w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-28 lg:pb-8 space-y-4">
          {/* Guided Stepper Bar (Desktop + Mobile scrollable) */}
          <nav
            aria-label="Etapas da personalização"
            className="bg-white border border-[#E2E7F0] rounded-2xl p-2 shadow-[var(--shadow-card)] flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {wizardSteps.map((step, idx) => {
              const active = step.id === activeStep;
              const done = isStepCompleted(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => {
                    setActiveStep(step.id);
                    if (step.focusRole) {
                      assembler2dRef.current?.focusRole(step.focusRole);
                    }
                  }}
                  className={`shrink-0 min-h-[42px] px-3 sm:px-4 rounded-xl flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#12151E] text-white shadow-xs'
                      : done
                      ? 'bg-[#F4F6FA] text-[#12151E] hover:bg-[#EAEEF5]'
                      : 'text-[#5B6679] hover:text-[#12151E] hover:bg-[#F4F6FA]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[10.5px] font-bold flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[var(--primary)] text-white'
                        : done
                        ? 'bg-emerald-500/15 text-emerald-700'
                        : 'bg-[#E2E7F0] text-[#5B6679]'
                    }`}
                  >
                    {done && !active ? <Check className="w-3 h-3 stroke-[2.5]" /> : idx + 1}
                  </span>
                  <span className="sm:hidden">{step.shortLabel}</span>
                  <span className="hidden sm:inline">{step.label}</span>
                  {step.optional && (
                    <span
                      className={`hidden xl:inline text-[10px] font-medium ${
                        active ? 'text-white/70' : 'text-[#8792A5]'
                      }`}
                    >
                      opcional
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Draft / Link Notice Strip */}
          {(draftRestored || linkRestored) && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-white border border-[#E2E7F0] text-xs">
              <span className="font-medium text-[#334155]">
                {linkRestored
                  ? 'Composição carregada a partir de um link compartilhado.'
                  : 'Continuando do seu rascunho salvo neste aparelho.'}
              </span>
              <button
                type="button"
                onClick={handleClearDraft}
                className="font-semibold text-[#5B6679] hover:text-rose-600 underline cursor-pointer"
              >
                Limpar e recomeçar
              </button>
            </div>
          )}

          {/* Split Workspace: 2D Workbench (Protagonist) + Step Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
            {/* A. ÁREA DE VISUALIZAÇÃO 2D */}
            <section className="lg:col-span-7 lg:sticky lg:top-[80px] min-w-0">
              {/* Mobile Preview Toggle Bar */}
              <div className="lg:hidden flex items-center justify-between gap-2 mb-2 px-1">
                <button
                  type="button"
                  onClick={() => setMobilePreviewCollapsed((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#12151E] cursor-pointer"
                >
                  {mobilePreviewCollapsed ? (
                    <ChevronDown className="w-4 h-4 text-[var(--primary)]" />
                  ) : (
                    <ChevronUp className="w-4 h-4 text-[var(--primary)]" />
                  )}
                  <span>{mobilePreviewCollapsed ? 'Mostrar prévia 2D' : 'Ocultar prévia 2D'}</span>
                </button>
                {!mobilePreviewCollapsed && (
                  <button
                    type="button"
                    onClick={() => setMobilePreviewExpanded((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] cursor-pointer"
                  >
                    {mobilePreviewExpanded ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>Reduzir</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Ampliar</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {!mobilePreviewCollapsed && (
                <div
                  className={`w-full transition-all duration-200 ${
                    mobilePreviewExpanded ? 'h-[72dvh]' : 'h-[380px] sm:h-[480px]'
                  } lg:h-[calc(100dvh-168px)] lg:min-h-[520px] lg:max-h-[820px]`}
                >
                  <RosaryVisualAssembler
                    ref={assembler2dRef}
                    template={currentTemplate}
                    slots={slots}
                    materials={materials}
                    selectedSlotKey={selectedSlotKey}
                    onSelectSlot={handleSelectSlotOnCanvas}
                    onAssignMaterialToSlot={handleAssignMaterialToSlot}
                    engravingText={personalization.engravingText}
                    centerPhotoUrl={clientPhotoProcessedUrl || undefined}
                  />
                </div>
              )}
            </section>

            {/* B. PAINEL GUIADO DA ETAPA ATUAL */}
            <aside className="lg:col-span-5 min-w-0">
              <div className="rounded-[24px] bg-white border border-[#E2E7F0] shadow-[var(--shadow-card)] overflow-hidden flex flex-col">
                {/* Step Header */}
                <div className="p-5 sm:p-6 pb-4 border-b border-[#EAEEF5] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--primary)]">
                      Etapa {currentStepIndex + 1} de {wizardSteps.length}
                      {currentStepDef.optional ? ' · Opcional' : ''}
                    </span>
                    <div className="flex md:hidden items-center gap-1">
                      <button
                        type="button"
                        onClick={handleUndo}
                        disabled={pastSlots.length === 0}
                        aria-label="Desfazer"
                        className="w-8 h-8 rounded-full border border-[#E2E7F0] bg-[#F4F6FA] inline-flex items-center justify-center disabled:opacity-35"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleRedo}
                        disabled={futureSlots.length === 0}
                        aria-label="Refazer"
                        className="w-8 h-8 rounded-full border border-[#E2E7F0] bg-[#F4F6FA] inline-flex items-center justify-center disabled:opacity-35"
                      >
                        <Redo2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-[#12151E]">
                    {currentStepDef.title}
                  </h1>
                  <p className="text-[13px] text-[#5B6679] leading-relaxed">
                    {currentStepDef.hint}
                  </p>
                </div>

                {/* Step Body */}
                <div className="p-4 sm:p-6 space-y-5 lg:max-h-[calc(100dvh-340px)] lg:overflow-y-auto">
                  {/* STEP 1: MODEL & CONSTRUCTION */}
                  {activeStep === 'model' && (
                    <>
                      <div className="space-y-2.5">
                        <span className="block text-xs font-bold text-[#12151E]">Modelo estrutural</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {templates.map((tpl) => {
                            const active = tpl.id === currentTemplate.id;
                            const totalAves = tpl.decadesCount * tpl.avePerDecade + tpl.stemAveCount;
                            const totalPais = Math.max(0, tpl.decadesCount - 1) + tpl.stemPaiCount;
                            return (
                              <button
                                key={tpl.id}
                                type="button"
                                onClick={() => {
                                  setSelectedTemplateId(tpl.id);
                                  commitSlots((prev) => {
                                    const reconciled = reconcileSlotsWithTemplate(tpl, prev, materials).slots;
                                    return tpl.constructionMode
                                      ? { ...reconciled, constructionMode: tpl.constructionMode }
                                      : reconciled;
                                  });
                                }}
                                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                                  active
                                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] shadow-[0_0_0_2px_rgba(45,91,227,0.14)]'
                                    : 'border-[#E2E7F0] bg-[#F8FAFC] hover:border-[#C5CEE0] hover:bg-white'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-[13.5px] font-bold text-[#12151E] leading-snug">
                                    {tpl.name}
                                  </span>
                                  {active && (
                                    <span className="w-5 h-5 rounded-full bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
                                      <Check className="w-3 h-3 stroke-[2.5]" />
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11.5px] text-[#5B6679] leading-snug">
                                  {tpl.subtitle || `${tpl.decadesCount} ${tpl.decadesCount === 1 ? 'dezena' : 'dezenas'}`}
                                </p>
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#E2E7F0] text-[10.5px] font-mono text-[#475569]">
                                    <Layers className="w-2.5 h-2.5 text-[var(--primary)]" />
                                    {totalAves + totalPais} contas
                                  </span>
                                  {tpl.category && (
                                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#E2E7F0] text-[10.5px] text-[#5B6679]">
                                      {tpl.category}
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <span className="block text-xs font-bold text-[#12151E]">Técnica de montagem</span>
                        <div className="grid grid-cols-3 gap-2">
                          {CONSTRUCTION_MODES.map((m) => {
                            const active = activeModeId === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => commitSlots((prev) => ({ ...prev, constructionMode: m.id }))}
                                className={`min-h-[60px] p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                                  active
                                    ? 'bg-[#12151E] text-white border-[#12151E]'
                                    : 'bg-[#F8FAFC] text-[#334155] border-[#E2E7F0] hover:bg-white'
                                }`}
                              >
                                <span className="block text-xs font-bold">{m.label}</span>
                                <span
                                  className={`hidden sm:block text-[10px] leading-tight mt-0.5 ${
                                    active ? 'text-white/75' : 'text-[#5B6679]'
                                  }`}
                                >
                                  {m.desc}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {quickInspirations.length > 0 && (
                        <div className="space-y-2.5 pt-2 border-t border-[#EAEEF5]">
                          <div className="flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
                            <span className="text-xs font-bold text-[#12151E]">
                              Começar com uma inspiração disponível
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {quickInspirations.map((combo) => (
                              <button
                                key={combo.id}
                                type="button"
                                onClick={() =>
                                  commitSlots((prev) => ({ ...prev, ...combo.apply }))
                                }
                                className="flex items-center gap-3 p-3 rounded-2xl border border-[#E2E7F0] bg-[#F8FAFC] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] text-left transition-all cursor-pointer"
                              >
                                <div className="flex -space-x-1.5 shrink-0">
                                  {combo.swatches.map((hex, idx) => (
                                    <span
                                      key={idx}
                                      className="w-6 h-6 rounded-full border-2 border-white shadow-xs"
                                      style={{ backgroundColor: hex }}
                                    />
                                  ))}
                                </div>
                                <div className="min-w-0">
                                  <span className="block text-xs font-bold text-[#12151E] truncate">
                                    {combo.label}
                                  </span>
                                  <span className="block text-[11px] text-[#5B6679] truncate">
                                    {combo.subtitle}
                                  </span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* CATALOG STEPS (Beads / Crucifix / Centerpiece / Extras) */}
                  {isCatalogStep && (
                    <div className="space-y-4">
                      {/* Sub-selector for Beads */}
                      {activeStep === 'beads' && (
                        <div className="space-y-3">
                          {/* Customization Scope: Global / Decade / Single Bead */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(
                              [
                                { id: 'global', label: 'Geral (AM / PN)' },
                                { id: 'decade', label: 'Por dezena' },
                                { id: 'single', label: 'Conta a conta' },
                              ] as const
                            ).map((mode) => (
                              <button
                                key={mode.id}
                                type="button"
                                onClick={() => {
                                  setBeadScope(mode.id);
                                  if (mode.id === 'single' && (!selectedSlotKey || (!selectedSlotKey.startsWith('decade-') && !selectedSlotKey.startsWith('stem-')))) {
                                    setSelectedSlotKey(`decade-${selectedDecadeIdx}-ave-0`);
                                  }
                                }}
                                className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                                  beadScope === mode.id
                                    ? 'bg-[#12151E] text-white border-[#12151E]'
                                    : 'bg-[#F4F6FA] text-[#5B6679] border-[#E2E7F0] hover:text-[#12151E]'
                                }`}
                              >
                                {mode.label}
                              </button>
                            ))}
                            {customOverridesCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  commitSlots((prev) => ({
                                    ...prev,
                                    decadeOverrides: undefined,
                                    customBeadOverrides: undefined,
                                  }))
                                }
                                className="ml-auto text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                              >
                                Limpar individuais ({customOverridesCount})
                              </button>
                            )}
                          </div>

                          {beadScope === 'single' ? (
                            <div className="rounded-2xl border border-[#E2E7F0] bg-[#F8FAFC] p-3 space-y-2.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-[#12151E]">
                                  Editando: <span className="text-[var(--primary)]">{formatBeadSlotLabel(selectedSlotKey)}</span>
                                </span>
                                <span className="text-[10.5px] text-[#5B6679]">Clique no terço ou abaixo</span>
                              </div>
                              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                                {Array.from({ length: currentTemplate.decadesCount }).map((_, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                      setSelectedDecadeIdx(idx);
                                      setSelectedSlotKey(`decade-${idx}-ave-0`);
                                    }}
                                    className={`shrink-0 px-2.5 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                                      selectedDecadeIdx === idx
                                        ? 'bg-white border-[var(--primary)] text-[var(--primary-ink)] shadow-2xs'
                                        : 'bg-transparent border-transparent text-[#5B6679] hover:bg-white'
                                    }`}
                                  >
                                    {idx + 1}ª dez.
                                  </button>
                                ))}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {Array.from({ length: currentTemplate.avePerDecade }).map((_, b) => {
                                  const key = `decade-${selectedDecadeIdx}-ave-${b}`;
                                  const isCur = selectedSlotKey === key;
                                  const hasOv = Boolean(slots.customBeadOverrides?.[key]);
                                  return (
                                    <button
                                      key={key}
                                      type="button"
                                      onClick={() => setSelectedSlotKey(key)}
                                      className={`w-7 h-7 rounded-full text-[10.5px] font-bold border transition-all cursor-pointer ${
                                        isCur
                                          ? 'bg-[var(--primary)] text-white border-[var(--primary)] scale-110'
                                          : hasOv
                                          ? 'bg-amber-100 text-amber-900 border-amber-400'
                                          : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[var(--primary)]'
                                      }`}
                                      title={`Ave-Maria ${b + 1}`}
                                    >
                                      {b + 1}
                                    </button>
                                  );
                                })}
                                {selectedDecadeIdx < currentTemplate.decadesCount - 1 && (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedSlotKey(`decade-${selectedDecadeIdx}-pai`)}
                                    className={`px-2.5 h-7 rounded-full text-[10.5px] font-bold border transition-all cursor-pointer ${
                                      selectedSlotKey === `decade-${selectedDecadeIdx}-pai`
                                        ? 'bg-[#12151E] text-white border-[#12151E]'
                                        : slots.customBeadOverrides?.[`decade-${selectedDecadeIdx}-pai`]
                                        ? 'bg-amber-100 text-amber-900 border-amber-400'
                                        : 'bg-white text-[#12151E] border-[#CBD5E1] hover:border-[#12151E]'
                                    }`}
                                    title="Pai-Nosso após esta dezena"
                                  >
                                    PN
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <>
                              {beadScope === 'decade' && (
                                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                                  {Array.from({ length: currentTemplate.decadesCount }).map((_, idx) => {
                                    const hasOv = Boolean(slots.decadeOverrides?.[idx]);
                                    const active = selectedDecadeIdx === idx;
                                    return (
                                      <button
                                        key={idx}
                                        type="button"
                                        onClick={() => setSelectedDecadeIdx(idx)}
                                        className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                          active
                                            ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                                            : hasOv
                                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                                            : 'border-[#E2E7F0] bg-[#F8FAFC] text-[#5B6679]'
                                        }`}
                                      >
                                        {idx + 1}ª Dezena{hasOv ? ' •' : ''}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#F4F6FA] border border-[#E2E7F0]">
                                {(
                                  [
                                    { id: 'ave_maria', label: 'Ave-Marias' },
                                    { id: 'pai_nosso', label: 'Pai-Nossos' },
                                  ] as const
                                ).map((t) => {
                                  const disabled = editableRoleSet ? !editableRoleSet.has(t.id) : false;
                                  const active = activeRoleForCatalog === t.id;
                                  return (
                                    <button
                                      key={t.id}
                                      type="button"
                                      disabled={disabled}
                                      onClick={() => {
                                        setBeadTarget(t.id);
                                        setSelectedSlotKey(t.id);
                                      }}
                                      className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-40 ${
                                        active
                                          ? 'bg-white text-[#12151E] shadow-xs'
                                          : 'text-[#5B6679] hover:text-[#12151E]'
                                      }`}
                                    >
                                      {t.label}
                                    </button>
                                  );
                                })}
                              </div>

                              {beadScope === 'global' && (
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  {activeRoleForCatalog === 'pai_nosso' && slots.aveMaria?.materialId ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        commitSlots((prev) => ({
                                          ...prev,
                                          paiNosso: prev.aveMaria ? { ...prev.aveMaria } : prev.paiNosso,
                                        }))
                                      }
                                      className="font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                                    >
                                      Usar a mesma conta das Ave-Marias nos Pai-Nossos (AM + PN)
                                    </button>
                                  ) : activeRoleForCatalog === 'ave_maria' && slots.aveMaria?.materialId ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        commitSlots((prev) => ({
                                          ...prev,
                                          paiNosso: prev.aveMaria ? { ...prev.aveMaria } : prev.paiNosso,
                                        }))
                                      }
                                      className="font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                                    >
                                      Aplicar esta bolinha também nos Pai-Nossos (AM + PN)
                                    </button>
                                  ) : null}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}

                      {/* Sub-selector for Extras */}
                      {activeStep === 'extras' && (
                        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                          {(
                            [
                              { id: 'fio_corrente', label: 'Fio / Corrente' },
                              { id: 'tulipa', label: 'Tulipa' },
                              { id: 'passante', label: 'Passante' },
                              { id: 'contra_pino', label: 'Contra pino' },
                              { id: 'separador', label: 'Separadores' },
                              { id: 'embalagem', label: 'Embalagem' },
                            ] as const
                          ).map((tab) => {
                            if (editableRoleSet && !editableRoleSet.has(tab.id)) return null;
                            const active = activeRoleForCatalog === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                  setExtraTarget(tab.id);
                                  setSelectedSlotKey(tab.id);
                                }}
                                className={`shrink-0 min-h-[38px] px-3.5 rounded-full text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                                  active
                                    ? 'bg-[#12151E] text-white border-[#12151E]'
                                    : 'bg-[#F4F6FA] text-[#5B6679] border-[#E2E7F0] hover:text-[#12151E]'
                                }`}
                              >
                                {tab.label}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Search & Color Harmony Filters */}
                      <div className="space-y-2.5">
                        <div className="relative">
                          <Search className="w-4 h-4 text-[#8792A5] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={catalogSearch}
                            onChange={(e) => setCatalogSearch(e.target.value)}
                            placeholder={`Buscar em ${ROLE_LABELS[activeRoleForCatalog] || 'materiais'}…`}
                            className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#E2E7F0] bg-[#F8FAFC] text-[13px] focus:outline-none focus:border-[var(--primary)] focus:bg-white transition-colors"
                          />
                        </div>

                        {roleColorFilters.length > 1 && (
                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                            <button
                              type="button"
                              onClick={() => setActiveColorFilter('all')}
                              className={`shrink-0 min-h-[32px] px-3 rounded-full text-[11.5px] font-semibold border cursor-pointer ${
                                activeColorFilter === 'all'
                                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                                  : 'border-[#E2E7F0] bg-white text-[#5B6679] hover:text-[#12151E]'
                              }`}
                            >
                              Todas as cores
                            </button>
                            {roleColorFilters.map((colorLabel) => (
                              <button
                                key={colorLabel}
                                type="button"
                                onClick={() => setActiveColorFilter(colorLabel)}
                                className={`shrink-0 min-h-[32px] px-3 rounded-full text-[11.5px] font-semibold border cursor-pointer ${
                                  activeColorFilter === colorLabel
                                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                                    : 'border-[#E2E7F0] bg-white text-[#5B6679] hover:text-[#12151E]'
                                }`}
                              >
                                {colorLabel}
                              </button>
                            ))}
                          </div>
                        )}

                        {(activeRoleForCatalog === 'separador' ||
                          activeRoleForCatalog === 'tulipa' ||
                          activeRoleForCatalog === 'passante' ||
                          activeRoleForCatalog === 'contra_pino' ||
                          activeRoleForCatalog === 'embalagem') &&
                          activeAssignedId && (
                            <button
                              type="button"
                              onClick={() => {
                                const slotKeyMap: Record<string, keyof StudioRosarySlots> = {
                                  separador: 'separador',
                                  tulipa: 'tulipa',
                                  passante: 'passante',
                                  contra_pino: 'contraPino',
                                  embalagem: 'embalagem',
                                };
                                const k = slotKeyMap[activeRoleForCatalog];
                                if (k) commitSlots((prev) => ({ ...prev, [k]: null }));
                              }}
                              className="text-xs font-semibold text-[#5B6679] hover:text-rose-600 underline cursor-pointer"
                            >
                              Usar sem {ROLE_LABELS[activeRoleForCatalog]?.toLowerCase() || activeRoleForCatalog}
                            </button>
                          )}
                      </div>

                      {/* Responsive Photo-First Material Grid */}
                      {filteredRoleMaterials.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#D0D7E5] bg-[#F8FAFC] p-8 text-center space-y-1.5">
                          <p className="text-sm font-semibold text-[#12151E]">
                            Nenhum material disponível neste filtro
                          </p>
                          <p className="text-xs text-[#5B6679]">
                            Tente limpar a busca ou escolher outra cor.
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3">
                          {filteredRoleMaterials.map((mat) => {
                            const isSelected = activeAssignedId === mat.id;
                            let badgeText: string | undefined;
                            if (activeStep === 'beads') {
                              if (beadScope === 'single' && isSelected) {
                                badgeText = 'NESTA';
                              } else if (beadScope === 'decade' && isSelected) {
                                badgeText = `${selectedDecadeIdx + 1}ª DEZ`;
                              } else if (slots.aveMaria?.materialId === mat.id && slots.paiNosso?.materialId === mat.id) {
                                badgeText = 'AM + PN';
                              } else if (slots.aveMaria?.materialId === mat.id) {
                                badgeText = 'AM';
                              } else if (slots.paiNosso?.materialId === mat.id) {
                                badgeText = 'PN';
                              }
                            }
                            return (
                              <StudioMaterialCard
                                key={mat.id}
                                material={mat}
                                selected={isSelected}
                                badgeText={badgeText}
                                compact
                                onSelect={() => selectMaterialCard(mat)}
                                onInspect={() => setInspectMaterial(mat)}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* STEP 6: PERSONALIZATION & LIVE CIRCULAR PHOTO */}
                  {activeStep === 'personalize' && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-[#12151E] mb-1.5">
                          Nome da sua criação
                        </label>
                        <input
                          type="text"
                          value={creationName}
                          onChange={(e) => setCreationName(e.target.value)}
                          maxLength={60}
                          placeholder="Ex: Terço de Batizado da Maria"
                          className="w-full h-11 px-3.5 rounded-xl border border-[#E2E7F0] bg-[#F8FAFC] text-sm focus:outline-none focus:border-[var(--primary)] focus:bg-white"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {rules.allowCustomEngraving && (
                          <div>
                            <label className="block text-xs font-bold text-[#12151E] mb-1.5">
                              Gravação (opcional)
                            </label>
                            <input
                              type="text"
                              value={personalization.engravingText || ''}
                              maxLength={rules.maxEngravingChars}
                              onChange={(e) =>
                                setPersonalization((p) => ({ ...p, engravingText: e.target.value }))
                              }
                              placeholder="Iniciais ou data"
                              className="w-full h-11 px-3.5 rounded-xl border border-[#E2E7F0] bg-[#F8FAFC] text-sm focus:outline-none focus:border-[var(--primary)] focus:bg-white"
                            />
                            <span className="block text-[10.5px] text-[#8792A5] mt-1 font-mono text-right">
                              {(personalization.engravingText || '').length}/{rules.maxEngravingChars}
                            </span>
                          </div>
                        )}
                        <div>
                          <label className="block text-xs font-bold text-[#12151E] mb-1.5">
                            Ocasião (opcional)
                          </label>
                          <input
                            type="text"
                            value={personalization.occasion || ''}
                            onChange={(e) =>
                              setPersonalization((p) => ({ ...p, occasion: e.target.value }))
                            }
                            placeholder="Ex: Casamento, Crisma"
                            className="w-full h-11 px-3.5 rounded-xl border border-[#E2E7F0] bg-[#F8FAFC] text-sm focus:outline-none focus:border-[var(--primary)] focus:bg-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#12151E] mb-1.5">
                          Observações para o artesão
                        </label>
                        <textarea
                          rows={3}
                          value={personalization.dedicationNote || ''}
                          onChange={(e) =>
                            setPersonalization((p) => ({ ...p, dedicationNote: e.target.value }))
                          }
                          placeholder="Algum cuidado especial, preferência de presente ou prazo desejado?"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E7F0] bg-[#F8FAFC] text-sm focus:outline-none focus:border-[var(--primary)] focus:bg-white"
                        />
                      </div>

                      {currentTemplate.allowClientPhoto !== false && (
                        <div className="pt-1 space-y-2">
                          <label className="block text-xs font-bold text-[#12151E]">
                            Fotografia para o entremeio (opcional)
                          </label>
                          {clientPhotoProcessedUrl ? (
                            <div className="flex items-center gap-3 p-3.5 rounded-2xl border border-[var(--primary-soft-border)] bg-[var(--primary-soft)]">
                              <img
                                src={clientPhotoProcessedUrl}
                                alt="Foto ajustada"
                                className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-sm shrink-0"
                              />
                              <div className="flex-1 min-w-0 text-xs space-y-1">
                                <p className="font-bold text-[#12151E]">
                                  Prévia aplicada no entremeio
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setPhotoModalOpen(true)}
                                  className="text-[var(--primary)] font-semibold hover:underline cursor-pointer"
                                >
                                  Ajustar recorte circular
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setClientPhotoOriginalUrl('');
                                  setClientPhotoProcessedUrl('');
                                }}
                                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-[#5B6679] hover:text-rose-600 cursor-pointer"
                                aria-label="Remover fotografia"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <label className="flex flex-col items-center justify-center gap-2 min-h-[96px] p-4 rounded-2xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] hover:border-[var(--primary)] cursor-pointer text-center transition-colors">
                              <ImagePlus className="w-6 h-6 text-[var(--primary)]" aria-hidden="true" />
                              <div>
                                <span className="block text-xs font-bold text-[#12151E]">
                                  Enviar foto (JPEG, PNG ou WebP até 4 MB)
                                </span>
                                <span className="block text-[11px] text-[#5B6679] mt-0.5">
                                  Ajuste circular automático exibido ao vivo no entremeio 2D
                                </span>
                              </div>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                onChange={handleClientPhotoUpload}
                                className="hidden"
                              />
                            </label>
                          )}
                          {photoUploadError && (
                            <p role="alert" className="text-xs font-medium text-rose-600">
                              {photoUploadError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Desktop Footer Step Controls */}
                <div className="hidden lg:flex items-center justify-between gap-3 px-6 py-4 border-t border-[#EAEEF5] bg-[#FAFBFC]">
                  <button
                    type="button"
                    onClick={() => {
                      const prev = wizardSteps[currentStepIndex - 1];
                      if (prev) {
                        setActiveStep(prev.id);
                        if (prev.focusRole) assembler2dRef.current?.focusRole(prev.focusRole);
                      }
                    }}
                    disabled={currentStepIndex === 0}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full border border-[#E2E7F0] bg-white hover:bg-[#F4F6FA] text-xs font-semibold text-[#334155] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Voltar
                  </button>

                  {isLastStep ? (
                    <button
                      type="button"
                      onClick={handleGoToReview}
                      disabled={bomCalc.bom.length === 0}
                      className="inline-flex items-center gap-2 min-h-[42px] px-6 rounded-full bg-[#12151E] hover:bg-[#232938] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <span>Revisar Proposta</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const next = wizardSteps[currentStepIndex + 1];
                        if (next) {
                          setActiveStep(next.id);
                          if (next.focusRole) assembler2dRef.current?.focusRole(next.focusRole);
                        }
                      }}
                      className="inline-flex items-center gap-2 min-h-[42px] px-6 rounded-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold cursor-pointer"
                    >
                      <span>Próxima etapa</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </aside>
          </div>
        </main>
      )}

      {/* Mobile Sticky Bottom Wizard Navigation */}
      {screenMode === 'editor' && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[#E2E7F0] bg-white/95 backdrop-blur-md px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-2 shadow-[0_-6px_24px_rgba(12,18,34,0.08)]">
          <button
            type="button"
            onClick={() => {
              const prev = wizardSteps[currentStepIndex - 1];
              if (prev) setActiveStep(prev.id);
            }}
            disabled={currentStepIndex === 0}
            className="min-h-[44px] px-4 rounded-full border border-[#E2E7F0] bg-[#F4F6FA] text-xs font-semibold text-[#12151E] inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>

          <button
            type="button"
            onClick={() => setSummaryOpen(true)}
            className="min-h-[44px] px-3 rounded-full text-[11px] font-semibold text-[#5B6679] hover:text-[#12151E] truncate cursor-pointer"
          >
            {bomCalc.bom.length} itens · Etapa {currentStepIndex + 1}/{wizardSteps.length}
          </button>

          {isLastStep ? (
            <button
              type="button"
              onClick={handleGoToReview}
              disabled={bomCalc.bom.length === 0}
              className="min-h-[44px] px-5 rounded-full bg-[#12151E] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <span>Revisar</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                const next = wizardSteps[currentStepIndex + 1];
                if (next) setActiveStep(next.id);
              }}
              className="min-h-[44px] px-5 rounded-full bg-[var(--primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <span>Próxima</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Lightbox de Inspeção */}
      <StudioMaterialLightbox
        material={inspectMaterial}
        roleLabel={inspectMaterial ? ROLE_LABELS[inspectMaterial.role] || inspectMaterial.role : ''}
        isSelected={Boolean(inspectMaterial && activeAssignedId === inspectMaterial.id)}
        onClose={() => setInspectMaterial(null)}
        onSelect={(mat) => {
          selectMaterialCard(mat);
          setInspectMaterial(null);
        }}
      />

      {/* Drawer de Resumo / Pular para Etapa */}
      <StudioSummarySheet
        open={summaryOpen}
        validationIssues={compositionIssues}
        template={currentTemplate}
        constructionModeLabel={activeModeLabel}
        bom={bomCalc.bom}
        materials={materials}
        personalization={personalization}
        clientPhotoProcessedUrl={clientPhotoProcessedUrl || undefined}
        copiedShareUrl={copiedShareUrl}
        onClose={() => setSummaryOpen(false)}
        onJumpToRole={(role) => handleSelectSlotOnCanvas(role, role)}
        onJumpToPersonalization={() => setActiveStep('personalize')}
        onCopyShareLink={handleCopyShareLink}
        onClearDraft={handleClearDraft}
        onReview={handleGoToReview}
      />

      {/* Modal de Recorte Circular */}
      <CircularPhotoEditorModal
        open={photoModalOpen}
        title="Ajustar Fotografia do Entremeio"
        imageUrl={clientPhotoOriginalUrl}
        defaultCircular
        onClose={() => setPhotoModalOpen(false)}
        onSave={(processedUrl) => {
          setClientPhotoProcessedUrl(processedUrl);
          setPhotoModalOpen(false);
        }}
      />

      {/* Confirmação não-bloqueante de material possivelmente duplicado */}
      {duplicateConfirm && (
        <div
          className="fixed inset-0 z-50 bg-[#0C1222]/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Material possivelmente duplicado"
        >
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#E2E7F0] shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#12151E]">
                  Material possivelmente duplicado!
                </h3>
                <p className="text-sm text-[#5B6679] leading-relaxed">
                  Você já adicionou <strong>{duplicateConfirm.materialName}</strong> em{' '}
                  <strong>{duplicateConfirm.otherRolesLabel}</strong>. Deseja adicionar novamente?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDuplicateConfirm(null)}
                className="min-h-[44px] px-4 rounded-full border border-[#E2E7F0] text-xs font-semibold text-[#5B6679] hover:text-[#12151E] hover:bg-[#F4F6FA] cursor-pointer"
              >
                Não, cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = duplicateConfirm;
                  confirmedDuplicatesRef.current.add(`${target.role}::${target.materialId}`);
                  applyAssignedMaterial(target.slotKey, target.role, target.materialId);
                  setDuplicateConfirm(null);
                }}
                className="min-h-[44px] px-5 rounded-full bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                Sim, continuar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
