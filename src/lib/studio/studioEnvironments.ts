import * as THREE from 'three';

export type StudioHdriPresetId =
  | 'studio_small_09'
  | 'studio_small_08'
  | 'photo_studio_loft_hall'
  | 'industrial_sunset_02_puresky'
  | 'noite_sagrada';

export type StudioLightingRigPresetId = 'studio' | 'dramatic' | 'soft';

export type StudioPolishPresetId = 'glossy' | 'satin' | 'natural';

export type StudioCameraModeId = 'manual' | 'turntable' | 'dolly_rotate' | 'dynamic_full_loop';

export interface StudioHdriPreset {
  id: StudioHdriPresetId;
  label: string;
  subtitle: string;
  bgHex: string;
  isDark: boolean;
  fogHex: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  floorHex: string;
  floorAccentHex: string;
}

export interface StudioLightingRigSpec {
  id: StudioLightingRigPresetId;
  label: string;
  keyColor: string;
  keyIntensity: number;
  fillColor: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  bounceColor: string;
  bounceIntensity: number;
  softboxIntensity: number;
}

export interface StudioPolishSpec {
  id: StudioPolishPresetId;
  label: string;
  roughness: number;
  clearcoat: number;
  transmissionBoost: number;
}

export const STUDIO_HDRI_PRESETS: Record<StudioHdriPresetId, StudioHdriPreset> = {
  studio_small_09: {
    id: 'studio_small_09',
    label: 'Estúdio Branco',
    subtitle: 'studio_small_09 · Claro e neutro',
    bgHex: '#FAF7F2',
    isDark: false,
    fogHex: '#FAF7F2',
    hemiSky: '#FFFDF8',
    hemiGround: '#D8CEBE',
    hemiIntensity: 0.65,
    floorHex: '#EFE8DC',
    floorAccentHex: '#E1D6C3',
  },
  studio_small_08: {
    id: 'studio_small_08',
    label: 'Ateliê Dourado',
    subtitle: 'studio_small_08 · Luz quente',
    bgHex: '#F3EAD9',
    isDark: false,
    fogHex: '#F3EAD9',
    hemiSky: '#FFF5E1',
    hemiGround: '#CBB896',
    hemiIntensity: 0.7,
    floorHex: '#E8DAC2',
    floorAccentHex: '#D5C09D',
  },
  photo_studio_loft_hall: {
    id: 'photo_studio_loft_hall',
    label: 'Galeria Loft',
    subtitle: 'photo_studio_loft_hall · Difuso',
    bgHex: '#EAE5DC',
    isDark: false,
    fogHex: '#EAE5DC',
    hemiSky: '#F7F5F0',
    hemiGround: '#B8B0A4',
    hemiIntensity: 0.72,
    floorHex: '#DFD8CC',
    floorAccentHex: '#C9C0B0',
  },
  industrial_sunset_02_puresky: {
    id: 'industrial_sunset_02_puresky',
    label: 'Crepúsculo',
    subtitle: 'industrial_sunset · Contraste âmbar',
    bgHex: '#EFE2CE',
    isDark: false,
    fogHex: '#EFE2CE',
    hemiSky: '#FFE8C8',
    hemiGround: '#9E8266',
    hemiIntensity: 0.6,
    floorHex: '#E4D2B9',
    floorAccentHex: '#C9B190',
  },
  noite_sagrada: {
    id: 'noite_sagrada',
    label: 'Vitrine Noturna',
    subtitle: 'Showroom escuro de alto brilho',
    bgHex: '#181513',
    isDark: true,
    fogHex: '#181513',
    hemiSky: '#FFF2DA',
    hemiGround: '#2A221A',
    hemiIntensity: 0.55,
    floorHex: '#25201C',
    floorAccentHex: '#3A3129',
  },
};

export const STUDIO_LIGHTING_RIGS: Record<StudioLightingRigPresetId, StudioLightingRigSpec> = {
  studio: {
    id: 'studio',
    label: 'Estúdio 4-Pontos',
    keyColor: '#FFF8EC',
    keyIntensity: 1.85,
    fillColor: '#E9F0FA',
    fillIntensity: 0.75,
    rimColor: '#E8C57B',
    rimIntensity: 1.1,
    bounceColor: '#FFF3DA',
    bounceIntensity: 0.45,
    softboxIntensity: 2.6,
  },
  dramatic: {
    id: 'dramatic',
    label: 'Dramático',
    keyColor: '#FFE8C2',
    keyIntensity: 2.35,
    fillColor: '#BFD2EE',
    fillIntensity: 0.35,
    rimColor: '#F3BA52',
    rimIntensity: 1.55,
    bounceColor: '#D4A039',
    bounceIntensity: 0.25,
    softboxIntensity: 3.1,
  },
  soft: {
    id: 'soft',
    label: 'Suave Difuso',
    keyColor: '#FFFDF8',
    keyIntensity: 1.45,
    fillColor: '#F5F7FA',
    fillIntensity: 1.15,
    rimColor: '#F3E3C2',
    rimIntensity: 0.75,
    bounceColor: '#FFFBF2',
    bounceIntensity: 0.7,
    softboxIntensity: 1.9,
  },
};

