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

## Deploy na Vercel

Consulte o passo a passo completo em [docs/DEPLOY_VERCEL.md](docs/DEPLOY_VERCEL.md).
