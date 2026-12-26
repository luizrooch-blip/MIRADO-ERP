import { authenticateRequest, checkPermission, matchesTenant } from '../../../lib/server/erp-backend';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'settings', 'view', ['ADMIN']);
  if (roleError) return roleError;
  return Response.json(db.auditLogs.filter((log) => matchesTenant(log, tenantId)));
}
