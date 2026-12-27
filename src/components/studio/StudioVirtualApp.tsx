'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  ImagePlus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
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
} from '../../lib/studio/catalogHelpers';
import { processInventoryImage, resolveCorsSafeImageUrl } from '../../lib/studio/imageProcessor';
import { CircularPhotoEditorModal } from './CircularPhotoEditorModal';
import {
  RosaryVisualAssembler,
  type RosaryVisualAssemblerHandle,
} from './RosaryVisualAssembler';
import { StudioShowcaseView } from './StudioShowcaseView';

const ROLE_TABS: Array<{ id: StudioComponentRole; label: string; shortLabel: string }> = [
  { id: 'ave_maria', label: 'Contas Ave-Maria', shortLabel: 'Ave-Maria' },
  { id: 'pai_nosso', label: 'Contas Pai-Nosso', shortLabel: 'Pai-Nosso' },
  { id: 'entremeio', label: 'Entremeios & Medalhas', shortLabel: 'Entremeios' },
  { id: 'crucifixo', label: 'Crucifixos', shortLabel: 'Crucifixos' },
  { id: 'separador', label: 'Separadores', shortLabel: 'Separadores' },
  { id: 'fio_corrente', label: 'Fios & Correntes', shortLabel: 'Fios' },
  { id: 'embalagem', label: 'Embalagens', shortLabel: 'Embalagens' },
];

const ROLE_LABELS: Record<string, string> = {
  ave_maria: 'Ave-Maria',
  pai_nosso: 'Pai-Nosso',
  entremeio: 'Entremeio',
  crucifixo: 'Crucifixo',
  separador: 'Separador',
  fio_corrente: 'Fio / Corrente',
  embalagem: 'Embalagem',
};

