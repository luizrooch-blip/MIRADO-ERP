'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Link2,
  MessageCircle,
  Send,
  Sparkles,
} from 'lucide-react';
import type {
  StudioAtelierPublicInfo,
  StudioBomItem,
  StudioCatalogMaterial,
  StudioComponentRole,
  StudioPersonalization,
  StudioRosarySlots,
} from '../../types/studio';
import { resolveCorsSafeImageUrl } from '../../lib/studio/imageProcessor';
import { formatWhatsappInputMask, normalizeBrWhatsapp } from '../../lib/studio/whatsapp';
import { StudioMaterialSwatch } from './StudioMaterialSwatch';

interface StudioShowcaseViewProps {
  atelier: StudioAtelierPublicInfo;
  creationName: string;
  templateId: string;
  templateName: string;
  constructionModeLabel?: string;
  slots: StudioRosarySlots;
  personalization: StudioPersonalization;
  previewImageUrl: string;
  shareUrl?: string;
  clientPhotoOriginalUrl?: string;
  clientPhotoProcessedUrl?: string;
  bom: StudioBomItem[];
  materials?: StudioCatalogMaterial[];
  compositionDescription: string;
  onBackToEditor: () => void;
  onEditRole?: (role: StudioComponentRole) => void;
  onRequestSubmitted: (code: string) => void;
}

const ROLE_LABELS: Record<string, string> = {
  crucifixo: 'Crucifixo',
  entremeio: 'Entremeio / Medalha',
  pai_nosso: 'Contas Pai-Nosso',
  ave_maria: 'Contas Ave-Maria',
  separador: 'Separadores',
  tulipa: 'Tulipas',
  passante: 'Passantes',
  contra_pino: 'Contra pinos',
  fio_corrente: 'Fio / Corrente',
  embalagem: 'Embalagem',
};

