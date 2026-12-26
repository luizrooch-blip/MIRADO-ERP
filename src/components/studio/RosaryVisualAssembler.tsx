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
  Maximize2,
  Move,
  RotateCcw,
  Sparkles,
  Wand2,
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
}

interface RosaryVisualAssemblerProps {
  template: RosaryTemplate;
  slots: StudioRosarySlots;
  materials: StudioCatalogMaterial[];
  selectedSlotKey: string | null;
  onSelectSlot: (slotKey: string, role: StudioComponentRole) => void;
  onAssignMaterialToSlot: (slotKey: string, role: StudioComponentRole, materialId: string) => void;
  engravingText?: string;
}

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
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<AssembledScene2D | null>(null);
  const revisionRef = useRef(0);

  const [scene, setScene] = useState<AssembledScene2D | null>(null);
  const [rendering, setRendering] = useState(true);
  const [hoveredNode, setHoveredNode] = useState<AssembledNode2D | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Interactive zoom & pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const panDragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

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
      ? 'Aramado (1×/3× separadores)'
      : activeMode === 'cord'
      ? 'Cordão Artesanal'
      : 'Corrente de Elos';

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => {
      const s = sceneRef.current;
      if (!s) return null;
      const offscreen = document.createElement('canvas');
      renderSceneToCanvas2D(offscreen, s, {
        engravingText,
        background: '#F8F9FB',
        dpr: 2,
      });
      try {
        return offscreen.toDataURL('image/png');
      } catch {
        return null;
      }
    },
    resetView,
  }));

  // Assemble scene with automatic background trim, hole anchor detection & Catmull-Rom curves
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

  // Repaint crisp 2× DPR Canvas whenever scene, selection or engraving changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    renderSceneToCanvas2D(canvas, scene, {
      selectedSlotKey,
      engravingText,
      background: '#F8F9FB',
      dpr: 2,
    });
  }, [scene, selectedSlotKey, engravingText]);

  // Convert pointer coordinates into assembled scene coordinates for exact hit-testing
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

      // Test in reverse draw order so center medal/crucifix take priority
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
    if (hit) {
      onSelectSlot(hit.slotKey, hit.role);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (panDragRef.current.active) {
      const dx = e.clientX - panDragRef.current.startX;
      const dy = e.clientY - panDragRef.current.startY;
      setPan({
        x: panDragRef.current.origX + dx,
        y: panDragRef.current.origY + dy,
      });
      return;
    }
    const hit = hitTestNode(e.clientX, e.clientY);
    setHoveredNode(hit);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.14 : -0.14;
    setZoom((z) => Math.max(0.65, Math.min(2.6, Number((z + delta).toFixed(2)))));
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const matId = e.dataTransfer.getData('text/studio-material-id');
    if (!matId) return;
    const hit = hitTestNode(e.clientX, e.clientY);
    const droppedMat = materials.find((m) => m.id === matId);
    if (hit && droppedMat && (hit.role === droppedMat.role || droppedMat.role === 'ave_maria' || droppedMat.role === 'pai_nosso')) {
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
      background: '#F8F9FB',
      dpr: 2,
    });
    offscreen.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mirada-terco-2d-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

  const totalAves = template.decadesCount * template.avePerDecade + template.stemAveCount;
  const totalPais = Math.max(0, template.decadesCount - 1) + template.stemPaiCount;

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
      className={`relative w-full h-full min-h-[480px] rounded-[22px] bg-[#F8F9FB] border transition-colors flex flex-col overflow-hidden shadow-[var(--shadow-card)] ${
        isDragOver ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/20' : 'border-[var(--border)]'
      }`}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 bg-white border-b border-[var(--border)]">
        <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
          <Move className="w-4 h-4 text-[var(--primary)] shrink-0" />
          <span>
            Clique ou arraste peças sobre o terço · <strong className="text-[var(--fg)]">{modeLabel}</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {cord && (
            <button
              type="button"
              onClick={() => onSelectSlot('fio_corrente', 'fio_corrente')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                selectedSlotKey === 'fio_corrente'
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--fg)]'
                  : 'border-[var(--border)] bg-[#F8F9FB] text-[var(--fg-muted)]'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: cord.hexColor || '#C8A86B' }}
              />
              <span className="max-w-[120px] truncate">{cord.displayName}</span>
            </button>
          )}
          <button
            type="button"
            title="Aproximar (Zoom +)"
            onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
            className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[#F8F9FB] text-[var(--fg-secondary)] hover:text-[var(--fg)] hover:border-[var(--primary)] inline-flex items-center justify-center"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Afastar (Zoom −)"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.2).toFixed(2))))}
            className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[#F8F9FB] text-[var(--fg-secondary)] hover:text-[var(--fg)] hover:border-[var(--primary)] inline-flex items-center justify-center"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Centralizar visualização"
            onClick={resetView}
            className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[#F8F9FB] text-[var(--fg-secondary)] hover:text-[var(--fg)] hover:border-[var(--primary)] inline-flex items-center justify-center"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Baixar prévia PNG (2× HD)"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[var(--border)] bg-[#F8F9FB] text-xs font-semibold text-[var(--fg)] hover:border-[var(--primary)]"
          >
            <Camera className="w-3.5 h-3.5 text-[var(--primary)]" />
            PNG
          </button>
        </div>
      </div>

      {/* Main High-DPI Canvas Area */}
      <div
        className="relative flex-1 overflow-hidden flex items-center justify-center p-2 cursor-grab active:cursor-grabbing select-none"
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
            transition: panDragRef.current.active ? 'none' : 'transform 160ms ease-out',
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

        {/* Loading indicator */}
        {rendering && (
          <div className="absolute top-3 left-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/90 border border-[#E6DFD3] text-[11px] font-medium text-[#6B6258] shadow-xs">
            <span className="w-3 h-3 rounded-full border-2 border-[#D4A039] border-t-transparent animate-spin" />
            Calibrando âncoras e contornos…
          </div>
        )}

        {/* Hovered piece tooltip */}
        {hoveredNode && (
          <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-xl bg-white/95 border border-[#E6DFD3] shadow-sm text-[11px] text-[#2A2420] pointer-events-none">
            <span className="font-semibold">{hoveredNode.label}</span>
            {hoveredNode.material && (
              <span className="text-[#6B6258]"> · {hoveredNode.material.displayName}</span>
            )}
          </div>
        )}

        {/* Zoom badge when zoomed */}
        {zoom !== 1 && (
          <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/90 border border-[#E6DFD3] text-[11px] font-semibold text-[#2A2420] tabular-nums shadow-xs">
            <Maximize2 className="w-3 h-3 inline mr-1 text-[#B8862A]" />
            {Math.round(zoom * 100)}%
          </div>
        )}

        {/* Drop hint overlay */}
        {isDragOver && (
          <div className="absolute inset-3 rounded-xl border-2 border-dashed border-[#D4A039] bg-[#FDF8EC]/70 flex items-center justify-center pointer-events-none">
            <div className="px-4 py-2 rounded-xl bg-white border border-[#D4A039] text-xs font-semibold text-[#2A2420] shadow-sm">
              <Sparkles className="w-4 h-4 inline mr-1.5 text-[#D4A039]" />
              Solte para aplicar este insumo na peça
            </div>
          </div>
        )}
      </div>

      {/* Bottom Technical Summary Bar */}
      <div className="px-4 py-3 bg-white border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fg-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Wand2 className="w-3.5 h-3.5 text-[var(--primary)]" />
          Canvas 2D calibrado · recorte automático e curvas naturais
        </span>
        <span className="tabular-nums font-medium text-[var(--fg-secondary)]">
          {template.decadesCount} {template.decadesCount === 1 ? 'dezena' : 'dezenas'} · {totalAves} Ave-Marias · {totalPais} Pai-Nossos
          {scene ? ` · ${scene.split ? 'Entremeio duplo' : 'Entremeio simples'}` : ''}
        </span>
      </div>
    </div>
  );
});
