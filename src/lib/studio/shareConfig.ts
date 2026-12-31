import type {
  RosaryTemplate,
  StudioCatalogMaterial,
  StudioComponentRole,
  StudioConstructionMode,
  StudioMetalTier,
  StudioRosarySlots,
} from '../../types/studio';

export interface SharedStudioConfigPayload {
  templateId?: string;
  slots?: StudioRosarySlots;
}

const VALID_MODES = new Set<StudioConstructionMode>(['wired', 'chain', 'cord']);
const VALID_TIERS = new Set<StudioMetalTier>(['standard', 'premium']);

function toBase64Url(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(token: string): string {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const base64 = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(base64, 'base64').toString('utf8');
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function sanitizeSlotEntry(raw: unknown): { materialId: string } | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const id = (raw as { materialId?: unknown }).materialId;
  if (typeof id !== 'string') return undefined;
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > 120) return undefined;
  return { materialId: trimmed };
}

/**
 * Encodes a public Studio 2D composition (template + slot IDs only — never PII or prices)
 * into a URL-safe base64url token suitable for `?cfg=...`.
 */
export function encodeStudioConfigLink(payload: SharedStudioConfigPayload): string {
  const cleanSlots: StudioRosarySlots = {};
  const src = payload.slots;
  if (src) {
    if (src.aveMaria?.materialId) cleanSlots.aveMaria = { materialId: src.aveMaria.materialId };
    if (src.paiNosso?.materialId) cleanSlots.paiNosso = { materialId: src.paiNosso.materialId };
    if (src.entremeio?.materialId) cleanSlots.entremeio = { materialId: src.entremeio.materialId };
    if (src.crucifixo?.materialId) cleanSlots.crucifixo = { materialId: src.crucifixo.materialId };
    if (src.separador === null) cleanSlots.separador = null;
    else if (src.separador?.materialId) cleanSlots.separador = { materialId: src.separador.materialId };
    if (src.tulipa === null) cleanSlots.tulipa = null;
    else if (src.tulipa?.materialId) cleanSlots.tulipa = { materialId: src.tulipa.materialId };
    if (src.passante === null) cleanSlots.passante = null;
    else if (src.passante?.materialId) cleanSlots.passante = { materialId: src.passante.materialId };
    if (src.contraPino === null) cleanSlots.contraPino = null;
    else if (src.contraPino?.materialId) cleanSlots.contraPino = { materialId: src.contraPino.materialId };
    if (src.fioCorrente?.materialId) cleanSlots.fioCorrente = { materialId: src.fioCorrente.materialId };
    if (src.embalagem === null) cleanSlots.embalagem = null;
    else if (src.embalagem?.materialId) cleanSlots.embalagem = { materialId: src.embalagem.materialId };
    if (src.constructionMode && VALID_MODES.has(src.constructionMode)) {
      cleanSlots.constructionMode = src.constructionMode;
    }
    if (src.metalTier && VALID_TIERS.has(src.metalTier)) {
      cleanSlots.metalTier = src.metalTier;
    }
    if (src.decadeOverrides && typeof src.decadeOverrides === 'object') {
      const decs: Record<number, { aveMariaMaterialId?: string; paiNossoMaterialId?: string }> = {};
      Object.entries(src.decadeOverrides).slice(0, 30).forEach(([k, v]) => {
        const idx = Number(k);
        if (!Number.isInteger(idx) || idx < 0 || idx > 50 || !v || typeof v !== 'object') return;
        const entry: { aveMariaMaterialId?: string; paiNossoMaterialId?: string } = {};
        if (typeof v.aveMariaMaterialId === 'string' && v.aveMariaMaterialId.trim() && v.aveMariaMaterialId.length <= 120) {
          entry.aveMariaMaterialId = v.aveMariaMaterialId.trim();
        }
        if (typeof v.paiNossoMaterialId === 'string' && v.paiNossoMaterialId.trim() && v.paiNossoMaterialId.length <= 120) {
          entry.paiNossoMaterialId = v.paiNossoMaterialId.trim();
        }
        if (entry.aveMariaMaterialId || entry.paiNossoMaterialId) decs[idx] = entry;
      });
      if (Object.keys(decs).length > 0) cleanSlots.decadeOverrides = decs;
    }
    if (src.customBeadOverrides && typeof src.customBeadOverrides === 'object') {
      const overrides: Record<string, string> = {};
      Object.entries(src.customBeadOverrides).slice(0, 200).forEach(([k, v]) => {
        if (typeof v === 'string' && v.trim() && v.length <= 120) overrides[k] = v.trim();
      });
      if (Object.keys(overrides).length > 0) cleanSlots.customBeadOverrides = overrides;
    }
  }
  const compact = {
    t: typeof payload.templateId === 'string' ? payload.templateId.slice(0, 120) : undefined,
    s: cleanSlots,
  };
  return toBase64Url(JSON.stringify(compact));
}

