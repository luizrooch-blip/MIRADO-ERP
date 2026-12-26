import { getDb, getTenantSubscriptionState, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { sendTransactionalEmail } from '../../../../lib/email/resend';
import {
  trialEndingSoonEmailTemplate,
  trialExpiredEmailTemplate,
} from '../../../../lib/email/templates';

export const dynamic = 'force-dynamic';

/**
 * Automated / cron-friendly endpoint that dispatches progressive Resend emails
 * for workspaces nearing the end of their 20-day trial (3d/1d left) or expired.
 * Secured by CRON_SECRET header when configured.
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = request.headers.get('authorization');
    if (auth !== `Bearer ${cronSecret}`) {
      return Response.json({ error: 'Não autorizado' }, { status: 401 });
    }
  }

  const db = await getDb();
  const appUrl = (
    request.headers.get('origin') ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'http://localhost:3000'
  ).replace(/\/$/, '');
  const plansUrl = `${appUrl}/planos`;

  let sentEndingSoon = 0;
  let sentExpired = 0;

  for (const tenant of db.tenants) {
    if (!tenant?.email) continue;
    const state = await getTenantSubscriptionState(db, tenant.id);
    const sub = state.subscription;
    sub.metadata = sub.metadata || {};

    if (state.isTrial && (state.trialDaysRemaining === 3 || state.trialDaysRemaining === 1)) {
      const marker = `sent_ending_${state.trialDaysRemaining}d`;
      if (!sub.metadata[marker]) {
        const tpl = trialEndingSoonEmailTemplate({
          atelierName: tenant.name || 'Ateliê MIRADO',
          daysRemaining: state.trialDaysRemaining,
          trialEndsDate: new Date(sub.trialEndsAt || sub.currentPeriodEnd).toLocaleDateString('pt-BR'),
          plansUrl,
        });
        const result = await sendTransactionalEmail({
          to: tenant.email,
          subject: tpl.subject,
          html: tpl.html,
        });
        if (result.provider === 'resend') {
          sub.metadata[marker] = new Date().toISOString();
          sentEndingSoon++;
        }
      }
    }

    if (state.isTrialExpired && !sub.metadata.sent_trial_expired) {
      const tpl = trialExpiredEmailTemplate({
        atelierName: tenant.name || 'Ateliê MIRADO',
        plansUrl,
      });
      const result = await sendTransactionalEmail({
        to: tenant.email,
        subject: tpl.subject,
        html: tpl.html,
      });
      if (result.provider === 'resend') {
        sub.metadata.sent_trial_expired = new Date().toISOString();
        sentExpired++;
        await writeAuditLog(
          db,
          'resend@sistema',
          'Aviso Trial Encerrado',
          `E-mail de encerramento do trial enviado para ${tenant.email}.`,
          tenant.id
        );
      }
    }
  }

  await saveDb(db);
  return Response.json({ success: true, sentEndingSoon, sentExpired });
}
