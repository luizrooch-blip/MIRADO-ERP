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
  mapProductRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../lib/server/erp-supabase';
import { generateNextProductSku } from '../../../utils/sku';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'products', 'view', ['ADMIN', 'VENDEDOR', 'ESTOQUISTA', 'PRODUÇÃO']);
  if (permError) return permError;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get('search') || '').trim();
  const category = (searchParams.get('category') || '').trim();

  const supabase = getSupabaseDb();
  let list: any[];
  if (supabase) {
    let query = supabase
      .from('products')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false });
    if (category) query = query.eq('category', category);
    const { data, error } = await query;
    if (error) return supabaseErrorResponse('products:GET', error);
    list = (data || []).map(mapProductRow);
  } else {
    list = db.products.filter((p) => matchesTenant(p, tenantId));
    if (category) list = list.filter((p) => p.category === category);
  }

  if (search) {
    const q = search.toLowerCase();
    list = list.filter((p) => (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q));
  }

  return Response.json(list);
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'products', 'create', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const { name, category, sku, description, productionTimeMin, finalWeightG, sellingPrice, composition, status } = body;
  const resolvedCategory = String(category || '').trim() || 'Outros';
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: existingRows, error: listErr } = await supabase
      .from('products')
      .select('category, sku')
      .eq('tenant_id', tenantId);
    if (listErr) return supabaseErrorResponse('products:POST:list', listErr);

    const resolvedSku =
      String(sku || '').trim().toUpperCase() ||
      generateNextProductSku(resolvedCategory, existingRows || []);

    if (!name || !resolvedSku || sellingPrice === undefined) {
      return Response.json({ error: 'Validation', message: 'Nome, categoria/SKU e preço de venda são obrigatórios.' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('products')
      .insert({
        id: generateEntityId(),
        tenant_id: tenantId,
        sku: resolvedSku,
        name: String(name).trim(),
        category: resolvedCategory,
        description: description || '',
        image: typeof body.image === 'string' ? body.image : '',
        production_time_min: Math.max(0, Number(productionTimeMin) || 0),
        final_weight_g: Math.max(0, Number(finalWeightG) || 0),
        selling_price: Math.max(0, Number(sellingPrice) || 0),
        composition: Array.isArray(composition) ? composition : [],
        status: status || 'active',
      })
      .select('*')
      .single();

    if (error) return supabaseErrorResponse('products:POST', error);

    await recordAuditLogAsync(db, user.email, 'Produto criado', `Adicionado produto ${data.name} (${resolvedSku}) na unidade ${tenantId}`, tenantId);
    return Response.json(mapProductRow(data), { status: 201 });
  }

  const tenantProducts = db.products.filter((p) => matchesTenant(p, tenantId) || (p.tenantId || p.organizationId) === tenantId);
  const resolvedSku = String(sku || '').trim().toUpperCase() || generateNextProductSku(resolvedCategory, tenantProducts);

  if (!name || !resolvedSku || sellingPrice === undefined) {
    return Response.json({ error: 'Validation', message: 'Nome, categoria/SKU e preço de venda são obrigatórios.' }, { status: 400 });
  }

  const newProduct = {
    id: 'p' + Date.now(),
    tenantId,
    name: String(name).trim(),
    category: resolvedCategory,
    sku: resolvedSku,
    description: description || '',
    image: typeof body.image === 'string' ? body.image : '',
    productionTimeMin: Math.max(0, Number(productionTimeMin) || 0),
    finalWeightG: Math.max(0, Number(finalWeightG) || 0),
    sellingPrice: Math.max(0, Number(sellingPrice) || 0),
    composition: Array.isArray(composition) ? composition : [],
    status: status || 'active',
    createdAt: new Date().toISOString(),
  };

  db.products.push(newProduct);
  saveDb(db);
  writeAuditLog(db, user.email, 'Produto criado', `Adicionado produto ${newProduct.name} (${newProduct.sku}) na unidade ${tenantId}`, tenantId);
  return Response.json(newProduct, { status: 201 });
}
