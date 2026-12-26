import React from 'react';
import { PlansShowcasePage } from '../../components/subscription/PlansShowcasePage';
import { isStripeConfigured } from '../../lib/stripe/client';

export const dynamic = 'force-dynamic';

export default async function PlanosPage() {
  return <PlansShowcasePage stripeConfigured={isStripeConfigured()} />;
}