/**
 * Safely decodes and sanitizes a `?cfg=` base64url token.
 * Never throws; returns null on malformed or oversized tokens.
 */
export function decodeStudioConfigLink(token: string | null | undefined): SharedStudioConfigPayload | null {
  if (!token || typeof token !== 'string' || token.length > 8192) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(token));
    if (!parsed || typeof parsed !== 'object') return null;
    const rawSlots = (parsed as { s?: unknown }).s;
    const slots: StudioRosarySlots = {};
    if (rawSlots && typeof rawSlots === 'object') {
      const rs = rawSlots as Record<string, unknown>;
      const ave = sanitizeSlotEntry(rs.aveMaria);
      const pai = sanitizeSlotEntry(rs.paiNosso);
      const ent = sanitizeSlotEntry(rs.entremeio);
      const cruz = sanitizeSlotEntry(rs.crucifixo);
      const fio = sanitizeSlotEntry(rs.fioCorrente);
      if (ave) slots.aveMaria = ave;
      if (pai) slots.paiNosso = pai;
      if (ent) slots.entremeio = ent;
      if (cruz) slots.crucifixo = cruz;
      if (fio) slots.fioCorrente = fio;
      if (rs.separador === null) slots.separador = null;
      else {
        const sep = sanitizeSlotEntry(rs.separador);
        if (sep) slots.separador = sep;
      }
      if (rs.tulipa === null) slots.tulipa = null;
      else {
        const tul = sanitizeSlotEntry(rs.tulipa);
        if (tul) slots.tulipa = tul;
      }
      if (rs.passante === null) slots.passante = null;
      else {
        const pas = sanitizeSlotEntry(rs.passante);
        if (pas) slots.passante = pas;
      }
      if (rs.contraPino === null) slots.contraPino = null;
      else {
        const cp = sanitizeSlotEntry(rs.contraPino);
        if (cp) slots.contraPino = cp;
      }
      if (rs.embalagem === null) slots.embalagem = null;
      else {
        const emb = sanitizeSlotEntry(rs.embalagem);
        if (emb) slots.embalagem = emb;
      }
      if (typeof rs.constructionMode === 'string' && VALID_MODES.has(rs.constructionMode as StudioConstructionMode)) {
        slots.constructionMode = rs.constructionMode as StudioConstructionMode;
      }
      if (typeof rs.metalTier === 'string' && VALID_TIERS.has(rs.metalTier as StudioMetalTier)) {
        slots.metalTier = rs.metalTier as StudioMetalTier;
      }
      if (rs.decadeOverrides && typeof rs.decadeOverrides === 'object') {
        const decs: Record<number, { aveMariaMaterialId?: string; paiNossoMaterialId?: string }> = {};
        Object.entries(rs.decadeOverrides as Record<string, unknown>)
          .slice(0, 30)
          .forEach(([k, v]) => {
            const idx = Number(k);
            if (!Number.isInteger(idx) || idx < 0 || idx > 50 || !v || typeof v !== 'object') return;
            const rv = v as Record<string, unknown>;
            const entry: { aveMariaMaterialId?: string; paiNossoMaterialId?: string } = {};
            if (typeof rv.aveMariaMaterialId === 'string' && rv.aveMariaMaterialId.trim() && rv.aveMariaMaterialId.length <= 120) {
              entry.aveMariaMaterialId = rv.aveMariaMaterialId.trim();
            }
            if (typeof rv.paiNossoMaterialId === 'string' && rv.paiNossoMaterialId.trim() && rv.paiNossoMaterialId.length <= 120) {
              entry.paiNossoMaterialId = rv.paiNossoMaterialId.trim();
            }
            if (entry.aveMariaMaterialId || entry.paiNossoMaterialId) decs[idx] = entry;
          });
        if (Object.keys(decs).length > 0) slots.decadeOverrides = decs;
      }
      if (rs.customBeadOverrides && typeof rs.customBeadOverrides === 'object') {
        const overrides: Record<string, string> = {};
        Object.entries(rs.customBeadOverrides as Record<string, unknown>)
          .slice(0, 200)
          .forEach(([k, v]) => {
            if (typeof v === 'string' && v.trim() && v.length <= 120) overrides[k] = v.trim();
          });
        if (Object.keys(overrides).length > 0) slots.customBeadOverrides = overrides;
      }
    }
    const rawTpl = (parsed as { t?: unknown }).t;
    const templateId =
      typeof rawTpl === 'string' && rawTpl.trim() && rawTpl.length <= 120 ? rawTpl.trim() : undefined;
    return { templateId, slots };
  } catch {
    return null;
  }
}