export function StudioShowcaseView({
  atelier,
  creationName,
  templateId,
  templateName,
  constructionModeLabel,
  slots,
  personalization,
  previewImageUrl,
  shareUrl,
  clientPhotoOriginalUrl,
  clientPhotoProcessedUrl,
  bom,
  materials = [],
  compositionDescription,
  onBackToEditor,
  onEditRole,
  onRequestSubmitted,
}: StudioShowcaseViewProps) {
  const [clientName, setClientName] = useState('');
  const [clientWhatsapp, setClientWhatsapp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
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
          creationName: creationName.trim(),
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

  const handleDownloadPreview = () => {
    if (!previewImageUrl) return;
    const a = document.createElement('a');
    a.href = previewImageUrl;
    a.download = `proposta-${submitted?.code || 'mirado'}.png`;
    a.click();
  };

  const handleCopyProtocol = async () => {
    if (!submitted?.code) return;
    await navigator.clipboard.writeText(submitted.code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (submitted) {
    const atelierWa = normalizeBrWhatsapp(atelier.whatsapp || atelier.phone || '');
    const waMessage = [
      `Olá! Enviei uma proposta de personalização no Studio 2D de ${atelier.companyName}.`,
      '',
      `Protocolo: ${submitted.code}`,
      `Peça: ${creationName.trim() || templateName}`,
      `Modelo: ${templateName}${constructionModeLabel ? ` · ${constructionModeLabel}` : ''}`,
      ...bom.map((b) => `• ${ROLE_LABELS[b.role] || b.role}: ${b.name}`),
      personalization.engravingText ? `Gravação: "${personalization.engravingText}"` : '',
      personalization.occasion ? `Ocasião: ${personalization.occasion}` : '',
      personalization.dedicationNote ? `Observações: ${personalization.dedicationNote}` : '',
      shareUrl ? `Link da composição: ${shareUrl}` : '',
      '',
      `Meu nome: ${clientName.trim()}`,
      `Meu WhatsApp: ${clientWhatsapp}`,
    ]
      .filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '')
      .join('\n');

    return (
      <div className="max-w-2xl mx-auto px-4 py-10 sm:py-16">
        <div className="rounded-[28px] bg-white border border-[#E2E7F0] p-6 sm:p-10 text-center space-y-6 shadow-[var(--shadow-card)]">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleCopyProtocol}
              title="Copiar número do protocolo"
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#F4F6FA] hover:bg-[#EAEEF5] border border-[#E2E7F0] text-xs font-mono font-bold text-[#12151E] cursor-pointer transition-colors"
            >
              <span>Protocolo {submitted.code}</span>
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#5B6679]" />
              )}
            </button>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#12151E]">
              Proposta Enviada com Sucesso
            </h1>
            <p className="text-sm text-[#5B6679] leading-relaxed max-w-lg mx-auto">
              {submitted.message}
            </p>
          </div>

          {previewImageUrl && (
            <div className="w-44 h-52 mx-auto rounded-2xl bg-[#F4F6FA] border border-[#E2E7F0] p-3 flex items-center justify-center">
              <img
                src={previewImageUrl}
                alt={creationName}
                className="max-w-full max-h-full object-contain"
              />
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
            {atelierWa.valid && (
              <a
                href={`${atelierWa.waUrl}?text=${encodeURIComponent(waMessage)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                Enviar Protocolo no WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={onBackToEditor}
              className="inline-flex items-center justify-center min-h-[46px] px-6 rounded-full bg-[#12151E] hover:bg-[#232938] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Criar Outra Personalização
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-[#EAEEF5]">
            {previewImageUrl && (
              <button
                type="button"
                onClick={handleDownloadPreview}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full border border-[#E2E7F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-semibold text-[#334155] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar Prévia PNG
              </button>
            )}
            {shareUrl && (
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full border border-[#E2E7F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-semibold text-[#334155] cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Link2 className="w-3.5 h-3.5 text-[var(--primary)]" />
                )}
                {copiedLink ? 'Link copiado!' : 'Copiar Link da Peça'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToEditor}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-full bg-white border border-[#E2E7F0] text-[13px] font-semibold text-[#12151E] hover:bg-[#F4F6FA] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar ao Studio
        </button>
        <div className="flex items-center gap-2">
          {shareUrl && (
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-white border border-[#E2E7F0] text-xs font-semibold text-[#334155] hover:bg-[#F4F6FA] cursor-pointer"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-[var(--primary)]" />
              )}
              <span>{copiedLink ? 'Copiado!' : 'Copiar link'}</span>
            </button>
          )}
          <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-full bg-white border border-[#E2E7F0] text-xs font-semibold text-[#5B6679]">
            Orçamento sob avaliação
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 2D Visual Proposal Preview */}
        <div className="lg:col-span-5 rounded-[26px] bg-white border border-[#E2E7F0] overflow-hidden shadow-[var(--shadow-card)] lg:sticky lg:top-[84px]">
          <div className="aspect-[4/5] bg-[#F4F6FA] flex items-center justify-center p-5 border-b border-[#EAEEF5]">
            {previewImageUrl ? (
              <img
                src={previewImageUrl}
                alt={creationName}
                className="w-full h-full object-contain drop-shadow-xs"
              />
            ) : (
              <div className="text-center space-y-2 text-[#5B6679]">
                <Sparkles className="w-9 h-9 mx-auto text-[var(--primary)]" />
                <p className="text-sm font-medium">Prévia 2D da Proposta</p>
              </div>
            )}
          </div>
          <div className="p-5 sm:p-6 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--primary-soft)] border border-[var(--primary-soft-border)] text-[11px] font-bold text-[var(--primary-ink)]">
                {templateName}
              </span>
              {constructionModeLabel && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F4F6FA] border border-[#E2E7F0] text-[11px] font-semibold text-[#475569]">
                  {constructionModeLabel}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#12151E]">
              {creationName}
            </h1>
            <p className="text-[13px] text-[#5B6679] leading-relaxed">{compositionDescription}</p>
            {clientPhotoProcessedUrl && (
              <div className="pt-3 mt-3 border-t border-[#EAEEF5] flex items-center gap-3">
                <img
                  src={clientPhotoProcessedUrl}
                  alt="Foto aplicada"
                  className="w-12 h-12 rounded-full object-cover border border-[#E2E7F0]"
                />
                <span className="text-xs font-medium text-[#475569]">
                  Fotografia circular aplicada no entremeio
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Structured Material Cards + Minimal Request Form */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-[26px] bg-white border border-[#E2E7F0] p-5 sm:p-6 space-y-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#12151E]">
                Materiais da sua composição
              </h2>
              <span className="text-xs font-mono text-[#5B6679]">{bom.length} itens</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                    onClick={() => onEditRole?.(item.role)}
                    className={`text-left flex items-center gap-3 p-3 rounded-2xl border border-[#EAEEF5] bg-[#F8FAFC] transition-colors ${
                      onEditRole ? 'hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer' : ''
                    }`}
                  >
                    <div
                      className={`w-12 h-12 bg-white border border-[#E2E7F0] shrink-0 flex items-center justify-center overflow-hidden ${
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
                      <span className="block text-[10.5px] uppercase tracking-wider font-bold text-[#5B6679]">
                        {ROLE_LABELS[item.role] || item.role}
                      </span>
                      <p className="text-[13px] font-semibold text-[#12151E] truncate">
                        {item.name}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {(personalization.engravingText ||
              personalization.occasion ||
              personalization.dedicationNote) && (
              <div className="pt-3.5 border-t border-[#EAEEF5] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#334155]">
                {personalization.engravingText && (
                  <p>
                    <strong className="text-[#12151E]">Gravação:</strong> {personalization.engravingText}
                  </p>
                )}
                {personalization.occasion && (
                  <p>
                    <strong className="text-[#12151E]">Ocasião:</strong> {personalization.occasion}
                  </p>
                )}
                {personalization.dedicationNote && (
                  <p className="sm:col-span-2">
                    <strong className="text-[#12151E]">Observações:</strong>{' '}
                    {personalization.dedicationNote}
                  </p>
                )}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-[26px] bg-white border border-[#E2E7F0] p-5 sm:p-6 space-y-5 shadow-[var(--shadow-card)]"
          >
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-bold text-[#12151E]">
                Enviar proposta para avaliação
              </h2>
              <p className="text-[13px] text-[#5B6679] leading-relaxed">
                Nossa equipe conferirá os materiais, prazos e custos reais para enviar seu orçamento personalizado pelo WhatsApp.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#12151E] mb-1.5">
                  Seu Nome
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Nome completo"
                  className="w-full h-12 px-3.5 rounded-xl border border-[#E2E7F0] bg-[#F8FAFC] text-sm focus:outline-none focus:border-[var(--primary)] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#12151E] mb-1.5">
                  WhatsApp (com DDD)
                </label>
                <input
                  type="tel"
                  required
                  value={clientWhatsapp}
                  onChange={(e) => setClientWhatsapp(formatWhatsappInputMask(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full h-12 px-3.5 rounded-xl border border-[#E2E7F0] bg-[#F8FAFC] text-sm font-mono focus:outline-none focus:border-[var(--primary)] focus:bg-white"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-full bg-[#12151E] hover:bg-[#232938] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Enviando proposta…' : 'Enviar Proposta e Gerar Protocolo'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
