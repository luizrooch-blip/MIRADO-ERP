import type {
  RosaryTemplate,
  StudioAnchorProfile,
  StudioCatalogMaterial,
  StudioComponentRole,
  StudioConstructionMode,
  StudioRosarySlots,
} from '../../types/studio';
import { resolveCorsSafeImageUrl } from './imageProcessor';

export type Point2D = [number, number];

export interface DetectedAnchors {
  upper: 'single' | 'split';
  top: Point2D;
  bottom: Point2D;
  left?: Point2D;
  right?: Point2D;
}

export interface PreparedCanvasAsset {
  key: string;
  image: HTMLCanvasElement;
  width: number;
  height: number;
  alpha: Uint8Array;
  anchors: DetectedAnchors;
  trim: { x: number; y: number; width: number; height: number };
  isPlaceholder?: boolean;
}

export interface AssembledNode2D {
  key: string;
  slotKey: string;
  role: StudioComponentRole;
  label: string;
  material?: StudioCatalogMaterial;
  asset: PreparedCanvasAsset;
  position: Point2D;
  width: number;
  height: number;
  angle: number;
  surfaceOffset: (anchor: 'top' | 'bottom' | 'left' | 'right', direction: Point2D) => number;
  point: (anchor: 'top' | 'bottom' | 'left' | 'right') => Point2D;
  corners: Point2D[];
}

export interface AssembledLink2D {
  from: Point2D;
  to: Point2D;
  mode: StudioConstructionMode;
  cordFinish?: 'fio_encerado' | 'fio_torcido' | 'cordao' | 'corrente';
  hasContraPino?: boolean;
  contraPinoColor?: string;
  hasTulipa?: boolean;
  tulipaColor?: string;
  hasPassante?: boolean;
  passanteColor?: string;
  spacerCount: number;
  spacerFrom?: Point2D;
  spacerTo?: Point2D;
  spacerColor?: string;
  spacerBeads?: boolean;
  isJunction?: boolean;
  doubleLink?: boolean;
  color: string;
}

export interface AssembledScene2D {
  width: number;
  height: number;
  nodes: AssembledNode2D[];
  links: AssembledLink2D[];
  mode: StudioConstructionMode;
  split: boolean;
}

const rotate2D = ([x, y]: Point2D, angle: number): Point2D => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
];

const add2D = (a: Point2D, b: Point2D): Point2D => [a[0] + b[0], a[1] + b[1]];

