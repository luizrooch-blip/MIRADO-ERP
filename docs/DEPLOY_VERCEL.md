# Guia de Deploy Escalável na Vercel — MIRADO ERP

Este guia prepara o repositório **MIRADO-ERP** para deploy contínuo via **GitHub → Vercel** com Supabase, Stripe, Resend e cabeçalhos de produção.

---

## 1. Pré-requisitos no GitHub (já ajustados no projeto)

- `.next/`, `.next-dev/`, `.vercel/` e `.env.local` **ignorados** no `.gitignore`.
- Cache `.next/` removido do rastreamento do Git para builds rápidos e limpos.
- Workflow de CI em `.github/workflows/ci.yml` rodando **Node 22 LTS**, verificação de segredos, `npm run lint`, `npm test` (71 testes) e `npm run build`.
- `vercel.json` configurado para a região **`gru1` (São Paulo)**, timeouts por rota crítica (`maxDuration`) e cache CDN imutável em `/images/*` e `/fonts/*`.
- `next.config.mjs` com `poweredByHeader: false`, compressão, formatos AVIF/WebP e cabeçalhos de segurança (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

---

## 2. Importar no Painel da Vercel

1. Acesse **Vercel → Add New → Project**.
2. Conecte o repositório `luizrooch-blip/MIRADO-ERP` (branch `main`).
3. **Framework Preset:** `Next.js` (detectado automaticamente).
4. **Root Directory:** `.` (raiz do repositório `MIRADO-ERP`).
5. **Build Command:** `npm run build` (padrão).
6. **Install Command:** `npm ci` (ou padrão `npm install`).

---

## 3. Variáveis de Ambiente na Vercel

Configure todas as variáveis de `.env.example` em **Project Settings → Environment Variables** (separando `Preview` e `Production`):

### Obrigatórias para produção escalável
| Variável | Função |
| :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | URL pública (`https://seu-dominio.vercel.app` ou domínio próprio) |
| `JWT_SECRET` | Segredo fixo para JWT (`openssl rand -hex 32`) — evita queda de sessão entre cold starts |
| `ENCRYPTION_KEY` | Chave fixa AES-256 (`openssl rand -hex 32`) |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública `anon` do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave `service_role` (somente servidor) |

### Integrações externas (recomendadas)
- **Stripe (assinaturas):**
  - `STRIPE_SECRET_KEY` — obrigatória (`sk_test_...` em Preview, `sk_live_...` em Production).
  - `STRIPE_WEBHOOK_SECRET` — obrigatória para o webhook (`whsec_...` do endpoint cadastrado; veja a seção 5). Sem ela o endpoint `/api/stripe/webhook` responde erro e as assinaturas não são ativadas.
  - `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_QUARTERLY`, `STRIPE_PRICE_SEMIANNUAL`, `STRIPE_PRICE_ANNUAL` — opcionais. Sem os Price IDs, o checkout cria `price_data` inline em BRL com os preços de `src/domain/billing/plans.ts`.
  - `NEXT_PUBLIC_APP_URL` — usada nos links de retorno do checkout e nos e-mails transacionais (ex.: `https://luizrooch-blip-mirado-erp.vercel.app`).
- **Gateway PIX:** `GATEWAY_WEBHOOK_SECRET`.
- **Resend:** `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (domínio verificado no Resend).
- **IA opcional:** `GEMINI_API_KEY` (OCR de comprovantes), `MESHY_API_KEY` (3D).

> **Importante:** Em ambientes serverless da Vercel, o sistema de arquivos é somente leitura. **Sempre use Supabase** em produção — o fallback `data/database.json` existe apenas para desenvolvimento local.

---

## 4. Banco de Dados & Auth (Supabase)

Execute as migrations em ordem no Supabase (ou via `supabase db push`):
1. `001_initial_schema.sql`
2. `002_rls_policies.sql`
3. `003_mirado_upgrades.sql`
4. `004_patch_profiles.sql`
5. `005_studio_upgrades.sql`
6. `006_mirada_master_evolution.sql`
7. `007_security_hardening.sql`
8. `008_trial_20_days.sql` — trial de 20 dias, status canônicos e idempotência de webhooks.
9. `009_align_billing_tenant_key.sql` — **obrigatória para o fluxo Stripe**: define `tenant_id` como chave canônica de `subscriptions` e `billing_invoices`, faz backfill a partir do legado `workspace_id`, remove duplicidades e cria `UNIQUE`/`FK` em `tenant_id` (necessárias para os upserts `onConflict: 'tenant_id'`). A coluna `plan` fica espelhando `plan_id`.

> Sem a migration 009 aplicada, o webhook falha ao gravar em `subscriptions` com erro de constraint ausente (e passa a responder 500 para o Stripe reenviar o evento).

Em **Supabase → Authentication → URL Configuration**, adicione:
- **Site URL:** `https://seu-dominio.vercel.app`
- **Redirect URLs:** `https://seu-dominio.vercel.app/api/auth/callback`

Para escalabilidade com muitos acessos simultâneos, ative o **Connection Pooling (Supavisor)** no painel do Supabase.

---

## 5. Webhooks

### Stripe (assinaturas)

1. Publique o deploy de produção e confirme `NEXT_PUBLIC_APP_URL` (ex.: `https://luizrooch-blip-mirado-erp.vercel.app`).
2. No **Stripe Dashboard → Developers → Webhooks → Add endpoint**, cadastre:
   - **Endpoint URL:** `https://luizrooch-blip-mirado-erp.vercel.app/api/stripe/webhook`
   - **Eventos:**
     - `checkout.session.completed`
     - `invoice.paid`
     - `invoice.payment_failed`
     - `customer.subscription.updated`
     - `customer.subscription.deleted`
3. Copie o **Signing secret** (`whsec_...`) do endpoint recém-criado e salve como `STRIPE_WEBHOOK_SECRET` na Vercel em **Production** (repita o cadastro em modo Test e salve o `whsec_...` de teste em **Preview**).
4. Faça um novo deploy para carregar a variável e valide com **Send test webhook** ou um checkout de teste.
5. Ambiente local: rode `stripe listen --forward-to localhost:3000/api/stripe/webhook` e use o `whsec_...` exibido pelo CLI em `.env.local`.

O webhook valida a assinatura, registra idempotência em `stripe_webhook_events`, atualiza `subscriptions` (chave `tenant_id`), `tenants.status`, `billing_invoices` e `payment_charges`. Erros de banco retornam 500 para o Stripe reenviar o evento; assinatura inválida retorna 400.

- **Gateway Webhook:** `https://seu-dominio.vercel.app/api/financial/gateway/webhook`

---

## 6. Validação pós-deploy (`/api/health`)

Abra `https://seu-dominio.vercel.app/api/health` e confirme:
- `status: "ok"`
- `region: "gru1"`
- `supabaseClient: true`
- `supabaseAdmin: true`
- `jwtSecretConfigured: true`
- `encryptionKeyConfigured: true`
