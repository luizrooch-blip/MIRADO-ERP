import { authenticateRequestAsync, checkPermission, matchesTenant } from '../../../../../../../lib/server/erp-backend';
import { getSupabaseDb, mapPaymentChargeRow, supabaseErrorResponse } from '../../../../../../../lib/server/erp-supabase';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'financial', 'view', ['VENDEDOR', 'ADMIN']);
  if (permError) return permError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('payment_charges')
      .select('*')
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .maybeSingle();
    if (error) return supabaseErrorResponse('gateway:charges:status', error);
    if (!data) return Response.json({ error: 'Cobrança não encontrada.' }, { status: 404 });
    return Response.json(mapPaymentChargeRow(data));
  }

  const charge = db.paymentCharges.find((c) => c.id === params.id && matchesTenant(c, tenantId));
  if (!charge) return Response.json({ error: 'Cobrança não encontrada.' }, { status: 404 });
  return Response.json(charge);
}