export const STUDIO_POLISH_PRESETS: Record<StudioPolishPresetId, StudioPolishSpec> = {
  glossy: {
    id: 'glossy',
    label: 'Joia Espelhada',
    roughness: 0.06,
    clearcoat: 1.0,
    transmissionBoost: 0.12,
  },
  satin: {
    id: 'satin',
    label: 'Acetinado Sacro',
    roughness: 0.22,
    clearcoat: 0.65,
    transmissionBoost: 0,
  },
  natural: {
    id: 'natural',
    label: 'Fosco Natural',
    roughness: 0.56,
    clearcoat: 0.15,
    transmissionBoost: 0,
  },
};

/**
 * Generates a procedural radial contact shadow + subtle stone/linen showroom pedestal texture
 * with SRGBColorSpace and anisotropic sharpness (zero external 404 assets).
 */
export function createShowroomPedestalTexture(
  baseHex: string,
  accentHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const radial = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.5);
    radial.addColorStop(0, baseHex);
    radial.addColorStop(0.75, accentHex);
    radial.addColorStop(1, baseHex);
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, size, size);

    // Subtle brushed/travertine micro-grain
    ctx.globalAlpha = 0.06;
    for (let i = 0; i < 420; i++) {
      const y = (i * 19) % size;
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#2A2420';
      ctx.fillRect((i * 47) % size, y, 42 + (i % 64), 1);
    }

    // Soft concentric gallery ring
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#D4A039';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural soft radial contact shadow texture placed directly under the floating rosary.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, cx);
    grad.addColorStop(0, 'rgba(30, 22, 14, 0.38)');
    grad.addColorStop(0.45, 'rgba(30, 22, 14, 0.14)');
    grad.addColorStop(1, 'rgba(30, 22, 14, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a delicate engraved metallic charm texture for live 3D engraving preview.
 */
export function createEngravingPlaqueTexture(
  text: string,
  tone: 'gold' | 'silver' | 'bronze' = 'gold'
): THREE.CanvasTexture {
  const width = 512;
  const height = 192;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const palettes = {
      gold: { start: '#F2D998', mid: '#D4A039', end: '#E8C56E', ink: '#4A3106', rim: '#8C6214' },
      silver: { start: '#F5F7FA', mid: '#CFD6DE', end: '#E6ECF2', ink: '#2B3138', rim: '#7C8794' },
      bronze: { start: '#DFC5A0', mid: '#A07E4E', end: '#C7A675', ink: '#2F2212', rim: '#5C4524' },
    };
    const p = palettes[tone];

    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, p.start);
    grad.addColorStop(0.5, p.mid);
    grad.addColorStop(1, p.end);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle horizontal brushed-metal micro lines
    ctx.globalAlpha = 0.08;
    for (let y = 0; y < height; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? '#FFFFFF' : '#000000';
      ctx.fillRect(0, y, width, 1);
    }
    ctx.globalAlpha = 1;

    // Fine inner engraved border
    ctx.strokeStyle = p.rim;
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, width - 28, height - 28);

    // Engraved serif lettering
    const trimmed = text.trim().slice(0, 26);
    const fontSize = trimmed.length > 18 ? 30 : trimmed.length > 12 ? 38 : 46;
    ctx.font = `600 ${fontSize}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Subtle highlight bevel
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillText(trimmed, width / 2, height / 2 + 2);
    // Main incised ink
    ctx.fillStyle = p.ink;
    ctx.fillText(trimmed, width / 2, height / 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle radial sunburst relief texture for unadorned metallic entremeio medallions.
 */
export function createMedalSunburstTexture(baseHex = '#D4A039'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, cx);
    grad.addColorStop(0, '#FFF6DA');
    grad.addColorStop(0.55, baseHex);
    grad.addColorStop(1, '#7C5818');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Sacred sunburst rays
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = '#FFF9E8';
    const rays = 24;
    for (let i = 0; i < rays; i++) {
      ctx.rotate((Math.PI * 2) / rays);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-4, -cx * 0.92);
      ctx.lineTo(4, -cx * 0.92);
      ctx.closePath();
      ctx.fill();
    }

    // Center subtle embossed cross
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = '#6B490E';
    ctx.fillRect(-7, -42, 14, 84);
    ctx.fillRect(-30, -16, 60, 14);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
