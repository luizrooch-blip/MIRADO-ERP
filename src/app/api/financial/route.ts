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
  mapTransactionRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../lib/server/erp-supabase';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'view', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('financial_transactions')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) return supabaseErrorResponse('financial:GET', error);
    return Response.json((data || []).map(mapTransactionRow));
  }

  return Response.json(db.transactions.filter((t) => matchesTenant(t, tenantId)));
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'create', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const { type, category, contactName, value, date, paymentMethod, notes } = await request.json().catch(() => ({}));
  if (!category || !contactName || value === undefined) {
    return Response.json({ error: 'Validation', message: 'Categoria, contato e valor são obrigatórios.' }, { status: 400 });
  }

  const numValue = Math.abs(Number(value) || 0);
  const occurredOn = date || new Date().toISOString().split('T')[0];
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data, error } = await supabase
      .from('financial_transactions')
      .insert({
        id: generateEntityId(),
        tenant_id: tenantId,
        type: type === 'income' ? 'income' : 'expense',
        category,
        contact_name: contactName,
        value: numValue,
        occurred_on: occurredOn,
        payment_method: paymentMethod || 'pix',
        notes: notes || '',
      })
      .select('*')
      .single();
    if (error) return supabaseErrorResponse('financial:POST', error);

    await recordAuditLogAsync(
      db,
      user.email,
      'Lançamento financeiro',
      `Adicionado lançamento R$ ${numValue.toFixed(2)} - ${category} na unidade ${tenantId}`,
      tenantId
    );
    return Response.json(mapTransactionRow(data), { status: 201 });
  }

  const newTransaction = {
    id: 'tr' + Date.now(),
    tenantId,
    type: type || 'expense',
    category,
    contactName,
    value: numValue,
    date: occurredOn,
    paymentMethod: paymentMethod || 'pix',
    notes: notes || '',
    createdAt: new Date().toISOString(),
  };

  db.transactions.unshift(newTransaction);
  saveDb(db);
  writeAuditLog(db, user.email, 'Lançamento financeiro', `Adicionado lançamento R$ ${numValue.toFixed(2)} - ${category} na unidade ${tenantId}`, tenantId);
  return Response.json(newTransaction, { status: 201 });
}
