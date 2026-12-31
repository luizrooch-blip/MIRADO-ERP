import { InventoryItem, SystemSettings } from '../../types/erp';
import {
  RosaryTemplate,
  StudioBeadShape,
  StudioBomItem,
  StudioCatalogMaterial,
  StudioComponentRole,
  StudioCostBreakdown,
  StudioMaterialConfig,
  StudioMaterialFinish,
  StudioPersonalization,
  StudioRosarySlots,
  StudioRulesConfig,
} from '../../types/studio';
import { calculateOfficialProductPrice } from '../../utils/costing';
import { getExactMathematicalFactor } from '../../utils/units';

export const DEFAULT_ROSARY_TEMPLATES: RosaryTemplate[] = [
  {
    id: 'tpl_mariano_tradicional',
    name: 'Terço Mariano Tradicional',
    subtitle: '5 Mistérios · 59 Contas',
    description:
      'Estrutura clássica completa com 5 dezenas de Ave-Marias, 6 contas de Pai-Nosso, entremeio central e crucifixo.',
    decadesCount: 5,
    avePerDecade: 10,
    stemAveCount: 3,
    stemPaiCount: 2,
    includeSpacers: false,
    cordMetersPerUnit: 1.8,
    estimatedMinutes: 45,
    constructionMode: 'chain',
    lossPercent: 3,
    enabled: true,
  },
  {
    id: 'tpl_noiva_luxo',
    name: 'Terço de Noiva & Gala',
    subtitle: '5 Mistérios · Com Separadores',
    description:
      'Composição refinada com tulipas ou separadores decorativos ladeando cada conta dos mistérios para destaque cerimonial.',
    decadesCount: 5,
    avePerDecade: 10,
    stemAveCount: 3,
    stemPaiCount: 2,
    includeSpacers: true,
    cordMetersPerUnit: 2.2,
    estimatedMinutes: 65,
    constructionMode: 'wired',
    lossPercent: 5,
    enabled: true,
  },
  {
    id: 'tpl_dezena_mao',
    name: 'Dezena / Terço de Mão',
    subtitle: '1 Mistério · 11 Contas',
    description:
      'Modelo compacto com uma dezena completa, entremeio ou medalha e crucifixo para uso diário ou lembrança sacra.',
    decadesCount: 1,
    avePerDecade: 10,
    stemAveCount: 0,
    stemPaiCount: 1,
    includeSpacers: false,
    cordMetersPerUnit: 0.6,
    estimatedMinutes: 20,
    constructionMode: 'chain',
    lossPercent: 3,
    enabled: true,
  },
  {
    id: 'tpl_sacerdotal',
    name: 'Terço Sacerdotal / Franciscano',
    subtitle: '5 Mistérios · Estrutura Robusta',
    description:
      'Proporção reforçada para contas maiores (8–12 mm), cordão ou corrente resistente e crucifixo de destaque.',
    decadesCount: 5,
    avePerDecade: 10,
    stemAveCount: 3,
    stemPaiCount: 2,
    includeSpacers: true,
    cordMetersPerUnit: 2.0,
    estimatedMinutes: 55,
    constructionMode: 'cord',
    lossPercent: 4,
    enabled: true,
  },
];

export const DEFAULT_STUDIO_RULES: StudioRulesConfig = {
  enabled: true,
  showPrices: true,
  allowCustomEngraving: true,
  maxEngravingChars: 36,
  allowPerDecadeCustomization: true,
  allowCustomSizeOverride: true,
  minBeadMm: 4,
  maxBeadMm: 14,
  defaultMarginPercent: 55,
  defaultLaborHourlyRate: 30,
  defaultLossPercent: 3,
  standardFinishLabel: 'Folheado Padrão',
  premiumFinishLabel: 'Banhado Ouro 18k / Prata 925',
  premiumFinishAddon: 55,
  atelierWelcomeMessage:
    'Idealize seu terço exclusivo escolhendo contas, entremeios, crucifixos e acabamentos reais disponíveis em nosso ateliê.',
  requireLoginToSave: false,
};

/**
 * Curated starter palette used by the public 3D Studio ONLY when no real ERP
 * inventory items have been synced to the server yet, ensuring the interactive
 * 3D studio is always usable instead of showing a blocked empty screen.
 */
