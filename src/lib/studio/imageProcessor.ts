export interface ProcessedComponentVisual {
  cutoutDataUrl: string;
  dominantHex: string;
  secondaryHex: string;
  width: number;
  height: number;
  hasTransparency: boolean;
}

export interface PhotoAdjustmentOptions {
  /** Zoom multiplier (1.0 = cover fit) */
  zoom: number;
  /** Normalized pan X (-1..1) */
  offsetX: number;
  /** Normalized pan Y (-1..1) */
  offsetY: number;
  /** Brightness % (50..160, default 100) */
  brightness: number;
  /** Contrast % (50..160, default 100) */
  contrast: number;
  /** Saturation % (0..180, default 100) */
  saturation: number;
  /** Circular crop mask (true for beads, optional for medals) */
  circular: boolean;
  /** Subtle bead highlight sheen to integrate seamlessly on the 2D rosary */
  beadSheen?: boolean;
  /** Output square size in px */
  outputSize?: number;
}

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustmentOptions = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  brightness: 100,
  contrast: 104,
  saturation: 100,
  circular: true,
  beadSheen: true,
  outputSize: 256,
};

const cutoutCache = new Map<string, ProcessedComponentVisual>();

export function resolveCorsSafeImageUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return `/api/studio/image-proxy?url=${encodeURIComponent(trimmed)}`;
  }
  return trimmed;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem'));
    img.src = src;
  });
}

/**
 * Renders a proportional circular bead portrait OR framed medal/crucifix cutout
 * with pan/zoom, brightness, contrast, saturation and optional subtle bead sheen.
 * Preserves the original source image untouched (only returns processed data URL).
 */
export async function renderAdjustedPhoto2D(
  rawUrl: string,
  options: Partial<PhotoAdjustmentOptions> = {}
): Promise<ProcessedComponentVisual> {
  const safeSrc = resolveCorsSafeImageUrl(rawUrl);
  if (!safeSrc) throw new Error('URL de imagem vazia');

  const opts: PhotoAdjustmentOptions = {
    ...DEFAULT_PHOTO_ADJUSTMENTS,
    ...options,
  };
  const img = await loadHtmlImage(safeSrc);
  const srcW = img.naturalWidth || img.width || 256;
  const srcH = img.naturalHeight || img.height || 256;
  const size = Math.max(64, Math.min(512, opts.outputSize || 256));

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D indisponível');

  ctx.clearRect(0, 0, size, size);

  ctx.save();
  if (opts.circular) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.roundRect(2, 2, size - 4, size - 4, Math.round(size * 0.08));
    ctx.closePath();
    ctx.clip();
  }

  ctx.filter = `brightness(${opts.brightness}%) contrast(${opts.contrast}%) saturate(${opts.saturation}%)`;

  // Cover-fit preserving natural aspect ratio (zero distortion/stretching!)
  const coverScale = Math.max(size / srcW, size / srcH) * Math.max(0.6, Math.min(4, opts.zoom));
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;
  const maxShiftX = Math.max(0, (drawW - size) / 2);
  const maxShiftY = Math.max(0, (drawH - size) / 2);
  const panX = Math.max(-1, Math.min(1, opts.offsetX)) * (maxShiftX + size * 0.25);
  const panY = Math.max(-1, Math.min(1, opts.offsetY)) * (maxShiftY + size * 0.25);
  const dx = (size - drawW) / 2 + panX;
  const dy = (size - drawH) / 2 + panY;

  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.filter = 'none';

  // Optional gentle spherical rim + specular light so circular bead photos blend naturally
  if (opts.circular && opts.beadSheen) {
    const shade = ctx.createRadialGradient(
      size * 0.36,
      size * 0.32,
      size * 0.06,
      size / 2,
      size / 2,
      size * 0.52
    );
    shade.addColorStop(0, 'rgba(255,255,255,0.22)');
    shade.addColorStop(0.45, 'rgba(255,255,255,0)');
    shade.addColorStop(0.84, 'rgba(0,0,0,0.06)');
    shade.addColorStop(1, 'rgba(0,0,0,0.24)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.restore();

  // Sample average dominant color from visible pixels
  const data = ctx.getImageData(0, 0, size, size).data;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] > 60) {
      rSum += data[i];
      gSum += data[i + 1];
      bSum += data[i + 2];
      count++;
    }
  }
  const dominantHex = count > 0 ? rgbToHex(rSum / count, gSum / count, bSum / count) : '#8A8D98';

  return {
    cutoutDataUrl: canvas.toDataURL('image/png'),
    dominantHex,
    secondaryHex: dominantHex,
    width: size,
    height: size,
    hasTransparency: opts.circular,
  };
}

/**
 * Automatic background cleanup (BFS flood-fill for uniform backgrounds)
 * + auto-trim + proportional centering for inventory photos.
 */
