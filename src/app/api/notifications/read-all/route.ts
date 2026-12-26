import { authenticateRequest, matchesTenant, saveDb } from '../../../../lib/server/erp-backend';

export async function POST(request: Request) {
  const { tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  db.notifications.forEach((n) => {
    if (matchesTenant(n, tenantId)) n.read = true;
  });
  await saveDb(db);
  return Response.json({ success: true });
}
