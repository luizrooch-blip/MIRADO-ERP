import { authenticateRequestAsync, matchesTenant, saveDb } from '../../../../lib/server/erp-backend';
import { getSupabaseDb, supabaseErrorResponse } from '../../../../lib/server/erp-supabase';

export async function POST(request: Request) {
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('tenant_id', tenantId)
      .eq('is_read', false);
    if (error) return supabaseErrorResponse('notifications:read-all', error);
    return Response.json({ success: true });
  }

  db.notifications.forEach((n) => {
    if (matchesTenant(n, tenantId)) n.read = true;
  });
  saveDb(db);
  return Response.json({ success: true });
}