function buildCatmullRomCurve(points: Point2D[]) {
  const samples: Point2D[] = [points[0]];
  const lengths: number[] = [0];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let j = 1; j <= 10; j++) {
      const t = j / 10;
      const t2 = t * t;
      const t3 = t2 * t;
      const p: Point2D = [
        0.5 *
          (2 * p1[0] +
            (-p0[0] + p2[0]) * t +
            (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
            (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 *
          (2 * p1[1] +
            (-p0[1] + p2[1]) * t +
            (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
            (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ];
      const prev = samples[samples.length - 1];
      lengths.push(lengths[lengths.length - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]));
      samples.push(p);
    }
  }
  const total = lengths[lengths.length - 1] || 1;
  return {
    length: total,
    at(distance: number): Point2D {
      const d = Math.max(0, Math.min(distance, total));
      let i = 1;
      while (i < lengths.length - 1 && lengths[i] < d) i++;
      const denom = lengths[i] - lengths[i - 1] || 1;
      const f = (d - lengths[i - 1]) / denom;
      return [
        samples[i - 1][0] + (samples[i][0] - samples[i - 1][0]) * f,
        samples[i - 1][1] + (samples[i][1] - samples[i - 1][1]) * f,
      ];
    },
  };
}

/**
 * Generates an organic tear-drop / necklace drape loop curve for left & right sides
 * normalized around [0, 0] center junction.
 */
function createLoopGuideCurves(isSingleDecade: boolean) {
  if (isSingleDecade) {
    const leftPts: Point2D[] = [
      [-14, -4],
      [-54, -22],
      [-86, -68],
      [-92, -124],
      [-70, -176],
      [-28, -206],
      [0, -212],
    ];
    const rightPts: Point2D[] = leftPts.map(([x, y]) => [-x, y]);
    return { left: buildCatmullRomCurve(leftPts), right: buildCatmullRomCurve(rightPts) };
  }

  // Full 5-decade graceful drape inspired by real flat-lay photography
  const leftPts: Point2D[] = [
    [-20, -4],
    [-46, -26],
    [-76, -56],
    [-108, -92],
    [-140, -134],
    [-166, -182],
    [-184, -236],
    [-190, -296],
    [-182, -356],
    [-156, -408],
    [-112, -448],
    [-58, -472],
    [0, -478],
  ];
  const rightPts: Point2D[] = leftPts.map(([x, y]) => [-x, y]);
  return { left: buildCatmullRomCurve(leftPts), right: buildCatmullRomCurve(rightPts) };
}

function makeCenterTransitionCurve(
  guide: ReturnType<typeof buildCatmullRomCurve>,
  start: Point2D,
  startDir: Point2D,
  joinDist: number
) {
  const safeJoin = Math.min(guide.length * 0.65, Math.max(24, joinDist));
  const end = guide.at(safeJoin);
  const before = guide.at(Math.max(0, safeJoin - 1));
  const after = guide.at(Math.min(guide.length, safeJoin + 1));
  const tn = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
  const tx = (after[0] - before[0]) / tn;
  const ty = (after[1] - before[1]) / tn;
  const reach = Math.hypot(end[0] - start[0], end[1] - start[1]) / 3;

  const c1: Point2D = [start[0] + startDir[0] * reach, start[1] + startDir[1] * reach];
  const c2: Point2D = [end[0] - tx * reach, end[1] - ty * reach];

  const samples: Point2D[] = [start];
  const lengths: number[] = [0];
  const push = (p: Point2D) => {
    const prev = samples[samples.length - 1];
    lengths.push(lengths[lengths.length - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]));
    samples.push(p);
  };
  for (let i = 1; i <= 40; i++) {
    const t = i / 40;
    const u = 1 - t;
    push([
      u * u * u * start[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * end[0],
      u * u * u * start[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * end[1],
    ]);
  }
  for (let d = safeJoin + 2; d < guide.length; d += 3) {
    push(guide.at(d));
  }
  push(guide.at(guide.length));

  const total = lengths[lengths.length - 1] || 1;
  return {
    length: total,
    at(distance: number): Point2D {
      const d = Math.max(0, Math.min(distance, total));
      let i = 1;
      while (i < lengths.length - 1 && lengths[i] < d) i++;
      const f = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
      return [
        samples[i - 1][0] + (samples[i][0] - samples[i - 1][0]) * f,
        samples[i - 1][1] + (samples[i][1] - samples[i - 1][1]) * f,
      ];
    },
  };
}

/**
 * Blends two #RRGGBB colors for realistic highlight/shadow gradient stops on any solid color.
 */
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
    return [212, 160, 57];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const t = Math.max(0, Math.min(1, weight));
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Generates crisp procedural sprites for solid colors or when an inventory item has no photo.
 */
function createProceduralSprite(
  role: StudioComponentRole,
  mat?: StudioCatalogMaterial
): PreparedCanvasAsset {
  const color = mat?.hexColor || (role === 'pai_nosso' || role === 'crucifixo' || role === 'entremeio' ? '#C99A3B' : '#F4EFE4');
  const finish = mat?.finish || (role === 'crucifixo' || role === 'entremeio' ? 'metal_dourado' : 'perola');
  const shape = mat?.shape || (role === 'crucifixo' ? 'cross' : role === 'entremeio' ? 'medal' : role === 'separador' ? 'rondelle' : 'sphere');
  const lightStop = mixHex(color, '#FFFFFF', 0.52);
  const darkStop = mixHex(color, '#120E0A', 0.38);

  const canvas = document.createElement('canvas');
  let w = 64;
  let h = 64;
  if (role === 'crucifixo') {
    w = 96;
    h = 148;
  } else if (role === 'entremeio') {
    w = 88;
    h = 104;
  } else if (role === 'separador') {
    w = 48;
    h = 28;
  }
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (role === 'crucifixo') {
    ctx.save();
    // Bail loop at top
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w / 2, 13, 8, 0, Math.PI * 2);
    ctx.stroke();

    // Sculpted Latin Cross with dynamic shading for any solid color
    const grad = ctx.createLinearGradient(0, 18, w, h);
    grad.addColorStop(0, lightStop);
    grad.addColorStop(0.35, color);
    grad.addColorStop(0.75, darkStop);
    grad.addColorStop(1, color);
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;

    const armThick = 14;
    ctx.beginPath();
    ctx.roundRect(w / 2 - armThick / 2, 19, armThick, h - 25, 4);
    ctx.roundRect(14, 48, w - 28, armThick, 4);
    ctx.fill();

    // Inner bevel highlight
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w / 2, 24);
    ctx.lineTo(w / 2, h - 12);
    ctx.moveTo(20, 55);
    ctx.lineTo(w - 20, 55);
    ctx.stroke();

    // Central sunburst rosette
    ctx.fillStyle = 'rgba(255,248,220,0.75)';
    ctx.beginPath();
    ctx.arc(w / 2, 55, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (role === 'entremeio') {
    ctx.save();
    // Side & bottom bail rings
    ctx.strokeStyle = color;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(20, 17, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 20, 17, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h - 12, 7, 0, Math.PI * 2);
    ctx.stroke();

    // Oval filigree medallion with dynamic shading for any solid color
    const grad = ctx.createRadialGradient(w * 0.38, h * 0.36, 4, w / 2, h / 2, 46);
    grad.addColorStop(0, lightStop);
    grad.addColorStop(0.48, color);
    grad.addColorStop(1, darkStop);
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(0,0,0,0.2)';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, 31, 39, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, 24, 31, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle sacred emblem
    ctx.fillStyle = 'rgba(255,252,240,0.85)';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('M', w / 2, h / 2 + 1);
    ctx.restore();
  } else if (role === 'separador') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, lightStop);
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, darkStop);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else {
    // Bead rendering with realistic specular highlight + depth shading
    const cx = w / 2;
    const cy = h / 2;
    const rx = shape === 'oval' ? 22 : shape === 'cylinder' ? 20 : 26;
    const ry = shape === 'oval' ? 28 : shape === 'cylinder' ? 24 : 26;

    const grad = ctx.createRadialGradient(cx - rx * 0.34, cy - ry * 0.36, 2, cx, cy, Math.max(rx, ry));
    grad.addColorStop(0, finish === 'madeira' ? mixHex(color, '#FFFFFF', 0.36) : mixHex(color, '#FFFFFF', 0.72));
    grad.addColorStop(0.28, color);
    grad.addColorStop(0.86, color);
    grad.addColorStop(1, mixHex(color, '#120E0A', 0.44));

    ctx.save();
    ctx.beginPath();
    if (shape === 'faceted') {
      const sides = 8;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 8;
        const px = cx + Math.cos(a) * rx;
        const py = cy + Math.sin(a) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (shape === 'cylinder') {
      ctx.roundRect(cx - rx, cy - ry, rx * 2, ry * 2, 8);
    } else {
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Facet or pearl sheen overlay
    if (shape === 'faceted' || finish === 'cristal') {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx - 8, cy - 10, 7, 4, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fill();
    } else if (finish === 'perola' || finish === 'metal_dourado' || finish === 'metal_prata') {
      ctx.beginPath();
      ctx.ellipse(cx - 9, cy - 10, 6.5, 4, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fill();
    }

    // Subtle bead drill rim shadow
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - ry + 2, 3, 1.5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy + ry - 2, 3, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const rgba = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];

  const anchors: DetectedAnchors =
    role === 'entremeio'
      ? { upper: 'split', left: [0.23, 0.16], right: [0.77, 0.16], top: [0.5, 0.08], bottom: [0.5, 0.89] }
      : role === 'crucifixo'
      ? { upper: 'single', top: [0.5, 0.09], bottom: [0.5, 0.96] }
      : { upper: 'single', top: [0.5, 0.06], bottom: [0.5, 0.94] };

  return {
    key: `procedural:${role}:${mat?.id || 'default'}:${color}:${finish}:${shape}`,
    image: canvas,
    width: w,
    height: h,
    alpha,
    anchors,
    trim: { x: 0, y: 0, width: 1, height: 1 },
    isPlaceholder: true,
  };
}

class RosaryAssetStore {
  private cache = new Map<string, Promise<PreparedCanvasAsset>>();

  async load(
    mat: StudioCatalogMaterial | undefined,
    role: StudioComponentRole,
    profileOverride?: StudioAnchorProfile
  ): Promise<PreparedCanvasAsset> {
    const rawUrl = mat?.useSolidColor ? '' : (mat?.cutoutDataUrl || mat?.imageUrl || '');
    if (!rawUrl) {
      return createProceduralSprite(role, mat);
    }

    const safeUrl = resolveCorsSafeImageUrl(rawUrl);
    const cacheKey = `${safeUrl}|${role}|${JSON.stringify(profileOverride || {})}`;
    const existing = this.cache.get(cacheKey);
    if (existing) {
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, existing);
      return existing;
    }

    const promise = (async () => {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          const timer = window.setTimeout(() => reject(new Error('timeout')), 12000);
          el.onload = () => {
            window.clearTimeout(timer);
            resolve(el);
          };
          el.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error('image_error'));
          };
          el.src = safeUrl;
        });
        return this.prepareImage(img, role, cacheKey, profileOverride);
      } catch {
        return createProceduralSprite(role, mat);
      }
    })();

    this.cache.set(cacheKey, promise);
    while (this.cache.size > 40) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
      else break;
    }
    return promise;
  }

  private prepareImage(
    img: HTMLImageElement,
    role: StudioComponentRole,
    key: string,
    profileOverride?: StudioAnchorProfile
  ): PreparedCanvasAsset {
    const srcW = img.naturalWidth || img.width || 128;
    const srcH = img.naturalHeight || img.height || 128;
    const scale = Math.min(1, 384 / Math.max(srcW, srcH));
    const w = Math.max(8, Math.round(srcW * scale));
    const h = Math.max(8, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const pixels = imgData.data;
    const total = w * h;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);

    // Flood-fill removal for white/near-neutral studio backgrounds
    const isBgPixel = (idx: number) => {
      const i = idx * 4;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const a = pixels[i + 3];
      if (a < 24) return true;
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      return minC > 240 && maxC - minC < 16;
    };

    let head = 0;
    let tail = 0;
    const enqueue = (idx: number) => {
      if (idx < 0 || idx >= total || visited[idx] || !isBgPixel(idx)) return;
      visited[idx] = 1;
      queue[tail++] = idx;
    };

    for (let x = 0; x < w; x++) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      enqueue(y * w);
      enqueue(y * w + (w - 1));
    }

    while (head < tail) {
      const i = queue[head++];
      pixels[i * 4 + 3] = 0;
      const x = i % w;
      if (x > 0) enqueue(i - 1);
      if (x < w - 1) enqueue(i + 1);
      enqueue(i - w);
      enqueue(i + w);
    }

    ctx.putImageData(imgData, 0, 0);

    // Auto-trim to opaque artwork bounds
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (pixels[(y * w + x) * 4 + 3] > 55) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (minX > maxX || minY > maxY) {
      minX = 0;
      minY = 0;
      maxX = w - 1;
      maxY = h - 1;
    }

    const trimW = Math.max(1, maxX - minX + 1);
    const trimH = Math.max(1, maxY - minY + 1);
    const cropped = document.createElement('canvas');
    cropped.width = trimW;
    cropped.height = trimH;
    cropped.getContext('2d')!.drawImage(canvas, minX, minY, trimW, trimH, 0, 0, trimW, trimH);

    // Detect interior mounting holes (bail rings) for automatic split/single anchor alignment
    const detected: DetectedAnchors = {
      upper: role === 'entremeio' ? 'split' : 'single',
      top: [0.5, 0.04],
      bottom: [0.5, 0.96],
      left: [0.14, 0.1],
      right: [0.86, 0.1],
    };

    if (role === 'entremeio' || role === 'crucifixo') {
      const holes: Array<[number, number, number]> = [];
      for (let seed = 0; seed < total; seed++) {
        if (visited[seed] || pixels[seed * 4 + 3] > 48) continue;
        head = 0;
        tail = 0;
        queue[tail++] = seed;
        visited[seed] = 1;
        let sx = 0;
        let sy = 0;
        let area = 0;
        while (head < tail) {
          const i = queue[head++];
          const x = i % w;
          const y = Math.floor(i / w);
          sx += x;
          sy += y;
          area++;
          const push = (n: number) => {
            if (n >= 0 && n < total && !visited[n] && pixels[n * 4 + 3] <= 48) {
              visited[n] = 1;
              queue[tail++] = n;
            }
          };
          if (x > 0) push(i - 1);
          if (x < w - 1) push(i + 1);
          push(i - w);
          push(i + w);
        }
        const minArea = Math.max(5, trimW * trimH * 0.0003);
        const maxArea = trimW * trimH * 0.085;
        if (area >= minArea && area < maxArea) {
          holes.push([(sx / area - minX) / trimW, (sy / area - minY) / trimH, area]);
        }
      }

      const topHoles = holes.filter((p) => p[1] < 0.28);
      const botHoles = holes.filter((p) => p[1] > 0.72 && p[0] > 0.2 && p[0] < 0.8);
      const leftHole = topHoles.filter((p) => p[0] < 0.34).sort((a, b) => b[2] - a[2])[0];
      const rightHole = topHoles.filter((p) => p[0] > 0.66).sort((a, b) => b[2] - a[2])[0];

      if (role === 'entremeio' && leftHole && rightHole) {
        detected.upper = 'split';
        detected.left = [leftHole[0], leftHole[1]];
        detected.right = [rightHole[0], rightHole[1]];
      } else if (topHoles.length > 0) {
        const bestTop = topHoles.sort((a, b) => b[2] - a[2])[0];
        detected.top = [bestTop[0], bestTop[1]];
        if (role === 'crucifixo') detected.upper = 'single';
      }
      if (botHoles.length > 0) {
        const bestBot = botHoles.sort((a, b) => b[2] - a[2])[0];
        detected.bottom = [bestBot[0], bestBot[1]];
      }
    } else {
      // Beads always align vertically center-top to center-bottom
      detected.upper = 'single';
      detected.top = [0.5, 0.03];
      detected.bottom = [0.5, 0.97];
    }

    // Apply manual anchor calibration overrides if configured in StudioAdminView
    if (profileOverride) {
      if (profileOverride.upper && profileOverride.upper !== 'auto') {
        detected.upper = profileOverride.upper;
      }
      if (profileOverride.top) detected.top = profileOverride.top;
      if (profileOverride.bottom) detected.bottom = profileOverride.bottom;
      if (profileOverride.left) detected.left = profileOverride.left;
      if (profileOverride.right) detected.right = profileOverride.right;
    }

    const alpha = new Uint8Array(trimW * trimH);
    for (let y = 0; y < trimH; y++) {
      for (let x = 0; x < trimW; x++) {
        alpha[y * trimW + x] = pixels[((minY + y) * w + (minX + x)) * 4 + 3];
      }
    }

    return {
      key,
      image: cropped,
      width: trimW,
      height: trimH,
      alpha,
      anchors: detected,
      trim: { x: minX / w, y: minY / h, width: trimW / w, height: trimH / h },
    };
  }
}

