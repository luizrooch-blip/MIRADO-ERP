import crypto from 'crypto';
import path from 'path';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const ALLOWED_IMPORT_FILE_TYPES = ['ofx', 'csv', 'xlsx'] as const;

export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
export type AllowedReceiptMime = (typeof ALLOWED_RECEIPT_MIME_TYPES)[number];
export type AllowedImportFileType = (typeof ALLOWED_IMPORT_FILE_TYPES)[number];

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

const ALLOWED_SAFE_EXTENSIONS = new Set(Object.values(EXTENSION_BY_MIME));

/**
 * Inspects file magic bytes instead of trusting client extensions or Content-Type headers.
 * Returns the detected MIME type or null when the signature is unrecognized or disallowed.
 */
export function detectMimeFromMagicBytes(bytes: Uint8Array): string | null {
  if (!bytes || bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // GIF: GIF87a / GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'image/gif';
  }

  // WEBP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // PDF: %PDF-
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return null;
}

/**
 * Estimates the decoded byte length of a base64 string without allocating a full Buffer.
 */
export function estimateBase64DecodedBytes(base64Data: string): number {
  const clean = base64Data.replace(/\s+/g, '');
  if (!clean) return 0;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

export interface Base64UploadValidationResult {
  ok: boolean;
  mimeType?: string;
  rawBase64?: string;
  byteLength?: number;
  buffer?: Buffer;
  code?: 'EMPTY' | 'TOO_LARGE' | 'INVALID_BASE64' | 'INVALID_TYPE';
  message?: string;
}

/**
 * Parses and validates a base64 payload (with or without data URI prefix) against
 * an explicit byte limit and magic-byte MIME allowlist.
 */
export function validateBase64Upload(
  input: string,
  options: {
    allowedMimeTypes: readonly string[];
    maxBytes: number;
  }
): Base64UploadValidationResult {
  if (!input || typeof input !== 'string') {
    return { ok: false, code: 'EMPTY', message: 'Nenhum arquivo fornecido.' };
  }

  const trimmed = input.trim();
  const dataUriMatch = trimmed.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/s);
  const claimedMime = dataUriMatch ? dataUriMatch[1].toLowerCase() : null;
  const rawBase64 = (dataUriMatch ? dataUriMatch[2] : trimmed).replace(/\s+/g, '');

  if (!rawBase64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(rawBase64)) {
    return {
      ok: false,
      code: 'INVALID_BASE64',
      message: 'Formato base64 inválido.',
    };
  }

  const estimatedBytes = estimateBase64DecodedBytes(rawBase64);
  if (estimatedBytes <= 0) {
    return { ok: false, code: 'EMPTY', message: 'Arquivo vazio.' };
  }
  if (estimatedBytes > options.maxBytes) {
    const limitMb = Math.round((options.maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      ok: false,
      code: 'TOO_LARGE',
      message: `Arquivo excede o limite máximo permitido de ${limitMb} MB.`,
    };
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.byteLength > options.maxBytes) {
    const limitMb = Math.round((options.maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      ok: false,
      code: 'TOO_LARGE',
      message: `Arquivo excede o limite máximo permitido de ${limitMb} MB.`,
    };
  }

  const detectedMime = detectMimeFromMagicBytes(buffer);
  if (!detectedMime || !options.allowedMimeTypes.includes(detectedMime)) {
    return {
      ok: false,
      code: 'INVALID_TYPE',
      message:
        claimedMime && claimedMime !== detectedMime
          ? 'O conteúdo real do arquivo não corresponde ao tipo informado.'
          : 'Tipo de arquivo não permitido. Envie apenas formatos suportados.',
    };
  }

  return {
    ok: true,
    mimeType: detectedMime,
    rawBase64,
    byteLength: buffer.byteLength,
    buffer,
  };
}

/**
 * Generates a collision-free, path-traversal-safe filename using only allowed extensions.
 */
export function safeStorageFilename(userFilename: string, detectedMime?: string): string {
  const mimeExt = detectedMime ? EXTENSION_BY_MIME[detectedMime] : undefined;
  const base = path.basename(String(userFilename || ''));
  const rawExt = path.extname(base).toLowerCase();
  const ext = mimeExt || (ALLOWED_SAFE_EXTENSIONS.has(rawExt) ? rawExt : '');

  if (!ext) {
    throw new Error('Extensão de arquivo não permitida.');
  }

  return `${crypto.randomUUID()}${ext}`;
}

export interface PublicImageValidationResult {
  ok: boolean;
  value?: string;
  message?: string;
}

/**
 * Validates public image fields submitted from untrusted clients (e.g. Studio 2D).
 * Allows only https/http URLs or magic-byte-verified raster image data URIs within maxBytes.
 * Rejects javascript:, data:text/html, data:image/svg+xml, and oversized payloads.
 */
export function validatePublicImageField(
  value: unknown,
  maxBytes = 5 * 1024 * 1024
): PublicImageValidationResult {
  if (value === undefined || value === null || value === '') {
    return { ok: true, value: undefined };
  }
  if (typeof value !== 'string') {
    return { ok: false, message: 'Formato de imagem inválido.' };
  }

  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: undefined };

  if (trimmed.startsWith('data:')) {
    const validated = validateBase64Upload(trimmed, {
      allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
      maxBytes,
    });
    if (!validated.ok) {
      return { ok: false, message: validated.message };
    }
    return { ok: true, value: `data:${validated.mimeType};base64,${validated.rawBase64}` };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, message: 'URL de imagem deve usar protocolo HTTP ou HTTPS.' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, message: 'URL de imagem inválida.' };
  }
}