export const DEMO_SHOWCASE_MATERIALS: StudioCatalogMaterial[] = [
  {
    id: 'demo_ave_perola_8',
    code: 'DEMO-AV01',
    name: 'Pérola Branca Natural 8mm',
    displayName: 'Pérola Branca 8mm',
    category: 'Contas',
    role: 'ave_maria',
    finish: 'perola',
    shape: 'sphere',
    beadSizeMm: 8,
    hexColor: '#F6F1E7',
    colorName: 'Branco Pérola',
    materialType: 'Pérola',
    dimensions: '8 mm',
    description: 'Conta esférica perolada com brilho acetinado suave.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 0.45,
    availableStock: 250,
    stockStatus: 'available',
    estimatedUnitPrice: 0.85,
  },
  {
    id: 'demo_ave_cristal_8',
    code: 'DEMO-AV02',
    name: 'Cristal Tcheco Azul Safira 8mm',
    displayName: 'Cristal Safira 8mm',
    category: 'Contas',
    role: 'ave_maria',
    finish: 'cristal',
    shape: 'faceted',
    beadSizeMm: 8,
    hexColor: '#254E8F',
    colorName: 'Azul Safira',
    materialType: 'Cristal',
    dimensions: '8 mm',
    description: 'Conta facetada de cristal com alta refração de luz.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 0.55,
    availableStock: 180,
    stockStatus: 'available',
    estimatedUnitPrice: 1.2,
  },
  {
    id: 'demo_ave_madeira_8',
    code: 'DEMO-AV03',
    name: 'Madeira Nobre Imbuia 8mm',
    displayName: 'Madeira Imbuia 8mm',
    category: 'Contas',
    role: 'ave_maria',
    finish: 'madeira',
    shape: 'sphere',
    beadSizeMm: 8,
    hexColor: '#6A4427',
    colorName: 'Castanho Imbuia',
    materialType: 'Madeira',
    dimensions: '8 mm',
    description: 'Conta natural em madeira nobre envernizada.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 0.32,
    availableStock: 200,
    stockStatus: 'available',
    estimatedUnitPrice: 0.7,
  },
  {
    id: 'demo_pai_dourado_10',
    code: 'DEMO-PN01',
    name: 'Conta Pai-Nosso Dourada 10mm',
    displayName: 'Pai-Nosso Dourado 10mm',
    category: 'Contas',
    role: 'pai_nosso',
    finish: 'metal_dourado',
    shape: 'faceted',
    beadSizeMm: 10,
    hexColor: '#D4A039',
    colorName: 'Ouro 18k',
    materialType: 'Metal Dourado',
    dimensions: '10 mm',
    description: 'Conta de mistério em banho dourado de alto brilho.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 1.4,
    availableStock: 80,
    stockStatus: 'available',
    estimatedUnitPrice: 2.9,
  },
  {
    id: 'demo_pai_prata_10',
    code: 'DEMO-PN02',
    name: 'Conta Pai-Nosso Prata 10mm',
    displayName: 'Pai-Nosso Prata 10mm',
    category: 'Contas',
    role: 'pai_nosso',
    finish: 'metal_prata',
    shape: 'oval',
    beadSizeMm: 10,
    hexColor: '#C9CFD6',
    colorName: 'Prata Velada',
    materialType: 'Metal Prata',
    dimensions: '10 mm',
    description: 'Conta oval metálica com acabamento espelhado prata.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 1.3,
    availableStock: 80,
    stockStatus: 'available',
    estimatedUnitPrice: 2.6,
  },
  {
    id: 'demo_ent_ouro',
    code: 'DEMO-ET01',
    name: 'Entremeio Medalha Oval Dourado',
    displayName: 'Medalha Oval Dourada',
    category: 'Entremeios',
    role: 'entremeio',
    finish: 'metal_dourado',
    shape: 'medal',
    beadSizeMm: 22,
    hexColor: '#D4A039',
    colorName: 'Dourado',
    materialType: 'Metal Dourado',
    dimensions: '22 x 18 mm',
    description: 'Entremeio oval com borda milgrain e relevo sunburst.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 4.5,
    availableStock: 40,
    stockStatus: 'available',
    estimatedUnitPrice: 12.5,
  },
  {
    id: 'demo_ent_prata',
    code: 'DEMO-ET02',
    name: 'Entremeio Medalha Oval Prata',
    displayName: 'Medalha Oval Prata',
    category: 'Entremeios',
    role: 'entremeio',
    finish: 'metal_prata',
    shape: 'medal',
    beadSizeMm: 22,
    hexColor: '#C9CFD6',
    colorName: 'Prata',
    materialType: 'Metal Prata',
    dimensions: '22 x 18 mm',
    description: 'Entremeio clássico em banho prata enobrecido.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 4.3,
    availableStock: 40,
    stockStatus: 'available',
    estimatedUnitPrice: 11.9,
  },
  {
    id: 'demo_cruz_ouro',
    code: 'DEMO-CR01',
    name: 'Crucifixo Esculpido Dourado',
    displayName: 'Crucifixo Dourado',
    category: 'Crucifixos',
    role: 'crucifixo',
    finish: 'metal_dourado',
    shape: 'cross',
    beadSizeMm: 45,
    hexColor: '#D4A039',
    colorName: 'Ouro 18k',
    materialType: 'Metal Dourado',
    dimensions: '45 x 26 mm',
    description: 'Crucifixo clássico chanfrado com pontas arredondadas e Corpus.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 8.2,
    availableStock: 35,
    stockStatus: 'available',
    estimatedUnitPrice: 18.0,
  },
  {
    id: 'demo_cruz_bronze',
    code: 'DEMO-CR02',
    name: 'Crucifixo Ouro Velho / Bronze',
    displayName: 'Crucifixo Ouro Velho',
    category: 'Crucifixos',
    role: 'crucifixo',
    finish: 'metal_envelhecido',
    shape: 'cross',
    beadSizeMm: 45,
    hexColor: '#8A6E43',
    colorName: 'Ouro Velho',
    materialType: 'Metal Envelhecido',
    dimensions: '45 x 26 mm',
    description: 'Acabamento sacro envelhecido de alto contraste.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 8.0,
    availableStock: 30,
    stockStatus: 'available',
    estimatedUnitPrice: 16.5,
  },
  {
    id: 'demo_sep_rondel',
    code: 'DEMO-SP01',
    name: 'Separador Rondel Dourado',
    displayName: 'Separador Rondel',
    category: 'Separadores',
    role: 'separador',
    finish: 'metal_dourado',
    shape: 'rondelle',
    beadSizeMm: 5,
    hexColor: '#E3B95A',
    colorName: 'Dourado',
    materialType: 'Metal Dourado',
    dimensions: '5 mm',
    description: 'Anel separador delicado para destacar os mistérios.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 0.2,
    availableStock: 150,
    stockStatus: 'available',
    estimatedUnitPrice: 0.6,
  },
  {
    id: 'demo_tulipa_ouro',
    code: 'DEMO-TL01',
    name: 'Tulipa Floral Dourada 8mm',
    displayName: 'Tulipa Dourada',
    category: 'Tulipas',
    role: 'tulipa',
    finish: 'metal_dourado',
    shape: 'tulipa',
    beadSizeMm: 8,
    hexColor: '#D4A039',
    colorName: 'Ouro 18k',
    materialType: 'Metal Dourado',
    dimensions: '8 mm',
    description: 'Tulipa decorativa em pétalas que emoldura as contas de Pai-Nosso.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 0.25,
    availableStock: 140,
    stockStatus: 'available',
    estimatedUnitPrice: 0.75,
  },
  {
    id: 'demo_passante_ouro',
    code: 'DEMO-PS01',
    name: 'Passante Clássico Dourado',
    displayName: 'Passante Dourado',
    category: 'Passantes',
    role: 'passante',
    finish: 'metal_dourado',
    shape: 'passante',
    beadSizeMm: 12,
    hexColor: '#D4A039',
    colorName: 'Ouro 18k',
    materialType: 'Metal Dourado',
    dimensions: '12 mm',
    description: 'Passante metálico trabalhado para destaque entre as dezenas e haste.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 0.6,
    availableStock: 90,
    stockStatus: 'available',
    estimatedUnitPrice: 1.4,
  },
  {
    id: 'demo_contrapino_ouro',
    code: 'DEMO-CP01',
    name: 'Contra Pino Dourado 20mm',
    displayName: 'Contra Pino Dourado',
    category: 'Contra Pinos',
    role: 'contra_pino',
    finish: 'metal_dourado',
    shape: 'eye_pin',
    beadSizeMm: 20,
    hexColor: '#D4A039',
    colorName: 'Ouro 18k',
    materialType: 'Metal Dourado',
    dimensions: '20 mm',
    description: 'Contra pino metálico com argola para montagem articulada conta a conta.',
    imageUrl: '',
    unit: 'un',
    stockUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: 1,
    weightG: 0.18,
    availableStock: 400,
    stockStatus: 'available',
    estimatedUnitPrice: 0.25,
  },
  {
    id: 'demo_corrente_ouro',
    code: 'DEMO-FI01',
    name: 'Corrente Elo Português Dourada',
    displayName: 'Corrente Dourada',
    category: 'Correntes',
    role: 'fio_corrente',
    finish: 'corrente',
    shape: 'cord',
    beadSizeMm: 3,
    hexColor: '#D4A039',
    colorName: 'Ouro 18k',
    materialType: 'Corrente Metálica',
    dimensions: '1,8 m',
    description: 'Corrente em elos ovais entrelaçados 2D.',
    imageUrl: '',
    unit: 'metro',
    stockUnit: 'metro',
    consumptionUnit: 'metro',
    conversionFactor: 1,
    weightG: 6.0,
    availableStock: 50,
    stockStatus: 'available',
    estimatedUnitPrice: 9.5,
  },
  {
    id: 'demo_fio_encerado',
    code: 'DEMO-FI02',
    name: 'Fio Encerado Cru / Marfim',
    displayName: 'Fio Encerado Marfim',
    category: 'Fios',
    role: 'fio_corrente',
    finish: 'fio_encerado',
    shape: 'cord',
    beadSizeMm: 1.5,
    hexColor: '#DFD4C0',
    colorName: 'Marfim',
    materialType: 'Fio Encerado',
    dimensions: '1,8 m',
    description: 'Fio encerado liso de alta resistência com toque acetinado.',
    imageUrl: '',
    unit: 'metro',
    stockUnit: 'metro',
    consumptionUnit: 'metro',
    conversionFactor: 1,
    weightG: 3.5,
    availableStock: 80,
    stockStatus: 'available',
    estimatedUnitPrice: 4.5,
  },
  {
    id: 'demo_fio_torcido',
    code: 'DEMO-FI03',
    name: 'Fio Torcido Dourado / Bege',
    displayName: 'Fio Torcido Bege',
    category: 'Fios',
    role: 'fio_corrente',
    finish: 'fio_torcido',
    shape: 'cord',
    beadSizeMm: 2,
    hexColor: '#C5A26B',
    colorName: 'Bege Dourado',
    materialType: 'Fio Torcido',
    dimensions: '1,8 m',
    description: 'Cordão torcido em dois cabos para acabamento artesanal clássico.',
    imageUrl: '',
    unit: 'metro',
    stockUnit: 'metro',
    consumptionUnit: 'metro',
    conversionFactor: 1,
    weightG: 4.0,
    availableStock: 75,
    stockStatus: 'available',
    estimatedUnitPrice: 5.5,
  },
];

