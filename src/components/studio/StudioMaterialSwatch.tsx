'use client';

import React, { useId } from 'react';
import type { StudioComponentRole, StudioMaterialFinish } from '../../types/studio';

function mixHex(hexA: string, hexB: string, weight: number): string {
  const parse = (h: string): [number, number, number] => {
    const clean = (h || '').trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
      ];
    }
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
      return [
        parseInt(clean[0] + clean[0], 16),
        parseInt(clean[1] + clean[1], 16),
        parseInt(clean[2] + clean[2], 16),
      ];
    }
    return [201, 154, 59];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const t = Math.max(0, Math.min(1, weight));
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

interface StudioMaterialSwatchProps {
  role: StudioComponentRole;
  finish?: StudioMaterialFinish;
  hexColor?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function StudioMaterialSwatch({
  role,
  finish,
  hexColor,
  size = 'md',
  className = '',
}: StudioMaterialSwatchProps) {
  const gradId = useId().replace(/:/g, '');
  const base =
    hexColor && /^#?[0-9a-fA-F]{3,6}$/.test(hexColor.trim())
      ? hexColor.trim().startsWith('#')
        ? hexColor.trim()
        : `#${hexColor.trim()}`
      : role === 'ave_maria'
      ? '#F4EFE4'
      : '#C99A3B';

  const light = mixHex(base, '#FFFFFF', 0.54);
  const dark = mixHex(base, '#120E0A', 0.36);

  if (role === 'crucifixo') {
    const dim = size === 'sm' ? 'w-8 h-10' : size === 'lg' ? 'w-32 h-44' : 'w-14 h-20 sm:w-16 sm:h-22';
    return (
      <svg
        viewBox="0 0 96 148"
        aria-hidden="true"
        className={`${dim} drop-shadow-xs transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <defs>
          <linearGradient id={`cross-${gradId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={light} />
            <stop offset="35%" stopColor={base} />
            <stop offset="78%" stopColor={dark} />
            <stop offset="100%" stopColor={base} />
          </linearGradient>
        </defs>
        <circle cx="48" cy="13" r="8" fill="none" stroke={base} strokeWidth="5" />
        <rect x="41" y="19" width="14" height="123" rx="4" fill={`url(#cross-${gradId})`} />
        <rect x="14" y="48" width="68" height="14" rx="4" fill={`url(#cross-${gradId})`} />
        <line x1="48" y1="24" x2="48" y2="136" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
        <line x1="20" y1="55" x2="76" y2="55" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
        <circle cx="48" cy="55" r="5.5" fill="rgba(255,248,220,0.8)" />
      </svg>
    );
  }

  if (role === 'entremeio') {
    const dim = size === 'sm' ? 'w-8 h-9' : size === 'lg' ? 'w-32 h-36' : 'w-14 h-16 sm:w-16 sm:h-18';
    return (
      <svg
        viewBox="0 0 88 104"
        aria-hidden="true"
        className={`${dim} drop-shadow-xs transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <defs>
          <radialGradient id={`medal-${gradId}`} cx="35%" cy="32%" r="72%">
            <stop offset="0%" stopColor={light} />
            <stop offset="48%" stopColor={base} />
            <stop offset="100%" stopColor={dark} />
          </radialGradient>
        </defs>
        <circle cx="44" cy="11" r="6" fill="none" stroke={base} strokeWidth="4" />
        <ellipse cx="44" cy="54" rx="28" ry="36" fill={`url(#medal-${gradId})`} stroke={dark} strokeWidth="1.5" />
        <ellipse cx="44" cy="54" rx="21" ry="28" fill="none" stroke="rgba(255,255,255,0.52)" strokeWidth="1.6" />
        <text
          x="44"
          y="63"
          textAnchor="middle"
          fill="rgba(255,252,240,0.94)"
          fontSize="26"
          fontWeight="700"
          fontFamily="Georgia, serif"
        >
          M
        </text>
        <circle cx="44" cy="95" r="5" fill="none" stroke={base} strokeWidth="3.5" />
      </svg>
    );
  }

  if (role === 'fio_corrente') {
    const dim = size === 'sm' ? 'w-9 h-3' : size === 'lg' ? 'w-44 h-10' : 'w-4/5 h-5';
    const isTwisted = finish === 'fio_torcido';
    const isWaxed = finish === 'fio_encerado' || finish === 'cordao';
    return (
      <svg
        viewBox="0 0 120 28"
        aria-hidden="true"
        className={`${dim} drop-shadow-xs transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <defs>
          <linearGradient id={`cord-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={light} />
            <stop offset="48%" stopColor={base} />
            <stop offset="100%" stopColor={dark} />
          </linearGradient>
        </defs>
        <rect x="4" y="8" width="112" height={isWaxed ? '10' : '12'} rx="6" fill={`url(#cord-${gradId})`} stroke={dark} strokeWidth="0.9" />
        {isTwisted ? (
          [10, 22, 34, 46, 58, 70, 82, 94, 106].map((x) => (
            <path
              key={x}
              d={`M ${x} 8 C ${x + 5} 12, ${x + 7} 16, ${x + 12} 20`}
              fill="none"
              stroke="rgba(255,255,255,0.62)"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          ))
        ) : isWaxed ? (
          <line x1="10" y1="11" x2="110" y2="11" stroke="rgba(255,255,255,0.52)" strokeWidth="1.8" strokeLinecap="round" />
        ) : (
          [18, 36, 54, 72, 90, 102].map((cx) => (
            <ellipse
              key={cx}
              cx={cx}
              cy="14"
              rx="5.5"
              ry="3.6"
              fill="none"
              stroke="rgba(255,255,255,0.48)"
              strokeWidth="1.2"
            />
          ))
        )}
      </svg>
    );
  }

  if (role === 'tulipa') {
    const dim = size === 'sm' ? 'w-8 h-7' : size === 'lg' ? 'w-32 h-28' : 'w-14 h-12';
    return (
      <svg
        viewBox="0 0 80 68"
        aria-hidden="true"
        className={`${dim} drop-shadow-xs transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <defs>
          <linearGradient id={`tulip-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={light} />
            <stop offset="52%" stopColor={base} />
            <stop offset="100%" stopColor={dark} />
          </linearGradient>
        </defs>
        <circle cx="40" cy="11" r="5" fill="none" stroke={dark} strokeWidth="2.2" />
        <path
          d="M12 46 Q20 22 40 16 Q60 22 68 46 Q60 39 54 49 Q46 39 40 52 Q34 39 26 49 Q20 39 12 46 Z"
          fill={`url(#tulip-${gradId})`}
          stroke={dark}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M40 18 L40 48 M28 24 L26 44 M52 24 L54 44" stroke="rgba(255,255,255,0.52)" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }

  if (role === 'passante') {
    const dim = size === 'sm' ? 'w-9 h-6' : size === 'lg' ? 'w-36 h-24' : 'w-16 h-10';
    return (
      <svg
        viewBox="0 0 96 52"
        aria-hidden="true"
        className={`${dim} drop-shadow-xs transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <defs>
          <linearGradient id={`pas-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={light} />
            <stop offset="48%" stopColor={base} />
            <stop offset="100%" stopColor={dark} />
          </linearGradient>
        </defs>
        <circle cx="11" cy="26" r="6" fill="none" stroke={base} strokeWidth="3.5" />
        <circle cx="85" cy="26" r="6" fill="none" stroke={base} strokeWidth="3.5" />
        <rect x="18" y="13" width="60" height="26" rx="10" fill={`url(#pas-${gradId})`} stroke={dark} strokeWidth="1.4" />
        <rect x="26" y="19" width="44" height="14" rx="6" fill="none" stroke="rgba(255,255,255,0.56)" strokeWidth="1.4" />
        <circle cx="48" cy="26" r="4" fill="rgba(255,250,232,0.85)" />
      </svg>
    );
  }

  if (role === 'contra_pino') {
    const dim = size === 'sm' ? 'w-8 h-9' : size === 'lg' ? 'w-24 h-36' : 'w-12 h-16';
    return (
      <svg
        viewBox="0 0 60 96"
        aria-hidden="true"
        className={`${dim} drop-shadow-xs transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <defs>
          <linearGradient id={`pin-${gradId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={dark} />
            <stop offset="42%" stopColor={light} />
            <stop offset="75%" stopColor={base} />
            <stop offset="100%" stopColor={dark} />
          </linearGradient>
        </defs>
        <circle cx="30" cy="18" r="10" fill="none" stroke={`url(#pin-${gradId})`} strokeWidth="5.5" />
        <rect x="27" y="26" width="6" height="58" rx="3" fill={`url(#pin-${gradId})`} />
        <circle cx="30" cy="84" r="4.5" fill={base} stroke={dark} strokeWidth="1" />
      </svg>
    );
  }

  if (role === 'separador') {
    const dim = size === 'sm' ? 'w-7 h-4' : size === 'lg' ? 'w-28 h-16' : 'w-14 h-8';
    return (
      <svg
        viewBox="0 0 64 34"
        aria-hidden="true"
        className={`${dim} drop-shadow-xs transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <defs>
          <linearGradient id={`sep-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={light} />
            <stop offset="50%" stopColor={base} />
            <stop offset="100%" stopColor={dark} />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="17" rx="26" ry="12" fill={`url(#sep-${gradId})`} stroke={dark} strokeWidth="1" />
        <ellipse cx="32" cy="17" rx="18" ry="6.5" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.2" />
        <circle cx="14" cy="17" r="2.2" fill="rgba(255,255,255,0.6)" />
        <circle cx="32" cy="17" r="2.8" fill="rgba(255,255,255,0.65)" />
        <circle cx="50" cy="17" r="2.2" fill="rgba(255,255,255,0.6)" />
      </svg>
    );
  }

  if (role === 'embalagem') {
    const dim = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-32 h-32' : 'w-14 h-14 sm:w-16 sm:h-16';
    return (
      <svg
        viewBox="0 0 80 80"
        aria-hidden="true"
        className={`${dim} drop-shadow-xs transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <defs>
          <linearGradient id={`box-${gradId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={light} />
            <stop offset="55%" stopColor={base} />
            <stop offset="100%" stopColor={dark} />
          </linearGradient>
        </defs>
        <rect x="14" y="28" width="52" height="38" rx="6" fill={`url(#box-${gradId})`} stroke={dark} strokeWidth="1.2" />
        <rect x="10" y="20" width="60" height="12" rx="4" fill={light} stroke={dark} strokeWidth="1.2" />
        <rect x="37" y="20" width="6" height="46" fill="rgba(255,255,255,0.42)" />
        <path d="M40 20 C31 8, 20 14, 30 20 Z" fill="rgba(255,255,255,0.6)" />
        <path d="M40 20 C49 8, 60 14, 50 20 Z" fill="rgba(255,255,255,0.6)" />
      </svg>
    );
  }

  // Spherical bead (Ave-Maria / Pai-Nosso)
  const dim =
    size === 'sm'
      ? 'w-7 h-7'
      : size === 'lg'
      ? 'w-36 h-36'
      : 'w-14 h-14 sm:w-16 sm:h-16';

  return (
    <span
      aria-hidden="true"
      className={`block rounded-full border border-black/15 shadow-inner transition-transform duration-200 group-hover:scale-105 ${dim} ${className}`}
      style={{
        background: `radial-gradient(circle at 32% 30%, #FFFFFF80, ${base} 48%, ${dark} 100%)`,
        backgroundColor: base,
      }}
    />
  );
}