function pickCompatibleByRole(
  list: StudioCatalogMaterial[],
  role: StudioComponentRole
): StudioCatalogMaterial | undefined {
  return (
    list.find((m) => m.role === role && m.availableStock > 0) ||
    list.find((m) => m.role === role)
  );
}

/**
 * Reconciles slot selections whenever a template changes or a shared link is loaded,
 * ensuring every assigned materialId exists in the compatible (allowed & available) catalog.
 */
export function reconcileSlotsWithTemplate(
  template: RosaryTemplate,
  slots: StudioRosarySlots,
  allMaterials: StudioCatalogMaterial[]
): { slots: StudioRosarySlots; replacedCount: number } {
  const allowedSet =
    Array.isArray(template.allowedMaterialIds) && template.allowedMaterialIds.length > 0
      ? new Set(template.allowedMaterialIds)
      : null;

  const compatible = allowedSet
    ? allMaterials.filter((m) => allowedSet.has(m.id))
    : allMaterials;
  const compatibleIds = new Set(compatible.map((m) => m.id));

  let replacedCount = 0;
  const next: StudioRosarySlots = {
    ...slots,
    customBeadOverrides: slots.customBeadOverrides ? { ...slots.customBeadOverrides } : undefined,
  };

  const reconcileRequired = (
    current: { materialId: string; scale?: number; rotationDeg?: number } | undefined,
    role: StudioComponentRole
  ) => {
    if (current?.materialId && compatibleIds.has(current.materialId)) {
      return current;
    }
    const fallback = pickCompatibleByRole(compatible, role);
    if (current?.materialId) replacedCount++;
    return fallback ? { materialId: fallback.id, scale: current?.scale ?? 1 } : undefined;
  };

  next.aveMaria = reconcileRequired(slots.aveMaria, 'ave_maria');
  next.paiNosso = reconcileRequired(slots.paiNosso, 'pai_nosso') || next.aveMaria;
  next.entremeio = reconcileRequired(slots.entremeio, 'entremeio');
  next.crucifixo = reconcileRequired(slots.crucifixo, 'crucifixo');
  next.fioCorrente = reconcileRequired(slots.fioCorrente, 'fio_corrente');

  if (slots.separador && slots.separador.materialId && !compatibleIds.has(slots.separador.materialId)) {
    const fallbackSep = pickCompatibleByRole(compatible, 'separador');
    next.separador = fallbackSep ? { materialId: fallbackSep.id } : null;
    replacedCount++;
  }
  if (slots.tulipa && slots.tulipa.materialId && !compatibleIds.has(slots.tulipa.materialId)) {
    next.tulipa = null;
    replacedCount++;
  }
  if (slots.passante && slots.passante.materialId && !compatibleIds.has(slots.passante.materialId)) {
    next.passante = null;
    replacedCount++;
  }
  if (slots.contraPino && slots.contraPino.materialId && !compatibleIds.has(slots.contraPino.materialId)) {
    next.contraPino = null;
    replacedCount++;
  }
  if (slots.embalagem && slots.embalagem.materialId && !compatibleIds.has(slots.embalagem.materialId)) {
    next.embalagem = null;
    replacedCount++;
  }

  if (next.decadeOverrides) {
    const cleanedDecs: Record<number, { aveMariaMaterialId?: string; paiNossoMaterialId?: string }> = {};
    Object.entries(next.decadeOverrides).forEach(([k, val]) => {
      const idx = Number(k);
      const entry: { aveMariaMaterialId?: string; paiNossoMaterialId?: string } = {};
      if (val?.aveMariaMaterialId) {
        if (compatibleIds.has(val.aveMariaMaterialId)) entry.aveMariaMaterialId = val.aveMariaMaterialId;
        else replacedCount++;
      }
      if (val?.paiNossoMaterialId) {
        if (compatibleIds.has(val.paiNossoMaterialId)) entry.paiNossoMaterialId = val.paiNossoMaterialId;
        else replacedCount++;
      }
      if (entry.aveMariaMaterialId || entry.paiNossoMaterialId) cleanedDecs[idx] = entry;
    });
    next.decadeOverrides = Object.keys(cleanedDecs).length > 0 ? cleanedDecs : undefined;
  }

  if (next.customBeadOverrides) {
    Object.keys(next.customBeadOverrides).forEach((k) => {
      const matId = next.customBeadOverrides![k];
      if (!compatibleIds.has(matId)) {
        delete next.customBeadOverrides![k];
        replacedCount++;
      }
    });
    if (Object.keys(next.customBeadOverrides).length === 0) {
      delete next.customBeadOverrides;
    }
  }

  return { slots: next, replacedCount };
}
