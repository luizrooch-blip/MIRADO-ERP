import { authenticateRequestAsync, checkPermission } from '../../../lib/server/erp-backend';
import { getSupabaseDb, mapAuditLogRow, supabaseErrorResponse } from '../../../lib/server/erp-supabase';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'settings', 'view', ['ADMIN']);
  if (roleError) return roleError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) return supabaseErrorResponse('logs:GET', error);
    return Response.json((data || []).map(mapAuditLogRow));
  }

  return Response.json(db.auditLogs.filter((log) => (log.tenantId || 'tenant_atelie_sagrado') === tenantId));
}
