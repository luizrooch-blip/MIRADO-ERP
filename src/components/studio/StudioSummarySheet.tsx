'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, ArrowRight, Check, Link2, RotateCcw, X } from 'lucide-react';
import type { CompositionIssue } from '../../lib/studio/compositionValidator';
import type {
  RosaryTemplate,
  StudioBomItem,
  StudioCatalogMaterial,
  StudioComponentRole,
  StudioPersonalization,
} from '../../types/studio';
import { resolveCorsSafeImageUrl } from '../../lib/studio/imageProcessor';
import { StudioMaterialSwatch } from './StudioMaterialSwatch';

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

interface StudioSummarySheetProps {
  open: boolean;
  template: RosaryTemplate;
  constructionModeLabel: string;
  bom: StudioBomItem[];
  materials?: StudioCatalogMaterial[];
  personalization: StudioPersonalization;
  clientPhotoProcessedUrl?: string;
  copiedShareUrl: boolean;
  validationIssues?: CompositionIssue[];
  onClose: () => void;
  onJumpToRole: (role: StudioComponentRole) => void;
  onJumpToPersonalization: () => void;
  onCopyShareLink: () => void;
  onClearDraft: () => void;
  onReview: () => void;
}

export function StudioSummarySheet({
  open,
  template,
  constructionModeLabel,
  bom,
  materials = [],
  personalization,
  clientPhotoProcessedUrl,
  copiedShareUrl,
  validationIssues = [],
  onClose,
  onJumpToRole,
  onJumpToPersonalization,
  onCopyShareLink,
  onClearDraft,
  onReview,
}: StudioSummarySheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0C1222]/45 backdrop-blur-xs flex justify-end"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Resumo da composição"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white h-full border-l border-[#E2E7F0] shadow-2xl flex flex-col"
      >
        <div className="px-5 py-4 border-b border-[#EAEEF5] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#12151E]">Sua Composição</h2>
            <p className="text-xs text-[#5B6679]">
              {template.name} · {constructionModeLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar resumo"
            className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-xl text-[#5B6679] hover:text-[#12151E] hover:bg-[#F4F6FA] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {validationIssues.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-800">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Verificação da Montagem ({validationIssues.length})</span>
              </div>
              <ul className="space-y-1.5 text-[11px] text-amber-900">
                {validationIssues.map((issue) => (
                  <li key={issue.id} className="leading-snug">
                    <strong>{issue.title}:</strong> {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {bom.length === 0 ? (
            <p className="text-sm text-[#5B6679] text-center py-8">
              Nenhum componente selecionado ainda.
            </p>
          ) : (
            <div className="space-y-2">
              {bom.map((item) => {
                const isBead = item.role === 'ave_maria' || item.role === 'pai_nosso';
                const linkedMat = materials.find((m) => m.id === item.materialId);
                const thumb = linkedMat?.useSolidColor
                  ? ''
                  : item.cutoutUrl || resolveCorsSafeImageUrl(item.imageUrl || '');
                return (
                  <button
                    key={`${item.materialId}-${item.role}`}
                    type="button"
                    onClick={() => {
                      onJumpToRole(item.role);
                      onClose();
                    }}
                    className="w-full text-left flex items-center gap-3 p-3 rounded-2xl border border-[#EAEEF5] bg-[#F8FAFC] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] transition-all cursor-pointer group"
                  >
                    <div
                      className={`w-11 h-11 bg-white border border-[#E2E7F0] shrink-0 flex items-center justify-center overflow-hidden ${
                        isBead ? 'rounded-full p-0.5' : 'rounded-xl p-1'
                      }`}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.name}
                          className={`w-full h-full ${
                            isBead ? 'object-cover rounded-full' : 'object-contain'
                          }`}
                        />
                      ) : (
                        <StudioMaterialSwatch
                          role={item.role}
                          finish={linkedMat?.finish}
                          hexColor={linkedMat?.hexColor}
                          size="sm"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[#5B6679]">
                        {ROLE_LABELS[item.role] || item.role}
                      </span>
                      <p className="text-[13px] font-semibold text-[#12151E] truncate">
                        {item.name}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--primary)] shrink-0 opacity-80 group-hover:opacity-100">
                      Trocar
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {(personalization.engravingText ||
            personalization.occasion ||
            personalization.dedicationNote ||
            clientPhotoProcessedUrl) && (
            <button
              type="button"
              onClick={() => {
                onJumpToPersonalization();
                onClose();
              }}
              className="w-full text-left p-4 rounded-2xl border border-[#EAEEF5] bg-[#F8FAFC] hover:border-[var(--primary)] space-y-2 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B6679]">
                  Personalização &amp; Foto
                </span>
                <span className="text-[11px] font-semibold text-[var(--primary)]">Editar</span>
              </div>
              {personalization.engravingText && (
                <p className="text-xs text-[#334155]">
                  <strong>Gravação:</strong> {personalization.engravingText}
                </p>
              )}
              {personalization.occasion && (
                <p className="text-xs text-[#334155]">
                  <strong>Ocasião:</strong> {personalization.occasion}
                </p>
              )}
              {personalization.dedicationNote && (
                <p className="text-xs text-[#334155] line-clamp-2">
                  <strong>Obs.:</strong> {personalization.dedicationNote}
                </p>
              )}
              {clientPhotoProcessedUrl && (
                <div className="flex items-center gap-2 pt-1">
                  <img
                    src={clientPhotoProcessedUrl}
                    alt="Foto do cliente"
                    className="w-9 h-9 rounded-full object-cover border border-[#E2E7F0]"
                  />
                  <span className="text-xs text-[#5B6679]">Foto aplicada no entremeio</span>
                </div>
              )}
            </button>
          )}

          <div className="p-3.5 rounded-2xl bg-[#F4F6FA] border border-[#EAEEF5] text-xs text-[#5B6679] leading-relaxed">
            O valor final será calculado com precisão pela equipe do ateliê e enviado pelo WhatsApp após o envio da proposta.
          </div>
        </div>

        <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#EAEEF5] bg-[#FAFBFC] space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onReview();
            }}
            disabled={bom.length === 0}
            className="w-full min-h-[46px] rounded-full bg-[#12151E] hover:bg-[#232938] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <span>Revisar e Enviar Proposta</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onCopyShareLink}
              className="min-h-[40px] px-3 rounded-full border border-[#E2E7F0] bg-white hover:bg-[#F4F6FA] text-xs font-semibold text-[#334155] inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
              onClick={() => {
                onClearDraft();
                onClose();
              }}
              className="min-h-[40px] px-3 rounded-full border border-[#E2E7F0] bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-xs font-semibold text-[#5B6679] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Recomeçar</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
