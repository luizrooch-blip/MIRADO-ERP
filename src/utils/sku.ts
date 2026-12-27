/**
 * Gerador padronizado de SKU / Código (Produtos e Insumos de Estoque)
 * por iniciais da categoria com numeração sequencial iniciada em 001
 * (ex.: CP-001, CP-002, ME-001, TN-001).
 */

export interface ProductCategoryDefinition {
  name: string;
  prefix: string;
}

export const PRODUCT_CATEGORIES: ProductCategoryDefinition[] = [
  { name: 'Terços de Noiva', prefix: 'TN' },
  { name: 'Terços Tradicionais', prefix: 'TT' },
  { name: 'Pulseiras', prefix: 'PL' },
  { name: 'Dezenas e Chaveiros', prefix: 'DC' },
  { name: 'Artigos Religiosos', prefix: 'AR' },
  { name: 'Customizados', prefix: 'CT' },
  { name: 'Outros', prefix: 'OT' },
];

export const INVENTORY_CATEGORIES: ProductCategoryDefinition[] = [
  { name: 'Contas e Pérolas', prefix: 'CP' },
  { name: 'Cristais e Pedras', prefix: 'CR' },
  { name: 'Metais e Entremeios', prefix: 'ME' },
  { name: 'Cruzes e Crucifixos', prefix: 'CC' },
  { name: 'Cordões e Fios', prefix: 'CF' },
  { name: 'Embalagens e Sacos', prefix: 'ES' },
  { name: 'Outros', prefix: 'OT' },
];

const CATEGORY_PREFIX_MAP = new Map<string, string>(
  [...PRODUCT_CATEGORIES, ...INVENTORY_CATEGORIES].map((c) => [c.name.toLowerCase(), c.prefix])
);

const STOP_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para', 'com', 'por']);

/**
 * Returns the uppercase initials prefix for a given product or inventory category.
 */
export function getCategoryPrefix(category: string): string {
  const clean = String(category || '').trim();
  if (!clean) return '';

  const mapped = CATEGORY_PREFIX_MAP.get(clean.toLowerCase());
  if (mapped) return mapped;

  // Fallback for custom categories: derive initials ignoring Portuguese stop-words
  const normalized = clean
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]+/g, ' ')
    .trim();

  const words = normalized
    .split(/\s+/)
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w.toLowerCase()));

  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return 'PR';
}

export function getInventoryCategoryPrefix(category: string): string {
  return getCategoryPrefix(category);
}

/**
 * Generates the next sequential SKU for the category starting at 001 (e.g. TN-001, TN-002).
 * Scans existing records matching `PREFIX-<number>` to avoid collisions.
 */
function generateNextSequentialCode(
  category: string,
  existingCodes: Array<{ id?: string; value?: string | null }>,
  excludeId?: string
): string {
  const prefix = getCategoryPrefix(category);
  if (!prefix) return '';

  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let maxSeq = 0;

  for (const entry of existingCodes || []) {
    if (!entry || (excludeId && entry.id === excludeId)) continue;
    const raw = String(entry.value || '').trim();
    const match = raw.match(regex);
    if (match) {
      const seq = parseInt(match[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  return `${prefix}-${String(maxSeq + 1).padStart(3, '0')}`;
}

export function generateNextProductSku(
  category: string,
  existingProducts: Array<{ id?: string; sku?: string | null; isDeleted?: boolean }>,
  excludeProductId?: string
): string {
  return generateNextSequentialCode(
    category,
    (existingProducts || []).map((p) => ({ id: p?.id, value: p?.sku })),
    excludeProductId
  );
}

export function generateNextInventoryCode(
  category: string,
  existingItems: Array<{ id?: string; code?: string | null; isDeleted?: boolean }>,
  excludeItemId?: string
): string {
  return generateNextSequentialCode(
    category,
    (existingItems || []).map((i) => ({ id: i?.id, value: i?.code })),
    excludeItemId
  );
}

/**
 * Merges standard inventory categories with any extra custom categories already present in stock (deduplicated).
 */
export function buildMergedInventoryCategories(existingCategories: string[] = []): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const def of INVENTORY_CATEGORIES) {
    const key = def.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(def.name);
    }
  }

  for (const raw of existingCategories) {
    const clean = String(raw || '').trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }

  return result;
}
