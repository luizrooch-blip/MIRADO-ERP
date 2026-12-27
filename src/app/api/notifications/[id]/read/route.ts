import { authenticateRequestAsync, matchesTenant, saveDb } from '../../../../../lib/server/erp-backend';
import { getSupabaseDb, supabaseErrorResponse } from '../../../../../lib/server/erp-supabase';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', params.id)
      .eq('tenant_id', tenantId);
    if (error) return supabaseErrorResponse('notifications:read', error);
    return Response.json({ success: true });
  }

  const idx = db.notifications.findIndex((n) => n.id === params.id && matchesTenant(n, tenantId));
  if (idx !== -1) {
    db.notifications[idx].read = true;
    saveDb(db);
  }
  return Response.json({ success: true });
}