function pickFirstByRole(
  list: StudioCatalogMaterial[],
  role: StudioComponentRole
): StudioCatalogMaterial | undefined {
  const inStock = list.filter((m) => m.role === role && m.availableStock > 0);
  if (inStock.length > 0) return inStock[0];
  return list.find((m) => m.role === role);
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

  // Editor state (exclusively 2D, no login required, no public prices)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(DEFAULT_ROSARY_TEMPLATES[0].id);
  const [slots, setSlots] = useState<StudioRosarySlots>({});
  const [creationName, setCreationName] = useState('Minha Personalização');
  const [personalization, setPersonalization] = useState<StudioPersonalization>({
    engravingText: '',
    occasion: '',
    dedicationNote: '',
  });
  const [activeRoleTab, setActiveRoleTab] = useState<StudioComponentRole>('ave_maria');
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>('ave_maria');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);

  // Client optional photo (circular crop & lighting adjustment preserving original)
  const [clientPhotoOriginalUrl, setClientPhotoOriginalUrl] = useState<string>('');
  const [clientPhotoProcessedUrl, setClientPhotoProcessedUrl] = useState<string>('');
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState('');

  // Proposal Review screen state
  const [screenMode, setScreenMode] = useState<'editor' | 'review'>('editor');
  const [snapshotUrl, setSnapshotUrl] = useState('');

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch(`/api/studio/catalog?tenantId=${encodeURIComponent(initialTenantId)}`, {
        cache: 'no-store',
      });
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
              mats = activeLocal.map((item) =>
                buildStudioCatalogMaterial(
                  item,
                  undefined,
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

      // Restore unfinished draft
      let restored: { templateId?: string; slots?: StudioRosarySlots; creationName?: string; personalization?: StudioPersonalization } | null = null;
      if (typeof window !== 'undefined') {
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

      setSlots((prev) => {
        if (prev.aveMaria?.materialId || prev.crucifixo?.materialId) return prev;
        if (restored?.slots) {
          setDraftRestored(true);
          return restored.slots;
        }
        const ave = pickFirstByRole(mats, 'ave_maria');
        const pai = pickFirstByRole(mats, 'pai_nosso') || ave;
        const ent = pickFirstByRole(mats, 'entremeio');
        const cruz = pickFirstByRole(mats, 'crucifixo');
        const sep = pickFirstByRole(mats, 'separador');
        const fio = pickFirstByRole(mats, 'fio_corrente');
        return {
          aveMaria: ave ? { materialId: ave.id, scale: 1 } : undefined,
          paiNosso: pai ? { materialId: pai.id, scale: 1 } : undefined,
          entremeio: ent ? { materialId: ent.id, scale: 1 } : undefined,
          crucifixo: cruz ? { materialId: cruz.id, scale: 1 } : undefined,
          separador: sep ? { materialId: sep.id, scale: 1 } : null,
          fioCorrente: fio ? { materialId: fio.id } : undefined,
          constructionMode: loadedTemplates[0]?.constructionMode || 'chain',
        };
      });

      if (loadedTemplates.length > 0) {
        setSelectedTemplateId((curr) =>
          restored?.templateId && loadedTemplates.some((t) => t.id === restored!.templateId)
            ? restored.templateId!
            : loadedTemplates.some((t) => t.id === curr)
            ? curr
            : loadedTemplates[0].id
        );
      }
    } catch {
      setLoadError('Erro de conexão ao consultar o catálogo do ateliê.');
    } finally {
      setLoading(false);
    }
  }, [initialTenantId, draftStorageKey]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  // Persist draft locally (no reservation, no stock deduction)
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

  // Generate proportional circular bead previews automatically for real photos without saved cutout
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
          // fallback cleanly
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [rawMaterials, processedCutouts]);

  const materials: StudioCatalogMaterial[] = useMemo(() => {
    return rawMaterials.map((m) => ({
      ...m,
      cutoutDataUrl: m.cutoutDataUrl || processedCutouts[m.id],
    }));
  }, [rawMaterials, processedCutouts]);

  const currentTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0] || DEFAULT_ROSARY_TEMPLATES[0],
    [templates, selectedTemplateId]
  );

  // Filter materials by model compatibility when allowedMaterialIds is configured
  const compatibleMaterials = useMemo(() => {
    if (!currentTemplate.allowedMaterialIds || currentTemplate.allowedMaterialIds.length === 0) {
      return materials;
    }
    const allowed = new Set(currentTemplate.allowedMaterialIds);
    return materials.filter((m) => allowed.has(m.id));
  }, [materials, currentTemplate.allowedMaterialIds]);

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
        displayName: m.displayName,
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

  const handleAssignMaterialToSlot = useCallback(
    (slotKey: string, role: StudioComponentRole, materialId: string) => {
      setSlots((prev) => {
        const next: StudioRosarySlots = {
          ...prev,
          customBeadOverrides: { ...(prev.customBeadOverrides || {}) },
        };
        if (slotKey === 'crucifixo' || role === 'crucifixo') next.crucifixo = { materialId };
        else if (slotKey === 'entremeio' || role === 'entremeio') next.entremeio = { materialId };
        else if (slotKey === 'separador' || role === 'separador') next.separador = { materialId };
        else if (slotKey === 'fio_corrente' || role === 'fio_corrente') next.fioCorrente = { materialId };
        else if (slotKey === 'embalagem' || role === 'embalagem') next.embalagem = { materialId };
        else if (slotKey === 'ave_maria') next.aveMaria = { materialId };
        else if (slotKey === 'pai_nosso') next.paiNosso = { materialId };
        else if (slotKey.startsWith('decade-') || slotKey.startsWith('stem-')) {
          if (rules.allowPerDecadeCustomization) {
            next.customBeadOverrides![slotKey] = materialId;
          } else if (role === 'pai_nosso') next.paiNosso = { materialId };
          else next.aveMaria = { materialId };
        }
        return next;
      });
    },
    [rules.allowPerDecadeCustomization]
  );

  const handleSelectSlot = useCallback((slotKey: string, role: StudioComponentRole) => {
    setSelectedSlotKey(slotKey);
    setActiveRoleTab(role);
  }, []);

  const handleClientPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setPhotoUploadError('Formato não suportado. Envie uma imagem JPEG, PNG, WebP ou GIF.');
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
  };

  const filteredRoleMaterials = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return compatibleMaterials.filter((m) => {
      if (m.role !== activeRoleTab) return false;
      if (m.availableStock <= 0) return false;
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.colorName.toLowerCase().includes(q) ||
        m.materialType.toLowerCase().includes(q)
      );
    });
  }, [compatibleMaterials, activeRoleTab, catalogSearch]);

  const activeAssignedId = useMemo(() => {
    if (!selectedSlotKey) return undefined;
    if (selectedSlotKey === 'crucifixo') return slots.crucifixo?.materialId;
    if (selectedSlotKey === 'entremeio') return slots.entremeio?.materialId;
    if (selectedSlotKey === 'separador') return slots.separador?.materialId;
    if (selectedSlotKey === 'fio_corrente') return slots.fioCorrente?.materialId;
    if (selectedSlotKey === 'embalagem') return slots.embalagem?.materialId;
    if (selectedSlotKey === 'ave_maria') return slots.aveMaria?.materialId;
    if (selectedSlotKey === 'pai_nosso') return slots.paiNosso?.materialId;
    return slots.customBeadOverrides?.[selectedSlotKey] || slots.aveMaria?.materialId;
  }, [selectedSlotKey, slots]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex flex-col items-center justify-center p-6 space-y-3 font-sans">
        <div className="w-10 h-10 rounded-full border-4 border-[var(--primary)] border-t-transparent animate-spin" />
        <p className="text-base font-semibold text-[#14161F]">Preparando Studio 2D…</p>
      </div>
    );
  }

  if (!rules.enabled) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full rounded-[22px] bg-white border border-[#E4E7EC] p-8 text-center space-y-3">
          <Sparkles className="w-9 h-9 text-[var(--primary)] mx-auto" />
          <h1 className="text-xl font-bold text-[#14161F]">{atelier.companyName}</h1>
          <p className="text-sm text-[#667085]">
            O Studio de Personalização está temporariamente em manutenção.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#14161F] flex flex-col font-sans">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E4E7EC] px-4 sm:px-6 lg:px-8 h-16 flex items-center">
        <div className="max-w-[1600px] w-full mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F2F4F7] border border-[#E4E7EC] flex items-center justify-center text-lg shrink-0 overflow-hidden">
              {atelier.logo && (atelier.logo.startsWith('http') || atelier.logo.startsWith('data:')) ? (
                <img src={atelier.logo} alt={atelier.companyName} className="w-7 h-7 object-contain" />
              ) : (
                <span>{atelier.logo || '📿'}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm sm:text-[15px] tracking-tight truncate">
                  {atelier.companyName}
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#667085] hidden sm:inline">
                  · Studio 2D
                </span>
              </div>
              <p className="text-xs text-[#667085] truncate hidden sm:block">
                Personalize seu produto e envie para avaliação
              </p>
            </div>
          </div>

          {screenMode === 'editor' && (
            <button
              type="button"
              onClick={handleGoToReview}
              disabled={bomCalc.bom.length === 0}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#14161F] hover:bg-[#272B3A] text-white text-[13px] font-semibold transition-colors disabled:opacity-50"
            >
              <span>Revisar Proposta</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {loadError ? (
        <div className="max-w-md mx-auto my-14 p-6 rounded-2xl bg-white border border-rose-200 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
          <p className="text-sm font-medium">{loadError}</p>
          <button
            type="button"
            onClick={fetchCatalog}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#14161F] text-white text-xs font-semibold"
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
          slots={slots}
          personalization={personalization}
          previewImageUrl={snapshotUrl}
          clientPhotoOriginalUrl={clientPhotoOriginalUrl || undefined}
          clientPhotoProcessedUrl={clientPhotoProcessedUrl || undefined}
          bom={bomCalc.bom}
          compositionDescription={bomCalc.compositionDescription}
          onBackToEditor={() => setScreenMode('editor')}
          onRequestSubmitted={() => {
            try {
              window.localStorage.removeItem(draftStorageKey);
            } catch {
              // ignore
            }
          }}
        />
      ) : (
        <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">
            {/* A. ÁREA DE VISUALIZAÇÃO 2D (Protagonista Sticky) */}
            <section className="lg:col-span-7 lg:sticky lg:top-[84px] min-w-0">
              <div className="w-full h-[500px] sm:h-[600px] lg:h-[calc(100dvh-120px)] min-h-[480px] max-h-[820px]">
                <RosaryVisualAssembler
                  ref={assembler2dRef}
                  template={currentTemplate}
                  slots={slots}
                  materials={materials}
                  selectedSlotKey={selectedSlotKey}
                  onSelectSlot={handleSelectSlot}
                  onAssignMaterialToSlot={handleAssignMaterialToSlot}
                  engravingText={personalization.engravingText}
                />
              </div>
            </section>

            {/* B. PAINEL DE CONFIGURAÇÃO & C. RESUMO DA COMPOSIÇÃO */}
            <aside className="lg:col-span-5 space-y-5 min-w-0 pb-6">
              <div className="space-y-1.5 pb-4 border-b border-[#E4E7EC]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F2F4F7] border border-[#E4E7EC] text-[11px] font-semibold text-[#374151]">
                    Configurador 2D · Orçamento sob avaliação
                  </span>
                  {draftRestored && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-800">
                      Rascunho restaurado
                    </span>
                  )}
                </div>
                <h1 className="text-2xl font-bold tracking-[-0.025em] text-[#14161F]">
                  Monte sua Personalização
                </h1>
                <p className="text-[13px] text-[#667085] leading-relaxed">
                  Escolha o modelo, os materiais disponíveis e envie sua proposta para que nossa equipe prepare seu orçamento pelo WhatsApp.
                </p>
              </div>

              {/* 1. Modelo Estrutural & Montagem */}
              <div className="rounded-[22px] bg-white border border-[#E4E7EC] p-5 space-y-4 shadow-[var(--shadow-card)]">
                <h2 className="text-[15px] font-bold text-[#14161F]">1. Modelo Estrutural</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {templates.map((tpl) => {
                    const active = tpl.id === currentTemplate.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSelectedTemplateId(tpl.id);
                          if (tpl.constructionMode) {
                            setSlots((prev) => ({ ...prev, constructionMode: tpl.constructionMode }));
                          }
                        }}
                        className={`text-left px-3.5 py-2.5 rounded-xl border transition-all ${
                          active
                            ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[#14161F]'
                            : 'border-[#E4E7EC] bg-[#F8F9FB] text-[#374151] hover:border-[#D0D5DD]'
                        }`}
                      >
                        <span className="block text-[13px] font-semibold truncate">{tpl.name}</span>
                        <span className="block text-[11px] text-[#667085] truncate">{tpl.subtitle}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-semibold text-[#374151]">Tipo de Montagem</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'chain', label: 'Corrente' },
                        { id: 'wired', label: 'Aramado' },
                        { id: 'cord', label: 'Cordão' },
                      ] as Array<{ id: StudioConstructionMode; label: string }>
                    ).map((m) => {
                      const active =
                        (slots.constructionMode || currentTemplate.constructionMode || 'chain') === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSlots((prev) => ({ ...prev, constructionMode: m.id }))}
                          className={`h-9 rounded-xl text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-[#14161F] text-white border-[#14161F]'
                              : 'bg-[#F8F9FB] text-[#374151] border-[#E4E7EC]'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 2. Materiais Disponíveis (sem custos, sem fornecedores) */}
              <div className="rounded-[22px] bg-white border border-[#E4E7EC] overflow-hidden shadow-[var(--shadow-card)]">
                <div className="p-5 pb-4 border-b border-[#E4E7EC] space-y-3">
                  <h2 className="text-[15px] font-bold text-[#14161F]">2. Escolha dos Materiais</h2>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#98A2B3] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="Buscar por nome, cor ou material…"
                      className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] text-[13px] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {ROLE_TABS.map((tab) => {
                      const active = activeRoleTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveRoleTab(tab.id);
                            setSelectedSlotKey(tab.id);
                          }}
                          className={`shrink-0 h-8 px-3 rounded-full text-xs font-semibold border whitespace-nowrap ${
                            active
                              ? 'bg-[#14161F] text-white border-[#14161F]'
                              : 'bg-[#F8F9FB] text-[#667085] border-[#E4E7EC] hover:text-[#14161F]'
                          }`}
                        >
                          {tab.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 max-h-[380px] overflow-y-auto">
                  {filteredRoleMaterials.length === 0 ? (
                    <p className="text-[13px] text-[#667085] text-center py-8">
                      Nenhum material disponível nesta categoria.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {filteredRoleMaterials.map((mat) => {
                        const isSelected = activeAssignedId === mat.id;
                        const isBead = mat.role === 'ave_maria' || mat.role === 'pai_nosso';
                        const thumb = mat.useSolidColor
                          ? ''
                          : mat.cutoutDataUrl || resolveCorsSafeImageUrl(mat.imageUrl);
                        return (
                          <button
                            key={mat.id}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/studio-material-id', mat.id);
                            }}
                            onClick={() => {
                              const targetKey =
                                selectedSlotKey &&
                                ((selectedSlotKey.includes('-ave-') && mat.role === 'ave_maria') ||
                                  ((selectedSlotKey.endsWith('-pai') || selectedSlotKey.startsWith('stem-pai')) &&
                                    mat.role === 'pai_nosso'))
                                  ? selectedSlotKey
                                  : mat.role;
                              handleAssignMaterialToSlot(targetKey, mat.role, mat.id);
                              setSelectedSlotKey(targetKey);
                            }}
                            className={`text-left flex items-center gap-3 p-3 rounded-xl border transition-all ${
                              isSelected
                                ? 'border-[var(--primary)] bg-[var(--primary-soft)] shadow-xs'
                                : 'border-[#E4E7EC] bg-white hover:bg-[#F8F9FB]'
                            }`}
                          >
                            <div
                              className={`w-12 h-12 bg-[#F8F9FB] border border-[#E4E7EC] shrink-0 flex items-center justify-center overflow-hidden ${
                                isBead ? 'rounded-full p-0.5' : 'rounded-xl p-1'
                              }`}
                            >
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={mat.displayName}
                                  draggable={false}
                                  className={`w-full h-full ${
                                    isBead ? 'object-cover rounded-full' : 'object-contain'
                                  }`}
                                />
                              ) : (
                                <span
                                  className="w-8 h-8 rounded-full border border-black/15"
                                  style={{ backgroundColor: mat.hexColor }}
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-1">
                                <p className="text-[13px] font-semibold text-[#14161F] truncate">
                                  {mat.displayName}
                                </p>
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-[var(--primary)] shrink-0 mt-0.5" />
                                )}
                              </div>
                              <p className="text-[11px] text-[#667085] truncate">
                                {mat.colorName} · {mat.dimensions}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Personalização & Fotografia Circular */}
              <div className="rounded-[22px] bg-white border border-[#E4E7EC] p-5 space-y-4 shadow-[var(--shadow-card)]">
                <h2 className="text-[15px] font-bold text-[#14161F]">3. Personalização &amp; Foto</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                      Identificação da peça
                    </label>
                    <input
                      type="text"
                      value={creationName}
                      onChange={(e) => setCreationName(e.target.value)}
                      maxLength={60}
                      className="w-full h-10 px-3.5 rounded-xl border border-[#E4E7EC] text-[13px] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  {rules.allowCustomEngraving && (
                    <div>
                      <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                        Gravação (opcional)
                      </label>
                      <input
                        type="text"
                        value={personalization.engravingText || ''}
                        maxLength={rules.maxEngravingChars}
                        onChange={(e) =>
                          setPersonalization((p) => ({ ...p, engravingText: e.target.value }))
                        }
                        placeholder="Nome, iniciais ou data"
                        className="w-full h-10 px-3.5 rounded-xl border border-[#E4E7EC] text-[13px] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                      Ocasião (opcional)
                    </label>
                    <input
                      type="text"
                      value={personalization.occasion || ''}
                      onChange={(e) =>
                        setPersonalization((p) => ({ ...p, occasion: e.target.value }))
                      }
                      placeholder="Ex: Casamento, Batizado"
                      className="w-full h-10 px-3.5 rounded-xl border border-[#E4E7EC] text-[13px] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                      Observações
                    </label>
                    <textarea
                      rows={2}
                      value={personalization.dedicationNote || ''}
                      onChange={(e) =>
                        setPersonalization((p) => ({ ...p, dedicationNote: e.target.value }))
                      }
                      placeholder="Detalhes adicionais sobre acabamento ou preferência"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E7EC] text-[13px] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>

                  {currentTemplate.allowClientPhoto !== false && (
                    <div className="sm:col-span-2 pt-1">
                      <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                        Fotografia para medalha / referência (opcional)
                      </label>
                      {clientPhotoProcessedUrl ? (
                        <div className="flex items-center gap-3 p-3 rounded-xl border border-[#E4E7EC] bg-[#F8F9FB]">
                          <img
                            src={clientPhotoProcessedUrl}
                            alt="Foto ajustada"
                            className="w-12 h-12 rounded-full object-cover border border-[#E4E7EC]"
                          />
                          <div className="flex-1 min-w-0 text-xs">
                            <p className="font-semibold text-[#14161F]">Fotografia pronta</p>
                            <button
                              type="button"
                              onClick={() => setPhotoModalOpen(true)}
                              className="text-[var(--primary)] font-semibold hover:underline"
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
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-[#667085] hover:text-rose-600 transition-colors cursor-pointer"
                            aria-label="Remover foto"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-dashed border-[#D0D5DD] bg-[#F8F9FB] hover:bg-[#F2F4F7] cursor-pointer text-xs font-semibold text-[#374151]">
                          <ImagePlus className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                          <span>Enviar fotografia (recorte circular automático)</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            onChange={handleClientPhotoUpload}
                            className="hidden"
                          />
                        </label>
                      )}
                      {photoUploadError && (
                        <p role="alert" className="text-xs font-medium text-rose-600 mt-1.5">
                          {photoUploadError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* C. RESUMO DA COMPOSIÇÃO (sem preço público) */}
              <div className="rounded-[22px] bg-white border border-[#E4E7EC] p-5 space-y-4 shadow-[var(--shadow-card)]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-bold text-[#14161F]">Resumo da Composição</h2>
                  <span className="text-xs text-[#667085]">{bomCalc.bom.length} componentes</span>
                </div>
                <div className="divide-y divide-[#F2F4F7] max-h-48 overflow-y-auto">
                  {bomCalc.bom.map((b) => (
                    <div
                      key={`${b.materialId}-${b.role}`}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <span className="text-[#667085] shrink-0">{ROLE_LABELS[b.role] || b.role}</span>
                      <span className="font-semibold text-[#14161F] truncate">{b.name}</span>
                    </div>
                  ))}
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8F9FB] border border-[#E4E7EC] text-xs text-[#667085] leading-relaxed">
                  Confira sua personalização e avance para revisão. O valor final será calculado pela equipe do ateliê e enviado pelo WhatsApp.
                </div>
                <button
                  type="button"
                  onClick={handleGoToReview}
                  disabled={bomCalc.bom.length === 0}
                  className="w-full h-11 rounded-full bg-[#14161F] hover:bg-[#272B3A] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  Revisar e Enviar Proposta
                </button>
              </div>
            </aside>
          </div>
        </main>
      )}

      <CircularPhotoEditorModal
        open={photoModalOpen}
        title="Ajustar Fotografia da Proposta"
        imageUrl={clientPhotoOriginalUrl}
        defaultCircular
        onClose={() => setPhotoModalOpen(false)}
        onSave={(processedUrl) => {
          setClientPhotoProcessedUrl(processedUrl);
          setPhotoModalOpen(false);
        }}
      />
    </div>
  );
}
