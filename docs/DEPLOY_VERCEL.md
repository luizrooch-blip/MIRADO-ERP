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
- **Stripe:** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_QUARTERLY`, `STRIPE_PRICE_SEMIANNUAL`, `STRIPE_PRICE_ANNUAL`.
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

Em **Supabase → Authentication → URL Configuration**, adicione:
- **Site URL:** `https://seu-dominio.vercel.app`
- **Redirect URLs:** `https://seu-dominio.vercel.app/api/auth/callback`

Para escalabilidade com muitos acessos simultâneos, ative o **Connection Pooling (Supavisor)** no painel do Supabase.

---

## 5. Webhooks

Após publicar o primeiro deploy:
- **Stripe Webhook:** `https://seu-dominio.vercel.app/api/stripe/webhook`
  - Eventos: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`.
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
