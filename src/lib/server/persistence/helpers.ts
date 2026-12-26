import crypto from 'crypto';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/**
 * Deterministic UUID for records whose ERP ids are arbitrary strings
 * (e.g. `c1735...`, `prd_...`). Keeps upserts idempotent on UUID-keyed tables.
 */
export function stableUuid(scope: string, value: string): string {
  const hex = crypto.createHash('sha256').update(`${scope}:${value}`).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Row primary key for a record: native UUID ids are preserved, string ids are mapped
 * to a deterministic UUID scoped by table + tenant.
 */
export function resolveRowId(table: string, tenantId: string, recordId: unknown): string {
  const id = String(recordId ?? '');
  if (isUuid(id)) return id;
  return stableUuid(`${table}:${tenantId}`, id);
}

export function isNonEmptyObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.keys(value as object).length > 0;
}

export function textOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = typeof value === 'string' ? value : String(value);
  return str.length > 0 ? str : null;
}

export function requiredText(value: unknown, fallback: string): string {
  const str = value === null || value === undefined ? '' : String(value).trim();
  return str.length > 0 ? str : fallback;
}

export function numberOr(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'number' || typeof value === 'bigint') {
    const date = new Date(Number(value));
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function dateOnlyOrNull(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const date = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);
    if (Number.isNaN(date.getTime())) return null;
    return value.slice(0, 10);
  }
  const iso = isoOrNull(value);
  return iso ? iso.slice(0, 10) : null;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  const normalized = String(value ?? '').trim();
  return (allowed as readonly string[]).includes(normalized) ? (normalized as T) : fallback;
}

export function arrayOr<T>(value: unknown, fallback: T[] = []): T[] {
  return Array.isArray(value) ? (value as T[]) : fallback;
}

export function objectOr(value: unknown, fallback: Record<string, any> = {}): Record<string, any> {
  return isNonEmptyObject(value) ? value : fallback;
}

export function slugify(value: unknown, fallback = 'atelier'): string {
  const slug = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || fallback;
}

export function shortHash(value: string, length = 8): string {
  return crypto.createHash('sha1').update(value).digest('hex').slice(0, length);
}

export function jsonEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