export const rosaryAssetStore = new RosaryAssetStore();

function createNode2D(
  asset: PreparedCanvasAsset,
  slotKey: string,
  role: StudioComponentRole,
  label: string,
  material: StudioCatalogMaterial | undefined,
  maxBox: [number, number],
  target: Point2D,
  attachment: 'top' | 'bottom' | 'left' | 'right',
  angle: number,
  sizeScale = 1
): AssembledNode2D {
  const safeScale = Math.max(0.55, Math.min(1.65, sizeScale));
  const fit = Math.min(maxBox[0] / asset.width, maxBox[1] / asset.height) * safeScale;
  const width = asset.width * fit;
  const height = asset.height * fit;

  const anchorPoint = (a: 'top' | 'bottom' | 'left' | 'right'): Point2D => {
    if (a === 'left') return asset.anchors.left || [0.14, 0.1];
    if (a === 'right') return asset.anchors.right || [0.86, 0.1];
    if (a === 'bottom') return asset.anchors.bottom || [0.5, 0.96];
    return asset.anchors.top || [0.5, 0.04];
  };

  const local = (a: 'top' | 'bottom' | 'left' | 'right'): Point2D => {
    const pt = anchorPoint(a);
    return rotate2D([(pt[0] - 0.5) * width, (pt[1] - 0.5) * height], angle);
  };

  const offset = local(attachment);
  const position: Point2D = [target[0] - offset[0], target[1] - offset[1]];
  const point = (a: 'top' | 'bottom' | 'left' | 'right'): Point2D => add2D(position, local(a));
  const corners: Point2D[] = (
    [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ] as Point2D[]
  ).map(([cx, cy]) => add2D(position, rotate2D([cx * width, cy * height], angle)));

  const surfaceOffset = (
    anchor: 'top' | 'bottom' | 'left' | 'right',
    direction: Point2D
  ): number => {
    const origin = rotate2D(
      [point(anchor)[0] - position[0], point(anchor)[1] - position[1]],
      -angle
    );
    const ray = rotate2D(direction, -angle);
    const p: Point2D = [
      (origin[0] / width + 0.5) * asset.width,
      (origin[1] / height + 0.5) * asset.height,
    ];
    const d: Point2D = [(ray[0] * asset.width) / width, (ray[1] * asset.height) / height];
    const sz: Point2D = [asset.width, asset.height];

    let low = -Infinity;
    let high = Infinity;
    for (let k = 0; k < 2; k++) {
      if (Math.abs(d[k]) < 1e-8) {
        if (p[k] < 0 || p[k] > sz[k]) return 0;
        continue;
      }
      const a = -p[k] / d[k];
      const b = (sz[k] - p[k]) / d[k];
      low = Math.max(low, Math.min(a, b));
      high = Math.min(high, Math.max(a, b));
    }
    if (low > high || !Number.isFinite(high)) return 0;

    const step = 0.5 / Math.max(0.01, Math.max(Math.abs(d[0]), Math.abs(d[1])));
    for (let t = high; t >= low; t -= step) {
      const ix = Math.min(asset.width - 1, Math.max(0, Math.floor(p[0] + d[0] * t)));
      const iy = Math.min(asset.height - 1, Math.max(0, Math.floor(p[1] + d[1] * t)));
      if (asset.alpha[iy * asset.width + ix] >= 48) {
        return Math.max(0, t);
      }
    }
    return 0;
  };

  return {
    key: `${role}:${slotKey}`,
    slotKey,
    role,
    label,
    material,
    asset,
    position,
    width,
    height,
    angle,
    surfaceOffset,
    point,
    corners,
  };
}