export async function processInventoryImage(
  rawUrl: string,
  options?: { tolerance?: number; maxSize?: number; circularForBead?: boolean }
): Promise<ProcessedComponentVisual> {
  const safeSrc = resolveCorsSafeImageUrl(rawUrl);
  if (!safeSrc) {
    throw new Error('URL de imagem vazia');
  }

  const cacheKey = `${safeSrc}::${options?.tolerance ?? 38}::${options?.circularForBead ? 'c' : 'r'}`;
  const cached = cutoutCache.get(cacheKey);
  if (cached) return cached;

  if (options?.circularForBead) {
    const circularRes = await renderAdjustedPhoto2D(safeSrc, {
      circular: true,
      beadSheen: true,
      outputSize: options?.maxSize ?? 256,
    });
    cutoutCache.set(cacheKey, circularRes);
    return circularRes;
  }

  const img = await loadHtmlImage(safeSrc);
  const maxDim = options?.maxSize ?? 360;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(24, Math.round((img.naturalWidth || 256) * scale));
  const h = Math.max(24, Math.round((img.naturalHeight || 256) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D indisponível');

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  let preTransparentCount = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 20) preTransparentCount++;
  }
  const alreadyTransparent = preTransparentCount > w * h * 0.08;

  if (!alreadyTransparent) {
    const borderSamples: Array<[number, number, number]> = [];
    const sampleStep = Math.max(1, Math.floor(Math.min(w, h) / 24));
    for (let x = 0; x < w; x += sampleStep) {
      const topIdx = x * 4;
      const botIdx = ((h - 1) * w + x) * 4;
      borderSamples.push([data[topIdx], data[topIdx + 1], data[topIdx + 2]]);
      borderSamples.push([data[botIdx], data[botIdx + 1], data[botIdx + 2]]);
    }
    for (let y = 0; y < h; y += sampleStep) {
      const leftIdx = y * w * 4;
      const rightIdx = (y * w + (w - 1)) * 4;
      borderSamples.push([data[leftIdx], data[leftIdx + 1], data[leftIdx + 2]]);
      borderSamples.push([data[rightIdx], data[rightIdx + 1], data[rightIdx + 2]]);
    }

    const avgBg = borderSamples.reduce(
      (acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]],
      [0, 0, 0]
    );
    const bgR = avgBg[0] / Math.max(1, borderSamples.length);
    const bgG = avgBg[1] / Math.max(1, borderSamples.length);
    const bgB = avgBg[2] / Math.max(1, borderSamples.length);

    let avgDeviation = 0;
    borderSamples.forEach(([r, g, b]) => {
      avgDeviation += Math.hypot(r - bgR, g - bgG, b - bgB);
    });
    avgDeviation /= Math.max(1, borderSamples.length);

    if (avgDeviation < 60) {
      const tol = options?.tolerance ?? 40;
      const softTol = tol + 18;
      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(totalIndex(w, h));
      let head = 0;
      let tail = 0;

      const pushIfBg = (x: number, y: number) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const pos = y * w + x;
        if (visited[pos]) return;
        const idx = pos * 4;
        const dist = Math.hypot(data[idx] - bgR, data[idx + 1] - bgG, data[idx + 2] - bgB);
        if (dist <= softTol) {
          visited[pos] = 1;
          queue[tail++] = pos;
        }
      };

      for (let x = 0; x < w; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        pushIfBg(0, y);
        pushIfBg(w - 1, y);
      }

      while (head < tail) {
        const pos = queue[head++];
        const idx = pos * 4;
        const dist = Math.hypot(data[idx] - bgR, data[idx + 1] - bgG, data[idx + 2] - bgB);
        if (dist <= tol) {
          data[idx + 3] = 0;
        } else {
          const alphaScale = Math.max(0, Math.min(1, (dist - tol) / (softTol - tol)));
          data[idx + 3] = Math.round(data[idx + 3] * alphaScale * 0.65);
        }
        const x = pos % w;
        const y = Math.floor(pos / w);
        pushIfBg(x + 1, y);
        pushIfBg(x - 1, y);
        pushIfBg(x, y + 1);
        pushIfBg(x, y - 1);
      }
      ctx.putImageData(imageData, 0, 0);
    }
  }

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let fgCount = 0;
  let brightR = 0;
  let brightG = 0;
  let brightB = 0;
  let brightCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const alpha = data[idx + 3];
      if (alpha > 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        sumR += r;
        sumG += g;
        sumB += b;
        fgCount++;

        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luma > 140) {
          brightR += r;
          brightG += g;
          brightB += b;
          brightCount++;
        }
      }
    }
  }

  if (fgCount < w * h * 0.03) {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }

  const pad = 6;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.max(16, Math.min(w - cropX, maxX - minX + 1 + pad * 2));
  const cropH = Math.max(16, Math.min(h - cropY, maxY - minY + 1 + pad * 2));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const outCtx = outCanvas.getContext('2d');
  if (outCtx) {
    outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  }

  const result: ProcessedComponentVisual = {
    cutoutDataUrl: outCanvas.toDataURL('image/png'),
    dominantHex: fgCount > 0 ? rgbToHex(sumR / fgCount, sumG / fgCount, sumB / fgCount) : '#8A8D98',
    secondaryHex:
      brightCount > 0
        ? rgbToHex(brightR / brightCount, brightG / brightCount, brightB / brightCount)
        : fgCount > 0
        ? rgbToHex(sumR / fgCount, sumG / fgCount, sumB / fgCount)
        : '#8A8D98',
    width: cropW,
    height: cropH,
    hasTransparency: true,
  };
  cutoutCache.set(cacheKey, result);
  return result;
}

function totalIndex(w: number, h: number): number {
  return w * h;
}
