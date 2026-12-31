export type StudioComponentRole =
  | 'ave_maria'
  | 'pai_nosso'
  | 'entremeio'
  | 'crucifixo'
  | 'separador'
  | 'tulipa'
  | 'passante'
  | 'contra_pino'
  | 'fio_corrente'
  | 'embalagem';

export type StudioMaterialFinish =
  | 'perola'
  | 'cristal'
  | 'metal_dourado'
  | 'metal_prata'
  | 'metal_envelhecido'
  | 'madeira'
  | 'pedra_natural'
  | 'resina'
  | 'cordao'
  | 'fio_encerado'
  | 'fio_torcido'
  | 'corrente';

export type StudioBeadShape =
  | 'sphere'
  | 'faceted'
  | 'baroque'
  | 'oval'
  | 'cylinder'
  | 'cross'
  | 'medal'
  | 'rondelle'
  | 'tulipa'
  | 'passante'
  | 'eye_pin'
  | 'cord';

export type StudioConstructionMode = 'wired' | 'chain' | 'cord';

export type StudioMetalTier = 'standard' | 'premium';

export type StudioUpperAnchorMode = 'auto' | 'single' | 'split';

export interface StudioAnchorProfile {
  upper?: StudioUpperAnchorMode;
  top?: [number, number];
  bottom?: [number, number];
  left?: [number, number];
  right?: [number, number];
  sizeScale?: number;
}

export interface StudioMaterialConfig {
  inventoryId: string;
  enabled: boolean;
  role: StudioComponentRole;
  allowedRoles?: StudioComponentRole[];
  displayName?: string;
  colorName?: string;
  hexColor?: string;
  finish: StudioMaterialFinish;
  beadSizeMm?: number;
  shape?: StudioBeadShape;
  cutoutDataUrl?: string;
  useOriginalPhoto?: boolean;
  useSolidColor?: boolean;
  sortOrder?: number;
  isPremium?: boolean;
  priceAddon?: number;
  anchorProfile?: StudioAnchorProfile;
  updatedAt: string;
}

export interface StudioCatalogMaterial {
  id: string;
  code: string;
  name: string;
  displayName: string;
  category: string;
  role: StudioComponentRole;
  allowedRoles?: StudioComponentRole[];
  finish: StudioMaterialFinish;
  shape: StudioBeadShape;
  beadSizeMm: number;
  hexColor: string;
  colorName: string;
  materialType: string;
  dimensions: string;
  description: string;
  imageUrl: string;
  cutoutDataUrl?: string;
  useOriginalPhoto?: boolean;
  useSolidColor?: boolean;
  unit: string;
  stockUnit: string;
  consumptionUnit: string;
  conversionFactor: number;
  weightG: number;
  availableStock: number;
  stockStatus: 'available' | 'low' | 'out_of_stock';
  estimatedUnitPrice?: number;
  isPremium?: boolean;
  priceAddon?: number;
  anchorProfile?: StudioAnchorProfile;
}

