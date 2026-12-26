import { getDb } from '../../../../lib/server/erp-backend';
import { resolveConfiguredPlans, DEFAULT_CYCLE_PRICING, TRIAL_DURATION_DAYS } from '../../../../domain/billing/plans';

export const dynamic = 'force-dynamic';

/**
 * Public & authenticated endpoint returning real, configurable MIRADO plans and billing cycles.
 * Prices can be adjusted via db.settings.billingConfig without code edits.
 */
export async function GET() {
  const db = await getDb();
  const billingConfigOverride = db.settings?.billingConfig;
  const plans = resolveConfiguredPlans(billingConfigOverride);
  const primaryPlan = plans[0];

  return Response.json({
    plans,
    trialDays: primaryPlan?.trialDays ?? TRIAL_DURATION_DAYS,
    cycles: primaryPlan?.cycles ?? DEFAULT_CYCLE_PRICING,
  });
}