export function isBeadRole(role: StudioComponentRole): boolean {
  return role === 'ave_maria' || role === 'pai_nosso';
}

export function getMaterialAllowedRoles(mat: {
  role: StudioComponentRole;
  allowedRoles?: StudioComponentRole[];
}): StudioComponentRole[] {
  if (Array.isArray(mat.allowedRoles) && mat.allowedRoles.length > 0) {
    return Array.from(new Set(mat.allowedRoles));
  }
  if (isBeadRole(mat.role)) {
    return ['ave_maria', 'pai_nosso'];
  }
  return [mat.role];
}

export function materialSupportsRole(
  mat: { role: StudioComponentRole; allowedRoles?: StudioComponentRole[] },
  targetRole: StudioComponentRole
): boolean {
  return getMaterialAllowedRoles(mat).includes(targetRole);
}

export function inferComponentRole(item: InventoryItem): StudioComponentRole {
  const haystack = `${item.category || ''} ${item.name || ''} ${item.materialType || ''} ${item.description || ''}`.toLowerCase();
  if (haystack.includes('crucifix') || haystack.includes('cruz')) return 'crucifixo';
  if (haystack.includes('contra pino') || haystack.includes('contrapino') || haystack.includes('contra-pino')) {
    return 'contra_pino';
  }
  if (haystack.includes('tulipa') || haystack.includes('chapéu de conta') || haystack.includes('chapeu de conta')) {
    return 'tulipa';
  }
  if (haystack.includes('passante') || haystack.includes('passador')) return 'passante';
  if (haystack.includes('entremeio') || haystack.includes('medalha')) return 'entremeio';
  if (haystack.includes('separador') || haystack.includes('rondel') || haystack.includes('strass'))
    return 'separador';
  if (
    haystack.includes('fio') ||
    haystack.includes('cord') ||
    haystack.includes('corrente') ||
    haystack.includes('elo') ||
    haystack.includes('nylon') ||
    haystack.includes('poliamida') ||
    item.stockUnit === 'metro' ||
    item.unit === 'metro'
  ) {
    return 'fio_corrente';
  }
  if (haystack.includes('embalag') || haystack.includes('estojo') || haystack.includes('caixa') || haystack.includes('saquinho'))
    return 'embalagem';
  if (haystack.includes('pai nosso') || haystack.includes('pai-nosso') || haystack.includes('mistério') || haystack.includes('misterio') || haystack.includes('10 mm') || haystack.includes('10mm') || haystack.includes('12 mm') || haystack.includes('12mm'))
    return 'pai_nosso';
  return 'ave_maria';
}

