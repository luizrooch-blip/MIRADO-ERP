import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  mapInventoryRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../lib/server/erp-supabase';
import { generateNextInventoryCode } from '../../../utils/sku';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'inventory', 'view', ['ADMIN', 'ESTOQUISTA', 'VENDEDOR', 'PRODUÇÃO']);
  if (permError) return permError;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const limit = Math.max(1, Math.min(200, parseInt(searchParams.get('limit') || '15', 10)));
  const search = (searchParams.get('search') || '').trim();
  const category = (searchParams.get('category') || '').trim();

  const supabase = getSupabaseDb();
  let list: any[];
  if (supabase) {
    let query = supabase
      .from('inventory_items')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false });
    if (category) query = query.eq('category', category);
    const { data, error } = await query;
    if (error) return supabaseErrorResponse('inventory:GET', error);
    list = (data || []).map(mapInventoryRow);
  } else {
    list = db.inventory.filter((i) => matchesTenant(i, tenantId));
    if (category) list = list.filter((i) => i.category === category);
  }

  if (search) {
    const q = search.toLowerCase();
    list = list.filter((i) => (i.name || '').toLowerCase().includes(q) || (i.code || '').toLowerCase().includes(q));
  }

  const total = list.length;
  const paginated = list.slice((page - 1) * limit, page * limit);
  return Response.json({ data: paginated, page, limit, total, totalPages: Math.ceil(total / limit) });
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'inventory', 'create', ['ADMIN', 'ESTOQUISTA']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const {
    id,
    name,
    category,
    code,
    description,
    supplier,
    unit,
    purchaseUnit,
    stockUnit,
    consumptionUnit,
    packageQty,
    packageWeightG,
    conversionFactor,
    weightG,
    quantity,
    minQuantity,
    reorderPoint,
    unitValue,
    averageCost,
    quantityOrigin,
    conversionFactorOrigin,
    purchasePrice,
    freightCost,
    discountCost,
    taxCost,
    additionalExpenses,
    totalAcquisitionCost,
    calcMethod,
    materialType,
    dimensions,
    imageUrl,
    purchaseUrl,
    notes,
    movements,
    status,
  } = body;

  const resolvedCategory = String(category || '').trim() || 'Outros';
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: existingRows, error: listErr } = await supabase
      .from('inventory_items')
      .select('category, code')
      .eq('tenant_id', tenantId);
    if (listErr) return supabaseErrorResponse('inventory:POST:list', listErr);

    const resolvedCode =
      String(code || '').trim().toUpperCase() ||
      generateNextInventoryCode(resolvedCategory, existingRows || []);

    if (!name || !resolvedCode || unitValue === undefined || quantity === undefined) {
      return Response.json({ error: 'Validation', message: 'Nome, categoria/código SKU, quantidade e preço unitário são obrigatórios.' }, { status: 400 });
    }

    const rowId = generateEntityId();
    const { data, error } = await supabase
      .from('inventory_items')
      .insert({
        id: rowId,
        tenant_id: tenantId,
        code: resolvedCode,
        name: String(name).trim(),
        category: resolvedCategory,
        description: description || '',
        supplier: supplier || '',
        unit: unit || stockUnit || 'unidade',
        purchase_unit: purchaseUnit || unit || 'unidade',
        stock_unit: stockUnit || unit || 'unidade',
        consumption_unit: consumptionUnit || unit || 'unidade',
        package_qty: Number(packageQty) || 1,
        package_weight_g: Number(packageWeightG) || 0,
        conversion_factor: Number(conversionFactor) || 1,
        weight_g: Number(weightG) || 0,
        quantity: Math.max(0, Number(quantity) || 0),
        min_quantity: Math.max(0, Number(minQuantity) || 0),
        ...(reorderPoint !== undefined ? { reorder_point: Math.max(0, Number(reorderPoint) || 0) } : {}),
        unit_value: Math.max(0, Number(unitValue) || 0),
        ...(averageCost !== undefined ? { average_cost: Math.max(0, Number(averageCost) || 0) } : {}),
        ...(quantityOrigin !== undefined ? { quantity_origin: quantityOrigin } : {}),
        ...(conversionFactorOrigin !== undefined ? { conversion_factor_origin: conversionFactorOrigin } : {}),
        ...(purchasePrice !== undefined ? { purchase_price: Math.max(0, Number(purchasePrice) || 0) } : {}),
        ...(freightCost !== undefined ? { freight_cost: Math.max(0, Number(freightCost) || 0) } : {}),
        ...(discountCost !== undefined ? { discount_cost: Math.max(0, Number(discountCost) || 0) } : {}),
        ...(taxCost !== undefined ? { tax_cost: Math.max(0, Number(taxCost) || 0) } : {}),
        ...(additionalExpenses !== undefined ? { additional_expenses: Math.max(0, Number(additionalExpenses) || 0) } : {}),
        ...(totalAcquisitionCost !== undefined ? { total_acquisition_cost: Math.max(0, Number(totalAcquisitionCost) || 0) } : {}),
        calc_method: calcMethod || 'fixed',
        material_type: materialType || '',
        dimensions: dimensions || '',
        image_url: imageUrl || '',
        purchase_url: purchaseUrl || '',
        notes: notes || '',
        movements: Array.isArray(movements) ? movements : [],
        status: status || 'active',
      })
      .select('*')
      .single();

    if (error) return supabaseErrorResponse('inventory:POST', error);

    await recordAuditLogAsync(db, user.email, 'Insumo adicionado', `Registrado insumo ${name} (${resolvedCode}) na unidade ${tenantId}`, tenantId);
    return Response.json(mapInventoryRow(data), { status: 201 });
  }

  const tenantInventory = db.inventory.filter((i) => matchesTenant(i, tenantId) || (i.tenantId || i.organizationId) === tenantId);
  const resolvedCode = String(code || '').trim().toUpperCase() || generateNextInventoryCode(resolvedCategory, tenantInventory);

  if (!name || !resolvedCode || unitValue === undefined || quantity === undefined) {
    return Response.json({ error: 'Validation', message: 'Nome, categoria/código SKU, quantidade e preço unitário são obrigatórios.' }, { status: 400 });
  }

  const newItem = {
    id: id || 'm' + Date.now(),
    tenantId,
    name: String(name).trim(),
    category: resolvedCategory,
    code: resolvedCode,
    description: description || '',
    supplier: supplier || '',
    unit: unit || stockUnit || 'unidade',
    purchaseUnit: purchaseUnit || unit || 'unidade',
    stockUnit: stockUnit || unit || 'unidade',
    consumptionUnit: consumptionUnit || unit || 'unidade',
    packageQty: Number(packageQty) || 1,
    packageWeightG: Number(packageWeightG) || 0,
    conversionFactor: Number(conversionFactor) || 1,
    weightG: Number(weightG) || 0,
    quantity: Math.max(0, Number(quantity) || 0),
    minQuantity: Math.max(0, Number(minQuantity) || 0),
    unitValue: Math.max(0, Number(unitValue) || 0),
    calcMethod: calcMethod || 'fixed',
    materialType: materialType || '',
    dimensions: dimensions || '',
    imageUrl: imageUrl || '',
    purchaseUrl: purchaseUrl || '',
    notes: notes || '',
    movements: Array.isArray(movements) ? movements : [],
    status: status || 'active',
    createdAt: new Date().toISOString(),
  };

  db.inventory.push(newItem);
  saveDb(db);
  writeAuditLog(db, user.email, 'Insumo adicionado', `Registrado insumo ${name} (${resolvedCode}) na unidade ${tenantId}`, tenantId);
  return Response.json(newItem, { status: 201 });
}
