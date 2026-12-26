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

  const updated = BillingService.scheduleCancel(db.subscriptions[subIdx]);

  try {
    if (updated.providerSubscriptionId) {
      await setStripeSubscriptionCancelAtPeriodEnd(updated.providerSubscriptionId, true);
    }
    await syncSubscriptionToSupabase(updated);
  } catch (error) {
    console.error(
      '[billing/cancel] Falha ao sincronizar cancelamento agendado:',
      error instanceof Error ? error.message : error
    );
    return Response.json(
      { error: 'Billing Sync Error', message: 'Não foi possível agendar o cancelamento agora. Tente novamente.' },
      { status: 500 }
    );
  }

  db.subscriptions[subIdx] = updated;
  saveDb(db);
  writeAuditLog(db, user.email, 'Cancelamento Agendado', `Cancelamento agendado para o fim do período na organização ${tenantId}`);
  return Response.json({
    success: true,
    subscription: db.subscriptions[subIdx],
    message: 'Cancelamento agendado para o final do período atual. O acesso continuará ativo até o vencimento.',
  });
}
