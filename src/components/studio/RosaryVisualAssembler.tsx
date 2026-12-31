'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Camera,
  Crosshair,
  Maximize2,
  Move,
  RotateCcw,
  Ruler,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  RosaryTemplate,
  StudioCatalogMaterial,
  StudioComponentRole,
  StudioConstructionMode,
  StudioRosarySlots,
} from '../../types/studio';
import {
  assembleRosaryScene2D,
  renderSceneToCanvas2D,
  type AssembledNode2D,
  type AssembledScene2D,
} from '../../lib/studio/rosary2dEngine';

export interface RosaryVisualAssemblerHandle {
  captureSnapshot: () => string | null;
  resetView: () => void;
  focusRole: (role: StudioComponentRole | 'all') => void;
}

interface RosaryVisualAssemblerProps {
  template: RosaryTemplate;
  slots: StudioRosarySlots;
  materials: StudioCatalogMaterial[];
  selectedSlotKey: string | null;
  onSelectSlot: (slotKey: string, role: StudioComponentRole) => void;
  onAssignMaterialToSlot: (slotKey: string, role: StudioComponentRole, materialId: string) => void;
  engravingText?: string;
  centerPhotoUrl?: string;
}

type BackdropId = 'light' | 'linen' | 'slate';

const BACKDROPS: Array<{ id: BackdropId; label: string; bg: string; swatch: string; dark?: boolean }> = [
  { id: 'light', label: 'Claro', bg: '#F4F6FA', swatch: '#F4F6FA' },
  { id: 'linen', label: 'Linho', bg: '#ECE7DC', swatch: '#ECE7DC' },
  { id: 'slate', label: 'Ardósia', bg: '#1B2230', swatch: '#1B2230', dark: true },
];

export const RosaryVisualAssembler = forwardRef<
  RosaryVisualAssemblerHandle,
  RosaryVisualAssemblerProps
