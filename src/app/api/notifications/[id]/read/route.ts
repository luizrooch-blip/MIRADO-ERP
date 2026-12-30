import { authenticateRequestAsync, matchesTenant, saveDb } from '../../../../../lib/server/erp-backend';
import { getSupabaseDb, supabaseErrorResponse } from '../../../../../lib/server/erp-supabase';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const body = await request.json().catch(() => ({}));
  const nextRead = typeof body?.read === 'boolean' ? body.read : true;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: nextRead })
      .eq('id', params.id)
      .eq('tenant_id', tenantId);
    if (error) return supabaseErrorResponse('notifications:read', error);
    return Response.json({ success: true, read: nextRead });
  }

  const idx = db.notifications.findIndex((n) => n.id === params.id && matchesTenant(n, tenantId));
  if (idx !== -1) {
    db.notifications[idx].read = nextRead;
    saveDb(db);
  }
  return Response.json({ success: true, read: nextRead });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', params.id)
      .eq('tenant_id', tenantId);
    if (error) return supabaseErrorResponse('notifications:delete-one', error);
    return Response.json({ success: true });
  }

  const before = db.notifications.length;
  db.notifications = db.notifications.filter(
    (n) => !(n.id === params.id && matchesTenant(n, tenantId))
  );
  if (db.notifications.length !== before) {
    saveDb(db);
  }
  return Response.json({ success: true });
}
