import { authenticateRequest, checkPermission, matchesTenant } from '../../../lib/server/erp-backend';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'production', 'view', ['ADMIN', 'PRODUÇÃO', 'ESTOQUISTA', 'VENDEDOR']);
  if (permError) return permError;
  return Response.json(db.productionTasks.filter((t) => matchesTenant(t, tenantId)));
}