export function inferMaterialFinish(item: InventoryItem, role: StudioComponentRole): StudioMaterialFinish {
  const haystack = `${item.name || ''} ${item.materialType || ''} ${item.description || ''}`.toLowerCase();
  if (haystack.includes('torcid')) return 'fio_torcido';
  if (haystack.includes('encerad')) return 'fio_encerado';
  if (haystack.includes('pérola') || haystack.includes('perola') || haystack.includes('abs')) return 'perola';
  if (haystack.includes('cristal') || haystack.includes('vidro') || haystack.includes('tcheco') || haystack.includes('checo'))
    return 'cristal';
  if (haystack.includes('ouro velho') || haystack.includes('envelhecid') || haystack.includes('bronze') || haystack.includes('antigo'))
    return 'metal_envelhecido';
  if (haystack.includes('prata') || haystack.includes('níquel') || haystack.includes('niquel') || haystack.includes('inox') || haystack.includes('aço'))
    return 'metal_prata';
  if (haystack.includes('ouro') || haystack.includes('dourad') || haystack.includes('folhead') || haystack.includes('latão'))
    return 'metal_dourado';
  if (haystack.includes('madeira') || haystack.includes('imbuia') || haystack.includes('oliveira') || haystack.includes('jacarand'))
    return 'madeira';
  if (haystack.includes('hematita') || haystack.includes('pedra') || haystack.includes('ônix') || haystack.includes('onix') || haystack.includes('ágata') || haystack.includes('agata') || haystack.includes('quartzo'))
    return 'pedra_natural';
  if (role === 'fio_corrente') {
    if (haystack.includes('corrente') || haystack.includes('elo')) return 'corrente';
    return 'cordao';
  }
  if (
    role === 'crucifixo' ||
    role === 'entremeio' ||
    role === 'separador' ||
    role === 'tulipa' ||
    role === 'passante' ||
    role === 'contra_pino'
  ) {
    return 'metal_dourado';
  }
  return 'resina';
}

export function inferBeadShape(item: InventoryItem, role: StudioComponentRole): StudioBeadShape {
  const haystack = `${item.name || ''} ${item.description || ''} ${item.materialType || ''}`.toLowerCase();
  if (role === 'crucifixo') return 'cross';
  if (role === 'entremeio') return 'medal';
  if (role === 'contra_pino') return 'eye_pin';
  if (role === 'tulipa') return 'tulipa';
  if (role === 'passante') return 'passante';
  if (role === 'separador') return 'rondelle';
  if (role === 'fio_corrente') return 'cord';
  if (haystack.includes('facetad') || haystack.includes('cristal')) return 'faceted';
  if (haystack.includes('barroc')) return 'baroque';
  if (haystack.includes('oval') || haystack.includes('arroz')) return 'oval';
  if (haystack.includes('cilindr') || haystack.includes('tubo')) return 'cylinder';
  return 'sphere';
}

export function inferBeadSizeMm(item: InventoryItem, role: StudioComponentRole): number {
  const match = `${item.dimensions || ''} ${item.name || ''}`.match(/(\d+(?:[.,]\d+)?)\s*mm/i);
  if (match) {
    const val = parseFloat(match[1].replace(',', '.'));
    if (!Number.isNaN(val) && val > 0 && val <= 80) return val;
  }
  if (role === 'pai_nosso') return 10;
  if (role === 'ave_maria') return 8;
  if (role === 'separador') return 5;
  if (role === 'tulipa') return 8;
  if (role === 'passante') return 12;
  if (role === 'contra_pino') return 20;
  if (role === 'crucifixo') return 45;
  if (role === 'entremeio') return 22;
  return 8;
}

