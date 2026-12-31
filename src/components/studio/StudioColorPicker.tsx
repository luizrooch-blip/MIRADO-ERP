'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Pipette, X } from 'lucide-react';
import { resolveCorsSafeImageUrl } from '../../lib/studio/imageProcessor';

export function normalizeHexColor(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`;
  }
  if (/^[0-9A-F]{3}$/.test(cleaned)) {
    const r = cleaned[0];
    const g = cleaned[1];
    const b = cleaned[2];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return null;
}

interface EyeDropperLike {
  open: () => Promise<{ sRGBHex: string }>;
}

interface StudioColorPickerProps {
  value: string;
  onChange: (hex: string, source?: 'hex' | 'eyedropper' | 'photo' | 'native') => void;
  colorName?: string;
  onColorNameChange?: (name: string) => void;
  /** Registered photo URL to sample solid color pixels directly from the image */
  sampleImageUrl?: string;
  label?: string;
  compact?: boolean;
  className?: string;
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Internal Studio color picker: hex code, native color picker, eyedropper ("canetinha"),
 * and direct pixel sampling from the material's registered photo.
 * Intentionally without predefined color palettes.
 */
export function StudioColorPicker({
  value,
  onChange,
  colorName,
  onColorNameChange,
  sampleImageUrl,
  label,
  compact = false,
  className = '',
}: StudioColorPickerProps) {
  const safeValue = normalizeHexColor(value) || '#D4A039';
  const [hexDraft, setHexDraft] = useState(safeValue);
  const [invalidHex, setInvalidHex] = useState(false);
  const [hasEyeDropper, setHasEyeDropper] = useState(false);
  const [samplerOpen, setSamplerOpen] = useState(false);
  const [samplerError, setSamplerError] = useState('');
  const [hoverHex, setHoverHex] = useState<string | null>(null);
  const [pickedHex, setPickedHex] = useState<string | null>(null);

  const nativeColorRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setHexDraft(safeValue);
    setInvalidHex(false);
  }, [safeValue]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'EyeDropper' in window) {
      setHasEyeDropper(true);
    }
  }, []);

  // Load registered photo onto interactive canvas when photo sampler is open
  useEffect(() => {
    if (!samplerOpen || !sampleImageUrl) return;
    let cancelled = false;
    setSamplerError('');

    const safeUrl = resolveCorsSafeImageUrl(sampleImageUrl);
    const img = new Image();
    if (!safeUrl.startsWith('data:') && !safeUrl.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const maxDim = 220;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(16, Math.round((img.naturalWidth || 120) * scale));
      const h = Math.max(16, Math.round((img.naturalHeight || 120) * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
    };
    img.onerror = () => {
      if (!cancelled) {
        setSamplerError('Não foi possível ler os pixels desta foto.');
      }
    };
    img.src = safeUrl;

    return () => {
      cancelled = true;
    };
  }, [samplerOpen, sampleImageUrl]);

  const readCanvasColor = (e: React.MouseEvent<HTMLCanvasElement>): string | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.min(
      canvas.width - 1,
      Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width))
    );
    const y = Math.min(
      canvas.height - 1,
      Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height))
    );
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    try {
      const pixel = ctx.getImageData(x, y, 1, 1).data;
      if (pixel[3] < 20) return null;
      return rgbToHex(pixel[0], pixel[1], pixel[2]);
    } catch {
      setSamplerError('A imagem bloqueou leitura direta. Use a canetinha de cores.');
      return null;
    }
  };

  const handleHexInput = (raw: string) => {
    const formatted = raw.startsWith('#') ? raw : `#${raw}`;
    setHexDraft(formatted.toUpperCase().slice(0, 7));
    const normalized = normalizeHexColor(raw);
    if (normalized) {
      setInvalidHex(false);
      onChange(normalized, 'hex');
    } else {
      setInvalidHex(formatted.length > 1);
    }
  };

  const handleHexBlur = () => {
    const normalized = normalizeHexColor(hexDraft);
    if (normalized) {
      setHexDraft(normalized);
      setInvalidHex(false);
      onChange(normalized, 'hex');
    } else {
      setHexDraft(safeValue);
      setInvalidHex(false);
    }
  };

  const handleEyedropper = async () => {
    if (hasEyeDropper && typeof window !== 'undefined') {
      try {
        const EyeDropperCtor = (window as unknown as { EyeDropper: new () => EyeDropperLike }).EyeDropper;
        const result = await new EyeDropperCtor().open();
        const normalized = normalizeHexColor(result?.sRGBHex);
        if (normalized) {
          setHexDraft(normalized);
          setInvalidHex(false);
          setPickedHex(normalized);
          onChange(normalized, 'eyedropper');
        }
        return;
      } catch {
        return;
      }
    }
    nativeColorRef.current?.click();
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {label && (
        <span className="block text-[11px] font-semibold text-[var(--fg-secondary)]">{label}</span>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {/* Native swatch picker */}
        <label
          title="Abrir seletor de cor"
          className={`relative shrink-0 rounded-lg border border-black/15 shadow-inner cursor-pointer overflow-hidden ${
            compact ? 'w-8 h-8' : 'w-9 h-9'
          }`}
          style={{ backgroundColor: safeValue }}
        >
          <input
            ref={nativeColorRef}
            type="color"
            value={safeValue}
            onChange={(e) => {
              const normalized = normalizeHexColor(e.target.value);
              if (normalized) {
                setHexDraft(normalized);
                setInvalidHex(false);
                setPickedHex(normalized);
                onChange(normalized, 'native');
              }
            }}
            aria-label={label || 'Selecionar cor sólida'}
            className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
          />
        </label>

        {/* Hex code text input */}
        <input
          type="text"
          value={hexDraft}
          onChange={(e) => handleHexInput(e.target.value)}
          onBlur={handleHexBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleHexBlur();
            }
          }}
          placeholder="#D4A039"
          maxLength={7}
          spellCheck={false}
          aria-label="Código hexadecimal da cor"
          className={`font-mono uppercase rounded-lg border bg-[var(--input-bg)] text-[var(--fg)] text-xs focus:outline-hidden focus:ring-2 focus:ring-[var(--focus-ring)] ${
            compact ? 'w-24 h-8 px-2' : 'w-28 h-9 px-2.5'
          } ${
            invalidHex
              ? 'border-rose-400 focus:border-rose-500'
              : 'border-[var(--input-border)] focus:border-[var(--primary)]'
          }`}
        />

        {/* Eyedropper pen ("canetinha") */}
        <button
          type="button"
          onClick={handleEyedropper}
          title={
            hasEyeDropper
              ? 'Capturar cor com a canetinha (conta-gotas)'
              : 'Abrir seletor de cores (canetinha)'
          }
          aria-label="Canetinha de cores"
          className={`inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--input-border)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--fg-secondary)] hover:text-[var(--fg)] text-[11px] font-semibold cursor-pointer transition-colors ${
            compact ? 'h-8 px-2.5' : 'h-9 px-3'
          }`}
        >
          <Pipette className="w-3.5 h-3.5 text-[var(--primary)]" />
          <span>Canetinha</span>
        </button>

        {/* Direct click-to-sample button from the material's registered photo */}
        {sampleImageUrl && (
          <button
            type="button"
            onClick={() => setSamplerOpen((prev) => !prev)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
              compact ? 'h-8 px-2.5' : 'h-9 px-3'
            } ${
              samplerOpen
                ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                : 'border-[var(--input-border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--fg-secondary)]'
            }`}
          >
            <Pipette className="w-3.5 h-3.5" />
            <span>{samplerOpen ? 'Fechar foto' : 'Puxar da foto'}</span>
          </button>
        )}

        {/* Optional color name input */}
        {onColorNameChange && (
          <input
            type="text"
            value={colorName || ''}
            onChange={(e) => onColorNameChange(e.target.value)}
            placeholder="Nome da cor"
            maxLength={32}
            className={`flex-1 min-w-[110px] rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] text-xs focus:outline-hidden focus:ring-2 focus:ring-[var(--focus-ring)] focus:border-[var(--primary)] ${
              compact ? 'h-8 px-2' : 'h-9 px-2.5'
            }`}
          />
        )}
      </div>

      {/* Interactive photo sampler panel */}
      {samplerOpen && sampleImageUrl && (
        <div className="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-2 max-w-xs">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[var(--fg-secondary)]">
              Clique na foto para capturar a cor
            </span>
            <button
              type="button"
              onClick={() => setSamplerOpen(false)}
              className="p-0.5 rounded hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] cursor-pointer"
              aria-label="Fechar amostra da foto"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {samplerError ? (
            <p className="text-[11px] text-rose-600">{samplerError}</p>
          ) : (
            <div className="relative inline-block rounded-lg overflow-hidden border border-[var(--border)] bg-[#F8F9FB]">
              <canvas
                ref={canvasRef}
                onMouseMove={(e) => setHoverHex(readCanvasColor(e))}
                onMouseLeave={() => setHoverHex(null)}
                onClick={(e) => {
                  const hex = readCanvasColor(e);
                  if (hex) {
                    setHexDraft(hex);
                    setInvalidHex(false);
                    setPickedHex(hex);
                    onChange(hex, 'photo');
                  }
                }}
                className="block max-w-full h-auto cursor-crosshair"
              />
              {hoverHex && (
                <div className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10.5px] font-mono pointer-events-none">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/50"
                    style={{ backgroundColor: hoverHex }}
                  />
                  {hoverHex}
                </div>
              )}
            </div>
          )}
          {pickedHex && (
            <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-full border border-black/15"
                style={{ backgroundColor: pickedHex }}
              />
              Cor capturada e aplicada: {pickedHex}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
