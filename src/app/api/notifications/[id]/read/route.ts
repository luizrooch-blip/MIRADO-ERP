import { authenticateRequest, matchesTenant, saveDb } from '../../../../../lib/server/erp-backend';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const idx = db.notifications.findIndex((n) => n.id === params.id && matchesTenant(n, tenantId));
  if (idx !== -1) {
    db.notifications[idx].read = true;
    await saveDb(db);
  }
  return Response.json({ success: true });
}