export function inferColorInfo(item: InventoryItem, finish: StudioMaterialFinish): { hexColor: string; colorName: string } {
  const haystack = `${item.name || ''} ${item.description || ''} ${item.materialType || ''}`.toLowerCase();
  const colorRules: Array<{ keys: string[]; hex: string; label: string }> = [
    { keys: ['branc', 'leitoso', 'marfim', 'off-white'], hex: '#F6F3EC', label: 'Branco Pérola' },
    { keys: ['creme', 'champanhe', 'bege', 'nude'], hex: '#E8D9C0', label: 'Champanhe' },
    { keys: ['rosa', 'rosé', 'rose'], hex: '#E6A8B8', label: 'Rosé' },
    { keys: ['azul', 'safira', 'celeste', 'marinho'], hex: '#3B6E9C', label: 'Azul Sacro' },
    { keys: ['verde', 'esmeralda', 'oliva'], hex: '#357A58', label: 'Verde Esmeralda' },
    { keys: ['vermelh', 'rubi', 'vinho', 'bordô', 'terracota'], hex: '#9E3B33', label: 'Rubi / Bordô' },
    { keys: ['roxo', 'ametista', 'lilás', 'violeta'], hex: '#6E4A8E', label: 'Ametista' },
    { keys: ['preto', 'ônix', 'onix', 'grafite', 'hematita'], hex: '#2B2B30', label: 'Ônix / Grafite' },
    { keys: ['marrom', 'imbuia', 'café', 'madeira', 'castanho'], hex: '#6E472B', label: 'Imbuia' },
    { keys: ['prata', 'pratead', 'níquel', 'niquel', 'inox'], hex: '#C7CDD4', label: 'Prata' },
    { keys: ['envelhecid', 'bronze', 'antigo'], hex: '#8E7144', label: 'Ouro Envelhecido' },
    { keys: ['ouro', 'dourad', 'âmbar', 'ambar'], hex: '#D4A039', label: 'Dourado' },
    { keys: ['cristal', 'transparente', 'aurora'], hex: '#EEF4F9', label: 'Cristal' },
  ];
  for (const rule of colorRules) {
    if (rule.keys.some((k) => haystack.includes(k))) {
      return { hexColor: rule.hex, colorName: rule.label };
    }
  }
  switch (finish) {
    case 'perola':
      return { hexColor: '#F5F0E6', colorName: 'Pérola Natural' };
    case 'cristal':
      return { hexColor: '#E9F2FA', colorName: 'Cristal Translúcido' };
    case 'metal_dourado':
      return { hexColor: '#D4A039', colorName: 'Ouro 18k' };
    case 'metal_prata':
      return { hexColor: '#C9CFD6', colorName: 'Prata' };
    case 'metal_envelhecido':
      return { hexColor: '#8A6E43', colorName: 'Ouro Velho' };
    case 'madeira':
      return { hexColor: '#724B2D', colorName: 'Madeira Nobre' };
    case 'pedra_natural':
      return { hexColor: '#3D4249', colorName: 'Pedra Natural' };
    default:
      return { hexColor: '#D4A039', colorName: 'Clássico' };
  }
}

export function buildStudioCatalogMaterial(
  item: InventoryItem,
  config: StudioMaterialConfig | undefined,
  availableStock: number,
  rules: StudioRulesConfig,
  settings?: Partial<SystemSettings>
): StudioCatalogMaterial {
  const role = config?.role || inferComponentRole(item);
  const finish = config?.finish || inferMaterialFinish(item, role);
  const shape = config?.shape || inferBeadShape(item, role);
  const beadSizeMm = config?.beadSizeMm || inferBeadSizeMm(item, role);
  const inferredColor = inferColorInfo(item, finish);

  const stockStatus: StudioCatalogMaterial['stockStatus'] =
    availableStock <= 0
      ? 'out_of_stock'
      : availableStock <= Math.max(1, item.minQuantity || 5)
      ? 'low'
      : 'available';

  let estimatedUnitPrice: number | undefined;
  if (rules.showPrices) {
    const margin = rules.defaultMarginPercent ?? settings?.defaultMarginPercent ?? 55;
    const tax = settings?.taxPercent ?? 6;
    const pricing = calculateOfficialProductPrice({
      manufacturingCost: item.unitValue || 0,
      allocatedFixedCosts: 0,
      variableTaxesPercent: tax,
      targetMarginPercent: Math.min(80, Math.max(10, margin)),
    });
    estimatedUnitPrice = pricing.suggestedPrice;
  }

  const trimmedColorName = config?.colorName?.trim();
  const trimmedHexColor = config?.hexColor?.trim();
  const resolvedAllowedRoles = getMaterialAllowedRoles({
    role,
    allowedRoles: config?.allowedRoles,
  });

  return {
    id: item.id,
    code: item.code,
    name: item.name,
    displayName: config?.displayName?.trim() || item.name,
    category: item.category,
    role,
    allowedRoles: resolvedAllowedRoles,
    finish,
    shape,
    beadSizeMm,
    hexColor: trimmedHexColor || inferredColor.hexColor,
    colorName: trimmedColorName || inferredColor.colorName,
    materialType: item.materialType || finish,
    dimensions: item.dimensions || `${beadSizeMm} mm`,
    description: item.description || '',
    imageUrl: item.imageUrl || '',
    cutoutDataUrl: config?.cutoutDataUrl,
    useOriginalPhoto: config?.useOriginalPhoto,
    useSolidColor:
      config?.useSolidColor === true
        ? true
        : config?.useSolidColor === false
        ? false
        : !item.imageUrl,
    unit: item.unit || 'unidade',
    stockUnit: item.stockUnit || item.unit || 'unidade',
    consumptionUnit: item.consumptionUnit || item.unit || 'unidade',
    conversionFactor: item.conversionFactor || 1,
    weightG: item.weightG || 0,
    availableStock,
    stockStatus,
    estimatedUnitPrice,
    isPremium: Boolean(config?.isPremium),
    priceAddon: config?.priceAddon ? Number(config.priceAddon) : undefined,
    anchorProfile: config?.anchorProfile,
  };
}