>(function RosaryVisualAssembler(
  {
    template,
    slots,
    materials,
    selectedSlotKey,
    onSelectSlot,
    onAssignMaterialToSlot,
    engravingText,
    centerPhotoUrl,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<AssembledScene2D | null>(null);
  const revisionRef = useRef(0);

  const [scene, setScene] = useState<AssembledScene2D | null>(null);
  const [rendering, setRendering] = useState(true);
  const [hoveredNode, setHoveredNode] = useState<AssembledNode2D | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [centerPhotoImg, setCenterPhotoImg] = useState<HTMLImageElement | null>(null);
  const [backdrop, setBackdrop] = useState<BackdropId>('light');
  const [showRuler, setShowRuler] = useState(false);
  const [activeFocus, setActiveFocus] = useState<'all' | 'entremeio' | 'crucifixo' | 'ave_maria'>('all');

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const panDragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 1,
  });

  const activeBackdrop = BACKDROPS.find((b) => b.id === backdrop) || BACKDROPS[0];

  useEffect(() => {
    if (!centerPhotoUrl) {
      setCenterPhotoImg(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) setCenterPhotoImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setCenterPhotoImg(null);
    };
    img.src = centerPhotoUrl;
    return () => {
      cancelled = true;
    };
  }, [centerPhotoUrl]);

  const cord = useMemo(
    () => materials.find((m) => m.id === slots.fioCorrente?.materialId),
    [materials, slots.fioCorrente?.materialId]
  );

  const activeMode: StudioConstructionMode =
    slots.constructionMode ||
    template.constructionMode ||
    (cord?.finish === 'cordao' ? 'cord' : 'chain');

  const modeLabel =
    activeMode === 'wired'
      ? 'Aramado'
      : activeMode === 'cord'
      ? 'Cordão'
      : 'Corrente';

  // Estimated physical length (cm) computed strictly from real template & inventory mm dimensions
  const estimatedLengthCm = useMemo(() => {
    const getMm = (id: string | undefined, fallback: number) =>
      Math.max(2, Number(materials.find((m) => m.id === id)?.beadSizeMm || fallback));
    const aveMm = getMm(slots.aveMaria?.materialId, 8);
    const paiMm = getMm(slots.paiNosso?.materialId, 10);
    const entMm = getMm(slots.entremeio?.materialId, 22);
    const cruzMm = getMm(slots.crucifixo?.materialId, 45);
    const gapMm = activeMode === 'wired' ? 4.5 : activeMode === 'cord' ? 1.5 : 3.2;

    const loopAves = template.decadesCount * template.avePerDecade;
    const loopPais = Math.max(0, template.decadesCount - 1);
    const loopHalfLenMm = ((loopAves * (aveMm + gapMm)) + (loopPais * (paiMm + gapMm))) / 2;
    const stemLenMm =
      template.stemAveCount * (aveMm + gapMm) +
      template.stemPaiCount * (paiMm + gapMm) +
      gapMm * 2;
    const totalMm = loopHalfLenMm + entMm + stemLenMm + cruzMm;
    return Math.round(totalMm / 10);
  }, [materials, slots, template, activeMode]);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setActiveFocus('all');
  }, []);

  const focusRole = useCallback((role: StudioComponentRole | 'all') => {
    if (
      role === 'all' ||
      role === 'fio_corrente' ||
      role === 'embalagem' ||
      role === 'separador' ||
      role === 'tulipa' ||
      role === 'passante' ||
      role === 'contra_pino'
    ) {
      resetView();
      return;
    }
    const s = sceneRef.current;
    const vp = viewportRef.current;
    if (!s || !vp) return;
    const targetNode =
      role === 'ave_maria'
        ? s.nodes.find((n) => n.role === 'ave_maria')
        : s.nodes.find((n) => n.role === role);
    if (!targetNode) return;

    const targetZoom = role === 'crucifixo' ? 1.9 : role === 'entremeio' ? 2.15 : 1.75;
    const rect = vp.getBoundingClientRect();
    const fitScale = Math.min((rect.width - 16) / s.width, (rect.height - 16) / s.height);
    const cx = s.width / 2;
    const cy = s.height / 2;
    const dx = (cx - targetNode.position[0]) * fitScale * targetZoom;
    const dy = (cy - targetNode.position[1]) * fitScale * targetZoom;

    setZoom(targetZoom);
    setPan({ x: Math.round(dx), y: Math.round(dy) });
    if (role === 'entremeio' || role === 'crucifixo' || role === 'ave_maria') {
      setActiveFocus(role);
    }
  }, [resetView]);

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => {
      const s = sceneRef.current;
      if (!s) return null;
      const offscreen = document.createElement('canvas');
      renderSceneToCanvas2D(offscreen, s, {
        engravingText,
        centerPhotoImage: centerPhotoImg,
        background: '#F4F6FA',
        dpr: 2,
      });
      try {
        return offscreen.toDataURL('image/png');
      } catch {
        return null;
      }
    },
    resetView,
    focusRole,
  }));

  useEffect(() => {
    const rev = ++revisionRef.current;
    let cancelled = false;
    setRendering(true);

    (async () => {
      const assembled = await assembleRosaryScene2D(template, slots, materials);
      if (cancelled || rev !== revisionRef.current) return;
      sceneRef.current = assembled;
      setScene(assembled);
      setRendering(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [template, slots, materials]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    renderSceneToCanvas2D(canvas, scene, {
      selectedSlotKey,
      engravingText,
      centerPhotoImage: centerPhotoImg,
      background: activeBackdrop.bg,
      dpr: 2,
    });
  }, [scene, selectedSlotKey, engravingText, centerPhotoImg, activeBackdrop.bg]);

  const hitTestNode = useCallback(
    (clientX: number, clientY: number): AssembledNode2D | null => {
      const canvas = canvasRef.current;
      const s = sceneRef.current;
      if (!canvas || !s) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const scale = Math.min(rect.width / s.width, rect.height / s.height);
      const offsetX = (rect.width - s.width * scale) / 2;
      const offsetY = (rect.height - s.height * scale) / 2;
      const sx = (clientX - rect.left - offsetX) / scale;
      const sy = (clientY - rect.top - offsetY) / scale;

      for (let i = s.nodes.length - 1; i >= 0; i--) {
        const node = s.nodes[i];
        const rx = Math.max(14, node.width * 0.56);
        const ry = Math.max(14, node.height * 0.56);
        const dx = sx - node.position[0];
        const dy = sy - node.position[1];
        if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) {
          return node;
        }
      }
      return null;
    },
    []
  );

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const hit = hitTestNode(e.clientX, e.clientY);
    if (hit) onSelectSlot(hit.slotKey, hit.role);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (panDragRef.current.active) {
      setPan({
        x: panDragRef.current.origX + (e.clientX - panDragRef.current.startX),
        y: panDragRef.current.origY + (e.clientY - panDragRef.current.startY),
      });
      return;
    }
    setHoveredNode(hitTestNode(e.clientX, e.clientY));
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { active: true, startDist: Math.hypot(dx, dy) || 1, startZoom: zoom };
      panDragRef.current.active = false;
    } else if (e.touches.length === 1 && zoom > 1.02) {
      panDragRef.current = {
        active: true,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        origX: pan.x,
        origY: pan.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pinchRef.current.active && e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const ratio = Math.hypot(dx, dy) / pinchRef.current.startDist;
      setZoom(Math.max(0.7, Math.min(2.8, Number((pinchRef.current.startZoom * ratio).toFixed(2)))));
    } else if (panDragRef.current.active && e.touches.length === 1) {
      setPan({
        x: panDragRef.current.origX + (e.touches[0].clientX - panDragRef.current.startX),
        y: panDragRef.current.origY + (e.touches[0].clientY - panDragRef.current.startY),
      });
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current.active = false;
    panDragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.14 : -0.14;
    setZoom((z) => Math.max(0.7, Math.min(2.8, Number((z + delta).toFixed(2)))));
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const matId = e.dataTransfer.getData('text/studio-material-id');
    if (!matId) return;
    const hit = hitTestNode(e.clientX, e.clientY);
    const droppedMat = materials.find((m) => m.id === matId);
    const isBeadHit = hit && (hit.role === 'ave_maria' || hit.role === 'pai_nosso');
    const isBeadMat = droppedMat && (droppedMat.role === 'ave_maria' || droppedMat.role === 'pai_nosso');
    if (hit && droppedMat && (hit.role === droppedMat.role || (isBeadHit && isBeadMat))) {
      onAssignMaterialToSlot(hit.slotKey, hit.role, matId);
      onSelectSlot(hit.slotKey, hit.role);
    } else if (droppedMat) {
      onAssignMaterialToSlot(droppedMat.role, droppedMat.role, matId);
      onSelectSlot(droppedMat.role, droppedMat.role);
    }
  };

  const handleDownloadPng = () => {
    const s = sceneRef.current;
    if (!s) return;
    const offscreen = document.createElement('canvas');
    renderSceneToCanvas2D(offscreen, s, {
      engravingText,
      centerPhotoImage: centerPhotoImg,
      background: activeBackdrop.bg,
      dpr: 2,
    });
    offscreen.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mirado-terco-2d-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

  const totalAves = template.decadesCount * template.avePerDecade + template.stemAveCount;
  const totalPais = Math.max(0, template.decadesCount - 1) + template.stemPaiCount;

  // Vertical ruler ticks (0..estimatedLengthCm)
  const rulerTicks = useMemo(() => {
    const step = estimatedLengthCm > 65 ? 10 : 5;
    const ticks: number[] = [];
    for (let cm = 0; cm <= estimatedLengthCm; cm += step) ticks.push(cm);
    if (ticks[ticks.length - 1] !== estimatedLengthCm) ticks.push(estimatedLengthCm);
    return ticks;
  }, [estimatedLengthCm]);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('text/studio-material-id')) {
          e.preventDefault();
          setIsDragOver(true);
        }
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`relative w-full h-full min-h-[380px] rounded-[24px] border transition-colors flex flex-col overflow-hidden shadow-[var(--shadow-card)] ${
        isDragOver ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/20' : 'border-[#E2E7F0]'
      }`}
      style={{ backgroundColor: activeBackdrop.bg }}
    >
      {/* Top Workbench Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-white/95 backdrop-blur-md border-b border-[#EAEEF5]">
        <div className="flex items-center gap-2 text-xs text-[#5B6679] min-w-0">
          <Move className="w-3.5 h-3.5 text-[var(--primary)] shrink-0 hidden sm:inline" />
          <span className="truncate font-medium">
            <strong className="text-[#12151E]">{modeLabel}</strong>
            <span className="hidden sm:inline"> · clique ou arraste insumos na peça</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Backdrop swatches */}
          <div
            role="group"
            aria-label="Fundo da bancada 2D"
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-full bg-[#F4F6FA] border border-[#E2E7F0]"
          >
            {BACKDROPS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBackdrop(b.id)}
                title={`Fundo ${b.label}`}
                aria-label={`Fundo ${b.label}`}
                aria-pressed={backdrop === b.id}
                className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                  backdrop === b.id
                    ? 'border-[var(--primary)] scale-110 ring-2 ring-[var(--primary)]/25'
                    : 'border-black/20'
                }`}
                style={{ backgroundColor: b.swatch }}
              />
            ))}
          </div>

          <button
            type="button"
            title="Mostrar régua aproximada em cm"
            aria-pressed={showRuler}
            onClick={() => setShowRuler((v) => !v)}
            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
              showRuler
                ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                : 'border-[#E2E7F0] bg-[#F4F6FA] text-[#475569] hover:text-[#12151E]'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Régua</span>
          </button>

          <button
            type="button"
            title="Aproximar (Zoom +)"
            aria-label="Aproximar visualização"
            onClick={() => setZoom((z) => Math.min(2.8, Number((z + 0.25).toFixed(2))))}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-[#E2E7F0] bg-[#F4F6FA] text-[#334155] hover:border-[var(--primary)] inline-flex items-center justify-center cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Afastar (Zoom −)"
            aria-label="Afastar visualização"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.25).toFixed(2))))}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-[#E2E7F0] bg-[#F4F6FA] text-[#334155] hover:border-[var(--primary)] inline-flex items-center justify-center cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Centralizar visualização"
            aria-label="Centralizar visualização"
            onClick={resetView}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-[#E2E7F0] bg-[#F4F6FA] text-[#334155] hover:border-[var(--primary)] inline-flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Baixar prévia PNG (2× HD)"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[34px] rounded-lg border border-[#E2E7F0] bg-[#F4F6FA] text-xs font-semibold text-[#12151E] hover:border-[var(--primary)] cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span className="hidden sm:inline">PNG</span>
          </button>
        </div>
      </div>

      {/* Main High-DPI Canvas Area */}
      <div
        ref={viewportRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative flex-1 overflow-hidden flex items-center justify-center p-2 sm:p-4 select-none ${
          zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
        onMouseDown={(e) => {
          if (e.button === 0 && zoom > 1.02) {
            panDragRef.current = {
              active: true,
              startX: e.clientX,
              startY: e.clientY,
              origX: pan.x,
              origY: pan.y,
            };
          }
        }}
        onMouseUp={() => {
          panDragRef.current.active = false;
        }}
        onMouseLeave={() => {
          panDragRef.current.active = false;
          setHoveredNode(null);
        }}
      >
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: panDragRef.current.active || pinchRef.current.active ? 'none' : 'transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
          className="w-full h-full flex items-center justify-center"
        >
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            onMouseMove={handleMouseMove}
            aria-label={`Prévia calibrada 2D do ${template.name}`}
            className={`max-w-full max-h-full w-auto h-auto object-contain ${
              hoveredNode ? 'cursor-pointer' : zoom > 1.02 ? 'cursor-grab' : 'cursor-default'
            }`}
          />
        </div>

        {/* Optional Vertical Real-Scale Ruler */}
        {showRuler && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute right-3 top-6 bottom-6 w-11 rounded-full border backdrop-blur-sm flex flex-col justify-between py-2 px-1.5 text-[10px] font-mono font-semibold tabular-nums ${
              activeBackdrop.dark
                ? 'bg-black/45 border-white/20 text-white/90'
                : 'bg-white/85 border-[#CBD5E1] text-[#334155]'
            }`}
          >
            {rulerTicks.map((cm) => (
              <div key={cm} className="flex items-center justify-end gap-1 leading-none">
                <span className="w-1.5 h-px bg-current opacity-60" />
                <span>{cm}</span>
              </div>
            ))}
          </div>
        )}

        {/* Loading indicator */}
        {rendering && (
          <div className="absolute top-3 left-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/92 border border-[#E2E7F0] text-[11px] font-medium text-[#5B6679] shadow-xs">
            <span className="w-3 h-3 rounded-full border-2 border-[var(--primary)] border-t-transparent animate-spin" />
            Atualizando prévia 2D…
          </div>
        )}

        {/* Quick Camera Focus Chips */}
        <div className="absolute left-3 top-3 hidden sm:flex items-center gap-1 rounded-full bg-white/90 backdrop-blur-sm border border-[#E2E7F0] p-1 shadow-xs">
          {(
            [
              { id: 'all', label: 'Inteiro' },
              { id: 'ave_maria', label: 'Contas' },
              { id: 'entremeio', label: 'Entremeio' },
              { id: 'crucifixo', label: 'Crucifixo' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => focusRole(f.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                activeFocus === f.id
                  ? 'bg-[#12151E] text-white'
                  : 'text-[#5B6679] hover:text-[#12151E] hover:bg-[#F4F6FA]'
              }`}
            >
              {f.id !== 'all' && <Crosshair className="w-3 h-3" aria-hidden="true" />}
              {f.label}
            </button>
          ))}
        </div>

        {/* Hovered piece tooltip */}
        {hoveredNode && (
          <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-xl bg-white/95 border border-[#E2E7F0] shadow-sm text-[11.5px] text-[#12151E] pointer-events-none">
            <span className="font-semibold">{hoveredNode.label}</span>
            {hoveredNode.material && (
              <span className="text-[#5B6679]"> · {hoveredNode.material.displayName}</span>
            )}
          </div>
        )}

        {/* Zoom badge when zoomed */}
        {zoom !== 1 && (
          <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-white/92 border border-[#E2E7F0] text-[11px] font-semibold text-[#12151E] tabular-nums shadow-xs">
            <Maximize2 className="w-3 h-3 inline mr-1 text-[var(--primary)]" />
            {Math.round(zoom * 100)}%
          </div>
        )}

        {/* Drop hint overlay */}
        {isDragOver && (
          <div className="absolute inset-3 rounded-2xl border-2 border-dashed border-[var(--primary)] bg-[var(--primary-soft)]/85 flex items-center justify-center pointer-events-none">
            <div className="px-4 py-2.5 rounded-xl bg-white border border-[var(--primary)] text-xs font-semibold text-[#12151E] shadow-sm">
              <Sparkles className="w-4 h-4 inline mr-1.5 text-[var(--primary)]" />
              Solte para aplicar este insumo na peça
            </div>
          </div>
        )}
      </div>

      {/* Bottom Technical Summary Bar */}
      <div className="px-3.5 sm:px-4 py-2.5 bg-white/95 border-t border-[#EAEEF5] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#5B6679]">
        <span className="tabular-nums font-medium text-[#334155]">
          {template.decadesCount} {template.decadesCount === 1 ? 'dezena' : 'dezenas'} · {totalAves} Ave-Marias · {totalPais} Pai-Nossos
        </span>
        <span className="tabular-nums font-semibold text-[#12151E] inline-flex items-center gap-1.5">
          <Ruler className="w-3.5 h-3.5 text-[var(--primary)]" aria-hidden="true" />
          ~{estimatedLengthCm} cm est.
        </span>
      </div>
    </div>
  );
});
