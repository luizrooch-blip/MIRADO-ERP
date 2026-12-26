'use client';

import React, { useEffect, useState } from 'react';
import { Check, Circle, RotateCcw, Square, Sun, Contrast, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_PHOTO_ADJUSTMENTS,
  renderAdjustedPhoto2D,
  type PhotoAdjustmentOptions,
} from '../../lib/studio/imageProcessor';

interface CircularPhotoEditorModalProps {
  open: boolean;
  title: string;
  imageUrl: string;
  defaultCircular?: boolean;
  onClose: () => void;
  onSave: (processedDataUrl: string, dominantHex: string, adjustments: PhotoAdjustmentOptions) => void;
}

export function CircularPhotoEditorModal({
  open,
  title,
  imageUrl,
  defaultCircular = true,
  onClose,
  onSave,
}: CircularPhotoEditorModalProps) {
  const [opts, setOpts] = useState<PhotoAdjustmentOptions>({
    ...DEFAULT_PHOTO_ADJUSTMENTS,
    circular: defaultCircular,
    beadSheen: defaultCircular,
  });
  const [previewUrl, setPreviewUrl] = useState('');
  const [dominantHex, setDominantHex] = useState('#8A8D98');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setOpts({
        ...DEFAULT_PHOTO_ADJUSTMENTS,
        circular: defaultCircular,
        beadSheen: defaultCircular,
      });
      setError('');
    }
  }, [open, defaultCircular, imageUrl]);

  useEffect(() => {
    if (!open || !imageUrl) return;
    let cancelled = false;
    setBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await renderAdjustedPhoto2D(imageUrl, opts);
        if (!cancelled) {
          setPreviewUrl(res.cutoutDataUrl);
          setDominantHex(res.dominantHex);
          setError('');
        }
      } catch {
        if (!cancelled) {
          setError('Não foi possível processar a imagem. Verifique se o link está acessível.');
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, imageUrl, opts]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-[22px] bg-white border border-[#E4E7EC] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#14161F]">
              Enquadramento &amp; Tratamento da Fotografia
            </h2>
            <p className="text-xs text-[#667085] mt-0.5 truncate max-w-md">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#667085] hover:bg-[#F2F4F7]"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Preview side */}
          <div className="md:col-span-5 space-y-3">
            <div className="aspect-square rounded-2xl bg-[#F8F9FB] border border-[#E4E7EC] flex items-center justify-center p-5 relative overflow-hidden">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={title}
                  className={`w-full h-full object-contain drop-shadow-sm ${
                    opts.circular ? 'rounded-full' : 'rounded-xl'
                  }`}
                />
              ) : (
                <span className="text-xs text-[#667085]">Processando prévia…</span>
              )}
              {busy && (
                <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-white/90 border border-[#E4E7EC] text-[11px] text-[#667085]">
                  Atualizando…
                </div>
              )}
            </div>
            <p className="text-[11px] text-[#667085] leading-relaxed">
              A fotografia original é preservada intacta no Estoque. Esta versão ajustada é vinculada apenas para exibição proporcional no Studio 2D.
            </p>
            {error && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                {error}
              </p>
            )}
          </div>

          {/* Controls side */}
          <div className="md:col-span-7 space-y-3.5 text-xs">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setOpts((p) => ({ ...p, circular: true, beadSheen: true }))}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border font-semibold ${
                  opts.circular
                    ? 'bg-[#14161F] text-white border-[#14161F]'
                    : 'bg-[#F8F9FB] text-[#374151] border-[#E4E7EC]'
                }`}
              >
                <Circle className="w-3.5 h-3.5" />
                Máscara Circular (Conta)
              </button>
              <button
                type="button"
                onClick={() => setOpts((p) => ({ ...p, circular: false, beadSheen: false }))}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border font-semibold ${
                  !opts.circular
                    ? 'bg-[#14161F] text-white border-[#14161F]'
                    : 'bg-[#F8F9FB] text-[#374151] border-[#E4E7EC]'
                }`}
              >
                <Square className="w-3.5 h-3.5" />
                Enquadrado (Medalha/Cruz)
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#374151]">Zoom (aproximar objeto)</span>
                  <span className="font-mono text-[#667085]">{Math.round(opts.zoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={3.5}
                  step={0.05}
                  value={opts.zoom}
                  onChange={(e) => setOpts((p) => ({ ...p, zoom: parseFloat(e.target.value) }))}
                  className="w-full accent-[var(--primary)]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#374151]">Posição X</span>
                    <span className="font-mono text-[#667085]">{Math.round(opts.offsetX * 100)}</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.02}
                    value={opts.offsetX}
                    onChange={(e) => setOpts((p) => ({ ...p, offsetX: parseFloat(e.target.value) }))}
                    className="w-full accent-[var(--primary)]"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#374151]">Posição Y</span>
                    <span className="font-mono text-[#667085]">{Math.round(opts.offsetY * 100)}</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.02}
                    value={opts.offsetY}
                    onChange={(e) => setOpts((p) => ({ ...p, offsetY: parseFloat(e.target.value) }))}
                    className="w-full accent-[var(--primary)]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <label className="space-y-1">
                  <span className="font-semibold text-[#374151] inline-flex items-center gap-1">
                    <Sun className="w-3 h-3" /> Luz
                  </span>
                  <input
                    type="range"
                    min={65}
                    max={145}
                    step={1}
                    value={opts.brightness}
                    onChange={(e) => setOpts((p) => ({ ...p, brightness: Number(e.target.value) }))}
                    className="w-full accent-[var(--primary)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#374151] inline-flex items-center gap-1">
                    <Contrast className="w-3 h-3" /> Contraste
                  </span>
                  <input
                    type="range"
                    min={70}
                    max={145}
                    step={1}
                    value={opts.contrast}
                    onChange={(e) => setOpts((p) => ({ ...p, contrast: Number(e.target.value) }))}
                    className="w-full accent-[var(--primary)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#374151] inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Cor
                  </span>
                  <input
                    type="range"
                    min={20}
                    max={160}
                    step={2}
                    value={opts.saturation}
                    onChange={(e) => setOpts((p) => ({ ...p, saturation: Number(e.target.value) }))}
                    className="w-full accent-[var(--primary)]"
                  />
                </label>
              </div>

              {opts.circular && (
                <label className="inline-flex items-center gap-2 pt-1 font-medium text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(opts.beadSheen)}
                    onChange={(e) => setOpts((p) => ({ ...p, beadSheen: e.target.checked }))}
                    className="rounded border-[#D0D5DD]"
                  />
                  Aplicar reflexo sutil esférico (aparência realista na conta)
                </label>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#E4E7EC] bg-[#F8F9FB] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              setOpts({
                ...DEFAULT_PHOTO_ADJUSTMENTS,
                circular: opts.circular,
                beadSheen: opts.circular,
              })
            }
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-[#E4E7EC] bg-white text-xs font-semibold text-[#374151] hover:bg-[#F2F4F7]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar padrão
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-full border border-[#E4E7EC] bg-white text-xs font-semibold text-[#374151] hover:bg-[#F2F4F7]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!previewUrl || busy}
              onClick={() => onSave(previewUrl, dominantHex, opts)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#14161F] hover:bg-[#272B3A] text-white text-xs font-semibold disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              Aplicar Versão Ajustada
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