export function convertConsumptionToStockUnit(
  consumptionQty: number,
  item: { stockUnit?: string; unit?: string; consumptionUnit?: string; conversionFactor?: number }
): number {
  const stockU = (item.stockUnit || item.unit || 'unidade').toLowerCase();
  const consU = (item.consumptionUnit || item.unit || 'unidade').toLowerCase();
  if (stockU === consU) return consumptionQty;
  const factor = getExactMathematicalFactor(consU, stockU);
  if (factor !== null) {
    return Number((consumptionQty * factor).toFixed(4));
  }
  return consumptionQty;
}

export function calculateCreationBom(
  template: RosaryTemplate,
  slots: StudioRosarySlots,
  inventoryMap: Map<string, InventoryItem>,
  availableMap: Map<string, number>,
  materialConfigMap: Record<string, StudioMaterialConfig> | undefined,
  rules: StudioRulesConfig,
  settings?: Partial<SystemSettings>
): {
  bom: StudioBomItem[];
  allStockSufficient: boolean;
  missingMaterials: Array<{ name: string; required: number; available: number; unit: string }>;
  estimatedPrice: number | undefined;
  estimatedWeightG: number;
  compositionDescription: string;
  costBreakdown: StudioCostBreakdown;
} {
  const counts = new Map<string, { materialId: string; qty: number; role: StudioComponentRole }>();

  const addMat = (materialId: string | undefined, qty: number, role: StudioComponentRole) => {
    if (!materialId || qty <= 0) return;
    const key = `${materialId}::${role}`;
    const prev = counts.get(key);
    if (prev) {
      prev.qty += qty;
    } else {
      counts.set(key, { materialId, qty, role });
    }
  };

  addMat(slots.crucifixo?.materialId, 1, 'crucifixo');
  addMat(slots.entremeio?.materialId, 1, 'entremeio');

  for (let d = 0; d < template.decadesCount; d++) {
    const decadeOv = slots.decadeOverrides?.[d];
    const defaultPaiId = decadeOv?.paiNossoMaterialId || slots.paiNosso?.materialId;
    const defaultAveId = decadeOv?.aveMariaMaterialId || slots.aveMaria?.materialId;

    // Parity with rosary2dEngine.ts: there are (decadesCount - 1) Pai-Nossos between decades in the loop.
    if (d < template.decadesCount - 1) {
      const paiSlotKey = `decade-${d}-pai`;
      const paiMatId = slots.customBeadOverrides?.[paiSlotKey] || defaultPaiId;
      addMat(paiMatId, 1, 'pai_nosso');

      if (template.includeSpacers && slots.separador?.materialId) {
        addMat(slots.separador.materialId, 2, 'separador');
      }
    }

    for (let b = 0; b < template.avePerDecade; b++) {
      const aveSlotKey = `decade-${d}-ave-${b}`;
      const aveMatId = slots.customBeadOverrides?.[aveSlotKey] || defaultAveId;
      addMat(aveMatId, 1, 'ave_maria');
    }
  }

  for (let sp = 0; sp < template.stemPaiCount; sp++) {
    const key = `stem-pai-${sp}`;
    const matId = slots.customBeadOverrides?.[key] || slots.paiNosso?.materialId;
    addMat(matId, 1, 'pai_nosso');
    if (template.includeSpacers && slots.separador?.materialId) {
      addMat(slots.separador.materialId, 2, 'separador');
    }
  }

  for (let sa = 0; sa < template.stemAveCount; sa++) {
    const key = `stem-ave-${sa}`;
    const matId = slots.customBeadOverrides?.[key] || slots.aveMaria?.materialId;
    addMat(matId, 1, 'ave_maria');
  }

  if (slots.fioCorrente?.materialId) {
    const cordItem = inventoryMap.get(slots.fioCorrente.materialId);
    let cordQty = template.cordMetersPerUnit;
    if (cordItem) {
      const stockU = (cordItem.stockUnit || cordItem.unit || 'metro').toLowerCase();
      if (stockU === 'cm' || stockU === 'centimetro') {
        cordQty = Math.round(template.cordMetersPerUnit * 100);
      } else if (stockU === 'unidade') {
        cordQty = 1;
      }
    }
    addMat(slots.fioCorrente.materialId, cordQty, 'fio_corrente');
  }

  if (slots.tulipa?.materialId) {
    const totalPai = Math.max(0, template.decadesCount - 1) + Math.max(0, template.stemPaiCount);
    addMat(slots.tulipa.materialId, Math.max(2, totalPai * 2), 'tulipa');
  }

  if (slots.passante?.materialId) {
    const totalPai = Math.max(0, template.decadesCount - 1) + Math.max(0, template.stemPaiCount);
    addMat(slots.passante.materialId, Math.max(1, totalPai), 'passante');
  }

  if (slots.contraPino?.materialId) {
    const totalAve = Math.max(0, template.decadesCount) * Math.max(0, template.avePerDecade) + Math.max(0, template.stemAveCount);
    const totalPai = Math.max(0, template.decadesCount - 1) + Math.max(0, template.stemPaiCount);
    addMat(slots.contraPino.materialId, totalAve + totalPai, 'contra_pino');
  }

  if (slots.embalagem?.materialId) {
    addMat(slots.embalagem.materialId, 1, 'embalagem');
  }

  const bom: StudioBomItem[] = [];
  const missingMaterials: Array<{ name: string; required: number; available: number; unit: string }> = [];
  const totalNeededByMaterial = new Map<string, number>();
  let rawMaterialsCost = 0;
  let totalWeightG = 0;

  counts.forEach(({ materialId, qty }) => {
    const item = inventoryMap.get(materialId);
    if (!item) return;
    const stockQtyNeeded = convertConsumptionToStockUnit(qty, item);
    totalNeededByMaterial.set(materialId, (totalNeededByMaterial.get(materialId) || 0) + stockQtyNeeded);
  });

  const reportedMissing = new Set<string>();
  counts.forEach(({ materialId, qty, role }) => {
    const item = inventoryMap.get(materialId);
    if (!item) return;
    const cfg = materialConfigMap?.[materialId];
    const available = availableMap.get(materialId) ?? Math.max(0, item.quantity - (item.reserved || 0));
    const stockQtyNeeded = convertConsumptionToStockUnit(qty, item);
    const totalMaterialNeeded = totalNeededByMaterial.get(materialId) ?? stockQtyNeeded;
    const isSufficient = available >= totalMaterialNeeded;

    const unitCost = item.unitValue || 0;
    const lineCost = Number((stockQtyNeeded * unitCost).toFixed(2));
    rawMaterialsCost += lineCost;
    totalWeightG += (item.weightG || 0) * stockQtyNeeded;

    if (!isSufficient && !reportedMissing.has(materialId)) {
      reportedMissing.add(materialId);
      missingMaterials.push({
        name: cfg?.displayName || item.name,
        required: Number(totalMaterialNeeded.toFixed(2)),
        available: Number(available.toFixed(2)),
        unit: item.stockUnit || item.unit || 'unidade',
      });
    }

    bom.push({
      materialId: item.id,
      name: cfg?.displayName || item.name,
      code: item.code,
      role,
      quantity: Number(stockQtyNeeded.toFixed(2)),
      unit: item.stockUnit || item.unit || 'unidade',
      imageUrl: item.imageUrl || '',
      cutoutUrl: cfg?.cutoutDataUrl,
      availableStock: Number(available.toFixed(2)),
      isStockSufficient: isSufficient,
    });
  });

  const lossPercent = Math.max(
    0,
    Math.min(
      50,
      Number(
        template.lossPercent ??
          rules.defaultLossPercent ??
          3
      )
    )
  );
  const lossCost = Number((rawMaterialsCost * (lossPercent / 100)).toFixed(2));
  const laborRate = Number(rules.defaultLaborHourlyRate || settings?.laborHourlyRate || 30);
  const estimatedMinutes = Math.max(1, Number(template.estimatedMinutes || 30));
  const laborCost = Number(((estimatedMinutes / 60) * laborRate).toFixed(2));
  const indirectCosts = Number((settings?.indirectCosts ?? 5.5).toFixed(2));
  const manufacturingCost = Number((rawMaterialsCost + lossCost + laborCost).toFixed(2));

  // Optional additive deltas from premium components & metal tier finish upgrade (deduplicated by materialId)
  const premiumMaterialAddon = Array.from(totalNeededByMaterial.keys()).reduce((acc, matId) => {
    const addon = Number(materialConfigMap?.[matId]?.priceAddon || 0);
    return acc + (Number.isFinite(addon) && addon > 0 ? addon : 0);
  }, 0);
  const metalTierAddon =
    slots.metalTier === 'premium'
      ? Math.max(0, Number(rules.premiumFinishAddon ?? 0))
      : 0;
  const addonTotal = Number((premiumMaterialAddon + metalTierAddon).toFixed(2));

  const variableTaxesPercent = Number(settings?.taxPercent ?? 6);
  const targetMarginPercent = Math.min(
    80,
    Math.max(10, Number(rules.defaultMarginPercent ?? settings?.defaultMarginPercent ?? 55))
  );

  const pricing = calculateOfficialProductPrice({
    manufacturingCost,
    allocatedFixedCosts: indirectCosts,
    variableTaxesPercent,
    targetMarginPercent,
  });

  const finalSuggestedPrice = Number((pricing.suggestedPrice + addonTotal).toFixed(2));
  const finalTaxAmount = Number((finalSuggestedPrice * (variableTaxesPercent / 100)).toFixed(2));
  const finalNetProfit = Number(
    (finalSuggestedPrice - (manufacturingCost + indirectCosts + finalTaxAmount)).toFixed(2)
  );
  const contributionMarginAmount = Number(
    (finalSuggestedPrice - (rawMaterialsCost + lossCost + laborCost + finalTaxAmount)).toFixed(2)
  );
  const contributionMarginPercent =
    finalSuggestedPrice > 0
      ? Number(((contributionMarginAmount / finalSuggestedPrice) * 100).toFixed(1))
      : 0;

  const costBreakdown: StudioCostBreakdown = {
    rawMaterialsCost: Number(rawMaterialsCost.toFixed(2)),
    lossPercent,
    lossCost,
    laborHourlyRate: laborRate,
    estimatedMinutes,
    laborCost,
    indirectCosts,
    manufacturingCost,
    addonTotal,
    variableTaxesPercent,
    variableTaxesAmount: finalTaxAmount,
    targetMarginPercent,
    suggestedPrice: finalSuggestedPrice,
    estimatedNetProfit: finalNetProfit,
    contributionMarginAmount,
    contributionMarginPercent,
    markupPercent: pricing.markupPercent,
  };

  const estimatedPrice = rules.showPrices ? finalSuggestedPrice : undefined;

  if (rules.showPrices && finalSuggestedPrice > 0 && rawMaterialsCost > 0) {
    const ratio = finalSuggestedPrice / Math.max(0.01, rawMaterialsCost);
    bom.forEach((b) => {
      const item = inventoryMap.get(b.materialId);
      const baseCost = (item?.unitValue || 0) * b.quantity;
      const retailLine = Number((baseCost * ratio).toFixed(2));
      b.totalPrice = retailLine;
      b.unitPrice = b.quantity > 0 ? Number((retailLine / b.quantity).toFixed(2)) : 0;
    });
  }

  const descParts: string[] = [`Modelo ${template.name}`];
  const modeLabel =
    slots.constructionMode === 'wired'
      ? 'Montagem Aramada'
      : slots.constructionMode === 'chain'
      ? 'Montagem em Corrente'
      : slots.constructionMode === 'cord'
      ? 'Montagem em Cordão'
      : '';
  if (modeLabel) descParts.push(modeLabel);
  if (slots.metalTier === 'premium' && rules.premiumFinishLabel) {
    descParts.push(rules.premiumFinishLabel);
  }
  const aveItem = slots.aveMaria?.materialId ? inventoryMap.get(slots.aveMaria.materialId) : null;
  const paiItem = slots.paiNosso?.materialId ? inventoryMap.get(slots.paiNosso.materialId) : null;
  const entItem = slots.entremeio?.materialId ? inventoryMap.get(slots.entremeio.materialId) : null;
  const cruzItem = slots.crucifixo?.materialId ? inventoryMap.get(slots.crucifixo.materialId) : null;
  const tulipaItem = slots.tulipa?.materialId ? inventoryMap.get(slots.tulipa.materialId) : null;
  const passanteItem = slots.passante?.materialId ? inventoryMap.get(slots.passante.materialId) : null;
  const contraPinoItem = slots.contraPino?.materialId ? inventoryMap.get(slots.contraPino.materialId) : null;
  const prefixIfMissing = (prefix: string, label: string) =>
    label.toLowerCase().startsWith(prefix.toLowerCase()) ? label : `${prefix} ${label}`;
  if (aveItem) descParts.push(`Ave-Marias em ${materialConfigMap?.[aveItem.id]?.displayName || aveItem.name}`);
  if (paiItem) descParts.push(`Mistérios em ${materialConfigMap?.[paiItem.id]?.displayName || paiItem.name}`);
  if (entItem) descParts.push(prefixIfMissing('Entremeio', materialConfigMap?.[entItem.id]?.displayName || entItem.name));
  if (cruzItem) descParts.push(prefixIfMissing('Crucifixo', materialConfigMap?.[cruzItem.id]?.displayName || cruzItem.name));
  if (tulipaItem) descParts.push(prefixIfMissing('Tulipa', materialConfigMap?.[tulipaItem.id]?.displayName || tulipaItem.name));
  if (passanteItem) descParts.push(prefixIfMissing('Passante', materialConfigMap?.[passanteItem.id]?.displayName || passanteItem.name));
  if (contraPinoItem) descParts.push(prefixIfMissing('Contra pino', materialConfigMap?.[contraPinoItem.id]?.displayName || contraPinoItem.name));
  const customCount = Object.keys(slots.customBeadOverrides || {}).length;
  const decadeCount = Object.keys(slots.decadeOverrides || {}).length;
  if (customCount > 0 || decadeCount > 0) {
    descParts.push(
      [
        decadeCount > 0 ? `${decadeCount} dezena(s) personalizada(s)` : '',
        customCount > 0 ? `${customCount} conta(s) individual(is)` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    );
  }

  return {
    bom,
    allStockSufficient: missingMaterials.length === 0,
    missingMaterials,
    estimatedPrice,
    estimatedWeightG: Number(totalWeightG.toFixed(1)),
    compositionDescription: descParts.join(' · '),
    costBreakdown,
  };
}

export function buildCompositionNote(
  creationName: string,
  templateName: string,
  bom: StudioBomItem[],
  personalization: StudioPersonalization
): string {
  const lines = [
    `Criação Personalizada (Studio Virtual): ${creationName}`,
    `Estrutura: ${templateName}`,
    'Componentes:',
    ...bom.map((b) => `- ${b.quantity} ${b.unit} x ${b.name} (${b.code})`),
  ];
  if (personalization.engravingText) {
    lines.push(`Gravação / Identificação: "${personalization.engravingText}"`);
  }
  if (personalization.occasion) {
    lines.push(`Ocasião / Intenção: ${personalization.occasion}`);
  }
  if (personalization.dedicationNote) {
    lines.push(`Observações do Cliente: ${personalization.dedicationNote}`);
  }
  return lines.join('\n');
}
