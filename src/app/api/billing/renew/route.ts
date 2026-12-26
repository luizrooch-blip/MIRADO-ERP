import { authenticateRequest, requireBillingOwner, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { BillingService } from '../../../../domain/billing/BillingService';
import { syncSubscriptionToSupabase } from '../../../../lib/billing/supabase-subscriptions';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const ownerError = requireBillingOwner(user, db, tenantId);
  if (ownerError) return ownerError;

  const { cycle } = await request.json().catch(() => ({}));
  let subIdx = db.subscriptions.findIndex((s) => s.organizationId === tenantId);
  if (subIdx === -1) {
    db.subscriptions.push(BillingService.createInitialSubscription(tenantId, 'basic' as any));
    subIdx = db.subscriptions.length - 1;
  }

  const renewed = BillingService.renew(db.subscriptions[subIdx], cycle);

  try {
    await syncSubscriptionToSupabase(renewed);
  } catch (error) {
    console.error(
      '[billing/renew] Falha ao sincronizar renovação:',
      error instanceof Error ? error.message : error
    );
    return Response.json(
      { error: 'Billing Sync Error', message: 'Não foi possível renovar a assinatura agora. Tente novamente.' },
      { status: 500 }
    );
  }

  db.subscriptions[subIdx] = renewed;
  saveDb(db);
  writeAuditLog(db, user.email, 'Assinatura Renovada', `Assinatura renovada para ciclo ${cycle || db.subscriptions[subIdx].billingCycle} na organização ${tenantId}`);
  return Response.json({ success: true, subscription: db.subscriptions[subIdx], message: 'Assinatura renovada com sucesso! Todas as operações foram liberadas.' });
}
