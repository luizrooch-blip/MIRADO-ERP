import { authenticateRequestAsync, checkPermission, matchesTenant } from '../../../lib/server/erp-backend';
import { getSupabaseDb, mapProductionTaskRow, supabaseErrorResponse } from '../../../lib/server/erp-supabase';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'production', 'view', ['ADMIN', 'PRODUÇÃO', 'ESTOQUISTA', 'VENDEDOR']);
  if (permError) return permError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('production_tasks')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false });
    if (error) return supabaseErrorResponse('production:GET', error);
    return Response.json((data || []).map(mapProductionTaskRow));
  }

  return Response.json(db.productionTasks.filter((t) => matchesTenant(t, tenantId)));
}
