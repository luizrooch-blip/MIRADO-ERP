/**
 * MIRADO — Setup Automático do Stripe (Produto + 4 Ciclos + Webhook opcional)
 * Uso: node scripts/setup-stripe.mjs
 * Lê STRIPE_SECRET_KEY de .env.local e atualiza STRIPE_PRICE_* sem expor segredos.
 */
import fs from 'node:fs';
import path from 'node:path';
import Stripe from 'stripe';

const ENV_PATH = path.resolve(process.cwd(), '.env.local');

function readEnvFile(filePath) {
  const map = {};
  if (!fs.existsSync(filePath)) return map;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }
  return map;
}

function upsertEnvValue(filePath, updates) {
  let content = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  for (const [key, value] of Object.entries(updates)) {
    const regex = new RegExp(`^${key}=.*$`, 'm');
    if (regex.test(content)) {
      content = content.replace(regex, `${key}=${value}`);
    } else {
      content += (content.endsWith('\n') ? '' : '\n') + `${key}=${value}\n`;
    }
  }
  fs.writeFileSync(filePath, content, 'utf8');
}

const env = readEnvFile(ENV_PATH);
const secretKey = process.env.STRIPE_SECRET_KEY || env.STRIPE_SECRET_KEY;

if (!secretKey) {
  console.error('❌ STRIPE_SECRET_KEY não encontrada em .env.local');
  process.exit(1);
}

const mode = secretKey.startsWith('sk_live_') ? 'LIVE (produção)' : 'TEST';
console.log(`ℹ️  Conectando ao Stripe em modo ${mode}...`);

const stripe = new Stripe(secretKey, { apiVersion: '2025-02-24.acacia' });

const CYCLES = [
  { key: 'STRIPE_PRICE_MONTHLY', nickname: 'MIRADO Mensal (30 dias)', amount: 4990, interval: 'month', interval_count: 1, lookup: 'mirado_monthly_brl' },
  { key: 'STRIPE_PRICE_QUARTERLY', nickname: 'MIRADO Trimestral (3 meses)', amount: 13470, interval: 'month', interval_count: 3, lookup: 'mirado_quarterly_brl' },
  { key: 'STRIPE_PRICE_SEMIANNUAL', nickname: 'MIRADO Semestral (6 meses)', amount: 23950, interval: 'month', interval_count: 6, lookup: 'mirado_semiannual_brl' },
  { key: 'STRIPE_PRICE_ANNUAL', nickname: 'MIRADO Anual (12 meses)', amount: 41900, interval: 'year', interval_count: 1, lookup: 'mirado_annual_brl' },
];

async function run() {
  // 1. Buscar ou criar produto MIRADO
  const products = await stripe.products.list({ limit: 50, active: true });
  let product = products.data.find(
    (p) => p.metadata?.app === 'mirado_erp' || p.name.includes('MIRADO')
  );

  if (!product) {
    product = await stripe.products.create({
      name: 'MIRADO — ERP & Ateliê Católico',
      description: 'Assinatura com acesso integral ao ERP para gestão de ateliês católicos e produção artesanal.',
      metadata: { app: 'mirado_erp' },
    });
    console.log(`✅ Produto criado: ${product.id}`);
  } else {
    console.log(`✓  Produto já existente reutilizado: ${product.id}`);
  }

  // 2. Buscar ou criar os 4 preços recorrentes em BRL
  const existingPrices = await stripe.prices.list({ product: product.id, limit: 50, active: true });
  const envUpdates = {};

  for (const cycle of CYCLES) {
    let price = existingPrices.data.find(
      (pr) =>
        pr.lookup_key === cycle.lookup ||
        (pr.currency === 'brl' &&
          pr.unit_amount === cycle.amount &&
          pr.recurring?.interval === cycle.interval &&
          pr.recurring?.interval_count === cycle.interval_count)
    );

    if (!price) {
      price = await stripe.prices.create({
        product: product.id,
        currency: 'brl',
        unit_amount: cycle.amount,
        nickname: cycle.nickname,
        lookup_key: cycle.lookup,
        recurring: {
          interval: cycle.interval,
          interval_count: cycle.interval_count,
        },
        metadata: { app: 'mirado_erp', env_key: cycle.key },
      });
      console.log(`✅ Preço criado (${cycle.nickname}): ${price.id}`);
    } else {
      console.log(`✓  Preço reutilizado (${cycle.nickname}): ${price.id}`);
    }
    envUpdates[cycle.key] = price.id;
  }

  // 3. Configurar webhook automaticamente se NEXT_PUBLIC_APP_URL for HTTPS público
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');
  if (appUrl.startsWith('https://')) {
    const webhookUrl = `${appUrl}/api/stripe/webhook`;
    const hooks = await stripe.webhookEndpoints.list({ limit: 50 });
    const existingHook = hooks.data.find((h) => h.url === webhookUrl && h.status === 'enabled');
    if (existingHook) {
      console.log(`✓  Webhook já existe: ${existingHook.id} -> ${webhookUrl}`);
    } else {
      const createdHook = await stripe.webhookEndpoints.create({
        url: webhookUrl,
        enabled_events: [
          'checkout.session.completed',
          'invoice.paid',
          'customer.subscription.deleted',
        ],
        description: 'MIRADO ERP — Assinaturas e Cobranças',
      });
      console.log(`✅ Webhook criado: ${createdHook.id} -> ${webhookUrl}`);
      if (createdHook.secret) {
        envUpdates.STRIPE_WEBHOOK_SECRET = createdHook.secret;
      }
    }
  } else {
    console.log('ℹ️  NEXT_PUBLIC_APP_URL é local (http://localhost). Para testar webhook local use:');
    console.log('    stripe listen --forward-to http://localhost:3000/api/stripe/webhook');
  }

  upsertEnvValue(ENV_PATH, envUpdates);
  console.log('✅ .env.local atualizado com os IDs de preço do Stripe (nenhum segredo exibido).');
}

run().catch((err) => {
  console.error('❌ Erro ao configurar Stripe:', err.message);
  process.exit(1);
});
