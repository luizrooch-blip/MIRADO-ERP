import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = {};
for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const eq = t.indexOf('=');
  if (eq === -1) continue;
  env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
}

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Falta NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

const TABLES = [
  'tenants', 'profiles', 'ateliers', 'subscriptions', 'billing_invoices',
  'trial_eligibility', 'stripe_webhook_events', 'invitations',
  'clients', 'inventory_items', 'products', 'quotes', 'orders',
  'production_tasks', 'financial_transactions', 'payables', 'receivables',
  'payment_charges', 'notifications', 'tenant_settings', 'agenda_activities',
  'password_reset_tokens', 'audit_logs',
  'studio_configs', 'studio_clients', 'studio_creations', 'studio_requests'
];

async function run() {
  console.log('=== VERIFICAÇÃO DE TABELAS SUPABASE ===');
  for (const table of TABLES) {
    const { error, count } = await supabase.from(table).select('*', { count: 'exact', head: true });
    if (error) {
      console.log(`❌ ${table}: ${error.message}`);
    } else {
      console.log(`✅ ${table}: OK (${count ?? 0} registros)`);
    }
  }

  console.log('\n=== VERIFICAÇÃO DE STORAGE BUCKETS ===');
  const { data: buckets, error: bErr } = await supabase.storage.listBuckets();
  if (bErr) {
    console.log('❌ listBuckets:', bErr.message);
  } else {
    console.log('Buckets existentes:', buckets.map((b) => `${b.id} (${b.public ? 'public' : 'private'})`).join(', ') || '(nenhum)');
    for (const [id, mime] of [
      ['mirado-fotos', ['image/webp', 'image/png', 'image/jpeg']],
      ['mirado-documentos', ['application/pdf', 'image/png', 'image/jpeg']],
      ['mirado-studio', ['model/gltf-binary', 'image/webp', 'image/png', 'image/jpeg']],
    ]) {
      if (!buckets.some((b) => b.id === id)) {
        const { error: cErr } = await supabase.storage.createBucket(id, { public: false, allowedMimeTypes: mime });
        console.log(cErr ? `❌ criar bucket ${id}: ${cErr.message}` : `✅ bucket criado: ${id}`);
      }
    }
  }

  console.log('\n=== VERIFICAÇÃO DE PROFILES (COLUNAS REAIS) ===');
  const { data: prof, error: pErr } = await supabase.from('profiles').select('*').limit(1);
  if (pErr) console.log('❌ profiles select:', pErr.message);
  else if (prof && prof.length > 0) console.log('Colunas em profiles:', Object.keys(prof[0]).join(', '));
  else console.log('profiles existe mas está vazia.');

  console.log('\n=== VERIFICAÇÃO DE SUBSCRIPTIONS (TRIAL 20 DIAS) ===');
  const { data: subRow, error: sErr } = await supabase
    .from('subscriptions')
    .select('id, status, canonical_status, trial_started_at, trial_ends_at, trial_used, reactivated_at')
    .limit(1);
  if (sErr) console.log('❌ colunas trial em subscriptions (rode migration 008):', sErr.message);
  else console.log('✅ colunas trial em subscriptions: OK', subRow?.length ? `(${Object.keys(subRow[0]).join(', ')})` : '(tabela vazia)');
}

run().catch((e) => { console.error('ERR:', e.message); process.exit(1); });
