'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Send,
  Sparkles,
} from 'lucide-react';
import type {
  StudioAtelierPublicInfo,
  StudioBomItem,
  StudioPersonalization,
  StudioRosarySlots,
} from '../../types/studio';
import { resolveCorsSafeImageUrl } from '../../lib/studio/imageProcessor';
import { formatWhatsappInputMask, normalizeBrWhatsapp } from '../../lib/studio/whatsapp';

interface StudioShowcaseViewProps {
  atelier: StudioAtelierPublicInfo;
  creationName: string;
  templateId: string;
  templateName: string;
  slots: StudioRosarySlots;
  personalization: StudioPersonalization;
  previewImageUrl: string;
  clientPhotoOriginalUrl?: string;
  clientPhotoProcessedUrl?: string;
  bom: StudioBomItem[];
  compositionDescription: string;
  onBackToEditor: () => void;
  onRequestSubmitted: (code: string) => void;
}

const ROLE_LABELS: Record<string, string> = {
  crucifixo: 'Crucifixo',
  entremeio: 'Entremeio / Medalha',
  pai_nosso: 'Contas Pai-Nosso',
  ave_maria: 'Contas Ave-Maria',
  separador: 'Separadores',
  fio_corrente: 'Fio / Corrente',
  embalagem: 'Embalagem',
};