export interface SanitizedOcrReceipt {
  vendorName: string;
  date: string;
  totalAmount: number;
  category: 'materiais' | 'embalagens' | 'ferramentas' | 'indireto';
  items: Array<{
    name: string;
    quantity: number;
    unit: 'unidade' | 'grama' | 'pacote';
    unitPrice: number;
    totalPrice: number;
  }>;
}

const VALID_RECEIPT_CATEGORIES = new Set<SanitizedOcrReceipt['category']>([
  'materiais',
  'embalagens',
  'ferramentas',
  'indireto',
]);

const VALID_RECEIPT_UNITS = new Set<SanitizedOcrReceipt['items'][number]['unit']>([
  'unidade',
  'grama',
  'pacote',
]);

function safeNonNegativeNumber(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

function safeText(v: unknown, maxLen: number, fallback: string): string {
  const str = String(v ?? '').trim();
  if (!str) return fallback;
  return str.slice(0, maxLen);
}

/**
 * Sanitizes untrusted structured JSON output returned by Gemini OCR.
 */
export function sanitizeOcrReceiptPayload(raw: unknown): SanitizedOcrReceipt {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Estrutura de comprovante inválida.');
  }

  const obj = raw as Record<string, unknown>;
  const rawDate = String(obj.date ?? '').trim();
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : new Date().toISOString().slice(0, 10);

  const rawCategory = String(obj.category ?? 'materiais').toLowerCase().trim();
  const category = VALID_RECEIPT_CATEGORIES.has(rawCategory as SanitizedOcrReceipt['category'])
    ? (rawCategory as SanitizedOcrReceipt['category'])
    : 'materiais';

  const rawItems = Array.isArray(obj.items) ? obj.items.slice(0, 200) : [];
  const items = rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => {
      const rawUnit = String(item.unit ?? 'unidade').toLowerCase().trim();
      const unit = VALID_RECEIPT_UNITS.has(rawUnit as SanitizedOcrReceipt['items'][number]['unit'])
        ? (rawUnit as SanitizedOcrReceipt['items'][number]['unit'])
        : 'unidade';
      const quantity = safeNonNegativeNumber(item.quantity);
      const unitPrice = safeNonNegativeNumber(item.unitPrice);
      const totalPrice = safeNonNegativeNumber(item.totalPrice || quantity * unitPrice);

      return {
        name: safeText(item.name, 160, 'Item sem descrição'),
        quantity: quantity > 0 ? quantity : 1,
        unit,
        unitPrice,
        totalPrice,
      };
    });

  const computedTotal = items.reduce((sum, item) => sum + item.totalPrice, 0);
  const rawTotal = safeNonNegativeNumber(obj.totalAmount);

  return {
    vendorName: safeText(obj.vendorName, 160, 'Fornecedor não identificado'),
    date: validDate,
    totalAmount: rawTotal > 0 ? rawTotal : Math.round(computedTotal * 100) / 100,
    category,
    items,
  };
}
