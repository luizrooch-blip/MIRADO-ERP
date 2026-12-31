'use client';

import React from 'react';
import { Check, ZoomIn } from 'lucide-react';
import type { StudioCatalogMaterial } from '../../types/studio';
import { resolveCorsSafeImageUrl } from '../../lib/studio/imageProcessor';
import { StudioMaterialSwatch } from './StudioMaterialSwatch';

interface StudioMaterialCardProps {
  material: StudioCatalogMaterial;
  selected?: boolean;
  badgeText?: string;
  compact?: boolean;
  onSelect: () => void;
  onInspect: () => void;
}

export function StudioMaterialCard({
  material,
  selected = false,
  badgeText,
  compact = false,
  onSelect,
  onInspect,
}: StudioMaterialCardProps) {
  const [imgFailed, setImgFailed] = React.useState(false);
  const isBead = material.role === 'ave_maria' || material.role === 'pai_nosso';
  const rawThumb = material.useSolidColor
    ? ''
    : material.cutoutDataUrl || resolveCorsSafeImageUrl(material.imageUrl);
  const thumb = imgFailed ? '' : rawThumb;

  React.useEffect(() => {
    setImgFailed(false);
  }, [rawThumb]);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/studio-material-id', material.id);
      }}
      className={`group relative flex flex-col rounded-2xl border transition-all overflow-hidden ${
        selected
          ? 'border-[var(--primary)] bg-[var(--primary-soft)] shadow-[0_0_0_2px_rgba(45,91,227,0.16)]'
          : 'border-[#E2E7F0] bg-white hover:border-[#C5CEE0] hover:shadow-sm'
      }`}
    >
      {/* Selected Check Badge */}
      {selected && (
        <span
          aria-hidden="true"
          className="absolute top-2 left-2 z-10 w-6 h-6 rounded-full bg-[var(--primary)] text-white flex items-center justify-center shadow-sm"
        >
          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
        </span>
      )}

      {/* Optional role badge (e.g. Ave-Maria / Pai-Nosso) */}
      {badgeText && (
        <span
          className={`absolute top-2 z-10 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide bg-[#12151E]/90 text-white shadow-xs ${
            selected ? 'left-9' : 'left-2'
          }`}
        >
          {badgeText}
        </span>
      )}

      {/* Inspect / Lightbox Trigger */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onInspect();
        }}
        aria-label={`Ampliar detalhes de ${material.displayName}`}
        title="Ampliar detalhes"
        className="absolute top-1.5 right-1.5 z-10 w-9 h-9 rounded-full bg-white/95 border border-[#E2E7F0] text-[#475569] hover:text-[#12151E] hover:border-[var(--primary)] flex items-center justify-center shadow-xs transition-transform active:scale-95 cursor-pointer"
      >
        <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {/* Main Clickable Area */}
      <button
        type="button"
        onClick={onSelect}
        className={`flex flex-col text-left w-full flex-1 cursor-pointer active:scale-[0.99] transition-transform ${
          compact ? 'p-2.5' : 'p-3'
        }`}
      >
        <div
          className={`w-full rounded-xl bg-[#F4F6FA] border border-[#EAEEF5] flex items-center justify-center overflow-hidden ${
            compact ? 'aspect-square p-2.5' : 'aspect-[4/3] sm:aspect-square p-3'
          }`}
        >
          {thumb ? (
            <img
              src={thumb}
              alt={material.displayName}
              draggable={false}
              onError={() => setImgFailed(true)}
              className={`max-w-full max-h-full transition-transform duration-200 group-hover:scale-105 ${
                isBead
                  ? 'w-[78%] h-[78%] object-cover rounded-full shadow-sm'
                  : 'object-contain drop-shadow-xs'
              }`}
            />
          ) : (
            <StudioMaterialSwatch
              role={material.role}
              finish={material.finish}
              hexColor={material.hexColor}
              size="md"
            />
          )}
        </div>

        <div className="pt-2.5 space-y-0.5 min-w-0 w-full">
          <p className="text-[12.5px] sm:text-[13px] font-semibold text-[#12151E] leading-snug line-clamp-2">
            {material.displayName}
          </p>
          <p className="text-[11px] text-[#5B6679] truncate">
            {material.colorName}
            {material.dimensions ? ` · ${material.dimensions}` : ''}
          </p>
        </div>
      </button>
    </div>
  );
}