export interface RosaryTemplate {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  category?: string;
  referenceImageUrl?: string;
  sortOrder?: number;
  decadesCount: number;
  avePerDecade: number;
  stemAveCount: number;
  stemPaiCount: number;
  includeSpacers: boolean;
  cordMetersPerUnit: number;
  estimatedMinutes: number;
  constructionMode?: StudioConstructionMode;
  lossPercent?: number;
  allowClientPhoto?: boolean;
  allowedMaterialIds?: string[];
  editableRoles?: StudioComponentRole[];
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type StudioRequestStatus =
  | 'pendente_avaliacao'
  | 'em_analise'
  | 'aguardando_informacoes'
  | 'aguardando_precificacao'
  | 'em_precificacao'
  | 'precificacao_concluida'
  | 'orcamento_em_preparacao'
  | 'aprovado_internamente'
  | 'convertido_orcamento'
  | 'orcamento_enviado'
  | 'aguardando_resposta_cliente'
  | 'orcamento_aprovado'
  | 'orcamento_recusado'
  | 'convertida_pedido'
  | 'concluido'
  | 'recusado'
  | 'cancelado';

export interface StudioRequestHistoryEntry {
  id: string;
  date: string;
  fromStatus: StudioRequestStatus | null;
  toStatus: StudioRequestStatus;
  user: string;
  note?: string;
}

export interface StudioCostSnapshot {
  capturedAt: string;
  formula: string;
  rawMaterialsCost: number;
  lossPercent: number;
  lossCost: number;
  laborHourlyRate: number;
  estimatedMinutes: number;
  laborCost: number;
  indirectCosts: number;
  manufacturingCost: number;
  variableTaxesPercent: number;
  variableTaxesAmount: number;
  targetMarginPercent: number;
  suggestedPrice: number;
  discountAmount: number;
  finalPrice: number;
  bomItems: StudioBomItem[];
}

export interface StudioRequest {
  id: string;
  code: string;
  tenantId: string;
  clientName: string;
  clientWhatsapp: string;
  templateId: string;
  templateName: string;
  /** Original composition submitted by the client (immutable for traceability) */
  originalSlots: StudioRosarySlots;
  originalBom: StudioBomItem[];
  originalPersonalization: StudioPersonalization;
  /** Optional administrative adjustments kept separate from original */
  adjustedSlots?: StudioRosarySlots;
  adjustedBom?: StudioBomItem[];
  clientPhotoOriginalUrl?: string;
  clientPhotoProcessedUrl?: string;
  previewImageUrl?: string;
  compositionDescription: string;
  status: StudioRequestStatus;
  assignedTo?: string;
  internalNotes?: string;
  costSnapshot?: StudioCostSnapshot;
  quoteId?: string;
  quoteNumber?: string;
  orderId?: string;
  orderNumber?: string;
  history: StudioRequestHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface StudioRulesConfig {
  enabled: boolean;
  showPrices: boolean;
  allowCustomEngraving: boolean;
  maxEngravingChars: number;
  allowPerDecadeCustomization: boolean;
  allowCustomSizeOverride: boolean;
  minBeadMm: number;
  maxBeadMm: number;
  defaultMarginPercent: number;
  defaultLaborHourlyRate: number;
  defaultLossPercent?: number;
  premiumFinishLabel?: string;
  premiumFinishAddon?: number;
  standardFinishLabel?: string;
  atelierWelcomeMessage: string;
  requireLoginToSave: boolean;
}

export interface StudioSlotSelection {
  materialId: string;
  scale?: number;
  rotationDeg?: number;
}

export interface StudioRosarySlots {
  crucifixo?: StudioSlotSelection;
  entremeio?: StudioSlotSelection;
  paiNosso?: StudioSlotSelection;
  aveMaria?: StudioSlotSelection;
  separador?: StudioSlotSelection | null;
  tulipa?: StudioSlotSelection | null;
  passante?: StudioSlotSelection | null;
  contraPino?: StudioSlotSelection | null;
  fioCorrente?: StudioSlotSelection;
  embalagem?: StudioSlotSelection | null;
  constructionMode?: StudioConstructionMode;
  metalTier?: StudioMetalTier;
  decadeOverrides?: Record<
    number,
    {
      aveMariaMaterialId?: string;
      paiNossoMaterialId?: string;
    }
  >;
  customBeadOverrides?: Record<string, string>;
}

export interface StudioCostBreakdown {
  rawMaterialsCost: number;
  lossPercent: number;
  lossCost: number;
  laborHourlyRate: number;
  estimatedMinutes: number;
  laborCost: number;
  indirectCosts: number;
  manufacturingCost: number;
  addonTotal: number;
  variableTaxesPercent: number;
  variableTaxesAmount: number;
  targetMarginPercent: number;
  suggestedPrice: number;
  estimatedNetProfit: number;
  contributionMarginAmount: number;
  contributionMarginPercent: number;
  markupPercent: number;
}

export interface StudioPersonalization {
  engravingText?: string;
  dedicationNote?: string;
  occasion?: string;
  finishTone?: string;
}

export interface StudioBomItem {
  materialId: string;
  name: string;
  code: string;
  role: StudioComponentRole;
  quantity: number;
  unit: string;
  unitPrice?: number;
  totalPrice?: number;
  imageUrl?: string;
  cutoutUrl?: string;
  availableStock?: number;
  isStockSufficient?: boolean;
}

export interface StudioCreation {
  id: string;
  tenantId: string;
  shareSlug: string;
  clientId?: string;
  erpClientId?: string;
  clientName?: string;
  clientEmail?: string;
  name: string;
  templateId: string;
  templateName: string;
  slots: StudioRosarySlots;
  personalization: StudioPersonalization;
  previewImageUrl?: string;
  bomSummary: StudioBomItem[];
  costBreakdown?: StudioCostBreakdown;
  estimatedPrice?: number;
  estimatedWeightG: number;
  compositionDescription: string;
  version?: number;
  status: 'saved' | 'quote_requested' | 'quoted' | 'converted';
  quoteId?: string;
  orderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioClientAccount {
  id: string;
  tenantId: string;
  erpClientId?: string;
  name: string;
  email: string;
  phone: string;
  password?: string;
  createdAt: string;
  lastLoginAt?: string;
}

export interface StudioAtelierPublicInfo {
  tenantId: string;
  companyName: string;
  logo: string;
  slogan: string;
  primaryColor: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
}

export interface StudioTenantConfig {
  materials: Record<string, StudioMaterialConfig>;
  templates: RosaryTemplate[];
  rules: StudioRulesConfig;
}
