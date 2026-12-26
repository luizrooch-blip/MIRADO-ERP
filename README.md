# MIRADO — ERP & Ateliê Católico

Sistema Integrado de Gestão (ERP) multi-tenant para ateliês de terços, joias devocionais e artigos sacros, com Studio Virtual integrado.

## Stack

- **Frontend**: Next.js 16 (App Router + Turbopack), React 19, TypeScript 5, Tailwind CSS v4, Recharts, Lucide Icons, Motion, `@dnd-kit`
- **Backend / API**: Next.js API Routes (`src/app/api/*`) + Server Components
- **Banco de Dados & Auth**: Supabase (PostgreSQL + RLS + Auth + Storage) com fallback local em `data/database.json` apenas para dev
- **Pagamentos & E-mail**: Stripe (Checkout + Webhooks) e Resend
- **Deploy**: Vercel (`gru1`) + GitHub Actions CI + Supabase

## Scripts

```bash
npm run dev     # Servidor de desenvolvimento em http://localhost:3000
npm run build   # Build de produção Next.js (.next/)
npm start       # Servidor de produção Next.js
npm run lint    # Validação de tipos TypeScript (tsc --noEmit)
npm test        # Suíte de testes de precisão financeira, custeio e RBAC (71 testes)
npm run clean   # Remove pastas de build (.next/, .next-dev/, dist/)
```

## Variáveis de Ambiente

Copie `.env.example` para `.env.local` e preencha conforme seu ambiente:

```bash
cp .env.example .env.local
```

## Persistência de Dados

- **Produção (Vercel)**: Supabase é a fonte de verdade. Todas as rotas `/api/*` leem e gravam pelo driver `SupabasePersistenceDriver` (`src/lib/server/persistence/supabase-driver.ts`), que usa o client service-role, mapeia cada coleção para sua tabela (`clients`, `products`, `orders`, `quotes`, `inventory_items`, `financial_transactions`, `payables`, `receivables`, `production_tasks`, `notifications`, `audit_logs`, `studio_*`, `subscriptions`, `erp_users`, `erp_tenant_settings` etc.) e persiste apenas os registros alterados (diff contra o snapshot carregado).
- **Desenvolvimento/testes sem Supabase**: com `NEXT_PUBLIC_SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` ausentes (ou `ERP_STORAGE_DRIVER=file`), o driver de arquivo grava em `data/database.json`.
- **Migração**: `supabase/migrations/009_erp_persistence.sql` cria as colunas/tabelas necessárias e alinha `subscriptions.tenant_id`.
- **Importar dados locais**: `npm run db:import` envia `data/database.json` ao Supabase sem sobrescrever registros existentes.
- **Verificar round-trip**: `npm run db:verify` grava, recarrega, atualiza e remove um tenant de teste em todas as coleções.

## Deploy na Vercel

Consulte o passo a passo completo em [docs/DEPLOY_VERCEL.md](docs/DEPLOY_VERCEL.md).
