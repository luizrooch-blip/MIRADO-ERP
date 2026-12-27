import crypto from 'node:crypto';
import { getDb, getTenantSubscriptionState, saveDb, writeAuditLog } from '../../../../lib/server/erp-backend';
import { getSupabaseDb, recordAuditLogAsync } from '../../../../lib/server/erp-supabase';
import { BillingService } from '../../../../domain/billing/BillingService';
import { sendTransactionalEmail } from '../../../../lib/email/resend';
import {
  trialEndingSoonEmailTemplate,
  trialExpiredEmailTemplate,
} from '../../../../lib/email/templates';

export const dynamic = 'force-dynamic';

/**
 * Automated / cron-friendly endpoint that dispatches progressive Resend emails
 * for workspaces nearing the end of their 20-day trial (3d/1d left) or expired.
 * Fail-closed: requires CRON_SECRET Bearer token in all environments.
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return Response.json(
      { error: 'CRON_SECRET não configurado no servidor.' },
      { status: process.env.NODE_ENV === 'production' ? 503 : 401 }
    );
  }

  const auth = request.headers.get('authorization') || '';
  const expected = `Bearer ${cronSecret}`;
  const a = Buffer.from(auth);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return Response.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const db = getDb();
  const appUrl = (
    request.headers.get('origin') ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'http://localhost:3000'
  ).replace(/\/$/, '');
  const plansUrl = `${appUrl}/planos`;

  let sentEndingSoon = 0;
  let sentExpired = 0;

  const supabase = getSupabaseDb();
  if (supabase) {
    const [{ data: tenants }, { data: subs }] = await Promise.all([
      supabase.from('tenants').select('id, name, email').eq('is_deleted', false),
      supabase.from('subscriptions').select('*'),
    ]);

    const subByTenant = new Map<string, any>();
    (subs || []).forEach((s: any) => subByTenant.set(s.tenant_id, s));

    for (const tenant of tenants || []) {
      if (!tenant?.email) continue;
      const supaSub = subByTenant.get(tenant.id);
      if (!supaSub) continue;

      const subObj = {
        status: supaSub.status,
        canonicalStatus: supaSub.canonical_status,
        currentPeriodEnd: supaSub.current_period_end,
        trialStartedAt: supaSub.trial_started_at,
        trialEndsAt: supaSub.trial_ends_at,
        providerSubscriptionId: supaSub.stripe_subscription_id,
      };
      const canonical = BillingService.resolveCanonicalState(subObj);
      const isTrial = canonical === 'TRIAL';
      const isTrialExpired = canonical === 'TRIAL_EXPIRED';
      const daysLeft = BillingService.getTrialDaysRemaining(subObj);

      if (isTrial && (daysLeft === 3 || daysLeft === 1)) {
        const tpl = trialEndingSoonEmailTemplate({
          atelierName: tenant.name || 'Ateliê MIRADO',
          daysRemaining: daysLeft,
          trialEndsDate: new Date(supaSub.trial_ends_at || supaSub.current_period_end).toLocaleDateString('pt-BR'),
          plansUrl,
        });
        const result = await sendTransactionalEmail({ to: tenant.email, subject: tpl.subject, html: tpl.html });
        if (result.provider === 'resend') {
          sentEndingSoon++;
          await recordAuditLogAsync(
            db,
            'resend@sistema',
            `Aviso Trial (${daysLeft}d)`,
            `E-mail de alerta (${daysLeft} dias restantes) enviado para ${tenant.email}.`,
            tenant.id
          );
        }
      }

      if (isTrialExpired) {
        const { data: alreadySent } = await supabase
          .from('audit_logs')
          .select('id')
          .eq('tenant_id', tenant.id)
          .eq('action', 'Aviso Trial Encerrado')
          .limit(1)
          .maybeSingle();

        if (!alreadySent) {
          const tpl = trialExpiredEmailTemplate({
            atelierName: tenant.name || 'Ateliê MIRADO',
            plansUrl,
          });
          const result = await sendTransactionalEmail({ to: tenant.email, subject: tpl.subject, html: tpl.html });
          if (result.provider === 'resend') {
            sentExpired++;
            await recordAuditLogAsync(
              db,
              'resend@sistema',
              'Aviso Trial Encerrado',
              `E-mail de encerramento do trial enviado para ${tenant.email}.`,
              tenant.id
            );
          }
        }
      }
    }

    return Response.json({ success: true, source: 'supabase', sentEndingSoon, sentExpired });
  }

  for (const tenant of db.tenants) {
    if (!tenant?.email) continue;
    const state = getTenantSubscriptionState(db, tenant.id);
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
        const result = await sendTransactionalEmail({ to: tenant.email, subject: tpl.subject, html: tpl.html });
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
      const result = await sendTransactionalEmail({ to: tenant.email, subject: tpl.subject, html: tpl.html });
      if (result.provider === 'resend') {
        sub.metadata.sent_trial_expired = new Date().toISOString();
        sentExpired++;
        writeAuditLog(
          db,
          'resend@sistema',
          'Aviso Trial Encerrado',
          `E-mail de encerramento do trial enviado para ${tenant.email}.`,
          tenant.id
        );
      }
    }
  }

  saveDb(db);
  return Response.json({ success: true, source: 'local', sentEndingSoon, sentExpired });
}
