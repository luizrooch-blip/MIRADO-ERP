# MIRADO — ERP & Ateliê Católico

Guia consolidado da modernização global do **MIRADO**, integrando o melhor da arquitetura de referência `dashboard-white-main`, as referências visuais Bento/Pastel e toda a base funcional já existente do ERP.

## 1. O que foi modernizado nesta etapa

### Design System Global (`src/index.css`, `src/components/ui/Card.tsx`, `src/utils/theme.ts`)
- Mantida 100% de compatibilidade com classes existentes (`bento-lavender`, `bento-lime`, `bento-sky`, `bento-obsidian`, `card-luxury`, `erp-card`).
- Incorporados novos tons e utilitários inspirados no `dashboard-white-main` e nas referências Bento:
  - `.bento-amber` e `.bento-rose` (com calibração Light & Dark)
  - `.mirado-glass` (superfície de vidro translúcido com `backdrop-filter: blur(18px)`)
  - `.mirado-raised` (elevação tátil com feedback suave ao clique)
  - `.mirado-letreiro` (etiquetas uppercase refinadas)
- Adicionado preset oficial **`MIRADO Prata & Cobalto`** em `src/utils/theme.ts`.
- Atualizado `Card.tsx` para suportar `tone="amber" | "rose" | "glass"`.

### Identidade Global MIRADO
- `src/app/layout.tsx` (título, metadados OpenGraph e PWA)
- `src/components/Sidebar.tsx` (`MIRADO` · `ERP & Ateliê Católico`)
- `src/components/Header.tsx`
- `src/components/dashboard/DashboardHeader.tsx`
- `src/components/landing/LandingPageView.tsx`
- `src/lib/stripe/service.ts` (nomes de produtos e faturas Stripe)
- `.env.example`

### Infraestrutura Supabase (`supabase/migrations/003_mirado_upgrades.sql`)
Reaproveitados do `dashboard-white-main` e adaptados ao schema multi-tenant do MIRADO:
- Tabela `public.invitations` com `token_hash` SHA-256 e RLS restrita a administradores do tenant.
- Função `public.second_step_ok()` para suporte real a verificação em duas etapas (MFA / 2FA).
- Colunas `language` e `avatar_path` em `public.profiles`.
- Coluna `share_token` em `public.quotes` (link seguro de proposta).
- Buckets privados de Storage: `mirado-fotos`, `mirado-documentos` e `mirado-studio` com isolamento por `<tenant_id>/...`.
- Cor padrão de novos tenants atualizada para `#2D5BE3` (Cobalto MIRADO).

## 2. Variáveis de Ambiente Necessárias (`.env.local`)

Copie `.env.example` para `.env.local` e preencha:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://SEU_PROJETO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua_anon_key
SUPABASE_SERVICE_ROLE_KEY=sua_service_role_key

# Stripe (use chaves sk_test_ / pk_test_ para validar)
STRIPE_SECRET_KEY=sk_test_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_MONTHLY=price_...
STRIPE_PRICE_QUARTERLY=price_...
STRIPE_PRICE_SEMIANNUAL=price_...
STRIPE_PRICE_ANNUAL=price_...

# Resend (E-mail transacional)
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL="MIRADO ERP <noreply@mirado.com.br>"

# Opcionais (IA)
GEMINI_API_KEY=...
MESHY_API_KEY=...
```

## 3. Ordem das Migrations Supabase

Execute no SQL Editor do Supabase (ou via Supabase CLI `supabase db push`):
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_mirado_upgrades.sql`

## 4. Referência de Design System Vivo
Abra `design-system.html` na raiz do projeto para explorar todos os tokens, tipografia, superfícies bento, componentes, motion e auditoria aba a aba.
