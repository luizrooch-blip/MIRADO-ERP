import { authenticateRequest, requireBillingOwner, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { BillingService } from '../../../../domain/billing/BillingService';
import { syncSubscriptionToSupabase } from '../../../../lib/billing/supabase-subscriptions';
import { setStripeSubscriptionCancelAtPeriodEnd } from '../../../../lib/stripe/service';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = authenticateRequest(request);
  if (errorResponse) return errorResponse;
  const ownerError = requireBillingOwner(user, db, tenantId);
  if (ownerError) return ownerError;

  const subIdx = db.subscriptions.findIndex((s) => s.organizationId === tenantId);
  if (subIdx === -1) {
    return Response.json({ error: 'Não encontrado', message: 'Assinatura não encontrada para esta organização.' }, { status: 404 });
  }

  const current = db.subscriptions[subIdx];
  const updated = BillingService.reactivate(current);

  try {
    if (
      updated.providerSubscriptionId &&
      current.cancelAtPeriodEnd &&
      current.status !== 'canceled'
    ) {
      await setStripeSubscriptionCancelAtPeriodEnd(updated.providerSubscriptionId, false);
    }
    await syncSubscriptionToSupabase(updated);
  } catch (error) {
    console.error(
      '[billing/reactivate] Falha ao sincronizar reativação:',
      error instanceof Error ? error.message : error
    );
    return Response.json(
      { error: 'Billing Sync Error', message: 'Não foi possível reativar a assinatura agora. Tente novamente.' },
      { status: 500 }
    );
  }

  db.subscriptions[subIdx] = updated;
  saveDb(db);
  writeAuditLog(db, user.email, 'Assinatura Reativada', `Renovação automática reativada na organização ${tenantId}`);
  return Response.json({ success: true, subscription: db.subscriptions[subIdx], message: 'Assinatura reativada com sucesso!' });
}
