'use client';

import React from 'react';

export type MiradoLogoVariant =
  | 'wordmark'
  | 'lockup'
  | 'stacked'
  | 'seal'
  | 'seal-badge'
  | 'icon'
  | 'icon-stacked'
  | 'monogram';

export type MiradoLogoTone = 'dark' | 'light' | 'gold' | 'champagne' | 'outline';

export interface MiradoLogoProps {
  variant?: MiradoLogoVariant;
  tone?: MiradoLogoTone;
  /** Optional explicit className for sizing (e.g., "h-6 w-auto") */
  className?: string;
  alt?: string;
}

const ASSET_MAP: Record<MiradoLogoVariant, Partial<Record<MiradoLogoTone, string>>> = {
  wordmark: {
    dark: '/brand/mirado-wordmark-dark.svg',
    light: '/brand/mirado-wordmark-light.svg',
    gold: '/brand/mirado-wordmark-gold.svg',
    champagne: '/brand/mirado-wordmark-champagne.svg',
  },
  lockup: {
    dark: '/brand/mirado-lockup-dark.svg',
    light: '/brand/mirado-lockup-light.svg',
    gold: '/brand/mirado-lockup-gold.svg',
    champagne: '/brand/mirado-lockup-light.svg',
  },
  stacked: {
    dark: '/brand/mirado-stacked-dark.svg',
    light: '/brand/mirado-stacked-light.svg',
    gold: '/brand/mirado-stacked-gold.svg',
    champagne: '/brand/mirado-stacked-light.svg',
  },
  seal: {
    dark: '/brand/mirado-seal-dark.svg',
    light: '/brand/mirado-seal-light.svg',
    gold: '/brand/mirado-seal-gold.svg',
    champagne: '/brand/mirado-seal-light.svg',
  },
  'seal-badge': {
    gold: '/brand/mirado-seal-badge-gold.svg',
    dark: '/brand/mirado-seal-badge-dark.svg',
    light: '/brand/mirado-seal-badge-gold.svg',
    outline: '/brand/mirado-seal-badge-outline.svg',
  },
  icon: {
    gold: '/brand/mirado-icon-gold.svg',
    dark: '/brand/mirado-icon-dark.svg',
    light: '/brand/mirado-icon-gold.svg',
  },
  'icon-stacked': {
    dark: '/brand/mirado-icon-stacked-dark.svg',
    gold: '/brand/mirado-icon-stacked-dark.svg',
    light: '/brand/mirado-icon-stacked-dark.svg',
  },
  monogram: {
    dark: '/brand/mirado-monogram-m-dark.svg',
    light: '/brand/mirado-monogram-m-light.svg',
    gold: '/brand/mirado-monogram-m-gold.svg',
    champagne: '/brand/mirado-monogram-m-light.svg',
  },
};

const DEFAULT_SIZE: Record<MiradoLogoVariant, string> = {
  wordmark: 'h-5 w-auto',
  lockup: 'h-12 w-auto',
  stacked: 'h-14 w-auto',
  seal: 'h-24 w-24',
  'seal-badge': 'h-24 w-24',
  icon: 'h-9 w-9',
  'icon-stacked': 'h-10 w-10',
  monogram: 'h-7 w-auto',
};

/**
 * Official MIRADO — ERP & Ateliê Católico logo component.
 * Renders pure vector SVG paths generated from Kalista Serif Regular,
 * so the brand renders identically across every browser, OS and device.
 */
export const MiradoLogo: React.FC<MiradoLogoProps> = ({
  variant = 'wordmark',
  tone = 'dark',
  className = '',
  alt = 'MIRADO — ERP & Ateliê Católico',
}) => {
  const variantMap = ASSET_MAP[variant] || ASSET_MAP.wordmark;
  const src = variantMap[tone] || variantMap.dark || variantMap.gold || '/brand/mirado-wordmark-dark.svg';
  const sizeClass = className || DEFAULT_SIZE[variant];

  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      className={`select-none object-contain shrink-0 ${sizeClass}`}
    />
  );
};