export async function assembleRosaryScene2D(
  template: RosaryTemplate,
  slots: StudioRosarySlots,
  materials: StudioCatalogMaterial[]
): Promise<AssembledScene2D> {
  const matMap = new Map<string, StudioCatalogMaterial>();
  materials.forEach((m) => matMap.set(m.id, m));
  const getMat = (id?: string) => (id ? matMap.get(id) : undefined);

  const mode: StudioConstructionMode =
    slots.constructionMode ||
    template.constructionMode ||
    (getMat(slots.fioCorrente?.materialId)?.finish === 'cordao' ? 'cord' : 'chain');

  const cordMat = getMat(slots.fioCorrente?.materialId);
  const cordFinish =
    cordMat?.finish === 'fio_torcido'
      ? 'fio_torcido'
      : cordMat?.finish === 'fio_encerado'
      ? 'fio_encerado'
      : cordMat?.finish === 'corrente'
      ? 'corrente'
      : cordMat?.finish === 'cordao'
      ? 'cordao'
      : undefined;
  const metalColor =
    slots.metalTier === 'premium'
      ? '#C89D3D'
      : cordMat?.hexColor || (mode === 'cord' ? '#C7B89E' : '#B59B69');

  const defaultAve = getMat(slots.aveMaria?.materialId);
  const defaultPai = getMat(slots.paiNosso?.materialId) || defaultAve;
  const entMat = getMat(slots.entremeio?.materialId);
  const cruzMat = getMat(slots.crucifixo?.materialId);
  const spacerMat = slots.separador?.materialId ? getMat(slots.separador.materialId) : undefined;
  const tulipaMat = slots.tulipa?.materialId ? getMat(slots.tulipa.materialId) : undefined;
  const passanteMat = slots.passante?.materialId ? getMat(slots.passante.materialId) : undefined;
  const contraPinoMat = slots.contraPino?.materialId ? getMat(slots.contraPino.materialId) : undefined;

  // Build exact sequence of loop beads (full real count!)
  interface SeqSpec {
    slotKey: string;
    role: StudioComponentRole;
    label: string;
    mat?: StudioCatalogMaterial;
  }
  const seq: SeqSpec[] = [];
  for (let d = 0; d < template.decadesCount; d++) {
    const ov = slots.decadeOverrides?.[d];
    const aveId = ov?.aveMariaMaterialId || slots.aveMaria?.materialId;
    const paiId = ov?.paiNossoMaterialId || slots.paiNosso?.materialId;
    for (let b = 0; b < template.avePerDecade; b++) {
      const k = `decade-${d}-ave-${b}`;
      seq.push({
        slotKey: k,
        role: 'ave_maria',
        label: `${d + 1}ª Dezena · Ave-Maria ${b + 1}`,
        mat: getMat(slots.customBeadOverrides?.[k] || aveId) || defaultAve,
      });
    }
    if (d < template.decadesCount - 1) {
      const pk = `decade-${d}-pai`;
      seq.push({
        slotKey: pk,
        role: 'pai_nosso',
        label: `${d + 1}º Mistério (Pai-Nosso)`,
        mat: getMat(slots.customBeadOverrides?.[pk] || paiId) || defaultPai,
      });
    }
  }

  // Stem sequence
  const stemSpecs: SeqSpec[] = [];
  if (template.stemPaiCount >= 1) {
    stemSpecs.push({
      slotKey: 'stem-pai-0',
      role: 'pai_nosso',
      label: 'Pai-Nosso Inicial',
      mat: getMat(slots.customBeadOverrides?.['stem-pai-0']) || defaultPai,
    });
  }
  for (let i = 0; i < template.stemAveCount; i++) {
    const k = `stem-ave-${i}`;
    stemSpecs.push({
      slotKey: k,
      role: 'ave_maria',
      label: `Ave-Maria da Haste (${i + 1})`,
      mat: getMat(slots.customBeadOverrides?.[k]) || defaultAve,
    });
  }
  if (template.stemPaiCount >= 2) {
    stemSpecs.push({
      slotKey: 'stem-pai-1',
      role: 'pai_nosso',
      label: 'Pai-Nosso da Haste',
      mat: getMat(slots.customBeadOverrides?.['stem-pai-1']) || defaultPai,
    });
  }

  // Preload unique assets in parallel
  const needed = new Map<string, Promise<PreparedCanvasAsset>>();
  const assetKeyFor = (mat: StudioCatalogMaterial | undefined, role: StudioComponentRole) =>
    `${role}:${mat?.id || 'default'}:${mat?.useSolidColor ? 'solid' : 'img'}:${mat?.hexColor || ''}:${mat?.colorName || ''}:${mat?.finish || ''}:${mat?.shape || ''}:${mat?.beadSizeMm || ''}:${mat?.cutoutDataUrl ? mat.cutoutDataUrl.slice(-24) : mat?.imageUrl || ''}:${JSON.stringify(mat?.anchorProfile || {})}`;
  const fetchAsset = (mat: StudioCatalogMaterial | undefined, role: StudioComponentRole) => {
    const id = assetKeyFor(mat, role);
    if (!needed.has(id)) {
      needed.set(id, rosaryAssetStore.load(mat, role, mat?.anchorProfile));
    }
    return needed.get(id)!;
  };

  fetchAsset(entMat, 'entremeio');
  fetchAsset(cruzMat, 'crucifixo');
  seq.forEach((s) => fetchAsset(s.mat, s.role));
  stemSpecs.forEach((s) => fetchAsset(s.mat, s.role));
  if (spacerMat) fetchAsset(spacerMat, 'separador');

  const resolvedAssets = new Map<string, PreparedCanvasAsset>();
  await Promise.all(
    Array.from(needed.entries()).map(async ([k, p]) => {
      resolvedAssets.set(k, await p);
    })
  );
  const getAsset = (mat: StudioCatalogMaterial | undefined, role: StudioComponentRole) =>
    resolvedAssets.get(assetKeyFor(mat, role))!;

  const boxFor = (role: StudioComponentRole, mat?: StudioCatalogMaterial): [number, number] => {
    const mm = mat?.beadSizeMm || (role === 'pai_nosso' ? 10 : role === 'ave_maria' ? 8 : 22);
    if (role === 'crucifixo') return [86, 118];
    if (role === 'entremeio') return [66, 76];
    if (role === 'pai_nosso') {
      const sz = Math.max(24, Math.min(38, Math.round(mm * 3.1)));
      return [sz, sz];
    }
    const sz = Math.max(18, Math.min(28, Math.round(mm * 2.55)));
    return [sz, sz];
  };

  const nodes: AssembledNode2D[] = [];
  const links: AssembledLink2D[] = [];

  // 1. Center medallion at origin
  const entAsset = getAsset(entMat, 'entremeio');
  const centerNode = createNode2D(
    entAsset,
    'entremeio',
    'entremeio',
    'Entremeio / Medalha Central',
    entMat,
    boxFor('entremeio', entMat),
    [0, 0],
    'top',
    0,
    entMat?.anchorProfile?.sizeScale || slots.entremeio?.scale || 1
  );
  nodes.push(centerNode);
  const split = entAsset.anchors.upper === 'split';

  // 2. Split upper loop smoothly into left & right runs
  const mid = Math.ceil(seq.length / 2);
  const leftRun = seq.slice(0, mid);
  const rightRun = seq.slice(mid).reverse();
  const isSingle = template.decadesCount === 1;
  const guides = createLoopGuideCurves(isSingle);

  const beadGap = mode === 'wired' ? 6 : mode === 'cord' ? 3 : 8;
  const headGap = mode === 'wired' ? 15 : mode === 'cord' ? 6 : 16;

  // Measure arc length needed per side to scale guide curves dynamically (zero overlap!)
  const measureRun = (run: SeqSpec[]) => {
    let total = 16;
    for (let i = 0; i < run.length; i++) {
      const item = run[i];
      const asset = getAsset(item.mat, item.role);
      const box = boxFor(item.role, item.mat);
      const probe = createNode2D(
        asset,
        item.slotKey,
        item.role,
        item.label,
        item.mat,
        box,
        [0, 0],
        'bottom',
        0,
        item.mat?.anchorProfile?.sizeScale || 1
      );
      const top = probe.point('top');
      const bot = probe.point('bottom');
      const span = Math.hypot(top[0] - bot[0], top[1] - bot[1]);
      const besideHead = item.role === 'pai_nosso' || (i > 0 && run[i - 1].role === 'pai_nosso');
      const gap = i === 0 ? 12 : besideHead ? headGap : beadGap;
      total += span + gap;
    }
    return total + 12;
  };

  const leftReq = measureRun(leftRun);
  const rightReq = measureRun(rightRun);
  const guideScale = Math.max(
    1,
    leftReq / guides.left.length,
    rightReq / guides.right.length
  ) * 1.03;

  const placeSideRun = (run: SeqSpec[], side: 0 | 1) => {
    const rawGuide = side === 0 ? guides.left : guides.right;
    const scaledGuide = {
      length: rawGuide.length * guideScale,
      at: (d: number): Point2D => {
        const pt = rawGuide.at(d / guideScale);
        return [pt[0] * guideScale, pt[1] * guideScale];
      },
    };
    const startAnchor = centerNode.point(split ? (side === 0 ? 'left' : 'right') : 'top');
    const leadDir: Point2D = side === 0 ? [-0.62, -0.78] : [0.62, -0.78];
    const transition = makeCenterTransitionCurve(scaledGuide, startAnchor, leadDir, 68 * guideScale);

    const runLengthNeeded = side === 0 ? leftReq : rightReq;
    const slack = Math.max(0, (transition.length - runLengthNeeded) / Math.max(1, run.length));

    let dist = 12;
    let cursor = startAnchor;
    let prevNode: AssembledNode2D = centerNode;
    let prevAnchor: 'top' | 'left' | 'right' = split ? (side === 0 ? 'left' : 'right') : 'top';

    run.forEach((item, idx) => {
      const asset = getAsset(item.mat, item.role);
      const box = boxFor(item.role, item.mat);
      const probe = createNode2D(
        asset,
        item.slotKey,
        item.role,
        item.label,
        item.mat,
        box,
        [0, 0],
        'bottom',
        0,
        item.mat?.anchorProfile?.sizeScale || 1
      );
      const topP = probe.point('top');
      const botP = probe.point('bottom');
      const span = Math.max(10, Math.hypot(topP[0] - botP[0], topP[1] - botP[1]));
      const besideHead = item.role === 'pai_nosso' || (idx > 0 && run[idx - 1].role === 'pai_nosso');

      if (idx > 0) {
        dist += (besideHead ? headGap : beadGap) + slack;
      }

      const bottomPos = transition.at(dist);
      // Binary search for exact arc-length position of the bead's top hole
      let lo = dist;
      let hi = Math.min(transition.length, dist + span * 1.15);
      for (let step = 0; step < 20; step++) {
        const m = (lo + hi) / 2;
        const p = transition.at(m);
        if (Math.hypot(p[0] - bottomPos[0], p[1] - bottomPos[1]) < span) lo = m;
        else hi = m;
      }
      dist = (lo + hi) / 2;
      const topPos = transition.at(dist);
      const angle = Math.atan2(topPos[0] - bottomPos[0], -(topPos[1] - bottomPos[1]));

      const placed = createNode2D(
        asset,
        item.slotKey,
        item.role,
        item.label,
        item.mat,
        box,
        bottomPos,
        'bottom',
        angle,
        item.mat?.anchorProfile?.sizeScale || 1
      );

      // Ray-cast surface offsets so wire/chain hugs exact opaque edges
      const fromPt = cursor;
      const toPt = placed.point('bottom');
      const ldx = toPt[0] - fromPt[0];
      const ldy = toPt[1] - fromPt[1];
      const llen = Math.hypot(ldx, ldy) || 1;
      const dir: Point2D = [ldx / llen, ldy / llen];
      const startOff = prevNode.surfaceOffset(prevAnchor, dir);
      const endOff = placed.surfaceOffset('bottom', [-dir[0], -dir[1]]);

      const hasActiveSpacer = Boolean(template.includeSpacers && spacerMat);
      const showChainCordSpacers = Boolean(hasActiveSpacer && besideHead && mode !== 'wired');
      links.push({
        from: fromPt,
        to: toPt,
        mode,
        cordFinish,
        hasContraPino: Boolean(contraPinoMat),
        contraPinoColor: contraPinoMat?.hexColor,
        hasTulipa: Boolean(tulipaMat && besideHead),
        tulipaColor: tulipaMat?.hexColor,
        hasPassante: Boolean(passanteMat && item.role === 'pai_nosso'),
        passanteColor: passanteMat?.hexColor,
        spacerCount:
          mode === 'wired' ? (besideHead && hasActiveSpacer ? 3 : 1) : 0,
        spacerFrom: [fromPt[0] + dir[0] * startOff, fromPt[1] + dir[1] * startOff],
        spacerTo: [toPt[0] - dir[0] * endOff, toPt[1] - dir[1] * endOff],
        spacerColor: hasActiveSpacer ? spacerMat?.hexColor : undefined,
        spacerBeads: showChainCordSpacers,
        isJunction: idx === 0,
        doubleLink: besideHead && mode === 'chain',
        color: metalColor,
      });

      nodes.push(placed);
      cursor = placed.point('top');
      prevNode = placed;
      prevAnchor = 'top';
    });

    return { endPoint: cursor, lastNode: prevNode };
  };

  const leftEnd = placeSideRun(leftRun, 0);
  const rightEnd = placeSideRun(rightRun, 1);

  // Close the top arch between left and right halves cleanly
  links.push({
    from: leftEnd.endPoint,
    to: rightEnd.endPoint,
    mode,
    cordFinish,
    hasContraPino: Boolean(contraPinoMat),
    contraPinoColor: contraPinoMat?.hexColor,
    spacerCount: mode === 'wired' ? 1 : 0,
    spacerFrom: leftEnd.endPoint,
    spacerTo: rightEnd.endPoint,
    color: metalColor,
  });

  // 3. Tail / Stem descending straight down from center medallion bottom anchor
  let tailCursor = centerNode.point('bottom');
  let tailParent: AssembledNode2D = centerNode;
  let prevRole: StudioComponentRole = 'entremeio';

  stemSpecs.forEach((s) => {
    const asset = getAsset(s.mat, s.role);
    const box = boxFor(s.role, s.mat);
    const besideHead = s.role === 'pai_nosso' || prevRole === 'pai_nosso';
    const gap = prevRole === 'entremeio' ? 18 : besideHead ? headGap : beadGap;
    const probe = createNode2D(asset, s.slotKey, s.role, s.label, s.mat, box, [0, 0], 'top', 0);
    const startOff = tailParent.surfaceOffset('bottom', [0, 1]);
    const endOff = probe.surfaceOffset('top', [0, -1]);
    const target: Point2D = [tailCursor[0], tailCursor[1] + startOff + gap + endOff];

    const placed = createNode2D(
      asset,
      s.slotKey,
      s.role,
      s.label,
      s.mat,
      box,
      target,
      'top',
      0,
      s.mat?.anchorProfile?.sizeScale || 1
    );

    links.push({
      from: tailCursor,
      to: placed.point('top'),
      mode,
      cordFinish,
      hasContraPino: Boolean(contraPinoMat),
      contraPinoColor: contraPinoMat?.hexColor,
      hasTulipa: Boolean(tulipaMat && besideHead),
      tulipaColor: tulipaMat?.hexColor,
      hasPassante: Boolean(passanteMat && prevRole === 'entremeio'),
      passanteColor: passanteMat?.hexColor,
      spacerCount: mode === 'wired' ? (besideHead ? 3 : 1) : 0,
      spacerFrom: [tailCursor[0], tailCursor[1] + startOff],
      spacerTo: [placed.point('top')[0], placed.point('top')[1] - endOff],
      spacerColor: spacerMat?.hexColor,
      spacerBeads: Boolean(spacerMat && besideHead && mode !== 'wired'),
      isJunction: prevRole === 'entremeio',
      doubleLink: besideHead && mode === 'chain',
      color: metalColor,
    });

    nodes.push(placed);
    tailCursor = placed.point('bottom');
    tailParent = placed;
    prevRole = s.role;
  });

  // 4. Crucifix anchored at bottom of stem
  const cruzAsset = getAsset(cruzMat, 'crucifixo');
  const cruzBox = boxFor('crucifixo', cruzMat);
  const cruzProbe = createNode2D(cruzAsset, 'crucifixo', 'crucifixo', 'Crucifixo', cruzMat, cruzBox, [0, 0], 'top', 0);
  const lastOff = tailParent.surfaceOffset('bottom', [0, 1]);
  const cruzTopOff = cruzProbe.surfaceOffset('top', [0, -1]);
  const cruzTarget: Point2D = [tailCursor[0], tailCursor[1] + lastOff + 18 + cruzTopOff];
  const cruzNode = createNode2D(
    cruzAsset,
    'crucifixo',
    'crucifixo',
    'Crucifixo',
    cruzMat,
    cruzBox,
    cruzTarget,
    'top',
    0,
    cruzMat?.anchorProfile?.sizeScale || slots.crucifixo?.scale || 1
  );

  links.push({
    from: tailCursor,
    to: cruzNode.point('top'),
    mode,
    cordFinish,
    hasContraPino: Boolean(contraPinoMat),
    contraPinoColor: contraPinoMat?.hexColor,
    spacerCount: mode === 'wired' ? 1 : 0,
    spacerFrom: [tailCursor[0], tailCursor[1] + lastOff],
    spacerTo: [cruzNode.point('top')[0], cruzNode.point('top')[1] - cruzTopOff],
    isJunction: true,
    color: metalColor,
  });
  nodes.push(cruzNode);

  // Compute tight bounding box and normalize to positive coordinates with padding
  const allPts: Point2D[] = [];
  nodes.forEach((n) => allPts.push(...n.corners));
  links.forEach((l) => {
    allPts.push(l.from, l.to);
  });

  const pad = 28;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of allPts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }

  const originX = minX - pad;
  const originY = minY - pad;
  const shift = (p: Point2D): Point2D => [p[0] - originX, p[1] - originY];

  const shiftedNodes: AssembledNode2D[] = nodes.map((n) => {
    const pos = shift(n.position);
    return {
      ...n,
      position: pos,
      corners: n.corners.map(shift),
      point: (a) => shift(n.point(a)),
    };
  });

  const shiftedLinks: AssembledLink2D[] = links.map((l) => ({
    ...l,
    from: shift(l.from),
    to: shift(l.to),
    spacerFrom: l.spacerFrom ? shift(l.spacerFrom) : undefined,
    spacerTo: l.spacerTo ? shift(l.spacerTo) : undefined,
  }));

  return {
    width: Math.ceil(maxX - originX + pad),
    height: Math.ceil(maxY - originY + pad),
    nodes: shiftedNodes,
    links: shiftedLinks,
    mode,
    split,
  };
}

