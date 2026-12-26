import { authenticateRequest, checkPermission, checkSubscriptionAccess, matchesTenant, saveDb, writeAuditLog } from '../../../lib/server/erp-backend';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'products', 'view', ['ADMIN', 'VENDEDOR', 'ESTOQUISTA', 'PRODUÇÃO']);
  if (permError) return permError;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get('search') || '';
  const category = searchParams.get('category') || '';

  let list = db.products.filter((p) => matchesTenant(p, tenantId));
  if (search) {
    const q = search.toLowerCase();
    list = list.filter((p) => (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q));
  }
  if (category) list = list.filter((p) => p.category === category);

  return Response.json(list);
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'products', 'create', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccess(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const { name, category, sku, description, productionTimeMin, finalWeightG, sellingPrice, composition, status } = body;
  if (!name || !sku || sellingPrice === undefined) {
    return Response.json({ error: 'Validation', message: 'Nome, SKU e preço de venda são obrigatórios.' }, { status: 400 });
  }

  const newProduct = {
    id: 'p' + Date.now(),
    tenantId,
    name,
    category: category || 'Geral',
    sku,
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
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Produto criado', `Adicionado produto ${name} na unidade ${tenantId}`, tenantId);
  return Response.json(newProduct, { status: 201 });
}
