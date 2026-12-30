import { InventoryItem, Product, ProductPaymentVariation, SystemSettings } from '../types/erp';

export interface CostBreakdownResult {
  materialsCost: number;
  materialsList: Array<{
    materialId: string;
    name: string;
    unit: string;
    unitValue: number;
    quantity: number;
    totalCost: number;
  }>;
  lossPercent: number;
  lossCost: number;
  laborTimeMin: number;
  laborHourlyRate: number;
  laborCost: number;
  costEmbalagem: number;
  costEnergia: number;
  costFerramentas: number;
  costOperacional: number;
  indirectCostsTotal: number;
  totalBaseCost: number;
  targetMarginPercent: number;
  markupDivisor: number;
  markupMultiplier: number;
  markupPercent: number;
  paymentVariations: Array<{
    methodId: string;
    methodLabel: string;
    feePercent: number;
    suggestedPrice: number;
    appliedPrice: number;
    taxCost: number;
    totalCostWithTax: number;
    netProfit: number;
    marginPercent: number;
    markupDivisor: number;
    markupMultiplier: number;
  }>;
}

export function calculateProductCostBreakdown(
  product: Partial<Product>,
  inventory: InventoryItem[],
  settings?: SystemSettings
): CostBreakdownResult {
  const defaultLaborRate = settings?.laborHourlyRate ?? 30;
  const defaultMargin = settings?.defaultMarginPercent ?? 50;

  // 1. Materials Composition
  const composition = product.composition || [];
  const materialsList = composition.map(c => {
    const mat = inventory.find(i => i.id === c.materialId);
    const unitVal = mat ? mat.unitValue : 0;
    const name = mat ? mat.name : 'Insumo indisponível';
    const unit = mat ? mat.unit : 'unid';
    const totalCost = Number((c.quantity * unitVal).toFixed(2));
    return {
      materialId: c.materialId,
      name,
      unit,
      unitValue: unitVal,
      quantity: c.quantity,
      totalCost
    };
  });

  const materialsCost = materialsList.reduce((acc, item) => acc + item.totalCost, 0);

  // 2. Loss cost (+ Perda %)
  const lossPercent = product.lossPercent !== undefined ? product.lossPercent : 5;
  const lossCost = materialsCost * (lossPercent / 100);

  // 3. Labor Cost
  const laborTimeMin = product.productionTimeMin || 20;
  const laborHourlyRate = product.laborHourlyRate !== undefined ? product.laborHourlyRate : defaultLaborRate;
  const laborCost = (laborTimeMin / 60) * laborHourlyRate;

  // 4. Indirect Costs
  const costEmbalagem = product.costEmbalagem !== undefined ? product.costEmbalagem : 2.5;
  const costEnergia = product.costEnergia !== undefined ? product.costEnergia : 1.0;
  const costFerramentas = product.costFerramentas !== undefined ? product.costFerramentas : 0.5;
  const costOperacional = product.costOperacional !== undefined ? product.costOperacional : 2.0;
  const indirectCostsTotal = costEmbalagem + costEnergia + costFerramentas + costOperacional;

  // 5. Total Base Production Cost (Custo Total Real)
  const totalBaseCost = materialsCost + lossCost + laborCost + indirectCostsTotal;

  // 6. Target Margin % / Markup
  const targetMarginPercent = product.targetMarginPercent !== undefined ? product.targetMarginPercent : defaultMargin;
  const targetMarginFrac = Math.max(0, targetMarginPercent / 100);

  // 7. Payment Methods Tax profiles
  const methodProfiles = [
    { id: 'pix', label: 'Pix / Dinheiro (À Vista)', defaultFee: settings?.taxPercent ?? 0 },
    { id: 'card_1x', label: 'Cartão de Crédito (1x à Vista)', defaultFee: 3.5 },
    { id: 'card_12x', label: 'Cartão Parcelado (12x Sem Juros)', defaultFee: 12.0 },
    { id: 'marketplace', label: 'Marketplace / Shopee / E-commerce', defaultFee: 16.0 }
  ];

  const basePrice = product.sellingPrice || 0;

  const paymentVariations = methodProfiles.map(m => {
    // Check if custom variation was saved
    const savedVar = product.paymentVariations?.find(v => v.methodId === m.id);
    const feePercent = savedVar ? savedVar.feePercent : m.defaultFee;
    const feeFrac = Math.max(0, Math.min(0.99, feePercent / 100));

    // SEBRAE Official Markup Divisor / Gross-Up formula:
    // Price = TotalCost / (1 - (Fee% + TargetMargin%))
    // Continuous floor at 0.01 (100x cap) prevents both division by zero and price drops at high margins.
    const rawDivisor = 1 - (feeFrac + targetMarginFrac);
    const markupDivisor = Number(Math.max(0.01, rawDivisor).toFixed(4));
    let suggestedPrice = totalBaseCost / Math.max(0.01, rawDivisor);

    if (isNaN(suggestedPrice) || suggestedPrice < 0) {
      suggestedPrice = 0;
    }
    suggestedPrice = Number(suggestedPrice.toFixed(2));
    const markupMultiplier = totalBaseCost > 0
      ? Number((suggestedPrice / totalBaseCost).toFixed(2))
      : 0;

    // Applied price for this payment method
    let appliedPrice = savedVar ? savedVar.price : 0;
    if (appliedPrice <= 0) {
      if (m.id === 'pix' && basePrice > 0) {
        appliedPrice = basePrice;
      } else if (basePrice > 0) {
        // Protect exact Pix net revenue against intermediary gateway fee without double-charging Pix fee
        const pixFeeFrac = Math.max(0, Math.min(0.99, (settings?.taxPercent ?? 0) / 100));
        const pixNetRevenue = basePrice * (1 - pixFeeFrac);
        appliedPrice = Number((pixNetRevenue / Math.max(0.01, 1 - feeFrac)).toFixed(2));
      } else {
        appliedPrice = suggestedPrice;
      }
    }

    // Intermediary fee is ALWAYS assessed on the gross selling price charged to customer
    const taxCost = Number((appliedPrice * feeFrac).toFixed(2));
    const totalCostWithTax = Number((totalBaseCost + taxCost).toFixed(2));
    const netProfit = Number((appliedPrice - totalCostWithTax).toFixed(2));
    const marginPercent = appliedPrice > 0 ? Number(((netProfit / appliedPrice) * 100).toFixed(1)) : 0;

    return {
      methodId: m.id,
      methodLabel: m.label,
      feePercent,
      suggestedPrice,
      appliedPrice,
      taxCost,
      totalCostWithTax,
      netProfit,
      marginPercent,
      markupDivisor,
      markupMultiplier,
    };
  });

  const basePixFeeFrac = Math.max(0, Math.min(0.99, (settings?.taxPercent ?? 0) / 100));
  const baseDivisor = Math.max(0.01, 1 - (basePixFeeFrac + targetMarginFrac));
  const baseSuggested = totalBaseCost / baseDivisor;
  const markupMultiplier = totalBaseCost > 0 ? Number((baseSuggested / totalBaseCost).toFixed(2)) : 0;
  const markupPercent = totalBaseCost > 0 ? Number((((baseSuggested - totalBaseCost) / totalBaseCost) * 100).toFixed(1)) : 0;

  return {
    materialsCost,
    materialsList,
    lossPercent,
    lossCost,
    laborTimeMin,
    laborHourlyRate,
    laborCost,
    costEmbalagem,
    costEnergia,
    costFerramentas,
    costOperacional,
    indirectCostsTotal,
    totalBaseCost,
    targetMarginPercent,
    markupDivisor: Number(baseDivisor.toFixed(4)),
    markupMultiplier,
    markupPercent,
    paymentVariations
  };
}