/**
 * Draws realistic hardware links (wired spacers, interlocking chain ovals, or braided cord)
 * clamped cleanly to the ray-cast opaque silhouette boundaries.
 */
export function drawLink2D(ctx: CanvasRenderingContext2D, link: AssembledLink2D) {
  const start = link.spacerFrom || link.from;
  const end = link.spacerTo || link.to;
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const length = Math.hypot(dx, dy);
  if (length < 0.5) return;

  ctx.save();
  ctx.translate(start[0], start[1]);
  ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);

  if (link.hasContraPino && length > 2) {
    const pinCol = link.contraPinoColor || link.color;
    ctx.strokeStyle = pinCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(0, length + 1);
    ctx.stroke();
    // Eye loops at both ends of the contra pino
    ctx.fillStyle = mixHex(pinCol, '#FFFFFF', 0.45);
    ctx.beginPath();
    ctx.arc(0, Math.min(2.2, length * 0.25), 1.9, 0, Math.PI * 2);
    ctx.arc(0, Math.max(length - 2.2, length * 0.75), 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (link.mode === 'wired') {
    // Thin metallic core wire
    ctx.strokeStyle = link.color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(0, length + 1);
    ctx.stroke();

    // Seed-bead / crimp-cover spacers (1x ordinary, 3x framing Pai-Nosso)
    const count = Math.max(0, link.spacerCount);
    if (count > 0 && length > 4) {
      const pitch = length / count;
      const beadR = count >= 3 ? Math.min(2.8, pitch * 0.44) : Math.min(3.3, length * 0.45);
      for (let i = 0; i < count; i++) {
        const cy = (i + 0.5) * pitch;
        const grad = ctx.createRadialGradient(-1, cy - 1, 0.5, 0, cy, beadR * 1.3);
        grad.addColorStop(0, '#FFF5D6');
        grad.addColorStop(0.55, link.color);
        grad.addColorStop(1, '#6E5222');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, cy, beadR * 1.1, beadR * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (link.mode === 'chain' && link.cordFinish !== 'fio_torcido' && link.cordFinish !== 'fio_encerado') {
    // Interlocking miniature oval chain links (doubled near Pai-Nosso)
    const linkStep = link.doubleLink ? 4.4 : 5.2;
    const count = Math.max(1, Math.round(length / linkStep));
    const step = length / count;
    ctx.strokeStyle = link.color;
    ctx.lineWidth = 1.35;
    for (let i = 0; i < count; i++) {
      const cy = (i + 0.5) * step;
      if (i % 2 === 0) {
        ctx.beginPath();
        ctx.ellipse(0, cy, 2.2, step * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, cy - step * 0.55);
        ctx.lineTo(0, cy + step * 0.55);
        ctx.stroke();
      }
    }
    // Subtle rondelle spacer bead overlay for chain/cord modes when a spacer is selected
    if (link.spacerBeads && length > 5) {
      const spColor = link.spacerColor || link.color;
      const spR = Math.min(3.4, length * 0.36);
      const midY = length / 2;
      const grad = ctx.createRadialGradient(-0.8, midY - 0.8, 0.4, 0, midY, spR * 1.4);
      grad.addColorStop(0, mixHex(spColor, '#FFFFFF', 0.6));
      grad.addColorStop(0.55, spColor);
      grad.addColorStop(1, mixHex(spColor, '#120E0A', 0.38));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, midY, spR * 1.25, spR * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (link.cordFinish === 'fio_torcido') {
    // Two-ply helical twisted cord
    const dark = mixHex(link.color, '#120E0A', 0.32);
    const light = mixHex(link.color, '#FFFFFF', 0.42);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(0, length + 1);
    ctx.stroke();

    const step = 4.2;
    const twists = Math.max(1, Math.round(length / step));
    for (let i = 0; i < twists; i++) {
      const y0 = i * step;
      const y1 = Math.min(length, y0 + step);
      ctx.strokeStyle = i % 2 === 0 ? light : link.color;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-1.4, y0);
      ctx.lineTo(1.4, y1);
      ctx.stroke();
    }
  } else {
    // Smooth waxed cord (fio encerado) or braided cord texture
    ctx.strokeStyle = link.color;
    ctx.lineWidth = link.cordFinish === 'fio_encerado' ? 2.6 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(0, length + 1);
    ctx.stroke();
    ctx.strokeStyle = link.cordFinish === 'fio_encerado' ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.0;
    if (link.cordFinish !== 'fio_encerado') ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(link.cordFinish === 'fio_encerado' ? -0.5 : 0, 0);
    ctx.lineTo(link.cordFinish === 'fio_encerado' ? -0.5 : 0, length);
    ctx.stroke();
    ctx.setLineDash([]);

    if (link.spacerBeads && length > 4) {
      const spColor = link.spacerColor || '#D4A039';
      const spR = Math.min(3.6, length * 0.4);
      const midY = length / 2;
      const grad = ctx.createRadialGradient(-0.8, midY - 0.8, 0.4, 0, midY, spR * 1.4);
      grad.addColorStop(0, mixHex(spColor, '#FFFFFF', 0.6));
      grad.addColorStop(0.55, spColor);
      grad.addColorStop(1, mixHex(spColor, '#120E0A', 0.38));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, midY, spR * 1.25, spR * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Tulipa decorative floral bead cap framing Pai-Nosso joints
  if (link.hasTulipa && length > 3) {
    const tc = link.tulipaColor || '#D4A039';
    const td = mixHex(tc, '#120E0A', 0.34);
    const tl = mixHex(tc, '#FFFFFF', 0.48);
    ctx.fillStyle = tl;
    ctx.strokeStyle = td;
    ctx.lineWidth = 0.85;
    // Cap at start
    ctx.beginPath();
    ctx.moveTo(-4.8, 1.5);
    ctx.quadraticCurveTo(0, 4.8, 4.8, 1.5);
    ctx.lineTo(3.2, -0.5);
    ctx.lineTo(-3.2, -0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cap at end
    ctx.beginPath();
    ctx.moveTo(-4.8, length - 1.5);
    ctx.quadraticCurveTo(0, length - 4.8, 4.8, length - 1.5);
    ctx.lineTo(3.2, length + 0.5);
    ctx.lineTo(-3.2, length + 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Passante metallic connector bar
  if (link.hasPassante && length > 5) {
    const pc = link.passanteColor || '#D4A039';
    const pd = mixHex(pc, '#120E0A', 0.36);
    const midY = length / 2;
    ctx.fillStyle = pc;
    ctx.strokeStyle = pd;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(-5.2, midY - 2.6, 10.4, 5.2, 2.5);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function renderSceneToCanvas2D(
  canvas: HTMLCanvasElement,
  scene: AssembledScene2D,
  options?: {
    selectedSlotKey?: string | null;
    engravingText?: string;
    centerPhotoImage?: HTMLImageElement | null;
    hiddenRole?: StudioComponentRole | null;
    visibleKeys?: Set<string>;
    background?: string;
    dpr?: number;
  }
) {
  const dpr = options?.dpr ?? 2;
  const targetW = Math.max(1, Math.round(scene.width * dpr));
  const targetH = Math.max(1, Math.round(scene.height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (options?.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, scene.width, scene.height);
  } else {
    ctx.clearRect(0, 0, scene.width, scene.height);
  }

  // Soft depth drop shadow for hardware & beads
  ctx.save();
  ctx.shadowColor = 'rgba(42, 36, 32, 0.16)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  for (const link of scene.links) {
    drawLink2D(ctx, link);
  }
  ctx.restore();

  for (const node of scene.nodes) {
    if (options?.hiddenRole && node.role === options.hiddenRole && !options.visibleKeys?.has(node.key)) {
      continue;
    }

    ctx.save();
    ctx.translate(node.position[0], node.position[1]);
    ctx.rotate(node.angle);

    // Subtle elevation shadow for tactile realism
    ctx.shadowColor = 'rgba(34, 26, 18, 0.2)';
    ctx.shadowBlur = node.role === 'crucifixo' || node.role === 'entremeio' ? 8 : 4;
    ctx.shadowOffsetY = node.role === 'crucifixo' || node.role === 'entremeio' ? 3 : 1.5;

    ctx.drawImage(node.asset.image, -node.width / 2, -node.height / 2, node.width, node.height);

    // Render client's adjusted circular photo clipped inside the centerpiece medal
    if (node.role === 'entremeio' && options?.centerPhotoImage) {
      const rx = node.width * 0.27;
      const ry = node.height * 0.29;
      const cy = node.height * -0.01;
      ctx.save();
      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      const img = options.centerPhotoImage;
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      const cover = Math.max((rx * 2) / iw, (ry * 2) / ih);
      const dw = iw * cover;
      const dh = ih * cover;
      ctx.drawImage(img, -dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();

      ctx.save();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(255,248,220,0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Highlight ring if selected by user
    if (options?.selectedSlotKey && node.slotKey === options.selectedSlotKey) {
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#D4A039';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, node.width * 0.56, node.height * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (options?.engravingText) {
    ctx.save();
    const label = `“${options.engravingText}”`;
    ctx.font = '600 12px Georgia, serif';
    const tw = ctx.measureText(label).width;
    const bx = scene.width / 2 - tw / 2 - 12;
    const by = scene.height - 28;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = '#DFD5C5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw + 24, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7C6233';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, scene.width / 2, by + 11.5);
    ctx.restore();
  }
}
