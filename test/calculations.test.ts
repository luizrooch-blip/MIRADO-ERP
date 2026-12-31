/**
 * Automated Verification Suite for ERP Business Logic and Calculations
 * Tests edge cases: zero, negative, maximum discounts, decimals, high values,
 * null/undefined, cent-perfect installment splits, CMP, and margins.
 */

import {
  roundCurrency,
  roundQty,
  safeNumber,
  safeDiv,
  clamp,
  parseLocalizedNumber,
  parseCsvLine,
  calculateItemTotal,
  calculateOrderTotals,
  calculateInstallments,
  calculateWeightedAverageCost,
  calculatePurchaseNeed,
  calculatePaymentMethodPricing,
  validateDiscount
} from '../src/utils/finance.ts';
import {
  addMonthsClamped,
  formatDateBR,
  isDateOverdue
} from '../src/utils/date.ts';
import {
  buildStudioCatalogMaterial,
  calculateCreationBom,
  DEFAULT_ROSARY_TEMPLATES,
  DEFAULT_STUDIO_RULES,
  getMaterialAllowedRoles,
  inferBeadShape,
  inferComponentRole,
  inferMaterialFinish,
  materialSupportsRole,
} from '../src/lib/studio/catalogHelpers.ts';
import {
  detectDuplicateSlotSelection,
  getExpectedRosaryCounts,
  validateStudioComposition,
} from '../src/lib/studio/compositionValidator.ts';
import { computeInventoryIntelligence } from '../src/utils/inventoryIntelligence.ts';
import { calculateProductionQueueScore, sortProductionQueue } from '../src/utils/productionQueue.ts';
import { evaluateSmartAlerts } from '../src/utils/alertEngine.ts';
import { normalizeBrWhatsapp, formatWhatsappInputMask } from '../src/lib/studio/whatsapp.ts';
import {
  encodeStudioConfigLink,
  decodeStudioConfigLink,
  reconcileSlotsWithTemplate,
} from '../src/lib/studio/shareConfig.ts';
import {
  STUDIO_REQUEST_STATUS_META,
  validateStudioStatusTransition,
} from '../src/lib/studio/workflow.ts';
import { buildRbacPresetMatrix, RBAC_MODULES } from '../src/domain/types/rbac.ts';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_RECEIPT_MIME_TYPES,
  detectMimeFromMagicBytes,
  safeStorageFilename,
  sanitizeOcrReceiptPayload,
  validateBase64Upload,
  validatePublicImageField,
} from '../src/lib/security/fileValidation.ts';
import { computeOnboardingProgress } from '../src/components/dashboard/AtelierOnboardingChecklist.tsx';
import {
  getCategoryPrefix,
  getInventoryCategoryPrefix,
  generateNextProductSku,
  generateNextInventoryCode,
  buildMergedInventoryCategories,
} from '../src/utils/sku.ts';
import {
  resolvePeriodRange,
  computeWalletSummary,
  computeManagerialDre,
  computeProLaboreAnalysis,
  computeCashFlowSeries,
  evaluateFinancialAlerts,
  computeFinancialOverview,
  getDefaultFinancialCategories,
  getDefaultFinancialSettings,
} from '../src/utils/controllership.ts';
import { calculateOfficialProductPrice } from '../src/utils/costing.ts';
import { calculateProductCostBreakdown } from '../src/utils/pricing.ts';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${testName}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${testName} - ${detail || ''}`);
  }
}

console.log('\n--- 1. PRECISION & SANITIZATION TESTS ---');

assert(roundCurrency(0) === 0, 'Zero roundCurrency');
assert(roundCurrency(0.1 + 0.2) === 0.3, 'Floating point IEEE-754 precision (0.1 + 0.2 = 0.3)');
assert(roundCurrency(1.005) === 1.01, 'Midpoint rounding roundCurrency(1.005) === 1.01');
assert(roundCurrency(1234567.894) === 1234567.89, 'High value rounding');
assert(roundCurrency(NaN) === 0, 'NaN fallback to 0');
assert(roundCurrency(Infinity) === 0, 'Infinity fallback to 0');

assert(safeNumber(null, 10) === 10, 'safeNumber null with fallback');
assert(safeNumber(undefined, 5) === 5, 'safeNumber undefined with fallback');
assert(safeNumber('', 0) === 0, 'safeNumber empty string');
assert(safeNumber('123.45') === 123.45, 'safeNumber dot decimal string');
assert(safeNumber('123,45') === 123.45, 'safeNumber comma decimal string (pt-BR)');
assert(parseLocalizedNumber('R$ 1.234,56') === 1234.56, 'parseLocalizedNumber Brazilian currency (1.234,56)');
assert(parseLocalizedNumber('-R$ 987,65') === -987.65, 'parseLocalizedNumber negative BRL currency');
assert(parseLocalizedNumber('1,234.56') === 1234.56, 'parseLocalizedNumber US currency (1,234.56)');

const csvFields = parseCsvLine('15/02/2026;"Fornecedor A, Ltda";"R$ 1.234,56"');
assert(csvFields.length === 3 && csvFields[1] === 'Fornecedor A, Ltda' && parseLocalizedNumber(csvFields[2]) === 1234.56, 'parseCsvLine preserves quoted delimiters and decimals');

assert(safeDiv(10, 0, 0) === 0, 'safeDiv division by zero guard');
assert(safeDiv(0, 0, 0) === 0, 'safeDiv 0 / 0');
assert(safeDiv(100, 4) === 25, 'safeDiv normal division');

assert(clamp(-5, 0, 100) === 0, 'clamp lower bound');
assert(clamp(150, 0, 100) === 100, 'clamp upper bound');
assert(clamp(50, 0, 100) === 50, 'clamp in-range');

console.log('\n--- 2. ORDER & QUOTE MATH (SUBTOTAL, DISCOUNT, FREIGHT, ADDITION) ---');

// Case: Zero values
const zeroOrder = calculateOrderTotals({ items: [], discount: 0, shipping: 0 });
assert(zeroOrder.subtotal === 0 && zeroOrder.total === 0, 'Empty items order has zero subtotal & total');

// Case: Normal order
const normalOrder = calculateOrderTotals({
  items: [
    { quantity: 2, price: 50 },
    { quantity: 3, price: 33.33 }
  ],
  discount: 10,
  shipping: 20
});
assert(normalOrder.subtotal === 199.99, 'Subtotal decimal precision (199.99)');
assert(normalOrder.total === 209.99, 'Total with discount and shipping (209.99)');

// Case: Discount zero
const discountZero = calculateOrderTotals({
  items: [{ quantity: 1, price: 100 }],
  discount: 0
});
assert(discountZero.total === 100, 'Discount zero produces full total');

// Case: Discount equals subtotal (100% discount)
const discountMax = calculateOrderTotals({
  items: [{ quantity: 1, price: 100 }],
  discount: 100
});
assert(discountMax.total === 0 && discountMax.discount === 100, 'Maximum valid discount brings total to 0');

// Case: Discount exceeding subtotal (Invalid discount clamped)
const discountExcessive = calculateOrderTotals({
  items: [{ quantity: 1, price: 100 }],
  discount: 150
});
assert(discountExcessive.total === 0 && discountExcessive.discount === 100, 'Excessive discount is clamped to subtotal (cannot be negative)');

// Case: Negative discount input
const discountNegative = calculateOrderTotals({
  items: [{ quantity: 1, price: 100 }],
  discount: -25
});
assert(discountNegative.discount === 0 && discountNegative.total === 100, 'Negative discount is ignored and clamped to 0');

// Case: Negative shipping input
const shippingNegative = calculateOrderTotals({
  items: [{ quantity: 1, price: 100 }],
  shipping: -50
});
assert(shippingNegative.shipping === 0 && shippingNegative.total === 100, 'Negative shipping is clamped to 0');

// Validation helper test
const valResOk = validateDiscount(200, 50);
assert(valResOk.isValid && valResOk.value === 50, 'validateDiscount valid discount');
const valResOver = validateDiscount(100, 120);
assert(!valResOver.isValid && valResOver.value === 100, 'validateDiscount over subtotal fails');

console.log('\n--- 3. INSTALLMENT (PARCELAMENTO) CENT-PERFECT ENGINE ---');

// Case: R$ 100 in 3 installments -> 33.34 + 33.33 + 33.33 = 100.00
const split3 = calculateInstallments(100, 3);
assert(split3.length === 3, '3 installments created');
assert(split3[0].value === 33.34, 'First installment receives remainder cent (33.34)');
assert(split3[1].value === 33.33, 'Second installment (33.33)');
assert(split3[2].value === 33.33, 'Third installment (33.33)');
const sum3 = roundCurrency(split3.reduce((s, i) => s + i.value, 0));
assert(sum3 === 100.00, `Sum of 3 installments equals exactly 100.00 (got ${sum3})`);

// Case: R$ 100 in 6 installments
const split6 = calculateInstallments(100, 6);
const sum6 = roundCurrency(split6.reduce((s, i) => s + i.value, 0));
assert(sum6 === 100.00, `Sum of 6 installments equals exactly 100.00 (got ${sum6})`);
assert(split6[0].value === 16.67 && split6[5].value === 16.66, 'Remainder cents distributed onto earlier installments');

// Case: R$ 100 in 1 installment
const split1 = calculateInstallments(100, 1);
assert(split1.length === 1 && split1[0].value === 100, 'Single installment equals total');

// Case: Zero amount
const splitZero = calculateInstallments(0, 3);
assert(splitZero.reduce((s, i) => s + i.value, 0) === 0, 'Zero amount produces zero installments');

console.log('\n--- 4. INVENTORY & WEIGHTED AVERAGE COST (CMP) ---');

const cmp1 = calculateWeightedAverageCost(10, 2.00, 10, 4.00);
assert(cmp1 === 3.00, `Weighted average cost: (10*2 + 10*4)/20 = 3.00 (got ${cmp1})`);

const cmpInitial = calculateWeightedAverageCost(0, 0, 5, 15.50);
assert(cmpInitial === 15.50, `Initial purchase average cost: 15.50 (got ${cmpInitial})`);

const deficit1 = calculatePurchaseNeed(10, 5, 20, 2.50);
assert(deficit1.shortfall === 15, `Shortfall calculated: 15 units (got ${deficit1.shortfall})`);
assert(deficit1.totalCost === 37.50, `Shortfall total cost: 15 * 2.50 = 37.50 (got ${deficit1.totalCost})`);
assert(deficit1.status === 'critical', 'Deficit status is critical when available < required');

console.log('\n--- 5. PRICING & PAYMENT METHOD MARGINS ---');

const pricingMkt = calculatePaymentMethodPricing(100, 50, 18, 100);
assert(pricingMkt.feeAmount === 18.00, `Marketplace fee on R$ 100 is R$ 18.00 (got ${pricingMkt.feeAmount})`);
assert(pricingMkt.totalCostWithFee === 68.00, `Total cost with fee is R$ 68.00 (got ${pricingMkt.totalCostWithFee})`);
assert(pricingMkt.netProfit === 32.00, `Net profit is R$ 32.00 (got ${pricingMkt.netProfit})`);
assert(pricingMkt.marginPercent === 32.00, `Net margin is 32% (got ${pricingMkt.marginPercent}%)`);

const pricingPass = calculatePaymentMethodPricing(100, 50, 10, undefined, true);
assert(pricingPass.finalPrice === 111.11, `Passed on price is R$ 111.11 (got ${pricingPass.finalPrice})`);
assert(pricingPass.netProfit === 50.00, `Net profit is preserved at R$ 50.00 (got ${pricingPass.netProfit})`);

console.log('\n--- 6. TIMEZONE-SAFE DATE & MONTH CLAMPING ---');

assert(addMonthsClamped('2026-01-31', 1) === '2026-02-28', 'Jan 31 + 1 month clamps to Feb 28 (non-leap year)');
assert(addMonthsClamped('2024-01-31', 1) === '2024-02-29', 'Jan 31 + 1 month clamps to Feb 29 (leap year)');
assert(addMonthsClamped('2026-01-31', 2) === '2026-03-31', 'Jan 31 + 2 months returns Mar 31');
assert(formatDateBR('2026-03-01') === '01/03/2026', 'formatDateBR preserves exact day without UTC offset');
assert(isDateOverdue('2026-03-01', '2026-03-01') === false, 'Due date equal to today is not overdue');
assert(isDateOverdue('2026-02-28', '2026-03-01') === true, 'Due date prior to today is overdue');

console.log('\n--- 7. STUDIO BOM, LOSS %, PREMIUM ADDONS & STOCK VALIDATION ---');

const mockInv = new Map<string, any>([
  ['ave_1', { id: 'ave_1', name: 'Pérola 8mm', code: 'AV-1', unit: 'unidade', stockUnit: 'unidade', unitValue: 1.0, weightG: 0.5, quantity: 100 }],
  ['pai_1', { id: 'pai_1', name: 'Pai-Nosso Dourado', code: 'PN-1', unit: 'unidade', stockUnit: 'unidade', unitValue: 2.0, weightG: 1.0, quantity: 20 }],
  ['ent_1', { id: 'ent_1', name: 'Entremeio Medalha', code: 'ET-1', unit: 'unidade', stockUnit: 'unidade', unitValue: 10.0, weightG: 4.0, quantity: 5 }],
  ['cruz_1', { id: 'cruz_1', name: 'Crucifixo Ouro', code: 'CR-1', unit: 'unidade', stockUnit: 'unidade', unitValue: 15.0, weightG: 8.0, quantity: 1 }],
  ['fio_1', { id: 'fio_1', name: 'Corrente Dourada', code: 'FI-1', unit: 'metro', stockUnit: 'metro', unitValue: 5.0, weightG: 4.0, quantity: 10 }],
]);
const mockAvail = new Map<string, number>([
  ['ave_1', 100],
  ['pai_1', 20],
  ['ent_1', 5],
  ['cruz_1', 1],
  ['fio_1', 10],
]);
const tplMariano = { ...DEFAULT_ROSARY_TEMPLATES[0], lossPercent: 5, estimatedMinutes: 60 };
const stdBom = calculateCreationBom(
  tplMariano,
  {
    aveMaria: { materialId: 'ave_1' },
    paiNosso: { materialId: 'pai_1' },
    entremeio: { materialId: 'ent_1' },
    crucifixo: { materialId: 'cruz_1' },
    fioCorrente: { materialId: 'fio_1' },
    constructionMode: 'wired',
    metalTier: 'standard',
  },
  mockInv,
  mockAvail,
  {},
  { ...DEFAULT_STUDIO_RULES, showPrices: true, defaultLaborHourlyRate: 30, premiumFinishAddon: 55 },
  { indirectCosts: 10, taxPercent: 6, defaultMarginPercent: 50 }
);
assert(stdBom.allStockSufficient === true, 'Studio BOM marks stock sufficient when all items available');
assert(stdBom.costBreakdown.lossPercent === 5, 'Studio BOM respects template configurable lossPercent (5%)');
assert(stdBom.costBreakdown.rawMaterialsCost === roundCurrency(53 * 1 + 6 * 2 + 10 + 15 + 1.8 * 5), `Studio raw materials cost exact (got ${stdBom.costBreakdown.rawMaterialsCost})`);
assert(stdBom.costBreakdown.laborCost === 30, 'Studio labor cost 60min * R$30/h = R$30');
assert(stdBom.compositionDescription.includes('Aramada'), 'Studio description reflects constructionMode=wired');

const premBom = calculateCreationBom(
  tplMariano,
  {
    aveMaria: { materialId: 'ave_1' },
    paiNosso: { materialId: 'pai_1' },
    entremeio: { materialId: 'ent_1' },
    crucifixo: { materialId: 'cruz_1' },
    fioCorrente: { materialId: 'fio_1' },
    constructionMode: 'wired',
    metalTier: 'premium',
  },
  mockInv,
  mockAvail,
  { ave_1: { inventoryId: 'ave_1', enabled: true, role: 'ave_maria', finish: 'perola', isPremium: true, priceAddon: 20, updatedAt: '' } },
  { ...DEFAULT_STUDIO_RULES, showPrices: true, defaultLaborHourlyRate: 30, premiumFinishAddon: 55 },
  { indirectCosts: 10, taxPercent: 6, defaultMarginPercent: 50 }
);
assert(premBom.costBreakdown.addonTotal === 75, `Studio premium finish + bead addon sum = R$75 (got ${premBom.costBreakdown.addonTotal})`);
assert(roundCurrency((premBom.estimatedPrice || 0) - (stdBom.estimatedPrice || 0)) === 75, 'Studio premium price increases by exact addon delta (R$75)');

const shortageAvail = new Map<string, number>([...mockAvail, ['ave_1', 10]]);
const shortageBom = calculateCreationBom(
  tplMariano,
  {
    aveMaria: { materialId: 'ave_1' },
    paiNosso: { materialId: 'pai_1' },
    entremeio: { materialId: 'ent_1' },
    crucifixo: { materialId: 'cruz_1' },
    fioCorrente: { materialId: 'fio_1' },
  },
  mockInv,
  shortageAvail,
  {},
  DEFAULT_STUDIO_RULES,
  { indirectCosts: 10, taxPercent: 6 }
);
assert(shortageBom.allStockSufficient === false && shortageBom.missingMaterials.length === 1, 'Studio BOM detects material shortage accurately');

console.log('\n--- 8. WHATSAPP VALIDATION & GRANULAR RBAC MATRIX ---');

const waValid = normalizeBrWhatsapp('(11) 98765-4321');
assert(waValid.valid === true && waValid.digits === '5511987654321', `Valid BR WhatsApp normalized (got ${waValid.digits})`);
assert(normalizeBrWhatsapp('1234').valid === false, 'Short invalid phone rejected');
assert(formatWhatsappInputMask('11987654321') === '(11) 98765-4321', 'WhatsApp input mask formats 11 digits');

const adminMatrix = buildRbacPresetMatrix('admin');
assert(RBAC_MODULES.length === 13 && adminMatrix.financial.approve === true && adminMatrix.team.delete === true, 'Admin RBAC matrix grants all 13 modules');

const prodMatrix = buildRbacPresetMatrix('production');
assert(prodMatrix.production.edit === true && prodMatrix.financial.view === false && prodMatrix.settings.edit === false, 'Production RBAC matrix blocks financial and settings writes');

const stockMatrix = buildRbacPresetMatrix('stockist');
assert(stockMatrix.inventory.create === true && stockMatrix.purchases.create === true && stockMatrix.financial.view === false, 'Stockist RBAC matrix allows inventory/purchases and blocks financial');

console.log('\n--- 9. FILE UPLOAD SECURITY, GEMINI OCR SANITIZATION & ONBOARDING ---');

const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
const fakeExeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]); // MZ executable

assert(detectMimeFromMagicBytes(pngBytes) === 'image/png', 'Magic bytes detects PNG');
assert(detectMimeFromMagicBytes(jpegBytes) === 'image/jpeg', 'Magic bytes detects JPEG');
assert(detectMimeFromMagicBytes(pdfBytes) === 'application/pdf', 'Magic bytes detects PDF');
assert(detectMimeFromMagicBytes(fakeExeBytes) === null, 'Magic bytes rejects executable/unknown payload');

const pngBase64 = `data:image/png;base64,${Buffer.from(pngBytes).toString('base64')}`;
const disguisedExeBase64 = `data:image/jpeg;base64,${Buffer.from(fakeExeBytes).toString('base64')}`;
assert(
  validateBase64Upload(pngBase64, { allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES, maxBytes: 1024 }).ok === true,
  'validateBase64Upload accepts valid PNG within limit'
);
assert(
  validateBase64Upload(disguisedExeBase64, { allowedMimeTypes: ALLOWED_RECEIPT_MIME_TYPES, maxBytes: 1024 }).ok === false,
  'validateBase64Upload rejects executable disguised as image/jpeg'
);
assert(
  validateBase64Upload(pngBase64, { allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES, maxBytes: 4 }).ok === false,
  'validateBase64Upload rejects oversized base64 payload'
);

const safeName = safeStorageFilename('../../etc/passwd.png', 'image/png');
assert(safeName.endsWith('.png') && !safeName.includes('..') && !safeName.includes('/'), 'safeStorageFilename blocks path traversal');

assert(validatePublicImageField('javascript:alert(1)').ok === false, 'validatePublicImageField blocks javascript: URI');
assert(validatePublicImageField('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=').ok === false, 'validatePublicImageField blocks SVG data URI');
assert(validatePublicImageField('https://example.com/terco.png').ok === true, 'validatePublicImageField allows HTTPS image URL');
assert(validatePublicImageField(pngBase64).ok === true, 'validatePublicImageField allows valid raster data URI');

const cleanOcr = sanitizeOcrReceiptPayload({
  vendorName: 'Armarinho São José',
  date: 'invalid-date',
  totalAmount: -10,
  category: 'categoria_inventada',
  items: [
    { name: 'Pérola 8mm', quantity: 2, unit: 'pacote', unitPrice: 12.5, totalPrice: 25 },
  ],
});
assert(
  cleanOcr.category === 'materiais' &&
    cleanOcr.totalAmount === 25 &&
    /^\d{4}-\d{2}-\d{2}$/.test(cleanOcr.date) &&
    cleanOcr.items.length === 1,
  'sanitizeOcrReceiptPayload enforces schema defaults, date format, and recomputes positive total'
);

const ob0 = computeOnboardingProgress({ inventoryCount: 0, productsCount: 0, clientsCount: 0, quotesOrOrdersCount: 0 });
assert(ob0.completedCount === 0 && ob0.nextStep?.id === 'inventory' && ob0.allCompleted === false, 'Onboarding starts at step 01');
const ob1 = computeOnboardingProgress({ inventoryCount: 3, productsCount: 0, clientsCount: 0, quotesOrOrdersCount: 0 });
assert(ob1.completedCount === 1 && ob1.percent === 25 && ob1.nextStep?.id === 'products' && ob1.allCompleted === false, 'Onboarding persists after step 01 and advances next step');
const ob4 = computeOnboardingProgress({ inventoryCount: 5, productsCount: 2, clientsCount: 1, quotesOrOrdersCount: 1 });
assert(ob4.completedCount === 4 && ob4.percent === 100 && ob4.allCompleted === true && ob4.nextStep === null, 'Onboarding marks 100% complete at first quote/order');

console.log('\n--- 10. SEQUENTIAL CATEGORY SKU GENERATOR ---');

assert(getCategoryPrefix('Terços de Noiva') === 'TN', 'Prefix for Terços de Noiva is TN');
assert(getCategoryPrefix('Terços Tradicionais') === 'TT', 'Prefix for Terços Tradicionais is TT');
assert(getCategoryPrefix('Pulseiras') === 'PL', 'Prefix for Pulseiras is PL');
assert(getCategoryPrefix('Dezenas e Chaveiros') === 'DC', 'Prefix for Dezenas e Chaveiros is DC');
assert(getCategoryPrefix('Artigos Religiosos') === 'AR', 'Prefix for Artigos Religiosos is AR');
assert(getCategoryPrefix('Customizados') === 'CT', 'Prefix for Customizados is CT');
assert(getCategoryPrefix('Outros') === 'OT', 'Prefix for Outros is OT');
assert(getCategoryPrefix('Terços Infantis') === 'TI', 'Fallback initials ignore stop-words and pick TI');

assert(generateNextProductSku('Terços de Noiva', []) === 'TN-001', 'Empty list starts sequence at 001');
assert(
  generateNextProductSku('Terços de Noiva', [
    { id: '1', sku: 'TN-001' },
    { id: '2', sku: 'TN-002' },
    { id: '3', sku: 'PL-005' },
  ]) === 'TN-003',
  'Increments only matching category prefix (TN-003)'
);
assert(
  generateNextProductSku('Pulseiras', [{ id: '1', sku: 'PL-009' }]) === 'PL-010',
  'Zero-pads 010 accurately'
);
assert(generateNextProductSku('', [{ id: '1', sku: 'TN-001' }]) === '', 'Empty category returns empty SKU');

assert(getInventoryCategoryPrefix('Contas e Pérolas') === 'CP', 'Inventory prefix Contas e Pérolas is CP');
assert(getInventoryCategoryPrefix('Cristais e Pedras') === 'CR', 'Inventory prefix Cristais e Pedras is CR');
assert(getInventoryCategoryPrefix('Metais e Entremeios') === 'ME', 'Inventory prefix Metais e Entremeios is ME');
assert(getInventoryCategoryPrefix('Cruzes e Crucifixos') === 'CC', 'Inventory prefix Cruzes e Crucifixos is CC');
assert(getInventoryCategoryPrefix('Cordões e Fios') === 'CF', 'Inventory prefix Cordões e Fios is CF');
assert(getInventoryCategoryPrefix('Embalagens e Sacos') === 'ES', 'Inventory prefix Embalagens e Sacos is ES');
assert(getInventoryCategoryPrefix('Outros') === 'OT', 'Inventory prefix Outros is OT');
assert(generateNextInventoryCode('Contas e Pérolas', []) === 'CP-001', 'Inventory sequence starts at CP-001');
assert(
  generateNextInventoryCode('Contas e Pérolas', [
    { id: '1', code: 'CP-001' },
    { id: '2', code: 'CP-002' },
    { id: '3', code: 'ME-004' },
  ]) === 'CP-003',
  'Inventory increments only matching prefix (CP-003)'
);
const mergedInvCats = buildMergedInventoryCategories(['Contas e Pérolas', 'Fitas Especiais']);
assert(
  mergedInvCats.filter((c) => c === 'Contas e Pérolas').length === 1 &&
    mergedInvCats.includes('Fitas Especiais'),
  'buildMergedInventoryCategories deduplicates standard and keeps custom categories'
);

console.log('\n--- 11. STUDIO 2D SHARE LINK (?cfg=) & TEMPLATE RECONCILIATION ---');

const encodedCfg = encodeStudioConfigLink({
  templateId: 'tpl_mariano_tradicional',
  slots: {
    aveMaria: { materialId: 'ave_1' },
    paiNosso: { materialId: 'pai_1' },
    entremeio: { materialId: 'ent_1' },
    crucifixo: { materialId: 'cruz_1' },
    separador: null,
    constructionMode: 'wired',
    metalTier: 'standard',
  },
});
assert(
  encodedCfg.length > 0 && !encodedCfg.includes('+') && !encodedCfg.includes('/') && !encodedCfg.includes('='),
  'encodeStudioConfigLink outputs URL-safe base64url token'
);
const decodedCfg = decodeStudioConfigLink(encodedCfg);
assert(
  decodedCfg?.templateId === 'tpl_mariano_tradicional' &&
    decodedCfg?.slots?.aveMaria?.materialId === 'ave_1' &&
    decodedCfg?.slots?.separador === null &&
    decodedCfg?.slots?.constructionMode === 'wired',
  'decodeStudioConfigLink round-trips templateId, slots, null optionals, and mode'
);
assert(decodeStudioConfigLink('%%%invalid%%%') === null, 'decodeStudioConfigLink safely returns null on invalid token');
assert(decodeStudioConfigLink('a'.repeat(9000)) === null, 'decodeStudioConfigLink rejects oversized tokens');

const demoMatsForReconcile = [
  { id: 'ave_ok', role: 'ave_maria' as const, availableStock: 50 },
  { id: 'ave_old', role: 'ave_maria' as const, availableStock: 50 },
  { id: 'pai_ok', role: 'pai_nosso' as const, availableStock: 20 },
  { id: 'ent_ok', role: 'entremeio' as const, availableStock: 10 },
  { id: 'cruz_ok', role: 'crucifixo' as const, availableStock: 10 },
  { id: 'fio_ok', role: 'fio_corrente' as const, availableStock: 10 },
] as any;
const restrictedTpl = {
  ...tplMariano,
  allowedMaterialIds: ['ave_ok', 'pai_ok', 'ent_ok', 'cruz_ok', 'fio_ok'],
};
const reconciled = reconcileSlotsWithTemplate(
  restrictedTpl,
  {
    aveMaria: { materialId: 'ave_old' },
    paiNosso: { materialId: 'pai_ok' },
    entremeio: { materialId: 'ent_ok' },
    crucifixo: { materialId: 'cruz_ok' },
    fioCorrente: { materialId: 'fio_ok' },
    customBeadOverrides: { 'decade-0-ave-0': 'ave_old' },
  },
  demoMatsForReconcile
);
assert(
  reconciled.replacedCount === 2 &&
    reconciled.slots.aveMaria?.materialId === 'ave_ok' &&
    reconciled.slots.customBeadOverrides === undefined,
  'reconcileSlotsWithTemplate replaces disallowed materials and clears invalid overrides'
);

console.log('\n--- 12. CENTRAL DO ATELIÊ WORKFLOW TRANSITION GUARDS ---');

assert(
  Object.keys(STUDIO_REQUEST_STATUS_META).length >= 15,
  'STUDIO_REQUEST_STATUS_META defines complete workflow lifecycle including legacy statuses'
);
assert(
  validateStudioStatusTransition({}, 'precificacao_concluida').ok === false,
  'Blocks precificacao_concluida without costSnapshot'
);
assert(
  validateStudioStatusTransition(
    { costSnapshot: { finalPrice: 120 } as any },
    'precificacao_concluida'
  ).ok === true,
  'Allows precificacao_concluida when valid costSnapshot exists'
);
assert(
  validateStudioStatusTransition({}, 'orcamento_enviado').ok === false,
  'Blocks orcamento_enviado without quoteId'
);
assert(
  validateStudioStatusTransition({ quoteId: 'q_1' }, 'orcamento_enviado').ok === true,
  'Allows orcamento_enviado when quoteId exists'
);
assert(
  validateStudioStatusTransition({ quoteId: 'q_1' }, 'convertida_pedido').ok === false,
  'Blocks convertida_pedido without orderId'
);
assert(
  validateStudioStatusTransition({ quoteId: 'q_1', orderId: 'ord_1' }, 'convertida_pedido').ok === true,
  'Allows convertida_pedido when orderId exists'
);

console.log('\n--- 13. GESTÃO INTELIGENTE (ANATOMIA, DUPLICIDADE, CONSUMO, FILA, ALERTAS) ---');

const rosaryCounts = getExpectedRosaryCounts(DEFAULT_ROSARY_TEMPLATES[0]);
assert(
  rosaryCounts.totalAve === 53 && rosaryCounts.totalPai === 6 && rosaryCounts.totalBeads === 59,
  `Traditional 5-decade rosary anatomy = 53 Ave-Marias + 6 Pai-Nossos = 59 beads (got ${rosaryCounts.totalAve}/${rosaryCounts.totalPai})`
);

const dupCheck = detectDuplicateSlotSelection(
  { entremeio: { materialId: 'ent_1' }, crucifixo: { materialId: 'cruz_1' } },
  'crucifixo',
  'ent_1'
);
assert(
  dupCheck.isDuplicate === true && dupCheck.isSinglePieceWarning === true,
  'Flags single-piece duplicate when same entremeio is reused on crucifixo'
);

const compIssues = validateStudioComposition(
  DEFAULT_ROSARY_TEMPLATES[0],
  { aveMaria: { materialId: 'ave_1' } },
  []
);
assert(
  compIssues.some((i) => i.code === 'missing_required' && i.role === 'crucifixo') &&
  compIssues.some((i) => i.code === 'missing_required' && i.role === 'entremeio'),
  'Detects missing required components (crucifixo and entremeio)'
);

const intelResult = computeInventoryIntelligence(
  [
    {
      id: 'i1',
      name: 'Pérola 8mm',
      code: 'CP-001',
      category: 'Contas e Pérolas',
      description: '',
      supplier: 'Fornecedor A',
      unit: 'unidade',
      weightG: 0.5,
      quantity: 20,
      minQuantity: 10,
      unitValue: 2,
      calcMethod: 'fixed',
      notes: '',
      status: 'active',
      createdAt: '2026-10-01',
      movements: [
        { id: 'm1', date: '2026-12-01T10:00:00Z', type: 'entrada', sourceType: 'compra', amount: 100, balanceBefore: 0, balanceAfter: 100, unitValue: 2, reason: 'Compra 1' },
        { id: 'm2', date: '2026-12-16T10:00:00Z', type: 'entrada', sourceType: 'compra', amount: 50, balanceBefore: 20, balanceAfter: 70, unitValue: 2, reason: 'Compra 2' },
        { id: 'm3', date: '2026-12-20T10:00:00Z', type: 'saida', sourceType: 'pedido', amount: 60, balanceBefore: 80, balanceAfter: 20, unitValue: 2, reason: 'Pedido PED-1' },
        { id: 'm4', date: '2026-12-21T10:00:00Z', type: 'perda', sourceType: 'inventario', amount: 5, balanceBefore: 20, balanceAfter: 15, unitValue: 2, reason: 'Perda' },
      ],
    },
  ],
  '30d',
  undefined,
  undefined,
  '2026-12-30'
);
assert(intelResult.totalConsumedQty === 60 && intelResult.totalPurchasedQty === 150 && intelResult.totalLossQty === 5, 'Separates effective consumption (60) from purchases (150) and losses (5)');
assert(intelResult.rows[0].avgDaysBetweenPurchases === 15, `Computes average days between purchases = 15 (got ${intelResult.rows[0].avgDaysBetweenPurchases})`);
assert(intelResult.rows[0].abcClass === 'A' && intelResult.rows[0].sharePercent === 100, 'Assigns ABC class A and 100% share to single consumed item');

const queueOrders = sortProductionQueue(
  [
    { id: 'o_normal', orderNumber: '1', clientId: 'c', clientName: 'A', items: [], totalValue: 10, date: '2026-12-20', dueDate: '2027-01-15', status: 'received', productionProgress: 0, timeline: [], createdAt: '', priority: 'Baixa' },
    { id: 'o_overdue', orderNumber: '2', clientId: 'c', clientName: 'B', items: [], totalValue: 10, date: '2026-12-10', dueDate: '2026-12-25', status: 'received', productionProgress: 0, timeline: [], createdAt: '', priority: 'Média' },
    { id: 'o_urgent', orderNumber: '3', clientId: 'c', clientName: 'C', items: [], totalValue: 10, date: '2026-12-20', dueDate: '2027-01-05', status: 'received', productionProgress: 0, timeline: [], createdAt: '', priority: 'Urgente' },
  ],
  { todayIso: '2026-12-30' }
);
assert(queueOrders[0].id === 'o_overdue' && queueOrders[1].id === 'o_urgent', 'Production queue places overdue before urgent and low priority');
assert(
  calculateProductionQueueScore({ order: queueOrders[0], todayIso: '2026-12-30', hasMissingMaterial: true }) <
    calculateProductionQueueScore({ order: queueOrders[0], todayIso: '2026-12-30', hasMissingMaterial: false }),
  'Missing material lowers readiness score without mutating dueDate'
);

const smartAlerts = evaluateSmartAlerts(
  [{ id: 'm0', name: 'Cruz', code: 'CC-1', category: 'Cruzes', description: '', supplier: '', unit: 'un', weightG: 1, quantity: 0, minQuantity: 5, unitValue: 1, calcMethod: 'fixed', notes: '', status: 'active', createdAt: '' }],
  [{ id: 'o1', orderNumber: 'PED-99', clientId: 'c', clientName: 'X', items: [], totalValue: 50, date: '2026-12-20', dueDate: '2026-12-31', status: 'production', productionProgress: 40, statusChangedAt: '2026-12-20', timeline: [], createdAt: '' }],
  [{ id: 'q1', clientId: 'c', clientName: 'Y', items: [], subtotal: 50, discount: 0, shipping: 0, total: 50, status: 'sent', date: '2026-12-20', validUntil: '2026-12-31', createdAt: '' }],
  { todayIso: '2026-12-30', pausedOrderIds: ['o1'] }
);
assert(
  smartAlerts.some((a) => a.category === 'critical_stock') &&
  smartAlerts.some((a) => a.category === 'due_soon') &&
  smartAlerts.some((a) => a.category === 'stalled_order') &&
  smartAlerts.some((a) => a.category === 'quote_expiring') &&
  smartAlerts.some((a) => a.category === 'paused_production'),
  'Smart alert engine detects critical stock, due soon, stalled order, expiring quote, and paused production'
);

console.log(`\n--- 14. FINANCIAL CONTROLLERSHIP ENGINE (WALLET, DRE, ANTI-DUPLICATION, CASHFLOW) ---`);

const finCats = getDefaultFinancialCategories('t1');
const finSettings = {
  ...getDefaultFinancialSettings(),
  plannedMonthlyProLabore: 2000,
  proLaboreChargesPercent: 10,
  workingCapitalReserve: 500,
};

const periodDec = resolvePeriodRange('current_month', undefined, undefined, '2026-12-15');
assert(
  periodDec.startDate === '2026-12-01' &&
    periodDec.endDate === '2026-12-31' &&
    periodDec.prevStartDate === '2026-11-01' &&
    periodDec.prevEndDate === '2026-11-30',
  'resolvePeriodRange current_month resolves Dec and previous Nov accurately'
);

const periodQ = resolvePeriodRange('quarter', undefined, undefined, '2026-12-15');
assert(
  periodQ.startDate === '2026-10-01' &&
    periodQ.endDate === '2026-12-31' &&
    periodQ.prevStartDate === '2026-07-01' &&
    periodQ.prevEndDate === '2026-09-30',
  'resolvePeriodRange quarter resolves Q4 and previous Q3 accurately'
);

const walletTest = computeWalletSummary({
  accounts: [
    { id: 'acc_1', name: 'Caixa', type: 'cash', initialBalance: 1000, initialBalanceDate: '2026-12-01', isActive: true, createdAt: '' },
    { id: 'acc_2', name: 'Banco', type: 'checking', initialBalance: 500, initialBalanceDate: '2026-12-01', isActive: true, createdAt: '' },
  ],
  transactions: [
    { id: 't_in', type: 'income', category: 'Venda de Terço', contactName: 'Maria', value: 400, date: '2026-12-05', paymentMethod: 'pix', accountId: 'acc_2', createdAt: '' },
    // Paired internal transfer of R$ 300 from Caixa -> Banco
    { id: 'trf_out', type: 'expense', isTransfer: true, transferGroupId: 'g1', category: 'Transferência entre Contas', contactName: 'Banco', value: 300, date: '2026-12-06', paymentMethod: 'bank_transfer', accountId: 'acc_1', destinationAccountId: 'acc_2', createdAt: '' },
    { id: 'trf_in', type: 'income', isTransfer: true, transferGroupId: 'g1', category: 'Transferência entre Contas', contactName: 'Caixa', value: 300, date: '2026-12-06', paymentMethod: 'bank_transfer', accountId: 'acc_2', destinationAccountId: 'acc_1', createdAt: '' },
    // Reversed transaction must be ignored
    { id: 't_rev', type: 'expense', status: 'reversed', category: 'Aluguel', contactName: 'X', value: 999, date: '2026-12-07', paymentMethod: 'pix', accountId: 'acc_2', createdAt: '' },
  ],
  payables: [
    { id: 'p_ov', description: 'Fornecedor', supplierName: 'A', category: 'Energia elétrica', issueDate: '2026-11-01', dueDate: '2026-12-10', amount: 200, paidAmount: 0, installmentNumber: 1, totalInstallments: 1, status: 'pending', createdAt: '' },
  ],
  receivables: [
    { id: 'r_open', description: 'Pedido 1', clientName: 'João', category: 'Venda de Produtos', issueDate: '2026-12-10', dueDate: '2026-12-28', amount: 1000, receivedAmount: 0, installmentNumber: 1, totalInstallments: 1, status: 'pending', createdAt: '' },
  ],
  financialSettings: finSettings,
  ownerDraws: [],
  todayIso: '2026-12-15',
});

const caixaBal = walletTest.accounts.find((a) => a.accountId === 'acc_1')?.currentBalance;
const bancoBal = walletTest.accounts.find((a) => a.accountId === 'acc_2')?.currentBalance;
assert(caixaBal === 700 && bancoBal === 1200, `Internal transfer moves Caixa 1000->700 and Banco 500->1200 (got ${caixaBal}, ${bancoBal})`);
assert(walletTest.recordedBalance === 1900 && walletTest.availableBalance === 1900, `Consolidated available cash ignores pending R$1000 receivable and reversed tx (got ${walletTest.availableBalance})`);
assert(walletTest.totalInflows === 400 && walletTest.totalOutflows === 0, `Internal transfers excluded from inflow/outflow totals (got ${walletTest.totalInflows}/${walletTest.totalOutflows})`);
assert(walletTest.projectedBalance === 2700, `Projected balance = 1900 + 1000 - 200 = 2700 (got ${walletTest.projectedBalance})`);

const dreTest = computeManagerialDre({
  orders: [
    {
      id: 'ord_d1',
      orderNumber: 'PED-2026-0001',
      originQuoteId: 'q_d1',
      clientId: 'c1',
      clientName: 'Paróquia',
      items: [{ productId: 'prod_d1', productName: 'Terço', quantity: 2, price: 250, total: 500 }],
      totalValue: 450,
      date: '2026-12-05',
      dueDate: '2026-12-20',
      status: 'production',
      productionProgress: 50,
      timeline: [],
      createdAt: '',
    },
  ],
  quotes: [
    { id: 'q_d1', clientId: 'c1', clientName: 'Paróquia', items: [], subtotal: 500, discount: 50, shipping: 0, total: 450, status: 'converted', date: '2026-12-04', createdAt: '' },
  ],
  products: [
    { id: 'prod_d1', name: 'Terço', category: 'Terços', sku: 'TR-1', description: '', image: '', productionTimeMin: 30, finalWeightG: 20, sellingPrice: 250, composition: [{ materialId: 'mat_d1', quantity: 10, cost: 50 }], status: 'active', createdAt: '' },
  ],
  inventory: [
    { id: 'mat_d1', name: 'Pérola', code: 'CP-1', category: 'Contas', description: '', supplier: '', unit: 'un', weightG: 1, quantity: 50, minQuantity: 10, unitValue: 5, calcMethod: 'fixed', notes: '', status: 'active', createdAt: '' },
  ],
  receivables: [],
  transactions: [
    // Stock purchase must NOT be double-deducted when BOM cost already covers period orders
    { id: 'tx_buy', type: 'expense', category: 'Compra de Materiais', contactName: 'Forn', value: 300, date: '2026-12-02', paymentMethod: 'pix', createdAt: '' },
    // Operating expense
    { id: 'tx_ind', type: 'expense', category: 'Energia elétrica', contactName: 'Cemig', value: 50, date: '2026-12-08', paymentMethod: 'pix', createdAt: '' },
    // Profit distribution must NOT reduce operating result
    { id: 'tx_pd', type: 'expense', movementKind: 'profit_distribution', category: 'Distribuição de lucros', categoryGroup: 'profit_distribution', contactName: 'Sócio', value: 200, date: '2026-12-10', paymentMethod: 'pix', createdAt: '' },
    // Financial fee
    { id: 'tx_fin', type: 'expense', category: 'Taxas de cartão', contactName: 'Stone', value: 20, date: '2026-12-09', paymentMethod: 'pix', createdAt: '' },
  ],
  categories: finCats,
  lossRecords: [],
  ownerDraws: [],
  startDate: '2026-12-01',
  endDate: '2026-12-31',
});

assert(dreTest.lines.length === 10, 'DRE returns exact 10 hierarchical lines');
assert(dreTest.grossBilling === 500 && dreTest.discountsAndCancels === 50 && dreTest.netRevenue === 450, `DRE net revenue 500-50=450 (got ${dreTest.netRevenue})`);
assert(dreTest.directCosts === 100, `DRE avoids double-deducting R$300 stock purchase over R$100 BOM (got ${dreTest.directCosts})`);
assert(dreTest.grossProfit === 350, `DRE gross profit = 450 - 100 = 350 (got ${dreTest.grossProfit})`);
assert(dreTest.operatingResult === 300, `DRE operating result excludes R$200 profit distribution (got ${dreTest.operatingResult})`);
assert(dreTest.netResult === 280, `DRE net result = 300 - 20 = 280 (got ${dreTest.netResult})`);
assert(dreTest.nonOperatingDraws.profitDistribution === 200, 'DRE tracks profit distribution separately below net result');

const proLabTest = computeProLaboreAnalysis({
  draws: [{ id: 'd1', kind: 'pro_labore', month: '2026-12', amount: 500, chargesAmount: 50, date: '2026-12-05', status: 'paid', createdAt: '' }],
  financialSettings: finSettings,
  walletSummary: walletTest,
  payables: [
    { id: 'p_ov', description: 'Fornecedor', supplierName: 'A', category: 'Energia elétrica', issueDate: '2026-11-01', dueDate: '2026-12-10', amount: 200, paidAmount: 0, installmentNumber: 1, totalInstallments: 1, status: 'pending', createdAt: '' },
  ],
  month: '2026-12',
  todayIso: '2026-12-15',
});
assert(proLabTest.pendingProLabore === 1500, `Pending pro-labore = 2000 - 500 = 1500 (got ${proLabTest.pendingProLabore})`);
assert(proLabTest.maxSafeWithdrawal === 1200, `Safe withdrawal = 1900 - 200 - 500 = 1200 (got ${proLabTest.maxSafeWithdrawal})`);
assert(proLabTest.isProLaboreSafe === false, 'Flags pro-labore unsafe when pending (1500) > safe ceiling (1200)');

const cfSeries = computeCashFlowSeries({
  granularity: 'monthly',
  accounts: [{ id: 'a1', name: 'Caixa', type: 'cash', initialBalance: 100, initialBalanceDate: '2026-12-01', isActive: true, createdAt: '' }],
  transactions: [],
  payables: [{ id: 'p1', description: 'Aluguel', supplierName: 'Imob', category: 'Aluguel', issueDate: '2026-12-01', dueDate: '2026-12-20', amount: 500, paidAmount: 0, installmentNumber: 1, totalInstallments: 1, status: 'pending', createdAt: '' }],
  receivables: [],
  todayIso: '2026-12-15',
});
assert(cfSeries.some((b) => b.isNegativeProjected), 'Cash flow flags projected negative balance period');

const overviewForAlerts = computeFinancialOverview({
  period: periodDec,
  accounts: [{ id: 'a1', name: 'Caixa', type: 'cash', initialBalance: 100, initialBalanceDate: '2026-12-01', isActive: true, createdAt: '' }],
  categories: finCats,
  transactions: [],
  payables: [{ id: 'p1', description: 'Atrasada', supplierName: 'F', category: 'Aluguel', issueDate: '2026-11-01', dueDate: '2026-12-01', amount: 500, paidAmount: 0, installmentNumber: 1, totalInstallments: 1, status: 'pending', createdAt: '' }],
  receivables: [],
  orders: [],
  quotes: [],
  products: [],
  inventory: [],
  lossRecords: [],
  ownerDraws: [],
  settings: { companyName: '', logo: '', slogan: '', razaoSocial: '', nomeFantasia: '', cnpj: '', inscricaoEstadual: '', address: '', phone: '', whatsapp: '', email: '', website: '', socialMedia: '', favicon: '', userPhoto: '', userName: '', userRole: '', userEmail: '', userPhone: '', userLanguage: 'pt-BR', userTimezone: 'GMT-3', laborHourlyRate: 30, indirectCosts: 0, defaultMarginPercent: 50, minMarginPercent: 30, idealMarginPercent: 50, taxPercent: 0, commissionPercent: 0, defaultDiscountPercent: 0, theme: 'light', primaryColor: '#2D5BE3', cardStyle: 'modern', borderRadius: '16px', shadowStyle: 'soft', density: 'normal', typography: 'Inter', dashboardLayout: 'grid', docLogo: '', docHeader: '', docFooter: '', docFinalMessage: '', docSignature: '', docNotes: '', backupFrequency: 'weekly', currencyFormat: 'BRL', dateFormat: 'DD/MM/YYYY', autoNumberingPattern: 'PED-YYYY-XXXX', notificationsEnabled: true },
  financialSettings: finSettings,
  todayIso: '2026-12-15',
});
const finAlerts = evaluateFinancialAlerts({
  overview: overviewForAlerts,
  payables: [{ id: 'p1', description: 'Atrasada', supplierName: 'F', category: 'Aluguel', issueDate: '2026-11-01', dueDate: '2026-12-01', amount: 500, paidAmount: 0, installmentNumber: 1, totalInstallments: 1, status: 'pending', createdAt: '' }],
  receivables: [],
  transactions: [],
  categories: finCats,
  financialSettings: finSettings,
  cashFlowMonthly: cfSeries,
  todayIso: '2026-12-15',
});
assert(
  finAlerts.some((a) => a.id === 'fin_overdue_payables') &&
    finAlerts.some((a) => a.id === 'fin_insufficient_cash') &&
    finAlerts.some((a) => a.id === 'fin_prolabore_unsafe'),
  'Financial alert engine flags overdue payable, insufficient cash projection, and unsafe pro-labore'
);

console.log('\n--- 15. SEBRAE PRICING AUDIT & GROSS-UP VALIDATION ---');

// 15.1 Classic SEBRAE textbook case: Cost=30, Fees=20%, TargetMargin=30% -> Divisor=0.50, Price=60, Tax=12, Profit=18
const sebraeCase = calculateOfficialProductPrice({
  manufacturingCost: 30,
  allocatedFixedCosts: 0,
  variableTaxesPercent: 20,
  targetMarginPercent: 30,
});
assert(sebraeCase.isValid === true, 'SEBRAE textbook case is valid');
assert(sebraeCase.markupDivisor === 0.5, `SEBRAE markup divisor = 0.5 (got ${sebraeCase.markupDivisor})`);
assert(sebraeCase.suggestedPrice === 60, `SEBRAE suggested price = 60.00 (got ${sebraeCase.suggestedPrice})`);
assert(sebraeCase.variableTaxesAmount === 12, `SEBRAE fee on selling price = 12.00 (got ${sebraeCase.variableTaxesAmount})`);
assert(sebraeCase.estimatedNetProfit === 18, `SEBRAE net profit = 18.00 (30% of 60) (got ${sebraeCase.estimatedNetProfit})`);
assert(sebraeCase.markupMultiplier === 2, `SEBRAE markup multiplier = 2.00x (got ${sebraeCase.markupMultiplier})`);
assert(sebraeCase.markupPercent === 100, `SEBRAE markup % = 100% (got ${sebraeCase.markupPercent})`);

// 15.2 Marketplace gross-up case: Cost=50, Deductions=(16+3+6+10)=35%, Margin=15% -> Price=100, Tax=35, Profit=15
const mktGrossUp = calculateOfficialProductPrice({
  manufacturingCost: 50,
  allocatedFixedCosts: 0,
  variableTaxesPercent: 35,
  targetMarginPercent: 15,
});
assert(mktGrossUp.suggestedPrice === 100, `Marketplace gross-up price = 100.00 (got ${mktGrossUp.suggestedPrice})`);
assert(mktGrossUp.variableTaxesAmount === 35, `Marketplace gross-up fees = 35.00 (got ${mktGrossUp.variableTaxesAmount})`);
assert(mktGrossUp.estimatedNetProfit === 15, `Marketplace gross-up profit = 15.00 (got ${mktGrossUp.estimatedNetProfit})`);

// 15.3 Monotonicity test across 68% -> 70% -> 95% -> 99% -> 100% (fixes old 85% drop bug!)
const baseTestProd: any = {
  composition: [],
  lossPercent: 0,
  productionTimeMin: 60,
  laborHourlyRate: 50,
  costEmbalagem: 0,
  costEnergia: 0,
  costFerramentas: 0,
  costOperacional: 0,
  paymentVariations: [{ methodId: 'marketplace', price: 0, feePercent: 16 }],
};
const bd68 = calculateProductCostBreakdown({ ...baseTestProd, targetMarginPercent: 68 }, []);
const bd70 = calculateProductCostBreakdown({ ...baseTestProd, targetMarginPercent: 70 }, []);
const bd95 = calculateProductCostBreakdown({ ...baseTestProd, targetMarginPercent: 95 }, []);
const bd99 = calculateProductCostBreakdown({ ...baseTestProd, targetMarginPercent: 99 }, []);
const mkt68 = bd68.paymentVariations.find((v) => v.methodId === 'marketplace')!;
const mkt70 = bd70.paymentVariations.find((v) => v.methodId === 'marketplace')!;
const mkt95 = bd95.paymentVariations.find((v) => v.methodId === 'marketplace')!;
const mkt99 = bd99.paymentVariations.find((v) => v.methodId === 'marketplace')!;
assert(
  mkt70.suggestedPrice > mkt68.suggestedPrice &&
    mkt95.suggestedPrice >= mkt70.suggestedPrice &&
    mkt99.suggestedPrice >= mkt95.suggestedPrice,
  `Pricing is monotonic across high margins (68%=${mkt68.suggestedPrice}, 70%=${mkt70.suggestedPrice}, 95%=${mkt95.suggestedPrice}, 99%=${mkt99.suggestedPrice})`
);

// 15.4 Tax strictly charged on selling price (appliedPrice), NOT cost
const bdFeeCheck = calculateProductCostBreakdown(
  {
    ...baseTestProd,
    sellingPrice: 100,
    targetMarginPercent: 50,
    paymentVariations: [{ methodId: 'marketplace', price: 125, feePercent: 20 }],
  },
  []
);
const mktFeeCheck = bdFeeCheck.paymentVariations.find((v) => v.methodId === 'marketplace')!;
assert(mktFeeCheck.taxCost === 25, `Fee calculated on selling price R$125 * 20% = 25.00 (got ${mktFeeCheck.taxCost})`);
assert(mktFeeCheck.netProfit === 50, `Net profit after R$50 cost + R$25 fee = 50.00 (got ${mktFeeCheck.netProfit})`);

// 15.5 Pix fee NOT double-charged when passing on to Marketplace
const bdNoDouble = calculateProductCostBreakdown(
  {
    ...baseTestProd,
    sellingPrice: 106.38, // Net revenue = 106.38 * 0.94 = 99.9972 -> ~100.00
    targetMarginPercent: 50,
  },
  [],
  { taxPercent: 6 } as any
);
const mktNoDouble = bdNoDouble.paymentVariations.find((v) => v.methodId === 'marketplace')!;
assert(
  Math.abs(mktNoDouble.appliedPrice - 119.04) <= 0.05,
  `Marketplace pass-on preserves Pix net revenue without double-charging 6% Pix fee (got ${mktNoDouble.appliedPrice})`
);

// 15.6 Margin ceiling >= 99.9% never returns NaN/Infinity or drops below 95% price
const ceil95 = calculateOfficialProductPrice({ manufacturingCost: 50, variableTaxesPercent: 0, targetMarginPercent: 95 });
const ceil100 = calculateOfficialProductPrice({ manufacturingCost: 50, variableTaxesPercent: 0, targetMarginPercent: 100 });
assert(
  !ceil100.isValid &&
    Number.isFinite(ceil100.suggestedPrice) &&
    ceil100.suggestedPrice >= ceil95.suggestedPrice,
  `100% margin triggers warning and stays finite >= 95% price (95%=${ceil95.suggestedPrice}, 100%=${ceil100.suggestedPrice})`
);

console.log('\n--- 16. STUDIO SYNC, AM/PN REUSE & NEW MATERIALS ---');

const mintBeadItem = {
  id: 'cp_001',
  code: 'CP-001',
  name: 'Bola Lisa Leitosa - verde menta',
  category: 'Contas e Pérolas',
  description: '',
  supplier: '',
  unit: 'unidade',
  stockUnit: 'unidade',
  consumptionUnit: 'unidade',
  conversionFactor: 1,
  weightG: 0.4,
  quantity: 882,
  minQuantity: 10,
  unitValue: 0.5,
  calcMethod: 'fixed' as const,
  notes: '',
  status: 'active' as const,
  imageUrl: 'https://example.com/mint.jpg',
  createdAt: '',
};
const mintSynced = buildStudioCatalogMaterial(
  mintBeadItem,
  {
    inventoryId: 'cp_001',
    enabled: true,
    role: 'ave_maria',
    displayName: 'Bola Lisa Leitosa - verde menta',
    colorName: 'Verde Menta',
    hexColor: '#E0FDCE',
    finish: 'perola',
    beadSizeMm: 8,
    shape: 'sphere',
    useSolidColor: true,
    updatedAt: '',
  },
  882,
  DEFAULT_STUDIO_RULES
);
assert(
  mintSynced.useSolidColor === true &&
    mintSynced.hexColor === '#E0FDCE' &&
    mintSynced.colorName === 'Verde Menta',
  'Studio catalog preserves explicit solid color mode, hex, and colorName over inferred photo/Verde Esmeralda'
);
assert(
  materialSupportsRole(mintSynced, 'ave_maria') && materialSupportsRole(mintSynced, 'pai_nosso'),
  'Bead defaults to AM + PN dual-role reuse when allowedRoles is omitted'
);
assert(
  getMaterialAllowedRoles({ role: 'ave_maria', allowedRoles: ['ave_maria'] }).length === 1 &&
    !materialSupportsRole({ role: 'ave_maria', allowedRoles: ['ave_maria'] }, 'pai_nosso'),
  'Explicit allowedRoles restricts bead to only AM when configured'
);

const mkInv = (name: string) => ({ ...mintBeadItem, id: name, name, imageUrl: '' });
assert(inferMaterialFinish(mkInv('Fio Encerado Preto'), 'fio_corrente') === 'fio_encerado', 'Infers Fio Encerado finish');
assert(inferMaterialFinish(mkInv('Fio Torcido Dourado'), 'fio_corrente') === 'fio_torcido', 'Infers Fio Torcido finish');
assert(inferComponentRole(mkInv('Contra pino 20mm dourado')) === 'contra_pino', 'Infers Contra pino role');
assert(inferComponentRole(mkInv('Tulipa floral 8mm')) === 'tulipa', 'Infers Tulipa role');
assert(inferComponentRole(mkInv('Passante trabalhado')) === 'passante', 'Infers Passante role');
assert(inferBeadShape(mkInv('Tulipa floral'), 'tulipa') === 'tulipa', 'Infers Tulipa shape');
assert(inferBeadShape(mkInv('Passante'), 'passante') === 'passante', 'Infers Passante shape');
assert(inferBeadShape(mkInv('Contra pino'), 'contra_pino') === 'eye_pin', 'Infers Contra pino shape');

const extEncoded = encodeStudioConfigLink({
  templateId: 'tpl_mariano_tradicional',
  slots: {
    aveMaria: { materialId: 'ave_1' },
    paiNosso: { materialId: 'ave_1' },
    tulipa: { materialId: 'tul_1' },
    passante: { materialId: 'pas_1' },
    contraPino: { materialId: 'cp_1' },
    decadeOverrides: { 0: { aveMariaMaterialId: 'ave_2' } },
  },
});
const extDecoded = decodeStudioConfigLink(extEncoded);
assert(
  extDecoded?.slots?.tulipa?.materialId === 'tul_1' &&
    extDecoded?.slots?.passante?.materialId === 'pas_1' &&
    extDecoded?.slots?.contraPino?.materialId === 'cp_1' &&
    extDecoded?.slots?.decadeOverrides?.[0]?.aveMariaMaterialId === 'ave_2',
  'shareConfig round-trips tulipa, passante, contraPino, and decadeOverrides'
);

const newMatsBomInv = new Map<string, any>([
  ...mockInv.entries(),
  ['tul_1', { id: 'tul_1', name: 'Tulipa Ouro', code: 'TL-1', unit: 'unidade', stockUnit: 'unidade', unitValue: 1, weightG: 0.2, quantity: 50 }],
  ['pas_1', { id: 'pas_1', name: 'Passante Ouro', code: 'PS-1', unit: 'unidade', stockUnit: 'unidade', unitValue: 2, weightG: 0.5, quantity: 20 }],
  ['cp_1', { id: 'cp_1', name: 'Contra Pino Ouro', code: 'CP-1', unit: 'unidade', stockUnit: 'unidade', unitValue: 0.3, weightG: 0.1, quantity: 100 }],
]);
const newMatsBom = calculateCreationBom(
  tplMariano,
  {
    aveMaria: { materialId: 'ave_1' },
    paiNosso: { materialId: 'ave_1' },
    entremeio: { materialId: 'ent_1' },
    crucifixo: { materialId: 'cruz_1' },
    fioCorrente: { materialId: 'fio_1' },
    tulipa: { materialId: 'tul_1' },
    passante: { materialId: 'pas_1' },
    contraPino: { materialId: 'cp_1' },
  },
  newMatsBomInv,
  new Map([['ave_1', 100], ['ent_1', 5], ['cruz_1', 5], ['fio_1', 10], ['tul_1', 50], ['pas_1', 20], ['cp_1', 100]]),
  {},
  DEFAULT_STUDIO_RULES
);
assert(
  newMatsBom.bom.some((b) => b.role === 'tulipa' && b.quantity === 12) &&
    newMatsBom.bom.some((b) => b.role === 'passante' && b.quantity === 6) &&
    newMatsBom.bom.some((b) => b.role === 'contra_pino' && b.quantity === 59),
  'BOM includes exact quantities for tulipa (12), passante (6), and contra_pino (59) on 5-decade rosary'
);

console.log(`\n========================================`);
console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
console.log(`========================================\n`);

if (failed > 0) {
  process.exit(1);
}
