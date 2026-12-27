import { authenticateRequestAsync, matchesTenant, saveDb } from '../../../lib/server/erp-backend';
import { getSupabaseDb, mapNotificationRow, supabaseErrorResponse } from '../../../lib/server/erp-supabase';

export async function GET(request: Request) {
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return supabaseErrorResponse('notifications:GET', error);
    return Response.json((data || []).map(mapNotificationRow));
  }

  return Response.json(db.notifications.filter((n) => matchesTenant(n, tenantId)));
}

export async function DELETE(request: Request) {
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { error } = await supabase.from('notifications').delete().eq('tenant_id', tenantId);
    if (error) return supabaseErrorResponse('notifications:DELETE', error);
    return Response.json({ success: true });
  }

  db.notifications = db.notifications.filter((n) => !matchesTenant(n, tenantId));
  saveDb(db);
  return Response.json({ success: true });
}
