import { authenticateRequest, writeAuditLog } from '../../../../lib/server/erp-backend';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  await writeAuditLog(db, user.email, 'Logout efetuado', 'Encerramento formal de sessão.', tenantId);
  return Response.json({ success: true, message: 'Sessão encerrada com sucesso.' });
}
