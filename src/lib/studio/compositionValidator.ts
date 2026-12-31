import type {
  RosaryTemplate,
  StudioCatalogMaterial,
  StudioComponentRole,
  StudioRosarySlots,
} from '../../types/studio';

export interface CompositionIssue {
  id: string;
  severity: 'error' | 'warning';
  code:
    | 'missing_required'
    | 'duplicate_material'
    | 'out_of_stock'
    | 'role_mismatch'
    | 'disallowed_material'
    | 'quantity_mismatch';
  title: string;
  message: string;
  role?: StudioComponentRole;
  materialId?: string;
}

const SINGLE_PIECE_ROLES = new Set<StudioComponentRole>(['crucifixo', 'entremeio']);

const ROLE_LABELS: Record<StudioComponentRole, string> = {
  ave_maria: 'Ave-Maria',
  pai_nosso: 'Pai-Nosso',
  entremeio: 'Entremeio',
  crucifixo: 'Crucifixo',
  separador: 'Separador',
  tulipa: 'Tulipa',
  passante: 'Passante',
  contra_pino: 'Contra pino',
  fio_corrente: 'Fio / Corrente',
  embalagem: 'Embalagem',
};

/**
 * Returns the exact traditional anatomical bead counts for a Rosary template.
 * For a classic 5-decade rosary (5×10, stemAve=3, stemPai=2):
 *   - Ave-Marias: 5*10 + 3 = 53
 *   - Pai-Nossos: (5-1) + 2 = 6
 *   - Entremeio: 1
 *   - Crucifixo: 1
 */
export function getExpectedRosaryCounts(template: RosaryTemplate) {
  const loopAve = Math.max(0, template.decadesCount) * Math.max(0, template.avePerDecade);
  const loopPai = Math.max(0, template.decadesCount - 1);
  const stemAve = Math.max(0, template.stemAveCount);
  const stemPai = Math.max(0, template.stemPaiCount);
  const spacerPairs = template.includeSpacers ? loopPai + stemPai : 0;

  return {
    loopAve,
    loopPai,
    stemAve,
    stemPai,
    totalAve: loopAve + stemAve,
    totalPai: loopPai + stemPai,
    totalBeads: loopAve + stemAve + loopPai + stemPai,
    totalSpacers: spacerPairs * 2,
    entremeio: 1,
    crucifixo: 1,
  };
}

/**
 * Checks whether selecting `materialId` for `targetRole` would duplicate
 * a single-piece component or reuse an already-assigned material in another slot.
 */
export function detectDuplicateSlotSelection(
  slots: StudioRosarySlots,
  targetRole: StudioComponentRole,
  materialId: string
): { isDuplicate: boolean; otherRoles: StudioComponentRole[]; isSinglePieceWarning: boolean } {
  if (!materialId) return { isDuplicate: false, otherRoles: [], isSinglePieceWarning: false };

  const entries: Array<[StudioComponentRole, string | undefined]> = [
    ['ave_maria', slots.aveMaria?.materialId],
    ['pai_nosso', slots.paiNosso?.materialId],
    ['entremeio', slots.entremeio?.materialId],
    ['crucifixo', slots.crucifixo?.materialId],
    ['separador', slots.separador?.materialId],
    ['tulipa', slots.tulipa?.materialId],
    ['passante', slots.passante?.materialId],
    ['contra_pino', slots.contraPino?.materialId],
    ['fio_corrente', slots.fioCorrente?.materialId],
    ['embalagem', slots.embalagem?.materialId],
  ];

  const otherRoles = entries
    .filter(([role, id]) => role !== targetRole && id === materialId)
    .map(([role]) => role);

  const isSinglePieceWarning =
    otherRoles.length > 0 &&
    (SINGLE_PIECE_ROLES.has(targetRole) || otherRoles.some((r) => SINGLE_PIECE_ROLES.has(r)));

  return {
    isDuplicate: otherRoles.length > 0,
    otherRoles,
    isSinglePieceWarning,
  };
}

export function formatRoleLabel(role: StudioComponentRole): string {
  return ROLE_LABELS[role] || role;
}

/**
 * Smart non-blocking validator for Studio 2D rosary/product compositions.
 * Distinguishes integrity errors from confirmable creative warnings.
 */
