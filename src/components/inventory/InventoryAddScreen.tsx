import React, { useState, useMemo } from 'react';
import { InventoryItem } from '../../types/erp';
import {
  ArrowLeft,
  Package,
  Sparkles,
  Image as ImageIcon,
  Check,
  DollarSign,
  Layers,
  Tag,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { Button, Card } from '../ui';
import { toast } from '../Toast';
import {
  PURCHASE_UNITS,
  STOCK_UNITS,
  CONSUMPTION_UNITS,
  calculateAcquisitionBreakdown,
  calculateComponentCostWithLoss,
} from '../../utils/units';
import {
  buildMergedInventoryCategories,
  generateNextInventoryCode,
  getInventoryCategoryPrefix,
} from '../../utils/sku';

export interface InventoryAddScreenProps {
  onBack: () => void;
  onSave: (itemData: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted'>) => void;
  categories: string[];
  existingItems?: InventoryItem[];
}

const fieldClass =
  'w-full px-3.5 py-2 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] text-xs placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--focus-ring)] transition-all';

export const InventoryAddScreen: React.FC<InventoryAddScreenProps> = ({
  onBack,
  onSave,
  categories,
  existingItems = [],
}) => {
  const categoryOptions = useMemo(
    () => buildMergedInventoryCategories(categories),
    [categories]
  );

  // All form fields start blank; SKU is generated sequentially when a category is selected
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [code, setCode] = useState('');
  const [materialType, setMaterialType] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [supplier, setSupplier] = useState('');
  const [purchaseUrl, setPurchaseUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [status] = useState<'active' | 'inactive'>('active');

  const [purchaseUnit, setPurchaseUnit] = useState('pacote');
  const [stockUnit, setStockUnit] = useState('unidade');
  const [consumptionUnit, setConsumptionUnit] = useState('unidade');

  const [packageQty, setPackageQty] = useState<string>('');
  const [packageWeightG, setPackageWeightG] = useState<string>('');
  const [quantityOrigin, setQuantityOrigin] = useState<'estimado' | 'fornecedor' | 'conferido'>('estimado');
  const [conversionFactorOrigin] = useState<'estimado' | 'fornecedor' | 'conferido'>('fornecedor');

  const [purchasePrice, setPurchasePrice] = useState<string>('');
  const [discountCost, setDiscountCost] = useState<string>('');
  const [freightCost, setFreightCost] = useState<string>('');
  const [taxCost, setTaxCost] = useState<string>('');
  const [additionalExpenses, setAdditionalExpenses] = useState<string>('');

  const [initialQuantity, setInitialQuantity] = useState<string>('');
  const [minQuantity, setMinQuantity] = useState<string>('');
  const [reorderPoint, setReorderPoint] = useState<string>('');

  const packageQtyNum = parseFloat(packageQty) || 0;
  const packageWeightGNum = parseFloat(packageWeightG) || 0;
  const purchasePriceNum = parseFloat(purchasePrice) || 0;
  const discountCostNum = parseFloat(discountCost) || 0;
  const freightCostNum = parseFloat(freightCost) || 0;
  const taxCostNum = parseFloat(taxCost) || 0;
  const additionalExpensesNum = parseFloat(additionalExpenses) || 0;
  const initialQuantityNum = parseFloat(initialQuantity) || 0;
  const minQuantityNum = parseFloat(minQuantity) || 0;
  const reorderPointNum = parseFloat(reorderPoint) || 0;

  const breakdown = useMemo(() => {
    return calculateAcquisitionBreakdown({
      purchasePrice: purchasePriceNum,
      freightCost: freightCostNum,
      discountCost: discountCostNum,
      taxCost: taxCostNum,
      additionalExpenses: additionalExpensesNum,
      packageQty: packageQtyNum,
      packageWeightG: packageWeightGNum,
      purchaseUnit,
      stockUnit,
      consumptionUnit,
    });
  }, [
    purchasePriceNum,
    freightCostNum,
    discountCostNum,
    taxCostNum,
    additionalExpensesNum,
    packageQtyNum,
    packageWeightGNum,
    purchaseUnit,
    stockUnit,
    consumptionUnit,
  ]);

  const simulation = useMemo(() => {
    return calculateComponentCostWithLoss(30, breakdown.unitCost, 2);
  }, [breakdown.unitCost]);

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Formato inválido', 'Envie apenas imagens JPEG, PNG, WebP ou GIF.');
      e.target.value = '';
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Arquivo muito grande', 'A imagem do insumo deve ter no máximo 4 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(16, Math.round(img.width * scale));
        canvas.height = Math.max(16, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const mime = file.type === 'image/png' ? 'image/png' : 'image/webp';
          setImageUrl(canvas.toDataURL(mime, 0.88));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error('Validação', 'Informe o nome da matéria-prima / insumo.');
      return;
    }

    if (!category) {
      toast.error('Validação', 'Selecione a categoria do insumo para gerar o código SKU.');
      return;
    }

    const resolvedCode =
      code.trim().toUpperCase() || generateNextInventoryCode(category, existingItems);
    if (!resolvedCode) {
      toast.error('Validação', 'Informe o código SKU do insumo.');
      return;
    }

    if (packageQtyNum <= 0 && stockUnit === 'unidade') {
      toast.error('Validação', 'A quantidade utilizável por embalagem deve ser superior a zero.');
      return;
    }

    const unitValue = breakdown.unitCost > 0 ? breakdown.unitCost : 0;
    const finalStockQty = Math.max(0, initialQuantityNum);

    const newItemPayload: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted'> = {
      name: name.trim(),
      category,
      code: resolvedCode,
      description: description.trim(),
      supplier: supplier.trim(),
      unit: stockUnit,
      weightG: breakdown.weightPerUnitG,
      quantity: finalStockQty,
      minQuantity: minQuantityNum,
      reorderPoint: reorderPointNum,
      unitValue,
      averageCost: unitValue,
      calcMethod: stockUnit === 'grama' || packageWeightGNum > 0 ? 'weight' : 'fixed',
      notes: notes.trim(),
      status,
      imageUrl: imageUrl.trim(),
      materialType: materialType.trim(),
      dimensions: dimensions.trim(),
      purchaseUrl: purchaseUrl.trim(),
      purchaseUnit,
      stockUnit,
      consumptionUnit,
      packageQty: packageQtyNum,
      packageWeightG: packageWeightGNum,
      quantityOrigin,
      conversionFactor: packageQtyNum > 0 ? packageQtyNum : 1,
      conversionFactorOrigin,
      purchasePrice: purchasePriceNum,
      freightCost: freightCostNum,
      discountCost: discountCostNum,
      taxCost: taxCostNum,
      additionalExpenses: additionalExpensesNum,
      totalAcquisitionCost: breakdown.totalAcquisitionCost,
      reserved: 0,
      available: finalStockQty,
      movements: [
        {
          id: 'mov_init_' + Date.now(),
          date: new Date().toISOString(),
          type: 'entrada',
          amount: finalStockQty,
          balanceBefore: 0,
          balanceAfter: finalStockQty,
          unitValue,
          cost: Number((finalStockQty * unitValue).toFixed(2)),
          reason: `Cadastro inicial inteligente (${quantityOrigin}): Custo de aquisição R$ ${breakdown.totalAcquisitionCost.toFixed(2)}`,
          sourceType: 'compra',
          user: 'Almoxarife',
        },
      ],
    };

    onSave(newItemPayload);
  };

  return (
    <div className="space-y-6 pb-12 select-none animate-slide-in-up">
      <Card padding="md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBack}
              className="text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--primary)] transition-colors flex items-center gap-1.5 cursor-pointer mb-1"
            >
              <ArrowLeft size={14} />
              Voltar ao Almoxarifado
            </button>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--fg)] flex items-center gap-2">
              <Package className="text-[var(--primary)]" size={22} />
              Novo Insumo Inteligente
            </h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Controle inteligente com 3 unidades independentes, custeio médio ponderado móvel e integração com composições.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
            leftIcon={<ArrowLeft size={14} />}
          >
            Cancelar
          </Button>
        </div>
      </Card>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <Card padding="lg" className="space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="font-bold tracking-tight text-base text-[var(--fg)] flex items-center gap-2">
                <Tag size={18} className="text-[var(--primary)]" />
                1. Identificação do Insumo
              </h3>
              <span className="text-[11px] text-[var(--fg-subtle)] font-mono">Etapa 1 de 4</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Nome da Matéria-Prima / Insumo *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Bola Lisa ABS 8 mm"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`${fieldClass} py-2.5 font-semibold`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Categoria *
                </label>
                <select
                  required
                  value={category}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setCategory(nextCat);
                    setCode(nextCat ? generateNextInventoryCode(nextCat, existingItems) : '');
                  }}
                  className={fieldClass}
                >
                  <option value="">Selecione uma categoria...</option>
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c} ({getInventoryCategoryPrefix(c)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Código SKU / Referência *
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder={
                    category
                      ? `${getInventoryCategoryPrefix(category)}-001`
                      : 'Selecione a categoria...'
                  }
                  className={`${fieldClass} font-mono font-bold uppercase`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Material
                </label>
                <input
                  type="text"
                  placeholder="Ex: ABS, Cristal, Metal Ouro Velho, Madeira"
                  value={materialType}
                  onChange={(e) => setMaterialType(e.target.value)}
                  className={fieldClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Dimensões / Calibre
                </label>
                <input
                  type="text"
                  placeholder="Ex: 8 mm, 10 mm, 45x30 mm, 1.0 mm"
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                  className={fieldClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Fornecedor
                </label>
                <input
                  type="text"
                  placeholder="Ex: Armarinho Santa Cecília, Shopee Oficial"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  className={fieldClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Link de Compra (Shopee, Fornecedor ou Mercado Livre)
                </label>
                <input
                  type="url"
                  placeholder="https://shopee.com.br/produto/..."
                  value={purchaseUrl}
                  onChange={(e) => setPurchaseUrl(e.target.value)}
                  className={fieldClass}
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <label className="block text-xs font-semibold text-[var(--fg-secondary)]">
                  Fotografia do Insumo (URL ou Upload · usada no Studio Virtual)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="https://... ou envie um arquivo"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    className={`${fieldClass} flex-1 min-w-0 sm:min-w-[200px]`}
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--primary-soft-border)] bg-[var(--primary-soft)] hover:opacity-90 text-[var(--primary)] text-xs font-semibold cursor-pointer transition-opacity whitespace-nowrap">
                    <Upload size={14} />
                    <span>Enviar Foto</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleImageFileUpload} className="hidden" />
                  </label>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="px-2.5 py-2 rounded-xl border border-[var(--border)] text-xs text-[var(--fg-muted)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    >
                      Limpar
                    </button>
                  )}
                </div>
                {imageUrl && (
                  <div className="flex items-center gap-3 p-2 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
                    <img
                      src={imageUrl}
                      alt="Prévia do insumo"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-contain bg-[var(--surface)] border border-[var(--border)]"
                    />
                    <span className="text-[11px] text-[var(--fg-muted)]">
                      Prévia carregada para recorte automático no Studio Virtual
                    </span>
                  </div>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Descrição e Observações Técnicas
                </label>
                <textarea
                  rows={2}
                  placeholder="Detalhes sobre acabamento, durabilidade, banho ou cuidados na montagem"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={fieldClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Notas Internas do Almoxarifado
                </label>
                <input
                  type="text"
                  placeholder="Localização da gaveta, lote ou observação rápida"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>
          </Card>

          <Card padding="lg" className="space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="font-bold tracking-tight text-base text-[var(--fg)] flex items-center gap-2">
                <Layers size={18} className="text-[var(--primary)]" />
                2. Unidades de Medida e Conversões Inteligentes
              </h3>
              <span className="text-[11px] text-[var(--fg-subtle)] font-mono">Etapa 2 de 4</span>
            </div>

            <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
              O sistema adota 3 unidades independentes: como você <strong>compra</strong> no armarinho, como você <strong>controla o estoque</strong> físico e como você <strong>consome</strong> na ficha técnica do produto.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  1. Unidade de Compra
                </label>
                <select
                  value={purchaseUnit}
                  onChange={(e) => setPurchaseUnit(e.target.value)}
                  className={`${fieldClass} font-medium`}
                >
                  {PURCHASE_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>{u.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  2. Unidade de Estoque
                </label>
                <select
                  value={stockUnit}
                  onChange={(e) => setStockUnit(e.target.value)}
                  className={`${fieldClass} font-medium`}
                >
                  {STOCK_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>{u.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  3. Unidade de Consumo (BOM)
                </label>
                <select
                  value={consumptionUnit}
                  onChange={(e) => setConsumptionUnit(e.target.value)}
                  className={`${fieldClass} font-medium`}
                >
                  {CONSUMPTION_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>{u.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Quantidade p/ Embalagem ({stockUnit}) *
                </label>
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  placeholder="Ex: 2000"
                  value={packageQty}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setPackageQty(raw);
                    setInitialQuantity(raw);
                  }}
                  className={`${fieldClass} font-mono tabular-nums font-bold`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Peso da Embalagem (g)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Ex: 500"
                  value={packageWeightG}
                  onChange={(e) => setPackageWeightG(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Origem do Fator / Quantidade
                </label>
                <select
                  value={quantityOrigin}
                  onChange={(e) => setQuantityOrigin(e.target.value as 'estimado' | 'fornecedor' | 'conferido')}
                  className={fieldClass}
                >
                  <option value="estimado">Estimado pelo fornecedor</option>
                  <option value="fornecedor">Informação oficial da embalagem</option>
                  <option value="conferido">Conferido na bancada (pesagem/contagem)</option>
                </select>
              </div>
            </div>
          </Card>

          <Card padding="lg" className="space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="font-bold tracking-tight text-base text-[var(--fg)] flex items-center gap-2">
                <DollarSign size={18} className="text-[var(--primary)]" />
                3. Aquisição & Custeio (Fórmula Oficial)
              </h3>
              <span className="text-[11px] text-[var(--fg-subtle)] font-mono">Etapa 3 de 4</span>
            </div>

            <p className="text-xs text-[var(--fg-muted)]">
              Fórmula: <strong>Custo de Aquisição = Preço − Descontos + Frete + Tributos + Despesas</strong>. O custo unitário é dividido pela quantidade utilizável.
            </p>

            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1">
                  Preço do Lote *
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0,00"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums font-bold`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1">
                  Frete Rateado
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0,00"
                  value={freightCost}
                  onChange={(e) => setFreightCost(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1">
                  Descontos (-)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0,00"
                  value={discountCost}
                  onChange={(e) => setDiscountCost(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1">
                  Tributos
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0,00"
                  value={taxCost}
                  onChange={(e) => setTaxCost(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--fg-secondary)] mb-1">
                  Despesas Acessórias
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0,00"
                  value={additionalExpenses}
                  onChange={(e) => setAdditionalExpenses(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="bg-[var(--primary-soft)] border border-[var(--primary-soft-border)] p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[11px] uppercase font-bold tracking-wider text-[var(--primary)] block">
                  Custo Total de Aquisição Calculado
                </span>
                <span className="text-xl font-bold font-mono tabular-nums text-[var(--fg)]">
                  R$ {breakdown.totalAcquisitionCost.toFixed(2)}
                </span>
              </div>
              <div className="flex flex-wrap gap-4 sm:border-l sm:border-[var(--primary-soft-border)] sm:pl-4">
                <div>
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[var(--primary)] block">
                    Custo Unitário ({stockUnit})
                  </span>
                  <span className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    R$ {breakdown.unitCost.toFixed(4)}
                  </span>
                </div>
                {breakdown.costPerGram > 0 && (
                  <div>
                    <span className="text-[11px] uppercase font-bold tracking-wider text-[var(--primary)] block">
                      Custo por Grama
                    </span>
                    <span className="text-xl font-bold font-mono tabular-nums text-[var(--fg)]">
                      R$ {breakdown.costPerGram.toFixed(4)}/g
                    </span>
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Card padding="lg" className="space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="font-bold tracking-tight text-base text-[var(--fg)] flex items-center gap-2">
                <ShieldCheck size={18} className="text-[var(--primary)]" />
                4. Gestão, Estoque Inicial e Reposição
              </h3>
              <span className="text-[11px] text-[var(--fg-subtle)] font-mono">Etapa 4 de 4</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Estoque Físico Inicial ({stockUnit})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={initialQuantity}
                  onChange={(e) => setInitialQuantity(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums font-bold`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Estoque Mínimo de Segurança
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={minQuantity}
                  onChange={(e) => setMinQuantity(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--fg-secondary)] mb-1">
                  Ponto de Reposição (Reorder Point)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={reorderPoint}
                  onChange={(e) => setReorderPoint(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <Card padding="lg" className="space-y-5 lg:sticky lg:top-24">
            <h4 className="font-bold tracking-tight text-sm text-[var(--fg)] flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <span>Card de Ficha Técnica</span>
              <Sparkles size={16} className="text-[var(--primary)]" />
            </h4>

            <div className="w-full h-44 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border)] flex items-center justify-center overflow-hidden">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={name || 'Preview Insumo'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-[var(--fg-subtle)] gap-1.5 p-4 text-center">
                  <ImageIcon size={28} />
                  <span className="text-[11px] font-medium">Insira uma URL de imagem para visualizar a peça</span>
                </div>
              )}
            </div>

            <div className="space-y-2 text-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)] block">
                {category || 'Sem categoria'}
              </span>
              <h4 className="font-bold tracking-tight text-base text-[var(--fg)] leading-snug">
                {name || 'Nome do Insumo'}
              </h4>
              <p className="text-[11px] text-[var(--fg-muted)] font-mono">
                SKU: {code || '—'} {materialType || dimensions ? `• ${materialType} ${dimensions ? `(${dimensions})` : ''}` : ''}
              </p>
            </div>

            <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-2xl p-4 space-y-2.5 text-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--fg-muted)] block">
                Simulação de Consumo no Terço
              </span>
              <div className="flex justify-between items-center">
                <span className="text-[var(--fg-secondary)]">Consumo de 30 peças:</span>
                <strong className="font-mono tabular-nums text-[var(--fg)]">R$ {simulation.baseCost.toFixed(3)}</strong>
              </div>
              <div className="flex justify-between items-center text-[var(--primary)]">
                <span>Com perda técnica de 2%:</span>
                <strong className="font-mono tabular-nums">R$ {simulation.costWithLoss.toFixed(3)}</strong>
              </div>
              <div className="pt-2 border-t border-[var(--border)] flex justify-between items-center text-emerald-700 dark:text-emerald-400 font-bold">
                <span>Custo Unitário Calculado:</span>
                <span className="font-mono tabular-nums">R$ {breakdown.unitCost.toFixed(4)}</span>
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                size="lg"
                className="w-full justify-center"
                leftIcon={<Check size={16} />}
              >
                Gravar Matéria-Prima no Estoque
              </Button>
            </div>
          </Card>
        </div>
      </form>
    </div>
  );
};