export function StudioShowcaseView({
  atelier,
  creationName,
  templateId,
  templateName,
  slots,
  personalization,
  previewImageUrl,
  clientPhotoOriginalUrl,
  clientPhotoProcessedUrl,
  bom,
  compositionDescription,
  onBackToEditor,
  onRequestSubmitted,
}: StudioShowcaseViewProps) {
  const [clientName, setClientName] = useState('');
  const [clientWhatsapp, setClientWhatsapp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<{ code: string; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const wa = normalizeBrWhatsapp(clientWhatsapp);
    if (clientName.trim().length < 2) {
      setError('Informe seu nome completo para enviar a proposta.');
      return;
    }
    if (!wa.valid) {
      setError('Informe um WhatsApp válido com DDD (ex.: (11) 99999-9999).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/studio/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: atelier.tenantId,
          clientName: clientName.trim(),
          clientWhatsapp: wa.formatted,
          templateId,
          slots,
          personalization: {
            ...personalization,
            dedicationNote: personalization.dedicationNote,
          },
          previewImageUrl,
          clientPhotoOriginalUrl,
          clientPhotoProcessedUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Não foi possível enviar sua proposta. Tente novamente.');
        return;
      }
      setSubmitted({ code: data.code, message: data.message });
      onRequestSubmitted(data.code);
    } catch {
      setError('Erro de conexão ao enviar sua proposta.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="rounded-[24px] bg-white border border-[#E4E7EC] p-8 text-center space-y-5 shadow-[var(--shadow-card)]">
          <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F2F4F7] text-xs font-mono font-semibold text-[#14161F]">
              Protocolo {submitted.code}
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-[#14161F]">
              Proposta Enviada com Sucesso
            </h1>
            <p className="text-sm text-[#667085] leading-relaxed">
              {submitted.message}
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToEditor}
            className="inline-flex items-center justify-center h-11 px-6 rounded-full bg-[#14161F] hover:bg-[#272B3A] text-white text-sm font-semibold transition-colors"
          >
            Criar Outra Personalização
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToEditor}
          className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-white border border-[#E4E7EC] text-[13px] font-semibold text-[#14161F] hover:bg-[#F2F4F7]"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar para Edição
        </button>
        <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F2F4F7] border border-[#E4E7EC] text-xs font-semibold text-[#374151]">
          Revisão da Proposta · Sem preço definitivo
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 2D Visual Proposal Preview */}
        <div className="lg:col-span-5 rounded-[22px] bg-white border border-[#E4E7EC] overflow-hidden shadow-[var(--shadow-card)]">
          <div className="aspect-[4/5] bg-[#F8F9FB] flex items-center justify-center p-5 border-b border-[#E4E7EC]">
            {previewImageUrl ? (
              <img
                src={previewImageUrl}
                alt={creationName}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="text-center space-y-2 text-[#667085]">
                <Sparkles className="w-9 h-9 mx-auto text-[var(--primary)]" />
                <p className="text-sm font-medium">Prévia 2D da Proposta</p>
              </div>
            )}
          </div>
          <div className="p-5 space-y-2">
            <span className="text-xs font-semibold text-[var(--primary)]">{templateName}</span>
            <h1 className="text-xl font-bold tracking-tight text-[#14161F]">{creationName}</h1>
            <p className="text-[13px] text-[#667085] leading-relaxed">{compositionDescription}</p>
            {clientPhotoProcessedUrl && (
              <div className="pt-3 mt-3 border-t border-[#E4E7EC] flex items-center gap-3">
                <img
                  src={clientPhotoProcessedUrl}
                  alt="Foto enviada"
                  className="w-12 h-12 rounded-full object-cover border border-[#E4E7EC]"
                />
                <span className="text-xs text-[#667085]">Fotografia ajustada incluída na proposta</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Summary & Minimal Identification Form (ONLY Name + WhatsApp) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-[22px] bg-white border border-[#E4E7EC] p-5 space-y-4 shadow-[var(--shadow-card)]">
            <h2 className="text-base font-bold text-[#14161F]">
              Resumo dos Materiais Selecionados
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {bom.map((item) => {
                const thumb = item.cutoutUrl || resolveCorsSafeImageUrl(item.imageUrl || '');
                return (
                  <div
                    key={`${item.materialId}-${item.role}`}
                    className="flex items-center gap-3 p-3 rounded-xl border border-[#E4E7EC] bg-[#F8F9FB]"
                  >
                    <div className="w-11 h-11 rounded-full bg-white border border-[#E4E7EC] shrink-0 flex items-center justify-center overflow-hidden p-0.5">
                      {thumb ? (
                        <img src={thumb} alt={item.name} className="w-full h-full object-cover rounded-full" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-[var(--primary)]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[11px] uppercase tracking-wider font-semibold text-[#667085]">
                        {ROLE_LABELS[item.role] || item.role}
                      </span>
                      <p className="text-[13px] font-semibold text-[#14161F] truncate">{item.name}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            {(personalization.engravingText || personalization.occasion || personalization.dedicationNote) && (
              <div className="pt-3 border-t border-[#E4E7EC] space-y-1 text-xs text-[#374151]">
                {personalization.engravingText && (
                  <p><strong>Gravação / Identificação:</strong> {personalization.engravingText}</p>
                )}
                {personalization.occasion && (
                  <p><strong>Ocasião:</strong> {personalization.occasion}</p>
                )}
                {personalization.dedicationNote && (
                  <p><strong>Observações:</strong> {personalization.dedicationNote}</p>
                )}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-[22px] bg-white border border-[#E4E7EC] p-6 space-y-4 shadow-[var(--shadow-card)]"
          >
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#14161F]">
                Enviar Proposta para Avaliação
              </h2>
              <p className="text-[13px] text-[#667085] leading-relaxed">
                Confira sua personalização e envie sua proposta para avaliação. Nossa equipe analisará a composição, a disponibilidade dos materiais e os custos para preparar um orçamento.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  Seu Nome
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Nome completo"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E4E7EC] text-sm focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  WhatsApp (com DDD)
                </label>
                <input
                  type="tel"
                  required
                  value={clientWhatsapp}
                  onChange={(e) => setClientWhatsapp(formatWhatsappInputMask(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E4E7EC] text-sm font-mono focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-full bg-[#14161F] hover:bg-[#272B3A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Enviando proposta…' : 'Enviar Solicitação pelo WhatsApp'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