export function validateStudioComposition(
  template: RosaryTemplate,
  slots: StudioRosarySlots,
  catalogMaterials: StudioCatalogMaterial[],
  bomMissingMaterials: Array<{ name: string; required: number; available: number; unit: string }> = []
): CompositionIssue[] {
  const issues: CompositionIssue[] = [];
  const matMap = new Map(catalogMaterials.map((m) => [m.id, m]));
  const allowedSet =
    template.allowedMaterialIds && template.allowedMaterialIds.length > 0
      ? new Set(template.allowedMaterialIds)
      : null;

  // 1. Required roles for a complete rosary
  const requiredRoles: Array<[StudioComponentRole, string | undefined]> = [
    ['crucifixo', slots.crucifixo?.materialId],
    ['entremeio', slots.entremeio?.materialId],
    ['ave_maria', slots.aveMaria?.materialId],
    ['pai_nosso', slots.paiNosso?.materialId],
    ['fio_corrente', slots.fioCorrente?.materialId],
  ];

  for (const [role, id] of requiredRoles) {
    if (!id) {
      issues.push({
        id: `missing_${role}`,
        severity: 'error',
        code: 'missing_required',
        role,
        title: `${ROLE_LABELS[role]} obrigatório não selecionado`,
        message: `Adicione um componente de "${ROLE_LABELS[role]}" para completar a estrutura do modelo ${template.name}.`,
      });
      continue;
    }

    const mat = matMap.get(id);
    if (mat && allowedSet && !allowedSet.has(id)) {
      issues.push({
        id: `disallowed_${role}_${id}`,
        severity: 'warning',
        code: 'disallowed_material',
        role,
        materialId: id,
        title: `Material fora da lista permitida (${ROLE_LABELS[role]})`,
        message: `"${mat.displayName}" não está habilitado na lista de materiais compatíveis com ${template.name}.`,
      });
    }

    if (mat && SINGLE_PIECE_ROLES.has(role) && mat.role !== role) {
      issues.push({
        id: `role_mismatch_${role}_${id}`,
        severity: 'warning',
        code: 'role_mismatch',
        role,
        materialId: id,
        title: `Função incomum em ${ROLE_LABELS[role]}`,
        message: `O item "${mat.displayName}" está cadastrado como "${ROLE_LABELS[mat.role]}", mas foi aplicado em "${ROLE_LABELS[role]}".`,
      });
    }
  }

  // 2. Duplicate material checks (flag single-piece duplicates with warning)
  const seenByMaterial = new Map<string, StudioComponentRole[]>();
  const allSlots: Array<[StudioComponentRole, string | undefined]> = [
    ...requiredRoles,
    ['separador', slots.separador?.materialId],
    ['tulipa', slots.tulipa?.materialId],
    ['passante', slots.passante?.materialId],
    ['contra_pino', slots.contraPino?.materialId],
    ['embalagem', slots.embalagem?.materialId],
  ];
  for (const [role, id] of allSlots) {
    if (!id) continue;
    const prev = seenByMaterial.get(id) || [];
    prev.push(role);
    seenByMaterial.set(id, prev);
  }
  seenByMaterial.forEach((roles, matId) => {
    if (roles.length < 2) return;
    const involvesSinglePiece = roles.some((r) => SINGLE_PIECE_ROLES.has(r));
    if (!involvesSinglePiece) return;
    const matName = matMap.get(matId)?.displayName || matId;
    issues.push({
      id: `dup_${matId}`,
      severity: 'warning',
      code: 'duplicate_material',
      materialId: matId,
      title: 'Material possivelmente duplicado',
      message: `"${matName}" está atribuído simultaneamente a: ${roles.map(formatRoleLabel).join(' e ')}. Confirme se é intencional.`,
    });
  });

  // 3. Stock shortages
  if (bomMissingMaterials.length > 0) {
    issues.push({
      id: 'stock_shortage',
      severity: 'warning',
      code: 'out_of_stock',
      title: 'Estoque insuficiente para esta montagem',
      message: `${bomMissingMaterials.length} item(ns) sem saldo suficiente: ${bomMissingMaterials
        .slice(0, 3)
        .map((m) => `${m.name} (precisa ${m.required}, disp. ${m.available} ${m.unit})`)
        .join('; ')}.`,
    });
  }

  return issues;
}
