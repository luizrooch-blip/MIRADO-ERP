import { authenticateRequest, checkRole, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { BillingService } from '../../../../domain/billing/BillingService';

export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') {
    return Response.json(
      { error: 'Forbidden', message: 'Simulação de assinatura está desativada em ambiente de produção.' },
      { status: 403 }
    );
  }
  const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const roleError = checkRole(user, ['ADMIN']);
  if (roleError) return roleError;

  const { status } = await request.json().catch(() => ({}));
  if (status !== 'expired' && status !== 'active') {
    return Response.json({ error: 'Validation', message: 'Status inválido.' }, { status: 400 });
  }
  let subIdx = db.subscriptions.findIndex((s) => s.organizationId === tenantId);
  if (subIdx === -1) {
    db.subscriptions.push(BillingService.createInitialSubscription(tenantId, 'basic' as any));
    subIdx = db.subscriptions.length - 1;
  }

  db.subscriptions[subIdx].status = status;
  if (status === 'expired') {
    db.subscriptions[subIdx].currentPeriodEnd = new Date(Date.now() - 1000 * 60).toISOString();
  } else if (status === 'active') {
    db.subscriptions[subIdx].currentPeriodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  }
  await saveDb(db);
  await writeAuditLog(db, user.email, 'Status de assinatura alterado', `Status da assinatura alterado para ${status}`, tenantId);
  return Response.json({ success: true, subscription: db.subscriptions[subIdx] });
}
