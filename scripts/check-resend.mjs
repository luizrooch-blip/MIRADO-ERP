/**
 * MIRADO — Verificação do Resend (API Key + Domínios Verificados)
 * Uso: node scripts/check-resend.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { Resend } from 'resend';

const ENV_PATH = path.resolve(process.cwd(), '.env.local');
const content = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';
let apiKey = process.env.RESEND_API_KEY || '';
for (const line of content.split(/\r?\n/)) {
  if (line.trim().startsWith('RESEND_API_KEY=')) {
    apiKey = line.trim().slice('RESEND_API_KEY='.length).trim().replace(/^["']|["']$/g, '');
  }
}

if (!apiKey) {
  console.error('❌ RESEND_API_KEY não encontrada em .env.local');
  process.exit(1);
}

const resend = new Resend(apiKey);

async function run() {
  const { data, error } = await resend.domains.list();
  if (error) {
    console.error('❌ Falha ao consultar Resend:', error.message || error);
    process.exit(1);
  }
  const domains = data?.data || [];
  console.log(`✅ Resend conectado! Domínios cadastrados: ${domains.length}`);
  for (const d of domains) {
    console.log(`   - ${d.name} (status: ${d.status})`);
  }
  if (domains.length === 0) {
    console.log('ℹ️  Nenhum domínio verificado ainda. Para enviar com @mirado.com.br, adicione o domínio em resend.com/domains e configure os registros DNS (SPF/DKIM).');
  }
}

run().catch((err) => {
  console.error('❌ Erro ao verificar Resend:', err.message);
  process.exit(1);
});
