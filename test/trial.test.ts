import assert from 'node:assert/strict';
import { BillingService } from '../src/domain/billing/BillingService.ts';
import { resolveConfiguredPlans, TRIAL_DURATION_DAYS } from '../src/domain/billing/plans.ts';

let passed = 0;
function check(label: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ✓ ${label}`);
}

const DAY_MS = 24 * 60 * 60 * 1000;

console.log('\n--- 20-DAY FREE TRIAL & SUBSCRIPTION STATE MACHINE TESTS ---');

check('TRIAL_DURATION_DAYS is exactly 20 calendar days', () => {
  assert.equal(TRIAL_DURATION_DAYS, 20);
});

check('New account starts automatically on canonical TRIAL for 20 days with price 0', () => {
  const start = new Date('2026-01-01T12:00:00.000Z');
  const sub = BillingService.createTrialSubscription('tenant_1', 'user_1', start);
  assert.equal(sub.status, 'trialing');
  assert.equal(sub.canonicalStatus, 'TRIAL');
  assert.equal(sub.price, 0);
  assert.equal(sub.trialUsed, true);
  assert.equal(sub.trialStartedAt, start.toISOString());
  const expectedEnd = new Date(start.getTime() + 20 * DAY_MS).toISOString();
  assert.equal(sub.trialEndsAt, expectedEnd);
  assert.equal(BillingService.resolveCanonicalState(sub, start.getTime()), 'TRIAL');
  assert.equal(BillingService.isOperationalWriteAllowed(sub, start.getTime()), true);
  assert.equal(BillingService.getTrialDaysRemaining(sub, start.getTime()), 20);
});

check('Progressive trial communication stages follow remaining days', () => {
  assert.equal(BillingService.getTrialStage(20, false), 'welcome');
  assert.equal(BillingService.getTrialStage(18, false), 'welcome');
  assert.equal(BillingService.getTrialStage(12, false), 'ongoing');
  assert.equal(BillingService.getTrialStage(6, false), 'approaching');
  assert.equal(BillingService.getTrialStage(2, false), 'urgent');
  assert.equal(BillingService.getTrialStage(0, true), 'expired');
});

check('Trial remains active on day 19 and automatically expires to TRIAL_EXPIRED at day 20', () => {
  const start = new Date('2026-01-01T12:00:00.000Z');
  const sub = BillingService.createTrialSubscription('tenant_2', 'user_2', start);

  const day19 = start.getTime() + 19 * DAY_MS;
  assert.equal(BillingService.resolveCanonicalState(sub, day19), 'TRIAL');
  assert.equal(BillingService.getTrialDaysRemaining(sub, day19), 1);
  assert.equal(BillingService.isOperationalWriteAllowed(sub, day19), true);

  const day20 = start.getTime() + 20 * DAY_MS;
  assert.equal(BillingService.resolveCanonicalState(sub, day20), 'TRIAL_EXPIRED');
  assert.equal(BillingService.getTrialDaysRemaining(sub, day20), 0);
  assert.equal(BillingService.isOperationalWriteAllowed(sub, day20), false);
  assert.equal(BillingService.isSubscriptionExpired(sub, day20), true);
});

check('Contracting during trial transitions immediately to ACTIVE and preserves trial history', () => {
  const start = new Date('2026-01-01T12:00:00.000Z');
  const trial = BillingService.createTrialSubscription('tenant_3', 'user_3', start);
  const active = BillingService.activatePaidSubscription(trial, 'semiannual', {
    provider: 'stripe',
    providerCustomerId: 'cus_123',
    providerSubscriptionId: 'sub_123',
  });
  assert.equal(active.canonicalStatus, 'ACTIVE');
  assert.equal(active.status, 'active');
  assert.equal(active.billingCycle, 'semiannual');
  assert.equal(active.price, 239.5);
  assert.equal(active.trialStartedAt, trial.trialStartedAt);
  assert.equal(active.trialUsed, true);
  assert.equal(active.providerSubscriptionId, 'sub_123');
});

check('Reactivating after TRIAL_EXPIRED sets ACTIVE and records reactivatedAt', () => {
  const start = new Date('2026-01-01T12:00:00.000Z');
  const expiredSub = {
    ...BillingService.createTrialSubscription('tenant_4', 'user_4', start),
    status: 'expired' as const,
    canonicalStatus: 'TRIAL_EXPIRED' as const,
    trialEndsAt: new Date(start.getTime() - DAY_MS).toISOString(),
    currentPeriodEnd: new Date(start.getTime() - DAY_MS).toISOString(),
  };
  const reactivated = BillingService.activatePaidSubscription(expiredSub, 'annual', {
    provider: 'stripe',
    providerSubscriptionId: 'sub_999',
  });
  assert.equal(reactivated.canonicalStatus, 'ACTIVE');
  assert.ok(reactivated.reactivatedAt, 'reactivatedAt must be set when reactivating expired trial');
  assert.equal(BillingService.isOperationalWriteAllowed(reactivated), true);
});

check('All 7 canonical states resolve accurately and block writes when inactive', () => {
  assert.equal(BillingService.resolveCanonicalState({ status: 'past_due' }), 'PAST_DUE');
  assert.equal(BillingService.isOperationalWriteAllowed({ status: 'past_due' }), false);

  assert.equal(BillingService.resolveCanonicalState({ status: 'suspended' }), 'SUSPENDED');
  assert.equal(BillingService.isOperationalWriteAllowed({ status: 'suspended' }), false);

  assert.equal(BillingService.resolveCanonicalState({ status: 'canceled' }), 'CANCELED');
  assert.equal(BillingService.isOperationalWriteAllowed({ status: 'canceled' }), false);

  assert.equal(BillingService.resolveCanonicalState({ status: 'incomplete' }), 'PENDING');
  assert.equal(BillingService.isOperationalWriteAllowed({ status: 'incomplete' }), false);
});

check('resolveConfiguredPlans supports dynamic pricing overrides without code changes', () => {
  const overridden = resolveConfiguredPlans({
    trialDays: 20,
    cycles: {
      monthly: { total: 59.9 },
      annual: { total: 499.0, discountPercent: 31 },
    },
  });
  assert.equal(overridden[0].priceMonthly, 59.9);
  assert.equal(overridden[0].trialDays, 20);
  const annual = overridden[0].cycles?.find((c) => c.cycle === 'annual');
  assert.equal(annual?.total, 499.0);
});

console.log(`\nTRIAL TEST SUMMARY: ${passed} PASSED, 0 FAILED\n`);
