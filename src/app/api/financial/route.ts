import { authenticateRequest, checkPermission, checkSubscriptionAccess, matchesTenant, saveDb, writeAuditLog } from '../../../lib/server/erp-backend';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'view', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  return Response.json(db.transactions.filter((t) => matchesTenant(t, tenantId)));
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'create', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccess(db, tenantId);
  if (subError) return subError;

  const { type, category, contactName, value, date, paymentMethod, notes } = await request.json().catch(() => ({}));
  if (!category || !contactName || value === undefined) {
    return Response.json({ error: 'Validation', message: 'Categoria, contato e valor são obrigatórios.' }, { status: 400 });
  }

  const numValue = Math.abs(Number(value) || 0);
  const newTransaction = {
    id: 'tr' + Date.now(),
    tenantId,
    type: type || 'expense',
    category,
    contactName,
    value: numValue,
    date: date || new Date().toISOString().split('T')[0],
    paymentMethod: paymentMethod || 'pix',
    notes: notes || '',
    createdAt: new Date().toISOString(),
  };

  db.transactions.unshift(newTransaction);
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Lançamento financeiro', `Adicionado lançamento R$ ${numValue.toFixed(2)} - ${category} na unidade ${tenantId}`, tenantId);
  return Response.json(newTransaction, { status: 201 });
}
