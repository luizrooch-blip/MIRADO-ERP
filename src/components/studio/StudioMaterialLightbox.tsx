'use client';

import React, { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import type { StudioCatalogMaterial } from '../../types/studio';
import { resolveCorsSafeImageUrl } from '../../lib/studio/imageProcessor';
import { StudioMaterialSwatch } from './StudioMaterialSwatch';

const FINISH_LABELS: Record<string, string> = {
  perola: 'Pérola',
  cristal: 'Cristal',
  metal_dourado: 'Metal Dourado',
  metal_prata: 'Metal Prata',
  metal_envelhecido: 'Ouro Envelhecido',
  madeira: 'Madeira Nobre',
  pedra_natural: 'Pedra Natural',
  resina: 'Resina',
  cordao: 'Cordão / Fio',
  fio_encerado: 'Fio Encerado',
  fio_torcido: 'Fio Torcido',
  corrente: 'Corrente Metálica',
};

interface StudioMaterialLightboxProps {
  material: StudioCatalogMaterial | null;
  roleLabel: string;
  isSelected?: boolean;
  onClose: () => void;
  onSelect: (material: StudioCatalogMaterial) => void;
}

export function StudioMaterialLightbox({
  material,
  roleLabel,
  isSelected = false,
  onClose,
  onSelect,
}: StudioMaterialLightboxProps) {
  const [imgFailed, setImgFailed] = React.useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [material?.id, material?.imageUrl, material?.cutoutDataUrl]);

  useEffect(() => {
    if (!material) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [material, onClose]);

  if (!material) return null;

  const isBead = material.role === 'ave_maria' || material.role === 'pai_nosso';
  const rawImgSrc = material.useSolidColor
    ? ''
    : material.cutoutDataUrl || resolveCorsSafeImageUrl(material.imageUrl);
  const imgSrc = imgFailed ? '' : rawImgSrc;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0C1222]/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-material-lightbox-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-[26px] sm:rounded-[26px] bg-white border border-[#E2E7F0] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
      >
        <div className="px-5 py-3.5 border-b border-[#EAEEF5] flex items-center justify-between gap-3">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F4F6FA] border border-[#E2E7F0] text-[11px] font-semibold uppercase tracking-wider text-[#5B6679]">
            {roleLabel}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-xl text-[#5B6679] hover:text-[#12151E] hover:bg-[#F4F6FA] cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <div className="aspect-square max-h-72 w-full rounded-2xl bg-[#F4F6FA] border border-[#EAEEF5] flex items-center justify-center p-6 overflow-hidden">
            {imgSrc ? (
              <img
                src={imgSrc}
                alt={material.displayName}
                onError={() => setImgFailed(true)}
                className={`max-w-full max-h-full object-contain drop-shadow-sm ${
                  isBead ? 'rounded-full' : ''
                }`}
              />
            ) : (
              <StudioMaterialSwatch
                role={material.role}
                finish={material.finish}
                hexColor={material.hexColor}
                size="lg"
              />
            )}
          </div>

          <div className="space-y-3">
            <h3
              id="studio-material-lightbox-title"
              className="text-xl font-bold tracking-tight text-[#12151E]"
            >
              {material.displayName}
            </h3>

            <div className="flex flex-wrap gap-2">
              {material.colorName && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F6FA] border border-[#E2E7F0] text-[11.5px] font-medium text-[#334155]">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/15"
                    style={{ backgroundColor: material.hexColor }}
                  />
                  {material.colorName}
                </span>
              )}
              {material.finish && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F4F6FA] border border-[#E2E7F0] text-[11.5px] font-medium text-[#334155]">
                  {FINISH_LABELS[material.finish] || material.finish}
                </span>
              )}
              {material.dimensions && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F4F6FA] border border-[#E2E7F0] text-[11.5px] font-mono font-medium text-[#334155]">
                  {material.dimensions}
                </span>
              )}
              {material.stockStatus === 'low' && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11.5px] font-semibold text-amber-800">
                  Poucas unidades
                </span>
              )}
            </div>

            {material.description && (
              <p className="text-[13px] text-[#475569] leading-relaxed">
                {material.description}
              </p>
            )}
          </div>
        </div>

        <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#EAEEF5] bg-[#FAFBFC]">
          <button
            type="button"
            onClick={() => onSelect(material)}
            className="w-full min-h-[46px] rounded-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            {isSelected ? 'Material já selecionado' : 'Selecionar este material'}
          </button>
        </div>
      </div>
    </div>
  );
}
