import React, { useState, useEffect, useMemo } from 'react';
import { useDb } from '../context/DbContext';
import { useSubscription } from '../hooks/useSubscription';
import { Product, ProductPaymentVariation } from '../types/erp';
import type { StudioCostSnapshot, StudioRequest } from '../types/studio';
import { calculateProductCostBreakdown } from '../utils/pricing';
import { calculateOfficialProductPrice } from '../utils/costing';
import { roundCurrency } from '../utils/finance';
import { getChartPalette } from '../utils/theme';
import { safeStorage } from '../utils/storage';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import { HelpHint } from './ui/HelpHint';
import {
  DollarSign,
  RefreshCw,
  Calculator,
  Settings,
  CheckCircle2,
  Sliders,
  Layers,
  Info,
  CreditCard,
  ShieldCheck,
  Clock,
  Package,
  Percent,
  Check,
  ArrowLeft,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { toast } from './Toast';
import {
  Button,
  Card,
  Alert,
  Badge,
  VaultHeader,
  VaultKpiSparkCard,
  VaultKpiGaugeCard,
  MotionReveal,
} from './ui';

interface PricingViewProps {
  onNavigate?: (view: string, params?: Record<string, any>) => void;
  initialStudioRequest?: StudioRequest;
  onClearStudioRequest?: () => void;
}

export const PricingView: React.FC<PricingViewProps> = ({
  onNavigate,
  initialStudioRequest,
  onClearStudioRequest,
}) => {
  const { products, inventory, settings, updateProduct, addProduct, updateSettings, currentTenant } = useDb();
  const { isExpired } = useSubscription();
  const [activeStudioReq, setActiveStudioReq] = useState<StudioRequest | null>(initialStudioRequest || null);
  const [savingStudioPricing, setSavingStudioPricing] = useState(false);

  const chartColors = useMemo(
    () =>
      getChartPalette({
        primaryColor: settings.primaryColor,
        secondaryColor: settings.secondaryColor,
        accentColor: settings.accentColor,
      }),
    [settings.primaryColor, settings.secondaryColor, settings.accentColor]
  );

  // Selected existing product to clone or edit
  const [selectedProductId, setSelectedProductId] = useState('');

  // Basic Product Details
  const [prodName, setProdName] = useState('Novo Terço Customizado');
  const [prodCategory, setProdCategory] = useState('Terços de Noiva');
  const [prodSku, setProdSku] = useState('SKU-' + Math.floor(100000 + Math.random() * 900000));
  const [prodDescription, setProdDescription] = useState(
    'Produto precificado pelo Motor de Precificação'
  );

  // Materials Composition
  const [selectedInsumos, setSelectedInsumos] = useState<
    Array<{ materialId: string; quantity: number }>
  >([]);

  // Production Time & Labor Rate
  const [laborTimeInput, setLaborTimeInput] = useState<string>('45');
  const [laborTimeUnit, setLaborTimeUnit] = useState<'min' | 'h'>('min');
  const [laborHourlyRate, setLaborHourlyRate] = useState<number>(30);

  // Loss % and Indirect Costs
  const [lossPercent, setLossPercent] = useState<number>(5);
  const [costEmbalagem, setCostEmbalagem] = useState<number>(2.5);
  const [costEnergia, setCostEnergia] = useState<number>(1.0);
  const [costFerramentas, setCostFerramentas] = useState<number>(0.5);
  const [costOperacional, setCostOperacional] = useState<number>(2.0);

  // Margins
  const [minMargin, setMinMargin] = useState<number>(30);
  const [idealMargin, setIdealMargin] = useState<number>(50);
  const [targetMarginPercent, setTargetMarginPercent] = useState<number>(50);

  // Manual Base Price Override
  const [overridePriceStr, setOverridePriceStr] = useState<string>('');

  // Payment Method Fees & Custom Price Adjustments
  const [customFeePix, setCustomFeePix] = useState<number>(0);
  const [customFeeCard1x, setCustomFeeCard1x] = useState<number>(3.5);
  const [customFeeCard12x, setCustomFeeCard12x] = useState<number>(12.0);
  const [customFeeMarketplace, setCustomFeeMarketplace] = useState<number>(16.0);

  // Custom price overrides per payment method
  const [customPricePix, setCustomPricePix] = useState<string>('');
  const [customPriceCard1x, setCustomPriceCard1x] = useState<string>('');
  const [customPriceCard12x, setCustomPriceCard12x] = useState<string>('');
  const [customPriceMarketplace, setCustomPriceMarketplace] = useState<string>('');

  // Auto-adjust prices per payment method to protect margin
  const [autoPassOnFees, setAutoPassOnFees] = useState<boolean>(true);

  // Collapsible global atelier settings (keeps main page clean & focused)
  const [showGlobalSettings, setShowGlobalSettings] = useState(false);

  // SEBRAE productive hour-rate calculator (optional helper inside settings)
  const [showHourCalc, setShowHourCalc] = useState(false);
  const [hourCalcProLabore, setHourCalcProLabore] = useState<number>(2500);
  const [hourCalcDaysMonth, setHourCalcDaysMonth] = useState<number>(22);
  const [hourCalcHoursDay, setHourCalcHoursDay] = useState<number>(5);

  // Insumo selector temporary state
  const [tempMatId, setTempMatId] = useState('');
  const [tempQty, setTempQty] = useState(1);

  const activeInsumos = useMemo(
    () => inventory.filter((i) => !i.isDeleted && i.status === 'active'),
    [inventory]
  );
  const activeProducts = useMemo(() => products.filter((p) => !p.isDeleted), [products]);

  // Load Studio 2D request automatically when forwarded from Central do Ateliê
  useEffect(() => {
    if (!initialStudioRequest) return;
    setActiveStudioReq(initialStudioRequest);
    setSelectedProductId('');
    setProdName(`${initialStudioRequest.templateName} (${initialStudioRequest.code})`);
    setProdCategory('Terços de Noiva');
    setProdSku(initialStudioRequest.code);
    setProdDescription(
      [
        `Cliente: ${initialStudioRequest.clientName}`,
        initialStudioRequest.compositionDescription,
        initialStudioRequest.originalPersonalization?.engravingText
          ? `Gravação: "${initialStudioRequest.originalPersonalization.engravingText}"`
          : '',
      ]
        .filter(Boolean)
        .join(' · ')
    );

    const bomSource = initialStudioRequest.adjustedBom?.length
      ? initialStudioRequest.adjustedBom
      : initialStudioRequest.originalBom || [];
    setSelectedInsumos(
      bomSource.map((item) => ({
        materialId: item.materialId,
        quantity: Number(item.quantity) || 1,
      }))
    );

    const snap = initialStudioRequest.costSnapshot;
    if (snap) {
      setLossPercent(snap.lossPercent);
      setLaborTimeInput(String(snap.estimatedMinutes));
      setLaborTimeUnit('min');
      setLaborHourlyRate(snap.laborHourlyRate);
      setCostOperacional(snap.indirectCosts);
      setCostEmbalagem(0);
      setCostEnergia(0);
      setCostFerramentas(0);
      setCustomFeePix(snap.variableTaxesPercent);
      setTargetMarginPercent(snap.targetMarginPercent);
      setOverridePriceStr(snap.finalPrice > 0 ? String(snap.finalPrice) : '');
    } else {
      setLossPercent(3);
      setLaborTimeInput('45');
      setLaborTimeUnit('min');
      if (settings?.laborHourlyRate) setLaborHourlyRate(settings.laborHourlyRate);
      if (settings?.defaultMarginPercent) {
        setTargetMarginPercent(Math.min(80, Math.max(15, settings.defaultMarginPercent)));
      }
      setOverridePriceStr('');
    }
    toast.info(
      'Solicitação importada',
      `Materiais e dados de ${initialStudioRequest.code} carregados para precificação.`
    );
  }, [initialStudioRequest, settings?.laborHourlyRate, settings?.defaultMarginPercent]);

  const handleSaveStudioPricing = async () => {
    if (!activeStudioReq) return;
    if (selectedInsumos.length === 0) {
      toast.warning('Composição vazia', 'Adicione ao menos um insumo antes de concluir a precificação.');
      return;
    }
    setSavingStudioPricing(true);
    try {
      const tenantId = currentTenant?.id || 'tenant_atelie_sagrado';
      const rawJwt = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token') || '';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-tenant-id': tenantId,
      };
      if (rawJwt.split('.').length === 3) {
        headers.Authorization = `Bearer ${rawJwt}`;
      } else {
        try {
          const supabase = createSupabaseBrowserClient();
          const { data } = (await supabase?.auth.getSession()) || { data: { session: null } };
          if (data?.session?.access_token) {
            headers.Authorization = `Bearer ${data.session.access_token}`;
          }
        } catch {}
      }

      const bomItems = breakdown.materialsList.map((item) => {
        const inv = inventory.find((i) => i.id === item.materialId);
        const avail = inv ? Math.max(0, Number(inv.quantity || 0) - Number(inv.reserved || 0)) : 0;
        const orig = (activeStudioReq.originalBom || []).find((b) => b.materialId === item.materialId);
        return {
          materialId: item.materialId,
          name: item.name,
          code: inv?.code || orig?.code || '',
          role: orig?.role || 'ave_maria',
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitValue,
          totalPrice: item.totalCost,
          imageUrl: inv?.imageUrl || orig?.imageUrl,
          cutoutUrl: orig?.cutoutUrl,
          availableStock: avail,
          isStockSufficient: avail >= item.quantity,
        };
      });

      const finalPriceRounded = Number(basePriceFinal.toFixed(2));
      const variableTaxesAmount = Number((finalPriceRounded * (customFeePix / 100)).toFixed(2));
      const snapshot: StudioCostSnapshot = {
        capturedAt: new Date().toISOString(),
        formula: 'calculateProductCostBreakdown + totalBaseCost / (1 - targetMargin)',
        rawMaterialsCost: breakdown.materialsCost,
        lossPercent: breakdown.lossPercent,
        lossCost: breakdown.lossCost,
        laborHourlyRate: breakdown.laborHourlyRate,
        estimatedMinutes: productionTimeMin,
        laborCost: breakdown.laborCost,
        indirectCosts: breakdown.indirectCostsTotal,
        manufacturingCost: Number(
          (breakdown.materialsCost + breakdown.lossCost + breakdown.laborCost).toFixed(2)
        ),
        variableTaxesPercent: customFeePix,
        variableTaxesAmount,
        targetMarginPercent,
        suggestedPrice: Number(suggestedBasePrice.toFixed(2)),
        discountAmount: 0,
        finalPrice: finalPriceRounded,
        bomItems,
      };

      const res = await fetch('/api/studio/requests', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          id: activeStudioReq.id,
          status: 'precificacao_concluida',
          statusNote: `Precificação concluída no módulo Precificação (R$ ${finalPriceRounded.toFixed(2)}, margem alvo ${targetMarginPercent}%).`,
          costSnapshot: snapshot,
          adjustedBom: bomItems,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          'Erro ao registrar precificação',
          data?.message || data?.error || 'Não foi possível retornar a precificação à Central do Ateliê.'
        );
        return;
      }

      toast.success(
        'Precificação registrada!',
        `${activeStudioReq.code} retornou para a Central do Ateliê com o preço de R$ ${finalPriceRounded.toFixed(2)}.`
      );
      const reqId = activeStudioReq.id;
      setActiveStudioReq(null);
      onClearStudioRequest?.();
      onNavigate?.('studio-admin', {
        tab: 'requests',
        selectedRequestId: reqId,
        refreshToken: Date.now(),
      });
    } catch {
      toast.error('Erro de conexão', 'Falha ao salvar a precificação na Central do Ateliê.');
    } finally {
      setSavingStudioPricing(false);
    }
  };

  // Initialize defaults from system settings (never overwrite when actively pricing a Studio request)
  useEffect(() => {
    if (settings && !activeStudioReq) {
      if (settings.laborHourlyRate) setLaborHourlyRate(settings.laborHourlyRate);
      if (settings.minMarginPercent !== undefined) setMinMargin(Math.max(0, Math.min(100, Number(settings.minMarginPercent) || 0)));
      if (settings.idealMarginPercent !== undefined) setIdealMargin(Math.max(0, Math.min(100, Number(settings.idealMarginPercent) || 0)));
      if (settings.defaultMarginPercent !== undefined) setTargetMarginPercent(Math.max(0, Math.min(100, Number(settings.defaultMarginPercent) || 0)));
      if (settings.taxPercent !== undefined) setCustomFeePix(settings.taxPercent);
    }
  }, [settings, activeStudioReq]);

  const handleSaveGlobalSettings = () => {
    const safeMin = Math.max(0, Math.min(100, Number(minMargin) || 0));
    const safeIdeal = Math.max(safeMin, Math.min(100, Number(idealMargin) || 0));
    const safeTarget = Math.max(0, Math.min(100, Number(targetMarginPercent) || 0));
    setMinMargin(safeMin);
    setIdealMargin(safeIdeal);
    setTargetMarginPercent(safeTarget);
    updateSettings({
      laborHourlyRate,
      minMarginPercent: safeMin,
      idealMarginPercent: safeIdeal,
      defaultMarginPercent: safeTarget,
      taxPercent: customFeePix,
      indirectCosts: costEmbalagem + costEnergia + costFerramentas + costOperacional,
    });
    toast.success('Parâmetros Salvos', 'Parâmetros globais do ateliê atualizados no sistema.');
  };

  // Derived production time in minutes
  const productionTimeMin = useMemo(() => {
    const val = parseFloat(laborTimeInput);
    if (isNaN(val) || val <= 0) return 45;
    return laborTimeUnit === 'h' ? val * 60 : val;
  }, [laborTimeInput, laborTimeUnit]);

  // Construct draft product object for calculation engine
  const draftProduct: Partial<Product> = useMemo(() => {
    const overrideVal = parseFloat(overridePriceStr);
    const sellingPrice = !isNaN(overrideVal) && overrideVal > 0 ? overrideVal : 0;

    return {
      name: prodName,
      productionTimeMin,
      sellingPrice,
      composition: selectedInsumos.map((i) => {
        const mat = inventory.find((m) => m.id === i.materialId);
        return {
          materialId: i.materialId,
          quantity: i.quantity,
          cost: Number((i.quantity * (mat?.unitValue || 0)).toFixed(2)),
        };
      }),
      lossPercent,
      laborHourlyRate,
      costEmbalagem,
      costEnergia,
      costFerramentas,
      costOperacional,
      targetMarginPercent,
    };
  }, [
    prodName,
    productionTimeMin,
    overridePriceStr,
    selectedInsumos,
    inventory,
    lossPercent,
    laborHourlyRate,
    costEmbalagem,
    costEnergia,
    costFerramentas,
    costOperacional,
    targetMarginPercent,
  ]);

  const breakdown = useMemo(() => {
    return calculateProductCostBreakdown(draftProduct, inventory, settings);
  }, [draftProduct, inventory, settings]);

  // Official SEBRAE Markup Divisor / Gross-Up formula including Pix/base tax:
  // Price = TotalBaseCost ÷ (1 − (PixFee% + TargetMargin%))
  const officialBasePricing = useMemo(() => {
    const manufacturingCost = breakdown.materialsCost + breakdown.lossCost + breakdown.laborCost;
    const allocatedFixedCosts = breakdown.indirectCostsTotal;
    return calculateOfficialProductPrice({
      manufacturingCost,
      allocatedFixedCosts,
      variableTaxesPercent: Math.max(0, customFeePix),
      targetMarginPercent: Math.max(0, Math.min(100, targetMarginPercent)),
    });
  }, [
    breakdown.materialsCost,
    breakdown.lossCost,
    breakdown.laborCost,
    breakdown.indirectCostsTotal,
    customFeePix,
    targetMarginPercent,
  ]);

  const suggestedBasePrice = officialBasePricing.suggestedPrice;

  const basePriceFinal = useMemo(() => {
    const overrideVal = parseFloat(overridePriceStr);
    return !isNaN(overrideVal) && overrideVal > 0 ? roundCurrency(overrideVal) : suggestedBasePrice;
  }, [overridePriceStr, suggestedBasePrice]);

  const paymentMethodDetails = useMemo(() => {
    const methods = [
      {
        id: 'pix',
        shortLabel: 'Pix',
        label: 'Pix / Dinheiro (À Vista)',
        fee: customFeePix,
        customPriceStr: customPricePix,
      },
      {
        id: 'card_1x',
        shortLabel: 'Cartão 1x',
        label: 'Cartão de Crédito (1x à Vista)',
        fee: customFeeCard1x,
        customPriceStr: customPriceCard1x,
      },
      {
        id: 'card_12x',
        shortLabel: '12x Cartão',
        label: 'Cartão Crédito (12x Sem Juros)',
        fee: customFeeCard12x,
        customPriceStr: customPriceCard12x,
      },
      {
        id: 'marketplace',
        shortLabel: 'Marketplace',
        label: 'Marketplace / Shopee / E-commerce',
        fee: customFeeMarketplace,
        customPriceStr: customPriceMarketplace,
      },
    ];

    const pixFeeFrac = Math.max(0, Math.min(0.99, customFeePix / 100));
    const pixNetRevenue = basePriceFinal * (1 - pixFeeFrac);

    return methods.map((m) => {
      const feeFrac = Math.max(0, Math.min(0.99, m.fee / 100));
      let methodPrice = basePriceFinal;
      const customVal = parseFloat(m.customPriceStr);
      const passedOnPrice = roundCurrency(pixNetRevenue / Math.max(0.01, 1 - feeFrac));

      if (!isNaN(customVal) && customVal > 0) {
        methodPrice = roundCurrency(customVal);
      } else if (autoPassOnFees && m.id !== 'pix') {
        // Gross-up preserving exact Pix net revenue (R$) without double-charging Pix tax
        methodPrice = passedOnPrice;
      }

      // CORRECT SEBRAE RULE: intermediary/tax fee is ALWAYS assessed on the SELLING PRICE, never on cost!
      const taxCost = roundCurrency(methodPrice * feeFrac);
      const totalCostWithTax = roundCurrency(breakdown.totalBaseCost + taxCost);
      const netProfit = roundCurrency(methodPrice - totalCostWithTax);
      const marginPercent = methodPrice > 0 ? (netProfit / methodPrice) * 100 : 0;

      return {
        methodId: m.id,
        shortLabel: m.shortLabel,
        methodLabel: m.label,
        feePercent: m.fee,
        taxCost,
        totalCostWithTax,
        suggestedPrice: autoPassOnFees && m.id !== 'pix' ? passedOnPrice : basePriceFinal,
        methodPrice,
        netProfit,
        marginPercent,
      };
    });
  }, [
    customFeePix,
    customFeeCard1x,
    customFeeCard12x,
    customFeeMarketplace,
    customPricePix,
    customPriceCard1x,
    customPriceCard12x,
    customPriceMarketplace,
    breakdown.totalBaseCost,
    basePriceFinal,
    autoPassOnFees,
  ]);

  const pixDetail = paymentMethodDetails[0];
  const effectiveMarginPct = pixDetail
    ? Math.max(0, Math.min(100, pixDetail.marginPercent))
    : targetMarginPercent;

  // Load existing product parameters for editing or cloning
  const handleProductLoad = (prodId: string) => {
    setSelectedProductId(prodId);
    if (!prodId) return;
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;

    setProdName(prod.name);
    setProdCategory(prod.category || 'Terços de Noiva');
    setProdSku(prod.sku || 'SKU-' + Math.floor(100000 + Math.random() * 900000));
    setProdDescription(prod.description || '');

    const timeMin = prod.productionTimeMin ?? 45;
    if (timeMin >= 60 && timeMin % 60 === 0) {
      setLaborTimeInput((timeMin / 60).toString());
      setLaborTimeUnit('h');
    } else {
      setLaborTimeInput(timeMin.toString());
      setLaborTimeUnit('min');
    }

    if (prod.lossPercent !== undefined) setLossPercent(prod.lossPercent);
    if (prod.laborHourlyRate !== undefined) setLaborHourlyRate(prod.laborHourlyRate);
    if (prod.costEmbalagem !== undefined) setCostEmbalagem(prod.costEmbalagem);
    if (prod.costEnergia !== undefined) setCostEnergia(prod.costEnergia);
    if (prod.costFerramentas !== undefined) setCostFerramentas(prod.costFerramentas);
    if (prod.costOperacional !== undefined) setCostOperacional(prod.costOperacional);
    if (prod.targetMarginPercent !== undefined) setTargetMarginPercent(prod.targetMarginPercent);

    if (prod.sellingPrice > 0) {
      setOverridePriceStr(prod.sellingPrice.toString());
    } else {
      setOverridePriceStr('');
    }

    const sims = (prod.composition || []).map((c) => ({
      materialId: c.materialId,
      quantity: c.quantity,
    }));
    setSelectedInsumos(sims);

    setCustomFeePix(settings?.taxPercent ?? 0);
    setCustomFeeCard1x(3.5);
    setCustomFeeCard12x(12.0);
    setCustomFeeMarketplace(16.0);
    setCustomPricePix('');
    setCustomPriceCard1x('');
    setCustomPriceCard12x('');
    setCustomPriceMarketplace('');

    if (prod.paymentVariations && prod.paymentVariations.length > 0) {
      prod.paymentVariations.forEach((v) => {
        if (v.methodId === 'pix') {
          setCustomFeePix(v.feePercent);
          setCustomPricePix(v.price.toString());
        } else if (v.methodId === 'card_1x') {
          setCustomFeeCard1x(v.feePercent);
          setCustomPriceCard1x(v.price.toString());
        } else if (v.methodId === 'card_12x') {
          setCustomFeeCard12x(v.feePercent);
          setCustomPriceCard12x(v.price.toString());
        } else if (v.methodId === 'marketplace') {
          setCustomFeeMarketplace(v.feePercent);
          setCustomPriceMarketplace(v.price.toString());
        }
      });
    }

    toast.success('Produto Carregado', `Parâmetros e custos de "${prod.name}" foram importados.`);
  };

  const handleClearSimulation = () => {
    setSelectedProductId('');
    setProdName('Novo Terço Customizado');
    setProdCategory('Terços de Noiva');
    setProdSku('SKU-' + Math.floor(100000 + Math.random() * 900000));
    setProdDescription('Produto precificado pelo Motor de Precificação');
    setSelectedInsumos([]);
    setLaborTimeInput('45');
    setLaborTimeUnit('min');
    setOverridePriceStr('');
    setCustomPricePix('');
    setCustomPriceCard1x('');
    setCustomPriceCard12x('');
    setCustomPriceMarketplace('');
    toast.info('Simulação Limpa', 'Pronto para criar uma nova precificação do zero.');
  };

  const handleAddMaterialSim = () => {
    if (!tempMatId) return;
    const existing = selectedInsumos.find((i) => i.materialId === tempMatId);
    if (existing) {
      toast.warning(
        'Insumo já adicionado',
        'Este insumo já está na composição. Altere a quantidade na lista.'
      );
      return;
    }
    setSelectedInsumos([...selectedInsumos, { materialId: tempMatId, quantity: tempQty }]);
    setTempQty(1);
    setTempMatId('');
  };

  const handleRemoveMaterialSim = (matId: string) => {
    setSelectedInsumos(selectedInsumos.filter((i) => i.materialId !== matId));
  };

  const handleUpdateQtySim = (matId: string, newQty: number) => {
    setSelectedInsumos(
      selectedInsumos.map((i) => (i.materialId === matId ? { ...i, quantity: newQty } : i))
    );
  };

  const handleApplyToProduct = () => {
    if (isExpired) {
      toast.warning(
        'Modo Limitado Ativo',
        'Sua assinatura de 30 dias expirou. Renove sua assinatura para salvar alterações e novos produtos.'
      );
      return;
    }
    if (selectedInsumos.length === 0) {
      toast.warning('Composição vazia', 'Adicione pelo menos um insumo antes de salvar o produto.');
      return;
    }

    const roundedBasePrice = Math.round(basePriceFinal * 100) / 100;

    const formattedPaymentVariations: ProductPaymentVariation[] = paymentMethodDetails.map((m) => ({
      methodId: m.methodId,
      methodLabel: m.methodLabel,
      feePercent: m.feePercent,
      price: Math.round(m.methodPrice * 100) / 100,
      taxCost: Number(m.taxCost.toFixed(2)),
      totalCostWithTax: Number(m.totalCostWithTax.toFixed(2)),
      profit: Number(m.netProfit.toFixed(2)),
      marginPercent: Number(m.marginPercent.toFixed(1)),
    }));

    const compositionPayload = selectedInsumos.map((item) => {
      const mat = inventory.find((i) => i.id === item.materialId);
      return {
        materialId: item.materialId,
        quantity: item.quantity,
        cost: Number((item.quantity * (mat?.unitValue || 0)).toFixed(2)),
      };
    });

    const productPayload = {
      name: prodName,
      category: prodCategory,
      sku: prodSku,
      description: prodDescription,
      productionTimeMin,
      sellingPrice: roundedBasePrice,
      composition: compositionPayload,
      lossPercent,
      laborHourlyRate,
      costEmbalagem,
      costEnergia,
      costFerramentas,
      costOperacional,
      targetMarginPercent,
      paymentVariations: formattedPaymentVariations,
      status: 'active' as const,
    };

    if (selectedProductId) {
      updateProduct(selectedProductId, productPayload);
      toast.success(
        'Produto Atualizado!',
        `Custo e precificação salvos com sucesso em "${prodName}".`
      );
    } else {
      addProduct({
        ...productPayload,
        image: '',
        finalWeightG: 80,
      });
      toast.success(
        'Produto Cadastrado!',
        `Novo produto "${prodName}" salvo com precificação completa.`
      );
    }
  };

  const inputCls =
    'w-full px-3 py-2 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] font-medium focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--focus-ring)]';

  return (
    <div className="space-y-6 pb-12 animate-slide-in-up text-[var(--fg)] font-sans select-none">
      {/* Expired Subscription Banner */}
      {isExpired && (
        <Alert
          variant="danger"
          title="Sua Assinatura Expirou — Redirecionado para Regularização de Planos"
          action={
            onNavigate ? (
              <Button size="sm" variant="danger" onClick={() => onNavigate('subscription')}>
                Ver Opções de Renovação
              </Button>
            ) : undefined
          }
        >
          Sua assinatura de 30 dias expirou. Seus dados estão seguros, mas novas precificações e produtos estão temporariamente bloqueados.
        </Alert>
      )}

      {/* Linked Studio 2D Request Banner */}
      {activeStudioReq && (
        <Card padding="md" className="border-[var(--primary)] bg-[var(--primary-soft)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              {activeStudioReq.previewImageUrl ? (
                <img
                  src={activeStudioReq.previewImageUrl}
                  alt={activeStudioReq.code}
                  className="w-16 h-16 rounded-xl object-contain bg-white border border-[var(--border)] p-1 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Sparkles size={20} />
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="primary" size="xs">
                    {activeStudioReq.code}
                  </Badge>
                  <span className="text-sm font-bold text-[var(--fg)]">
                    Precificação de Solicitação do Studio 2D
                  </span>
                </div>
                <p className="text-xs text-[var(--fg-secondary)]">
                  Cliente: <strong>{activeStudioReq.clientName}</strong> ({activeStudioReq.clientWhatsapp}) · Modelo: <strong>{activeStudioReq.templateName}</strong>
                </p>
                <p className="text-[11px] text-[var(--fg-muted)] line-clamp-2">
                  {activeStudioReq.compositionDescription}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<ArrowLeft size={13} />}
                onClick={() => {
                  const reqId = activeStudioReq.id;
                  setActiveStudioReq(null);
                  onClearStudioRequest?.();
                  onNavigate?.('studio-admin', { tab: 'requests', selectedRequestId: reqId });
                }}
              >
                Voltar à Central
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={savingStudioPricing}
                leftIcon={<CheckCircle2 size={14} />}
                onClick={handleSaveStudioPricing}
              >
                Registrar e Retornar à Central
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* 1. HEADER */}
      <VaultHeader
        title="Precificação"
        subtitle="Veja em reais quanto custa produzir, por quanto vender e quanto sobra limpo."
        utilities={
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={selectedProductId}
              onChange={(e) => handleProductLoad(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 min-h-[38px] sm:min-h-0 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--focus-ring)] cursor-pointer font-medium sm:max-w-[230px]"
            >
              <option value="">-- Nova Simulação / Produto --</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (R$ {p.sellingPrice.toFixed(2)})
                </option>
              ))}
            </select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearSimulation}
              leftIcon={<RefreshCw size={13} />}
            >
              Limpar
            </Button>
          </div>
        }
        primaryAction={
          <Button
            type="button"
            variant="primary"
            size="sm"
            beam
            onClick={handleApplyToProduct}
            disabled={selectedInsumos.length === 0}
            leftIcon={<Check size={14} />}
          >
            {selectedProductId ? 'Salvar no Produto' : 'Cadastrar Produto'}
          </Button>
        }
      />

      {/* 2. 4-CARD SUMMARY IN REAL CURRENCY (R$) */}
      <MotionReveal blur>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <VaultKpiSparkCard
            id="pricing-cost"
            variant="light"
            icon={<Layers size={17} />}
            label="Custo Total"
            value={`R$ ${breakdown.totalBaseCost.toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`}
            deltaText={`${selectedInsumos.length} insumo(s) · ${productionTimeMin} min`}
            trend="neutral"
            accentHex={chartColors.accent}
            sparkData={[
              breakdown.materialsCost,
              breakdown.lossCost,
              breakdown.laborCost,
              breakdown.indirectCostsTotal,
            ]}
          />

          <VaultKpiSparkCard
            id="pricing-base"
            variant="obsidian"
            icon={<DollarSign size={17} />}
            label="Preço de Venda (Pix)"
            value={`R$ ${basePriceFinal.toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`}
            deltaText={
              overridePriceStr && parseFloat(overridePriceStr) > 0
                ? `Sugerido: R$ ${suggestedBasePrice.toFixed(2)}`
                : 'Calculado pela margem alvo'
            }
            trend={pixDetail && pixDetail.netProfit >= 0 ? 'up' : 'down'}
            accentHex={chartColors.primary}
            sparkData={paymentMethodDetails.map((m) => m.methodPrice)}
          />

          <VaultKpiSparkCard
            id="pricing-profit"
            variant="light"
            icon={<ShieldCheck size={17} />}
            label="Lucro Líquido (Pix)"
            value={`R$ ${(pixDetail?.netProfit ?? 0).toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`}
            deltaText={
              pixDetail && pixDetail.taxCost > 0
                ? `Já descontando R$ ${pixDetail.taxCost.toFixed(2)} de taxa`
                : 'Valor limpo que sobra pra você'
            }
            trend={(pixDetail?.netProfit ?? 0) >= 0 ? 'up' : 'down'}
            accentHex="#059669"
            sparkData={paymentMethodDetails.map((m) => Math.max(0, m.netProfit))}
          />

          <VaultKpiGaugeCard
            id="pricing-margin"
            icon={<Percent size={17} />}
            label="Margem Real (Pix)"
            value={`${(pixDetail?.marginPercent ?? Math.min(85, targetMarginPercent)).toFixed(1)}%`}
            deltaText={
              (pixDetail?.marginPercent ?? 0) >= Math.min(85, idealMargin)
                ? `Meta ideal atingida (${Math.min(85, idealMargin)}%)`
                : (pixDetail?.marginPercent ?? 0) >= Math.min(85, minMargin)
                ? `Acima do mínimo (${Math.min(85, minMargin)}%)`
                : `Abaixo do mínimo (${Math.min(85, minMargin)}%)`
            }
            trend={(pixDetail?.marginPercent ?? 0) >= Math.min(85, minMargin) ? 'up' : 'down'}
            gaugePercent={Math.max(0, Math.min(100, effectiveMarginPct))}
            gaugeTopLabel={`${Math.min(85, targetMarginPercent)}%`}
            gaugeBottomLabel="Alvo"
            tone={(pixDetail?.marginPercent ?? 0) >= Math.min(85, minMargin) ? 'emerald' : 'rose'}
          />
        </div>
      </MotionReveal>

      {/* 3. MAIN SIMULATION WORKSPACE */}
      <MotionReveal inView delay={0.05}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT COLUMN */}
          <Card padding="lg" className="lg:col-span-7 space-y-6 flex flex-col justify-between">
            <div className="space-y-5">
              <div className="border-b border-[var(--border-subtle)] pb-3 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-base text-[var(--fg)] tracking-tight">
                    1. Identificação e Tempo de Produção
                  </h4>
                  <p className="text-xs text-[var(--fg-muted)]">
                    Dados cadastrais do produto e estimativa de bancada
                  </p>
                </div>
                <Layers size={18} className="text-[var(--accent)]" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1">
                    Nome do Produto *
                  </label>
                  <input
                    type="text"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    className={inputCls}
                    placeholder="Ex: Terço de Noiva Banhado a Ouro"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1">
                    Categoria
                  </label>
                  <select
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    className={`${inputCls} cursor-pointer`}
                  >
                    <option value="Terços de Noiva">Terços de Noiva</option>
                    <option value="Terços Comuns">Terços Comuns</option>
                    <option value="Pulseiras">Pulseiras</option>
                    <option value="Dezenas e Chaveiros">Dezenas e Chaveiros</option>
                    <option value="Artigos Religiosos">Artigos Religiosos</option>
                    <option value="Outros">Outros</option>
                  </select>
                </div>
              </div>

              {/* Production Time & Labor Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[var(--surface-subtle)] p-3.5 rounded-xl border border-[var(--border)]">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1 flex items-center gap-1">
                    <Clock size={12} className="text-[var(--accent)]" /> Tempo de Produção
                    <HelpHint
                      title="Tempo de Produção"
                      description="Quantos minutos ou horas você leva para montar, revisar e embalar uma unidade desta peça."
                      howToCalculate="Cronometre do primeiro nó ou argola até deixar a peça pronta para entrega."
                      impact="Multiplica pelo valor da sua hora de trabalho para formar o custo da mão de obra direta."
                    />
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={laborTimeInput}
                    onChange={(e) => setLaborTimeInput(e.target.value)}
                    className={`${inputCls} font-mono tabular-nums font-bold`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1">
                    Unidade de Tempo
                  </label>
                  <select
                    value={laborTimeUnit}
                    onChange={(e) => setLaborTimeUnit(e.target.value as 'min' | 'h')}
                    className={`${inputCls} cursor-pointer`}
                  >
                    <option value="min">Minutos (min)</option>
                    <option value="h">Horas (h)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1 flex items-center">
                    Hora de Trabalho (R$/h)
                    <HelpHint
                      title="Valor da Hora de Trabalho (Mão de Obra Direta)"
                      description="Quanto vale 1 hora do seu trabalho artesanal (salário desejado dividido pelas horas trabalhadas no mês)."
                      howToCalculate="Ex.: R$ 3.000/mês ÷ 120 horas trabalhadas = R$ 25,00/h."
                      impact="Valoriza o tempo real investido na peça e entra diretamente no Custo Total Base."
                    />
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={laborHourlyRate}
                    onChange={(e) => setLaborHourlyRate(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums font-bold`}
                  />
                </div>
              </div>

              {/* Insumos Addition Section */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-base text-[var(--fg)] tracking-tight flex items-center">
                    2. Matérias-Primas do Estoque (BOM)
                    <HelpHint
                      title="Custos Diretos (Matérias-Primas)"
                      description="São todos os materiais físicos que vão diretamente nesta peça: contas, pérolas, entremeios, crucifixo, fio, corrente ou saquinho."
                      howToCalculate="Quantidade usada na peça × custo unitário atual do insumo no Estoque (CMP)."
                      impact="Cada alteração na quantidade ou no custo do estoque atualiza automaticamente o custo base e o preço sugerido."
                    />
                  </h4>
                  <span className="text-xs font-semibold text-[var(--fg-muted)] font-mono tabular-nums">
                    {selectedInsumos.length} insumo(s)
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5 p-3 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)]">
                  <div className="flex-1">
                    <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1 sm:hidden">
                      Selecionar Insumo
                    </label>
                    <select
                      value={tempMatId}
                      onChange={(e) => setTempMatId(e.target.value)}
                      className={`${inputCls} cursor-pointer`}
                    >
                      <option value="">Selecione um insumo do estoque...</option>
                      {activeInsumos.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} (Saldo: {i.quantity} {i.unit} · Custo: R${' '}
                          {i.unitValue.toFixed(2)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="w-full sm:w-24">
                      <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1 sm:hidden">
                        Quantidade
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={tempQty}
                        onChange={(e) => setTempQty(Number(e.target.value))}
                        placeholder="Qtd"
                        className={`${inputCls} text-center font-mono tabular-nums font-bold`}
                      />
                    </div>

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={handleAddMaterialSim}
                      className="flex-1 sm:flex-none shrink-0"
                    >
                      + Incluir
                    </Button>
                  </div>
                </div>

                {/* Composition Itemized Table */}
                <div className="border border-[var(--border)] rounded-xl divide-y divide-[var(--border-subtle)] overflow-hidden bg-[var(--surface)]">
                  <div className="flex justify-between items-center px-4 py-2.5 bg-[var(--table-header)] text-[10.5px] font-semibold text-[var(--fg-muted)] uppercase tracking-wider">
                    <span>Insumo / Especificação</span>
                    <span>Custo Calculado</span>
                  </div>

                  {breakdown.materialsList.map((item, idx) => (
                    <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleRemoveMaterialSim(item.materialId)}
                          className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-300 font-bold hover:bg-rose-500/10 w-8 h-8 sm:w-6 sm:h-6 rounded-lg flex items-center justify-center cursor-pointer transition-all shrink-0 border border-rose-500/25 sm:border-transparent"
                          title="Remover insumo"
                        >
                          ✕
                        </button>
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--fg)] block truncate">{item.name}</span>
                          <span className="text-[10.5px] text-[var(--fg-subtle)] font-mono">
                            R$ {item.unitValue.toFixed(2)}/{item.unit}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 pl-10 sm:pl-0 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.1"
                            min="0.01"
                            value={item.quantity}
                            onChange={(e) =>
                              handleUpdateQtySim(item.materialId, Number(e.target.value))
                            }
                            className="w-16 px-2 py-1 border border-[var(--input-border)] bg-[var(--input-bg)] rounded-lg text-center font-mono tabular-nums font-bold text-[var(--fg)] focus:outline-none focus:border-[var(--primary)]"
                          />
                          <span className="text-[10.5px] text-[var(--fg-muted)] font-medium">
                            {item.unit}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-[var(--fg)] min-w-[72px] text-right">
                          R$ {item.totalCost.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}

                  {breakdown.materialsList.length === 0 && (
                    <div className="p-5 text-center text-[var(--fg-subtle)] text-xs">
                      Nenhum insumo vinculado a esta simulação. Selecione acima para adicionar.
                    </div>
                  )}

                  <div className="flex justify-between items-center px-4 py-2 bg-[var(--surface-subtle)] text-xs border-t border-[var(--border-subtle)]">
                    <span className="text-[var(--fg-secondary)] font-medium">Soma de Materiais</span>
                    <span className="font-mono tabular-nums font-bold text-[var(--fg)]">
                      R$ {breakdown.materialsCost.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex justify-between items-center px-4 py-2 bg-amber-500/8 text-xs text-amber-800 dark:text-amber-300">
                    <span className="font-medium flex items-center">
                      + Margem de Perda / Desperdício ({breakdown.lossPercent}%)
                      <HelpHint
                        title="Margem de Perda Técnica"
                        description="Reserva pequena para cobrir sobras de corte de fio, contas com defeito ou quebras durante a montagem."
                        howToCalculate="Soma de Materiais × (% de Perda ÷ 100)."
                        impact="Evita que pequenos desperdícios normais do artesanato comam o seu lucro."
                      />
                    </span>
                    <span className="font-mono tabular-nums font-bold">
                      R$ {breakdown.lossCost.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex justify-between items-center px-4 py-2 bg-[var(--surface-subtle)] text-xs">
                    <span className="text-[var(--fg-secondary)] font-medium flex items-center">
                      Mão de Obra Direta ({laborTimeInput}
                      {laborTimeUnit} × R$ {breakdown.laborHourlyRate.toFixed(2)}/h)
                      <HelpHint
                        title="Mão de Obra Direta"
                        description="Custo do tempo dedicado à fabricação desta unidade."
                        howToCalculate="(Minutos de produção ÷ 60) × Valor da Hora (R$/h)."
                        impact="Garante que você seja remunerado(a) pelo trabalho artesanal antes mesmo de contar o lucro do ateliê."
                      />
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[var(--fg)]">
                      R$ {breakdown.laborCost.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex justify-between items-center px-4 py-2 text-xs">
                    <span className="text-[var(--fg-muted)] font-medium flex items-center">
                      Custos Indiretos (Embalagem, Energia, Ferramentas, Op.)
                      <HelpHint
                        title="Custos Indiretos por Peça"
                        description="Despesas que não são a conta ou a cruz em si, mas são necessárias para produzir e entregar (caixinha/saquinho, luz, desgaste de alicates, cola, internet)."
                        howToCalculate="Soma dos valores fixos preenchidos em Parâmetros Globais → Custos Indiretos."
                        impact="Divide as despesas do ateliê entre as peças vendidas para não gerar prejuízo escondido."
                      />
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[var(--fg-secondary)]">
                      R$ {breakdown.indirectCostsTotal.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex justify-between items-center px-4 py-3 bg-[var(--primary-soft)] border-t border-[var(--primary-soft-border)] text-sm text-[var(--fg)] font-bold">
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck size={16} className="text-[var(--primary)]" />
                      Custo Total Real de Fabricação (Base)
                      <HelpHint
                        title="Custo Total Real (Base)"
                        description="Valor mínimo para empatar: abaixo deste número você paga para trabalhar."
                        howToCalculate="Materiais + Perda Técnica + Mão de Obra + Custos Indiretos."
                        impact="É a base da fórmula que aplica a margem de lucro para chegar ao preço de venda."
                      />
                    </span>
                    <span className="font-mono tabular-nums text-[var(--primary)] text-base">
                      R$ {breakdown.totalBaseCost.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3 flex items-center gap-2 text-xs text-[var(--fg-secondary)] bg-[var(--surface-subtle)] p-3 rounded-xl border border-[var(--border)]">
              <Info size={15} className="text-[var(--accent)] shrink-0" />
              <span>
                <strong>Transparência Total:</strong> O Custo Total Real (
                <span className="font-mono font-semibold text-[var(--fg)]">
                  R$ {breakdown.totalBaseCost.toFixed(2)}
                </span>
                ) soma exatamente Insumos + Perda + Mão de Obra + Custos Indiretos.
              </span>
            </div>
          </Card>

          {/* RIGHT COLUMN: Calculator & Payment Variations */}
          <div className="lg:col-span-5 space-y-6 flex flex-col justify-between">
            <Card padding="lg" className="space-y-5 h-full flex flex-col justify-between">
              <div className="space-y-5">
                <div className="border-b border-[var(--border-subtle)] pb-3 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-base text-[var(--fg)] tracking-tight">
                      Quanto Cobrar e Quanto Sobra
                    </h4>
                    <p className="text-xs text-[var(--fg-muted)]">
                      Escolha sua margem e veja o lucro direto em reais
                    </p>
                  </div>
                  <Calculator size={18} className="text-[var(--accent)]" />
                </div>

                {/* Target Margin Slider — Clean 0–85% range */}
                {(() => {
                  const SLIDER_MAX = 85;
                  const safeMin = Math.max(0, Math.min(SLIDER_MAX, Number(minMargin) || 0));
                  const safeIdeal = Math.max(safeMin, Math.min(SLIDER_MAX, Number(idealMargin) || 0));
                  const rawTarget = Math.max(0, Number(targetMarginPercent) || 0);
                  const safeTarget = Math.min(SLIDER_MAX, rawTarget);
                  const hasInvalidMarginParam = rawTarget > SLIDER_MAX;

                  const ratio = Math.max(0, Math.min(1, safeTarget / SLIDER_MAX));
                  const isBelowMin = safeTarget < safeMin;
                  const isIdeal = safeTarget >= safeIdeal;
                  const equivalentMarginFromRaw =
                    rawTarget > 95 ? Number(((rawTarget / (100 + rawTarget)) * 100).toFixed(1)) : null;

                  // Semantic design-system tokens for instant visual feedback
                  const accentColor = isBelowMin ? '#E11D48' : isIdeal ? '#059669' : '#D97706';
                  const ringColor = isBelowMin
                    ? 'rgba(225, 29, 72, 0.22)'
                    : isIdeal
                      ? 'rgba(5, 150, 105, 0.22)'
                      : 'rgba(217, 119, 6, 0.22)';
                  const restTrack = 'rgba(148, 163, 184, 0.26)';
                  const fillStop = `calc(10px + (100% - 20px) * ${ratio.toFixed(4)})`;
                  const trackGradient = `linear-gradient(to right, ${accentColor} 0%, ${accentColor} ${fillStop}, ${restTrack} ${fillStop}, ${restTrack} 100%)`;

                  const presets = Array.from(
                    new Map(
                      [
                        { label: '30%', value: 30 },
                        { label: '40%', value: 40 },
                        { label: '50%', value: 50 },
                        { label: '60%', value: 60 },
                        { label: 'Mín', value: safeMin },
                        { label: 'Ideal', value: safeIdeal },
                      ]
                        .filter((p) => p.value >= 0 && p.value <= SLIDER_MAX)
                        .map((p) => [p.value, p])
                    ).values()
                  ).sort((a, b) => a.value - b.value);

                  const applyMarginValue = (nextVal: number) => {
                    const clamped = Math.max(0, Math.min(SLIDER_MAX, Number.isFinite(nextVal) ? nextVal : 0));
                    setTargetMarginPercent(clamped);
                    setOverridePriceStr('');
                  };

                  return (
                    <div className="space-y-3.5 bg-[var(--surface-subtle)] p-4 sm:p-5 rounded-2xl border border-[var(--border)]">
                      {/* Header row: title + status pill + editable numeric input */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <span className="text-xs font-semibold text-[var(--fg-secondary)] flex items-center">
                            Margem de Lucro
                            <HelpHint
                              title="Quanto do preço vira lucro"
                              description="É a fatia do preço final que sobra limpa para você depois de pagar custos e taxas."
                              howToCalculate="Ex.: se o custo é R$ 50 e a margem é 50%, o preço fica R$ 100 (R$ 50 paga o custo e R$ 50 é lucro)."
                            />
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                              isBelowMin
                                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                                : isIdeal
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                  : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25'
                            }`}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: accentColor }}
                              aria-hidden="true"
                            />
                            {isBelowMin
                              ? 'Abaixo da margem mínima'
                              : isIdeal
                                ? 'Margem ideal atingida'
                                : 'Faixa aceitável'}
                          </span>
                        </div>

                        <label className="relative inline-flex items-center shrink-0">
                          <span className="sr-only">Valor numérico da margem desejada (%)</span>
                          <input
                            type="number"
                            min={0}
                            max={SLIDER_MAX}
                            step={0.5}
                            value={safeTarget}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                applyMarginValue(0);
                                return;
                              }
                              applyMarginValue(parseFloat(raw));
                            }}
                            className="w-[92px] sm:w-[100px] h-11 pl-3 pr-7 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-right text-lg sm:text-xl font-bold font-mono tabular-nums focus:outline-none focus:ring-2 transition-shadow"
                            style={{
                              color: accentColor,
                              ['--tw-ring-color' as string]: ringColor,
                            }}
                          />
                          <span
                            className="pointer-events-none absolute right-2.5 text-sm font-bold font-mono"
                            style={{ color: accentColor }}
                          >
                            %
                          </span>
                        </label>
                      </div>

                      {hasInvalidMarginParam && equivalentMarginFromRaw !== null && (
                        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Valor salvo ({rawTarget}%) está acima da faixa de venda (0–85%).
                          </span>
                          <button
                            type="button"
                            onClick={() => applyMarginValue(equivalentMarginFromRaw)}
                            className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer transition-colors"
                          >
                            Ajustar p/ {equivalentMarginFromRaw}%
                          </button>
                        </div>
                      )}

                      {/* Native 60fps range input */}
                      <div className="space-y-1.5">
                        <input
                          type="range"
                          min={0}
                          max={SLIDER_MAX}
                          step={0.5}
                          value={safeTarget}
                          onChange={(e) => applyMarginValue(Number(e.target.value))}
                          aria-label="Margem de Lucro Desejada"
                          className="mirado-range-slider"
                          style={
                            {
                              ['--slider-accent']: accentColor,
                              ['--slider-ring']: ringColor,
                              ['--slider-track-rest']: restTrack,
                              ['--slider-track-bg']: trackGradient,
                            } as React.CSSProperties
                          }
                        />

                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[var(--fg-muted)] font-medium">
                          <span className="font-mono tabular-nums">0%</span>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                              <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />
                              <span className="text-[var(--fg-secondary)]">Mín: {safeMin}%</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                              <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                              <span className="text-[var(--fg-secondary)]">Ideal: {safeIdeal}%</span>
                            </span>
                          </div>
                          <span className="font-mono tabular-nums">{SLIDER_MAX}%</span>
                        </div>
                      </div>

                      {/* Quick preset pills */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[var(--border-subtle)]">
                        {presets.map((preset) => {
                          const isActive = Math.abs(safeTarget - preset.value) < 0.01;
                          return (
                            <button
                              key={`${preset.label}-${preset.value}`}
                              type="button"
                              onClick={() => applyMarginValue(preset.value)}
                              className={`px-2.5 py-1 min-h-[28px] rounded-lg text-[11px] font-semibold font-mono tabular-nums border transition-colors cursor-pointer ${
                                isActive
                                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-xs'
                                  : 'bg-[var(--surface)] text-[var(--fg-secondary)] border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
                              }`}
                            >
                              {preset.label === 'Mín' || preset.label === 'Ideal'
                                ? `${preset.label} (${preset.value}%)`
                                : preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Base Suggested Price & Base Override (Featured Brand Surface) */}
                <div className="bg-[var(--primary-soft)] border border-[var(--primary-soft-border)] text-[var(--fg)] p-4 rounded-xl text-center space-y-2.5">
                  <span className="text-[11px] font-semibold text-[var(--fg-secondary)] block">
                    Preço Base Sugerido (À Vista / Pix)
                  </span>
                  <h2 className="text-3xl font-bold font-mono tabular-nums text-[var(--primary)]">
                    R${' '}
                    {suggestedBasePrice.toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </h2>
                  <div className="pt-2.5 border-t border-[var(--primary-soft-border)] flex flex-col min-[380px]:flex-row items-stretch min-[380px]:items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--fg-secondary)] font-medium text-left">
                      Preço Praticado no Pix:
                    </span>
                    <div className="relative w-full min-[380px]:w-36">
                      <span className="absolute left-2.5 top-2 min-[380px]:top-1.5 text-[11px] font-bold text-[var(--fg-muted)] font-mono">
                        R$
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        placeholder={suggestedBasePrice.toFixed(2)}
                        value={overridePriceStr}
                        onChange={(e) => setOverridePriceStr(e.target.value)}
                        className="w-full pl-7 pr-2 py-1.5 min-[380px]:py-1 text-xs rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] font-mono tabular-nums font-bold text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                      />
                    </div>
                  </div>

                  {/* Clean Real-Money Visual Breakdown (Custos · Taxa · Lucro) */}
                  {pixDetail && pixDetail.methodPrice > 0 && (() => {
                    const price = pixDetail.methodPrice;
                    const costShare = Math.min(100, Math.max(0, (breakdown.totalBaseCost / price) * 100));
                    const taxShare = Math.min(100 - costShare, Math.max(0, (pixDetail.taxCost / price) * 100));
                    const profitShare = Math.max(0, 100 - costShare - taxShare);
                    return (
                      <div className="pt-3 border-t border-[var(--primary-soft-border)] text-left space-y-2.5">
                        {/* Proportional composition bar */}
                        <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[var(--border)]">
                          <div
                            className="h-full bg-slate-500 dark:bg-slate-400 transition-all duration-200"
                            style={{ width: `${costShare}%` }}
                            title={`Custos: ${costShare.toFixed(1)}%`}
                          />
                          {pixDetail.taxCost > 0 && (
                            <div
                              className="h-full bg-amber-500 transition-all duration-200"
                              style={{ width: `${taxShare}%` }}
                              title={`Taxa: ${taxShare.toFixed(1)}%`}
                            />
                          )}
                          <div
                            className={`h-full transition-all duration-200 ${
                              pixDetail.netProfit >= 0 ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                            style={{ width: `${profitShare}%` }}
                            title={`Lucro: ${profitShare.toFixed(1)}%`}
                          />
                        </div>

                        <div className="space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[var(--fg-secondary)]">
                              <span className="w-2 h-2 rounded-full bg-slate-500 dark:bg-slate-400" />
                              Custos (materiais + trabalho + extras)
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-[var(--fg)]">
                              − R$ {breakdown.totalBaseCost.toFixed(2)}
                            </span>
                          </div>
                          {pixDetail.taxCost > 0 && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[var(--fg-secondary)]">
                                <span className="w-2 h-2 rounded-full bg-amber-500" />
                                Taxa / imposto ({pixDetail.feePercent}%)
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-[var(--fg)]">
                                − R$ {pixDetail.taxCost.toFixed(2)}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--primary-soft-border)]">
                            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--fg)]">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  pixDetail.netProfit >= 0 ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                              />
                              Sobra limpo pra você
                            </span>
                            <span
                              className={`font-mono tabular-nums font-bold ${
                                pixDetail.netProfit >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              R$ {pixDetail.netProfit.toFixed(2)} ({pixDetail.marginPercent.toFixed(1)}%)
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Auto-Repasse toggle */}
                <div className="flex items-center justify-between bg-[var(--surface-subtle)] p-3 rounded-xl border border-[var(--border)] text-xs">
                  <div className="pr-2">
                    <p className="font-semibold text-[var(--fg)]">Repassar taxa nos outros canais</p>
                    <p className="text-[11px] text-[var(--fg-muted)]">
                      Ajusta Cartão e Marketplace para manter o mesmo lucro do Pix
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoPassOnFees(!autoPassOnFees)}
                    aria-label="Alternar repasse automático de taxas"
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                      autoPassOnFees ? 'bg-[var(--primary)]' : 'bg-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 bg-white rounded-full transition-transform absolute top-1 shadow-xs ${
                        autoPassOnFees ? 'left-6' : 'left-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Payment Methods Breakdown Table */}
                <div className="space-y-2">
                  <h5 className="text-xs font-bold text-[var(--fg)] flex items-center justify-between">
                    <span>Tabela de Variação por Forma de Pagamento</span>
                    <CreditCard size={14} className="text-[var(--accent)]" />
                  </h5>

                  <div className="border border-[var(--border)] rounded-xl overflow-hidden divide-y divide-[var(--border-subtle)] text-xs bg-[var(--surface)]">
                    {paymentMethodDetails.map((m) => (
                      <div
                        key={m.methodId}
                        className="p-3 hover:bg-[var(--table-hover)] transition-colors flex justify-between items-center gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--fg)] truncate">{m.methodLabel}</p>
                          <p className="text-[10.5px] text-[var(--fg-subtle)] font-mono tabular-nums">
                            Taxa: {m.feePercent}% (R$ {m.taxCost.toFixed(2)})
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono tabular-nums font-bold text-[var(--fg)] text-sm">
                            R$ {m.methodPrice.toFixed(2)}
                          </p>
                          <p
                            className={`text-[10.5px] font-semibold font-mono tabular-nums ${
                              m.netProfit >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            Lucro: R$ {m.netProfit.toFixed(2)} ({m.marginPercent.toFixed(1)}%)
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
                {activeStudioReq && (
                  <Button
                    type="button"
                    variant="success"
                    size="lg"
                    fullWidth
                    isLoading={savingStudioPricing}
                    onClick={handleSaveStudioPricing}
                    disabled={selectedInsumos.length === 0}
                    leftIcon={<CheckCircle2 size={15} />}
                  >
                    Registrar Precificação e Retornar à Central ({activeStudioReq.code})
                  </Button>
                )}
                <Button
                  type="button"
                  variant={activeStudioReq ? 'outline' : 'primary'}
                  size="lg"
                  fullWidth
                  onClick={handleApplyToProduct}
                  disabled={selectedInsumos.length === 0}
                  leftIcon={<Calculator size={15} />}
                >
                  {selectedProductId
                    ? 'Salvar Precificação no Produto'
                    : 'Cadastrar Produto com esta Precificação'}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </MotionReveal>

      {/* 4. COLLAPSIBLE GLOBAL ATELIER CONFIGURATION PANEL */}
      <MotionReveal inView delay={0.05}>
        <Card padding="md" className="space-y-4">
          <button
            type="button"
            onClick={() => setShowGlobalSettings((prev) => !prev)}
            className="w-full flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="min-w-0">
              <h4 className="font-bold text-sm sm:text-base text-[var(--fg)] flex items-center gap-2 tracking-tight">
                <Settings size={16} className="text-[var(--fg-muted)] shrink-0" />
                <span>Parâmetros do Ateliê e Taxas</span>
              </h4>
              <p className="text-xs text-[var(--fg-muted)] font-mono tabular-nums mt-0.5">
                Hora: R$ {laborHourlyRate.toFixed(0)}/h · Extras: R$ {(costEmbalagem + costEnergia + costFerramentas + costOperacional).toFixed(2)} · Perda: {lossPercent}% · Mín: {minMargin}% · Ideal: {idealMargin}%
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--fg-secondary)] shrink-0">
              {showGlobalSettings ? 'Ocultar' : 'Ajustar'}
              {showGlobalSettings ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </span>
          </button>

          {showGlobalSettings && (
            <div className="space-y-4 pt-3 border-t border-[var(--border-subtle)]">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {/* Mão de Obra */}
            <div className="bg-[var(--surface-subtle)] p-4 border border-[var(--border)] rounded-xl space-y-3">
              <h5 className="font-bold text-[var(--fg-secondary)] flex items-center gap-1.5 text-xs">
                <Clock size={13} className="text-[var(--accent)]" /> Mão de Obra Padrão
              </h5>
              <div>
                <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                  Hora de Trabalho (R$/h)
                </label>
                <input
                  type="number"
                  value={laborHourlyRate}
                  onChange={(e) => setLaborHourlyRate(Number(e.target.value))}
                  className={`${inputCls} font-mono tabular-nums font-bold`}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowHourCalc((prev) => !prev)}
                className="text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
              >
                {showHourCalc ? 'Ocultar calculadora SEBRAE' : 'Calcular minha hora (SEBRAE)'}
              </button>
              {showHourCalc && (() => {
                const monthlyHours = Math.max(1, (Number(hourCalcDaysMonth) || 1) * (Number(hourCalcHoursDay) || 1));
                const calculatedRate = Number(((Math.max(0, Number(hourCalcProLabore) || 0)) / monthlyHours).toFixed(2));
                return (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
                    <div>
                      <label className="block text-[10px] text-[var(--fg-muted)] mb-0.5">
                        Pró-labore mensal (R$)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={hourCalcProLabore}
                        onChange={(e) => setHourCalcProLabore(Number(e.target.value))}
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-[var(--fg-muted)] mb-0.5">
                          Dias úteis/mês
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={hourCalcDaysMonth}
                          onChange={(e) => setHourCalcDaysMonth(Number(e.target.value))}
                          className={`${inputCls} font-mono tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--fg-muted)] mb-0.5">
                          Horas prod./dia
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={16}
                          step={0.5}
                          value={hourCalcHoursDay}
                          onChange={(e) => setHourCalcHoursDay(Number(e.target.value))}
                          className={`${inputCls} font-mono tabular-nums`}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLaborHourlyRate(calculatedRate)}
                      className="w-full py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-semibold font-mono tabular-nums cursor-pointer hover:opacity-90 transition-opacity"
                    >
                      Aplicar R$ {calculatedRate.toFixed(2)}/h ({monthlyHours}h)
                    </button>
                  </div>
                );
              })()}
            </div>

            {/* Custos Indiretos */}
            <div className="bg-[var(--surface-subtle)] p-4 border border-[var(--border)] rounded-xl space-y-3">
              <h5 className="font-bold text-[var(--fg-secondary)] flex items-center gap-1.5 text-xs">
                <Package size={13} className="text-[var(--accent)]" /> Custos Indiretos (R$)
                <HelpHint
                  title="O que entra em Custos Indiretos?"
                  description="Despesas extras do ateliê rateadas por peça vendida (saquinho, caixa, energia elétrica, cola, alicate, frete interno, internet)."
                  howToCalculate="Some o gasto médio mensal e divida pelo número médio de peças vendidas no mês."
                  impact="Os 4 campos abaixo são somados automaticamente ao Custo Total Real de cada peça."
                />
              </h5>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                    Embalagem
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={costEmbalagem}
                    onChange={(e) => setCostEmbalagem(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                  <span className="text-[10px] text-[var(--fg-subtle)] block mt-0.5">Caixa, saquinho, tag</span>
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                    Energia
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={costEnergia}
                    onChange={(e) => setCostEnergia(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                  <span className="text-[10px] text-[var(--fg-subtle)] block mt-0.5">Luz e bancada</span>
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                    Ferramentas
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={costFerramentas}
                    onChange={(e) => setCostFerramentas(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                  <span className="text-[10px] text-[var(--fg-subtle)] block mt-0.5">Desgaste alicate/cola</span>
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                    Operacional
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={costOperacional}
                    onChange={(e) => setCostOperacional(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                  <span className="text-[10px] text-[var(--fg-subtle)] block mt-0.5">Internet, gestão, gás</span>
                </div>
              </div>
            </div>

            {/* Margens & Perdas */}
            <div className="bg-[var(--surface-subtle)] p-4 border border-[var(--border)] rounded-xl space-y-3">
              <h5 className="font-bold text-[var(--fg-secondary)] flex items-center gap-1.5 text-xs">
                <Sliders size={13} className="text-[var(--accent)]" /> Margens & Perdas (%)
                <HelpHint
                  title="Margem Mínima, Ideal e Perdas"
                  description="Definem os alertas visuais do seu lucro e o percentual de segurança para pequenos desperdícios de material."
                  impact="A margem mínima serve de piso para descontos; a ideal é sua meta saudável."
                />
              </h5>
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                      Margem Mínima
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={minMargin}
                      onChange={(e) => setMinMargin(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                      className={`${inputCls} font-mono tabular-nums font-bold text-center`}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                      Margem Ideal
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={idealMargin}
                      onChange={(e) => setIdealMargin(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                      className={`${inputCls} font-mono tabular-nums font-bold text-center`}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                    % de Perda de Insumos
                  </label>
                  <input
                    type="number"
                    value={lossPercent}
                    onChange={(e) => setLossPercent(Number(e.target.value))}
                    className={`${inputCls} text-center font-mono tabular-nums font-bold text-[var(--primary)]`}
                  />
                </div>
              </div>
            </div>

            {/* Taxas de Venda */}
            <div className="bg-[var(--surface-subtle)] p-4 border border-[var(--border)] rounded-xl space-y-3">
              <h5 className="font-bold text-[var(--fg-secondary)] flex items-center gap-1.5 text-xs">
                <DollarSign size={13} className="text-[var(--accent)]" /> Taxas de Venda (%)
                <HelpHint
                  title="Taxas por Meio de Pagamento / Canal"
                  description="Percentual descontado pela maquininha, banco ou marketplace (Shopee, Mercado Livre, etc.) em cada venda."
                  howToCalculate="Confira o contrato da sua maquininha ou plataforma. Ex.: 3,5% no crédito 1x."
                  impact="Com o 'Repasse Automático' ligado, o preço sobe apenas o suficiente para proteger o seu lucro líquido."
                />
              </h5>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                    Pix / Dinheiro
                  </label>
                  <input
                    type="number"
                    value={customFeePix}
                    onChange={(e) => setCustomFeePix(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums text-center`}
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                    Cartão 1x
                  </label>
                  <input
                    type="number"
                    value={customFeeCard1x}
                    onChange={(e) => setCustomFeeCard1x(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums text-center`}
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                    Cartão 12x
                  </label>
                  <input
                    type="number"
                    value={customFeeCard12x}
                    onChange={(e) => setCustomFeeCard12x(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums text-center`}
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-[var(--fg-muted)] mb-1">
                    Marketplace
                  </label>
                  <input
                    type="number"
                    value={customFeeMarketplace}
                    onChange={(e) => setCustomFeeMarketplace(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums text-center`}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handleSaveGlobalSettings}
              leftIcon={<CheckCircle2 size={15} />}
            >
              Salvar Parâmetros Globais do Ateliê
            </Button>
          </div>
            </div>
          )}
        </Card>
      </MotionReveal>
    </div>
  );
};
