import fs from 'node:fs';
import Stripe from 'stripe';

const env = {};
for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const eq = t.indexOf('=');
  if (eq === -1) continue;
  env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
}

const key = env.STRIPE_SECRET_KEY;
if (!key) {
  console.error('STRIPE_SECRET_KEY ausente em .env.local');
  process.exit(1);
}

const stripe = new Stripe(key, { typescript: true });

async function run() {
  const mode = key.startsWith('sk_live_') ? 'LIVE' : 'TEST';
  const [products, prices, hooks] = await Promise.all([
    stripe.products.list({ limit: 10, active: true }),
    stripe.prices.list({ limit: 20, active: true }),
    stripe.webhookEndpoints.list({ limit: 20 }),
  ]);

  console.log('=== VERIFICAÇÃO STRIPE ===');
  console.log('Modo:', mode);
  console.log('Produtos ativos:', products.data.length);
  for (const p of products.data) {
    console.log(`  - ${p.name} (${p.id})`);
  }

  console.log('Preços ativos:', prices.data.length);
  for (const pr of prices.data) {
    const amt = (pr.unit_amount || 0) / 100;
    const rec = pr.recurring ? `${pr.recurring.interval_count} ${pr.recurring.interval}` : 'único';
    console.log(`  - ${pr.nickname || pr.id}: R$ ${amt.toFixed(2)} (${rec}) [${pr.id}]`);
  }

  console.log('Webhook endpoints:', hooks.data.length);
  for (const h of hooks.data) {
    console.log(`  - ${h.url} [${h.status}] events=${h.enabled_events.join(',')}`);
  }
}

run().catch((err) => {
  console.error('Erro Stripe:', err.message);
  process.exit(1);
});
