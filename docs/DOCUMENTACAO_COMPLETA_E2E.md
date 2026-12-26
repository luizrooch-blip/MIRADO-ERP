# MIRADO — ERP & Ateliê Católico — Documentação Completa End-to-End (E2E)

> **Especificação Técnica, Funcional, Arquitetural, Página por Página e Botão por Botão**  
> **Produto:** MIRADO — ERP & Ateliê Católico & Studio Virtual 2D/3D  
> **Stack:** Next.js 14 (App Router) · React 18 · TypeScript 5 · Tailwind CSS v4 · Three.js · `@dnd-kit` · Recharts · jsPDF · Supabase (PostgreSQL + RLS) · Stripe · Resend · Gemini AI · Meshy AI  
> **Data de Referência:** Dezembro/2026

---

## Sumário

1. [Visão Geral do Produto & Arquitetura](#1-visão-geral-do-produto--arquitetura)
2. [Mapa Completo da Estrutura de Pastas e Módulos](#2-mapa-completo-da-estrutura-de-pastas-e-módulos)
3. [Acesso, Autenticação, Multi-Tenant, RBAC & Assinatura](#3-acesso-autenticação-multi-tenant-rbac--assinatura)
4. [Shell Global de Navegação, Cabeçalho, Busca Rápida e Mobile](#4-shell-global-de-navegação-cabeçalho-busca-rápida-e-mobile)
5. [Landing Page Institucional & Demo Interativa (`?page=landing`)](#5-landing-page-institucional--demo-interativa-pagelanding)
6. [Detalhamento Página por Página & Botão por Botão — ERP (12 Módulos)](#6-detalhamento-página-por-página--botão-por-botão--erp-12-módulos)
   - [6.1 Dashboard Executivo (`dashboard`)](#61-dashboard-executivo-dashboard)
   - [6.2 Pedidos de Venda & Encomendas (`orders`)](#62-pedidos-de-venda--encomendas-orders)
   - [6.3 Produção & Chão de Fábrica Kanban (`production`)](#63-produção--chão-de-fábrica-kanban-production)
   - [6.4 Orçamentos & Propostas (`quotes`)](#64-orçamentos--propostas-quotes)
   - [6.5 Clientes & Paróquias — CRM (`clients`)](#65-clientes--paróquias--crm-clients)
   - [6.6 Produtos & Composição BOM (`products`)](#66-produtos--composição-bom-products)
   - [6.7 Motor de Precificação Científica (`pricing`)](#67-motor-de-precificação-científica-pricing)
   - [6.8 Estoque & Almoxarifado Inteligente (`inventory`)](#68-estoque--almoxarifado-inteligente-inventory)
   - [6.9 Compras Necessárias & MRP (`purchases`)](#69-compras-necessárias--mrp-purchases)
   - [6.10 Studio Virtual 3D — Painel de Gestão (`studio-admin`)](#610-studio-virtual-3d--painel-de-gestão-studio-admin)
   - [6.11 Financeiro & Controladoria (`financial`)](#611-financeiro--controladoria-financial)
   - [6.12 Configurações, Perfil, Segurança & Assinatura (`settings`)](#612-configurações-perfil-segurança--assinatura-settings)
7. [Portal Público do Cliente: Studio Virtual 3D (`/studio`)](#7-portal-público-do-cliente-studio-virtual-3d-studio)
8. [Motor Matemático, Fórmulas Oficiais & Regras de Negócio](#8-motor-matemático-fórmulas-oficiais--regras-de-negócio)
9. [Catálogo Completo da API Backend (77 Rotas `/api/*`)](#9-catálogo-completo-da-api-backend-77-rotas-api)
10. [Modelo de Dados, Schema PostgreSQL (Supabase) & RLS](#10-modelo-de-dados-schema-postgresql-supabase--rls)
11. [Fluxos End-to-End (E2E) & Roteiro de QA / Validação](#11-fluxos-end-to-end-e2e--roteiro-de-qa--validação)
12. [Variáveis de Ambiente, Scripts, Testes e Deploy](#12-variáveis-de-ambiente-scripts-testes-e-deploy)

---

## 1. Visão Geral do Produto & Arquitetura

O **MIRADO — ERP & Ateliê Católico** é um sistema de gestão empresarial multi-tenant projetado especificamente para ateliês de produção artesanal de terços, joias devocionais, artigos religiosos e artesanato sacro. Além da retaguarda completa (ERP com 12 módulos operacionais), o sistema conta com um **Studio Virtual público (`/studio`)** onde clientes externos montam terços personalizados em tempo real com insumos reais do estoque e enviam pedidos de orçamento diretamente para o ERP.

### 1.1 Arquitetura Geral

```
┌────────────────────────────────────────────────────────────────────────────┐
│                           CAMADA DE APRESENTAÇÃO                           │
│  ┌────────────────────────────────────┐  ┌──────────────────────────────┐  │
│  │  /  (src/app/page.tsx -> App.tsx)  │  │  /studio (StudioVirtualApp)  │  │
│  │  • Landing Page (?page=landing)    │  │  • Configurador 3D Three.js  │  │
│  │  • ModernAuthView (Login/Registro) │  │  • Photo → 3D PBR / Meshy AI │  │
│  │  • AppShell (12 Módulos ERP)       │  │  • Vitrine & Orçamento (?share)│
│  └─────────────────┬──────────────────┘  └──────────────┬───────────────┘  │
└────────────────────┼────────────────────────────────────┼──────────────────┘
                     │ Contextos: AuthContext + DbContext │ Fetch REST JSON
┌────────────────────▼────────────────────────────────────▼──────────────────┐
│                     NEXT.JS 14 APP ROUTER API (77 ROTAS)                   │
│  • Middleware SSR Supabase (src/middleware.ts)                             │
│  • Auth JWT (HMAC-SHA256) + Senhas scrypt com salt + Criptografia AES-256  │
│  • RBAC por Role (ADMIN, VENDEDOR, PRODUÇÃO, ESTOQUISTA) + Multi-Tenant    │
│  • Integrações Server-Side: Gemini AI OCR · Stripe · Resend · Meshy 3D     │
└────────────────────┬────────────────────────────────────┬──────────────────┘
                     │ Modo Produção (Opcional)           │ Modo Fallback Local
┌────────────────────▼──────────────────┐  ┌──────────────▼──────────────────┐
│   Supabase (PostgreSQL 12 Tabelas)    │  │   data/database.json +          │
│   + Row Level Security (RLS) por      │  │   localStorage sincronizado     │
│     tenant_id + Auth Trigger          │  │   (Zero-config instantâneo)     │
└───────────────────────────────────────┘  └─────────────────────────────────┘
```

### 1.2 Stack Tecnológico Completo

| Camada | Tecnologias e Bibliotecas |
| :--- | :--- |
| **Framework & Runtime** | Next.js `14.2.15` (App Router + Server Components + API Routes), React `18.3.1`, TypeScript `~5.8.2`, Node.js (`scripts/next-cli.mjs`) |
| **Estilização & Animação** | Tailwind CSS `v4` (`@tailwindcss/postcss`), `clsx`, `tailwind-merge`, `class-variance-authority`, `motion` (`12.x`), `lucide-react` |
| **Motor 3D & Exportação** | `three` (`^0.187.0`), WebGL PBR (HDRI, Clearcoat, IOR, 4-Point Rig), Exportação `.GLB` e `.HTML 3D` standalone |
| **Drag & Drop & Gráficos** | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` (Kanban de Produção e reordenação), `recharts` (`3.x`) |
| **Documentos & PDFs** | `jspdf` (`^4.2.1`) com motor editorial customizado (`src/utils/pdf.ts`) aplicando logotipo, paleta e snapshot do ateliê |
| **Banco & Persistência** | Supabase (`@supabase/supabase-js`, `@supabase/ssr`) com 12 tabelas + RLS, com fallback operacional completo em `data/database.json` + `localStorage` |
| **IA & Serviços Externos** | `@google/genai` (`^3.6.1`, `ai.interactions.create` com `gemini-4-hydrogen` para OCR de cupons), `stripe` (`^23.2.0`), `resend` (`^6.39.0`), Meshy AI (Foto → 3D) |
| **Testes** | `tsx test/calculations.test.ts` — 57 testes automatizados de precisão financeira, custeio, parcelamento, CMP e datas |

---

## 2. Mapa Completo da Estrutura de Pastas e Módulos

```text
/
├── scripts/next-cli.mjs                # Wrapper CLI do Next.js (porta, host 0.0.0.0, memória Node)
├── next.config.mjs                     # Config Next.js 14 (distDir .next/.next-dev, headers segurança)
├── metadata.json                       # Metadados do aplicativo AI Studio
├── package.json / package-lock.json    # Dependências e scripts
├── data/database.json                  # Banco estruturado local (fallback multi-tenant)
├── supabase/migrations/
│   ├── 001_initial_schema.sql          # 12 tabelas PostgreSQL multi-tenant
│   └── 002_rls_policies.sql            # Políticas RLS + trigger on_auth_user_created
├── test/calculations.test.ts           # Suíte com 57 testes de precisão matemática e financeira
└── src/
    ├── middleware.ts                   # Refresh de sessão Supabase SSR em requisições
    ├── App.tsx                         # Orquestrador principal (Auth, Landing, 12 módulos lazy-loaded)
    ├── app/
    │   ├── layout.tsx                  # RootLayout, fontes (Plus Jakarta Sans, JetBrains Mono, Playfair), anti-FOUC tema
    │   ├── page.tsx                    # Server Component raiz (avalia flags supabase/stripe/resend/geminiOcr)
    │   ├── studio/page.tsx             # Rota pública /studio (?tenant=&atelier=&share=)
    │   └── api/                        # 77 API Routes organizadas por domínio
    ├── context/
    │   ├── AuthContext.tsx             # Sessão, login, registro, Google, 2FA, troca de senha, revogação
    │   └── DbContext.tsx               # Estado global do ERP, CRUD, estoque, financeiro, agenda, auditoria
    ├── domain/
    │   ├── billing/                    # BillingService, planos (R$ 49,90 ilimitado), tipos
    │   ├── repositories/               # 9 interfaces de repositório (Auth, Billing, Permissions, etc.)
    │   └── types/auth.ts               # Tipos UserAccount, AuthSession, ResourcePermission, UserSubscription
    ├── infrastructure/repositories/    # Implementações Local* e SupabaseAuthRepository
    ├── guards/                         # AuthGuard, PermissionGuard, SubscriptionGuard
    ├── hooks/                          # useAuth, usePermissions, useSubscription, useFeatureFlags
    ├── lib/
    │   ├── server/erp-backend.ts       # JWT, scrypt, AES-256-CBC, getDb/saveDb, multi-tenant, disponibilidade
    │   ├── studio/                     # catalogHelpers, imageProcessor, photoTo3dEngine, rosary3dGeometry, studioEnvironments, threejsExporter
    │   ├── supabase/                   # client, server, admin, middleware, types
    │   ├── stripe/                     # client, service (Checkout + Webhook)
    │   └── email/                      # resend, templates HTML
    ├── types/
    │   ├── erp.ts                      # Todas as entidades do ERP (Tenant, Atelier, Client, InventoryItem, Product, Quote, Order, etc.)
    │   └── studio.ts                   # Entidades do Studio 3D (StudioCatalogMaterial, RosaryTemplate, StudioCreation, etc.)
    ├── utils/
    │   ├── costing.ts                  # CMP móvel e Fórmula Oficial de Precificação
    │   ├── pricing.ts                  # Breakdown completo de custos e variações por canal de pagamento
    │   ├── finance.ts                  # roundCurrency, parseLocalizedNumber, parseCsvLine, parcelamento cent-perfect, MRP
    │   ├── units.ts                    # 3 unidades (Compra/Estoque/Consumo), fatores exatos, custo de aquisição
    │   ├── pdf.ts                      # Gerador editorial de PDFs (orçamentos, recibos, catálogos, relatórios)
    │   ├── date.ts                     # Datas timezone-safe (YYYY-MM-DD, DD/MM/YYYY, addDaysLocal, overdue)
    │   ├── theme.ts                    # Paletas, contraste WCAG, variáveis CSS dinâmicas
    │   └── storage.ts                  # Wrapper seguro para localStorage
    └── components/
        ├── layout/                     # AppShell, DashboardLayout
        ├── ui/                         # 24 componentes base (Button, Card, Modal, Drawer, DataTable, ConfirmDialog, VaultVisuals, etc.)
        ├── auth/ModernAuthView.tsx     # Login, Cadastro, Recuperação e Redefinição de Senha
        ├── landing/LandingPageView.tsx # Landing Page institucional + demo interativa de 6 módulos
        ├── dashboard/                  # 8 widgets modulares do Dashboard
        ├── inventory/                  # 6 sub-telas dedicadas do Almoxarifado
        ├── financial/                  # PayablesTab, ReceivablesTab, GatewayTab
        ├── studio/                     # 6 componentes do Studio 3D (Viewport, Assembler, PhotoTo3D, Showcase, Auth)
        ├── subscription/               # SubscriptionBillingView
        ├── account/                    # UserProfileView, AccountSecurityView
        └── *View.tsx                   # Telas principais de cada módulo
```

---

## 3. Acesso, Autenticação, Multi-Tenant, RBAC & Assinatura

### 3.1 Tela de Autenticação (`src/components/auth/ModernAuthView.tsx`)

Renderizada automaticamente em `/` quando o usuário não está autenticado (a menos que a URL contenha `?page=landing`, `#landing` ou `/landing`). Sincroniza automaticamente marca, logotipo, tema (claro/escuro) e cores do último ateliê salvo em `as_settings`.

#### Barra Superior da Tela de Auth
| Botão / Elemento | Ação Exata |
| :--- | :--- |
| **`← Ver Apresentação / Demonstração`** (ou `← Ver Apresentação do Produto`) | Alterna para a `LandingPageView` interativa (`setUnauthScreen('landing')` ou `?page=landing`). |
| **Toggle Tema (`Claro` / `Escuro`)** | Alterna imediatamente o tema visual (`applyThemeMode`) e persiste em `as_settings`. |

#### Abas de Modo
| Aba | Modo | Descrição |
| :--- | :--- | :--- |
| **`Entrar no Sistema`** | `login` | Formulário de login tradicional + acesso rápido 1-clique. |
| **`Criar Novo Ateliê`** | `register` | Cadastro de nova conta + criação de novo tenant com plano ilimitado. |

#### Modo `login` — Campos & Botões
| Elemento | Tipo | Comportamento |
| :--- | :--- | :--- |
| **Banner `Acesso Rápido ao Sistema` → Botão `Acessar com 1 Clique`** | Botão primário | Preenche automaticamente `admin@atelie.com` / `301310Lr`, executa `login({ rememberMe: true })` e entra como Administrador Titular. |
| **Campo `E-mail ou Usuário`** | Input text (obrigatório) | Aceita e-mail ou username (`Ex: admin@atelie.com ou Admin`). |
| **Link `Esqueceu a senha?`** | Botão link | Copia o valor do campo de e-mail para `recoverEmail` e muda o modo para `recover`. |
| **Campo `Senha Secreta`** | Input password (obrigatório) | Senha verificada com `scrypt` (ou migração automática de SHA-256 legado). |
| **Checkbox `Lembrar deste dispositivo`** | Checkbox (padrão `true`) | Controla persistência de sessão (`rememberMe`). |
| **Botão `Entrar no Sistema`** | Submit | Valida credenciais via `AuthContext.login()`, grava JWT/sessão e carrega o ERP. |

#### Modo `register` — Campos & Botões
| Elemento | Tipo | Comportamento |
| :--- | :--- | :--- |
| **Nome Completo \*** | Input text (obrigatório) | Nome do titular da conta. |
| **E-mail Profissional \*** | Input email (obrigatório) | E-mail de login e contato. |
| **Senha Secreta \*** | Input password (obrigatório) | Senha de acesso. |
| **Nome do Ateliê / Empresa** | Input text (opcional) | Nome do tenant a ser provisionado. |
| **Card informativo do Plano** | Informativo | Exibe **Plano Completo Ilimitado — R$ 49,90 / mês**. |
| **Checkbox `Concordo com os Termos de Uso e Política de Privacidade`** | Checkbox (obrigatório) | Impede submissão se desmarcado. |
| **Botão `Criar Minha Conta & Iniciar Acesso Ilimitado`** | Submit | Chama `register()`, cria tenant + perfil + assinatura inicial e autentica. |

#### Modo `recover` & `reset` — Recuperação de Senha
| Modo | Campos & Botões | Ação |
| :--- | :--- | :--- |
| `recover` | Campo `E-mail Cadastrado` · Botão **`Enviar Código de Recuperação`** · Botão **`Voltar ao Login`** | Chama `recoverPassword(email)` (`/api/auth/recover-password`), gera token de redefinição e avança automaticamente para o modo `reset`. |
| `reset` | Campo `Código / Token de Redefinição` (monospace uppercase) · Campo `Nova Senha Secreta` · Botão **`Redefinir Senha`** | Chama `resetPassword(code, newPassword)` (`/api/auth/reset-password`); em sucesso volta ao modo `login` já com a nova senha preenchida. |

#### Rodapé da Tela de Auth
| Botão | Ação |
| :--- | :--- |
| **`Entrar com Google`** | Dispara `loginWithGoogle()` (OAuth via Supabase quando configurado ou fluxo Google do repositório local). |

---

### 3.2 First Setup (Configuração Inicial Obrigatória)
Quando `settings.firstSetup === true`:
- O `App.tsx` força `activeView = 'settings'`.
- A `Sidebar` exibe apenas o grupo **Configuração → Configuração Inicial**.
- O `Header` oculta a Busca Rápida (`Ctrl+K`) e a Central de Notificações até a finalização do setup.

---

### 3.3 Matriz de Permissões (RBAC)

O sistema opera com 23 chaves de permissão granulares (`ResourcePermission` em `src/domain/types/auth.ts`):

- **Leitura/Escrita por módulo:** `dashboard:read`, `inventory:read`, `inventory:write`, `purchases:read`, `purchases:write`, `products:read`, `products:write`, `pricing:read`, `pricing:write`, `clients:read`, `clients:write`, `quotes:read`, `quotes:write`, `orders:read`, `orders:write`, `production:read`, `production:write`, `financial:read`, `financial:write`
- **Administração:** `users:manage`, `settings:manage`, `subscription:manage`, `audit:read`

**Papéis de Backend (`checkRole` nas API Routes):**
- `ADMIN`: acesso irrestrito (tenants, ateliês, usuários, configurações, faturamento, exclusões, estornos, regras do Studio).
- `VENDEDOR`: clientes, orçamentos, pedidos, financeiro (lançamentos/contas/checkout), OCR de recibos, envio de e-mail, leitura do Studio Admin.
- `PRODUÇÃO`: chão de fábrica (`/api/production`), ajustes de insumos (`/api/inventory/[id]`), leitura do Studio Admin.
- `ESTOQUISTA`: ajustes de insumos (`/api/inventory/[id]`), leitura do Studio Admin.

---

### 3.4 Modelo de Assinatura & Modo Limitado

- **Plano Único Oficial (`src/domain/billing/plans.ts`):** **Plano MIRADO Completo** — acesso ilimitado a todos os módulos, usuários, ateliês, produtos, pedidos e orçamentos.
- **Ciclos Disponíveis (`SubscriptionBillingView.tsx`):**

| Ciclo | Duração | Preço Total | Equivalente Mensal | Desconto | Economia |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Mensal** | 30 dias | R$ 49,90 | R$ 49,90/mês | 0% | R$ 0,00 |
| **Trimestral** | 90 dias | R$ 134,70 | R$ 44,90/mês | 10% | R$ 15,00 |
| **Semestral** *(Mais Popular)* | 180 dias | R$ 239,50 | R$ 39,90/mês | 20% | R$ 59,90 |
| **Anual** *(Maior Economia)* | 365 dias | R$ 419,00 | R$ 34,90/mês | 30% | R$ 179,80 |

- **Comportamento quando a Assinatura Expira (`isExpired === true`):**
  - Um banner âmbar fixo aparece no topo de todas as telas (`Assinatura Vencida · Modo Limitado`) com o botão **`Renovar Assinatura`** (redireciona para `settings` → aba `subscription`).
  - Os dados ficam 100% preservados em modo somente-leitura; botões de criação em Clientes, Orçamentos, Pedidos e Precificação alertam/bloqueiam novas inserções até a renovação.

---

## 4. Shell Global de Navegação, Cabeçalho, Busca Rápida e Mobile

### 4.1 Barra Lateral (`src/components/Sidebar.tsx`)

Menu fixo à esquerda com expansão automática ao passar o mouse (`hover`), recolhimento compacto (`lg:w-20`) ou fixação aberta (`lg:w-64`).

| Botão / Área | Ação |
| :--- | :--- |
| **Cabeçalho da Marca** | Exibe `BrandMark` (logo ou ícone), `nomeFantasia`/`companyName` e `systemTagline`. |
| **Botão `X` (mobile)** | Fecha o drawer lateral em telas `< lg`. |
| **Botão `PanelLeftClose` / `PanelLeftOpen` (desktop)** | Alterna `isPinned` (`Fixar menu lateral aberto` / `Recolher menu lateral`). |
| **Grupo 1 — Principal** | `Dashboard` (`#nav-item-dashboard`) |
| **Grupo 2 — Operação & Vendas** | `Pedidos` (`#nav-item-orders`), `Produção` (`#nav-item-production`), `Orçamentos` (`#nav-item-quotes`), `Clientes` (`#nav-item-clients`) |
| **Grupo 3 — Produtos & Suprimentos** | `Produtos` (`#nav-item-products`), `Precificação` (`#nav-item-pricing`), `Estoque` (`#nav-item-inventory`), `Compras` (`#nav-item-purchases`), `Studio Virtual` (`#nav-item-studio-admin`) |
| **Grupo 4 — Gestão & Sistema** | `Financeiro` (`#nav-item-financial`), `Configurações` (`#nav-item-settings`) |
| **Rodapé do Usuário** | Avatar (ou iniciais 2 letras), nome completo e cargo/papel (`userRoleLabel`). |

### 4.2 Cabeçalho Superior (`src/components/Header.tsx`)

Fixo no topo (`sticky top-0 z-30`), oculto na impressão (`print:hidden`).

| Botão / Elemento | Atalho / Badge | Ação |
| :--- | :--- | :--- |
| **Menu Hambúrguer (`Menu`, mobile)** | — | Abre a `Sidebar` em modo drawer. |
| **Marca / Logotipo** | — | Navega para `dashboard`. |
| **Botão `Início` (`Home`)** | — | Navega diretamente para `dashboard`; destacado quando ativo. |
| **Botão `Buscar...`** | `Ctrl+K` / `⌘K` | Abre o modal `CommandPalette`. |
| **Botão `Claro` / `Escuro` (`Sun`/`Moon`)** | — | Alterna `settings.theme` entre `light` e `dark` instantaneamente. |
| **Botão `Notificações` (`Bell`)** | Contador vermelho (`1`–`99+`) | Abre popover de notificações com: filtro **`Todas`** / **`Não Lidas`**, **`Marcar lidas`**, **`Limpar tudo`**, clique no card para marcar como lida, botão **`Eye`/`EyeOff`** (alternar lida/não lida) e botão **`Trash2`** (excluir notificação individual). |
| **Botão `Sair` (`LogOut`)** | — | Executa `authLogout()` + `dbLogout()` e encerra a sessão com segurança. |
| **Banner de Expiração → Botão `Renovar Assinatura`** | Só aparece se `isExpired` | Leva diretamente para `settings` na aba `subscription`. |

### 4.3 Paleta de Comandos / Busca Rápida (`src/components/CommandPalette.tsx`)

- **Abertura:** `Ctrl+K`, `⌘K` ou clique em `Buscar...` no Header.
- **Navegação por teclado:** `↑` / `↓` (seleciona item com scroll automático), `Enter` (executa/navega), `ESC` (fecha).
- **Botões internos:** `X` (limpar texto), `Fechar` (mobile).
- **11 Ações Rápidas embutidas:**
  1. *Novo Pedido de Venda* → `orders`
  2. *Novo Produto com Composição (BOM)* → `products` (`screen: 'create'`)
  3. *Novo Orçamento* → `quotes`
  4. *Cadastrar Matéria-Prima / Insumo* → `inventory`
  5. *Cadastrar Novo Cliente* → `clients`
  6. *Fluxo Financeiro & Conciliação* → `financial`
  7. *Motor de Precificação* → `pricing`
  8. *Assinatura & Renovação* → `settings` (`tab: 'subscription'`)
  9. *Meu Perfil & Segurança* → `settings` (`tab: 'profile'`)
  10. *Studio Virtual · Gestão* → `studio-admin`
  11. *Configurações & Identidade Visual* → `settings` (`tab: 'atelier'`)
- **Busca Instantânea (até 12 resultados):** pesquisa simultaneamente em **Produtos** (nome, SKU, categoria), **Pedidos** (número, cliente), **Clientes** (nome, e-mail, telefone), **Estoque** (nome, código, categoria) e **Orçamentos** (número, cliente).

### 4.4 Navegação Inferior Mobile (`src/components/MobileBottomNav.tsx`)

Visível em telas `< lg` (`lg:hidden`):
- **5 botões fixos na barra inferior:** `Início` (`dashboard`), `Pedidos` (`orders`/`quotes`), **Botão Central `+` / `Grid` / `X`** (abre o Bottom Sheet de módulos), `Estoque` (`inventory`/`purchases`), `Financeiro` (`financial`).
- **Bottom Sheet "Módulos do Sistema":**
  - **4 Ações Rápidas circulares:** `Pedido`, `Orçar`, `Produto`, `Cliente`.
  - **Grade completa dos 12 módulos** agrupados por categoria + botão `X` para fechar.

---

## 5. Landing Page Institucional & Demo Interativa (`?page=landing`)

Arquivo: `src/components/landing/LandingPageView.tsx` (2.379 linhas).  
Acessível via `/?page=landing`, `/#landing`, `/landing` ou pelo link `← Ver Apresentação / Demonstração` na tela de login. Possui efeito canvas de poeira dourada (`canvasRef`) e efeito *flashlight spotlight* nos cards ao mover o mouse.

### 5.1 Cabeçalho & CTAs Principais
| Botão | Condição | Ação |
| :--- | :--- | :--- |
| **`Entrar`** | Deslogado | Abre `ModernAuthView` no modo `login`. |
| **`Abrir o Ateliê ERP`** / **`Começar Agora`** | Deslogado | Abre `ModernAuthView` no modo `register`. |
| **`Voltar ao Painel do ERP`** / **`Acessar Meu Painel`** | Autenticado | Fecha a landing, limpa query/hash da URL e abre o `dashboard`. |

### 5.2 Showcase Interativo ao Vivo (6 Abas Funcionais dentro da Landing)
O visitante pode testar um simulador funcional dos módulos sem sequer criar conta:
1. **Aba `Dashboard`:** Painel executivo simulado + seletor de unidade (`Ateliê Matriz` / `Basílica Central`) + botão `+ Nova Ordem de Serviço` + fila prioritária de encomendas.
2. **Aba `Estoque`:** Tabela com 6 insumos de demonstração (3 unidades de medida, físico/reservado/disponível, custo médio, status crítico/alerta/normal), campo de busca `Buscar cristal, cruz, fio...` e modal **`Salvar Insumo no Estoque`** para adicionar novos insumos na hora.
3. **Aba `Produtos`:** Ficha técnica interativa do *Terço de Noiva Cristal Checo 10mm Aurora com Strass* com explosão de BOM.
4. **Aba `Precificação`:** Calculadora científica ao vivo com seletores de modelo (`noiva`, `tradicional`, `dezena`, `sacerdotal`), conta (`cristal`, `perola`, `madeira`, `hematita`), metal (`folheado18k`, `envelhecido`, `prata925`, `niquel`) e sliders de horas, valor/hora, % perda, % taxas e % margem.
5. **Aba `Orçamentos`:** Simulador de proposta formal editável (cliente, ocasião, item, preço, frete) com reserva automática simulada.
6. **Aba `Kanban`:** Quadro de 4 estágios (`Aguardando Insumos`, `Na Bancada`, `Embalagem & Certificado`, `Pronto p/ Envio`) onde o visitante clica nos cards para avançar/mover encomendas entre colunas com toast de confirmação.

### 5.3 Demais Seções da Landing
- Cards detalhados de cada módulo do ERP, seção de preço transparente (**R$ 49,90/mês ilimitado**), **Acordeão de FAQ** (clique nas perguntas expande/recolhe a resposta) e rodapé com CTAs.

---

## 6. Detalhamento Página por Página & Botão por Botão — ERP (12 Módulos)

### 6.1 Dashboard Executivo (`dashboard`)

**Arquivos:** `DashboardView.tsx` + 8 widgets em `src/components/dashboard/`.

#### Cabeçalho e Personalização (`DashboardView.tsx` + `DashboardHeader.tsx`)
| Elemento / Botão | Ação |
| :--- | :--- |
| **Nome do Ateliê + Botão `Editar nome do ateliê` (lápis)** | Abre input inline para renomear o ateliê na hora + botão **`Salvar nome do ateliê`**. |
| **Botão `Sincronizar`** | Re-sincroniza os dados do `DbContext` com feedback visual. |
| **Botão `Personalizar Painel` (ícone ajustes)** | Abre o painel **`Personalizar Painel Executivo`** permitindo: reordenar widgets (drag-and-drop ou botões **`Mover para cima`** / **`Mover para baixo`**), ligar/desligar visibilidade de seções, editar metas mensais, clicar em **`Restaurar Padrões`** ou **`Concluir`**. |
| **4 Botões de Ação Rápida no Banner** (`bannerConfig.btn1`..`btn4`) | Atalhos configuráveis para criar **Novo Pedido**, **Novo Orçamento**, **Novo Produto** ou **Novo Cliente** (`onQuickAction` / `onViewChange`). |

#### Widgets do Dashboard (8 blocos)
1. **`DashboardKpis.tsx` (Cards de KPI + Modal de Inspeção):**
   - Exibe indicadores principais (faturamento, pedidos ativos, produção, estoque/alertas, clientes, ticket médio).
   - **Clique em qualquer KPI:** abre o painel/drawer de **Inspeção Detalhada** listando os registros que compõem aquele número, com botões **`Abrir Registros`** (navega para o módulo já filtrado) e **`Fechar Inspeção`**.
2. **`DashboardAlerts.tsx` (Resumo Operacional & Alertas):**
   - Lista alertas acionáveis de insumos abaixo do mínimo, estoque crítico e pedidos com prazo vencido; clique direciona ao módulo correspondente (`inventory`, `purchases`, `orders`).
3. **`DashboardFinanceSales.tsx` (Visão Geral Financeira & Vendas):**
   - Gráfico comparativo de receitas e despesas + cards **`Últimos Recebimentos`** e **`Últimos Pagamentos`** com atalho para `financial`.
4. **`DashboardProduction.tsx` (Estatísticas de Produção & Cronograma 7 dias):**
   - Resumo por etapa produtiva + **Cronograma de Produção (Próximos 7 dias)** + **Lista de Pedidos no Chão de Fábrica**.
   - **Botões em cada pedido:** **`Retornar etapa`** (retrocede status), **Botão Avançar Etapa (`handleNextStage`)** e botão **`Chão Completo`** (abre `production`).
5. **`DashboardProductsPlatform.tsx` (Produtos em Destaque):**
   - Ranking de produtos mais relevantes/rentáveis com preço e margem, e clique para `products`.
6. **`DashboardStockGoals.tsx` (Saúde do Estoque & Metas do Mês):**
   - Indicadores de cobertura de estoque e barras de progresso das metas mensais de vendas/produção.
7. **`DashboardAgendaActivities.tsx` (Agenda & Compromissos do Ateliê):**
   - Lista compromissos do dia/semana (entregas, reuniões, compras, produção, manuais).
   - **Botões:** **`Agendar Compromisso`** (abre formulário inline com descrição, data, hora, tipo + **`Salvar`** / **`Cancelar`**), **`Concluir Compromisso`** (marca como `Concluída` gravando data/hora), **`Acompanhar Pedido`** (navega para `orders`) e **`Excluir Atividade`**.

---

### 6.2 Pedidos de Venda & Encomendas (`orders`)

**Arquivo:** `src/components/OrdersView.tsx` (1.451 linhas).  
Opera com **telas dedicadas** (`activeScreen`: lista, criação, edição, detalhes/timeline, recibo, compartilhamento) evitando sobrecarga de modais.

#### Tela Principal (Lista)
- **4 StatCards (KPIs):** `Total de Pedidos`, `Em Andamento`, `Atrasados` (prazo vencido), `Volume Faturado`.
- **Filtros:** Busca textual, filtro por status (`received`, `approved`, `production`, `finishing`, `packing`, `ready`, `completed`, `cancelled`) e paginação (`Pagination`).
- **Botão Principal:** **`Novo Pedido`** (bloqueado com aviso se assinatura expirada).

#### Botões por Linha / Card de Pedido
| Botão | Ação |
| :--- | :--- |
| **`Timeline & Detalhes`** | Abre tela dedicada **`Histórico & Rastreabilidade de Pedido`** com lista de **`Artigos Adquiridos`**, **`Histórico de Movimentações`** (data, usuário, evento), dados de prioridade/prazo/artesão e botão **`Concluir Consulta`**. |
| **`Imprimir Recibo`** | Abre tela **`Visualização de Recibo do Pedido`** formatada com snapshot da marca, botões **`Gerar PDF / Baixar`** (jsPDF editorial) e **`Voltar`**. |
| **`Compartilhar Pedido`** | Abre tela **`Compartilhar Pedido`** para envio rápido (WhatsApp / resumo copiável) e **`Voltar`**. |
| **`Editar Pedido`** | Abre tela **`Editar Pedido`** (cliente, itens, datas, prioridade `Baixa`/`Média`/`Alta`/`Urgente`, responsável, status) com **`Salvar Alterações`** e **`Cancelar`**. |
| **`Cancelar Pedido (Estornar Insumos e Financeiro)`** | Abre diálogo de confirmação **`Confirmar Cancelamento (Estorno completo)`**. Ao confirmar (`cancelOrder`), chama `/api/orders/[id]/cancel`, altera status para `cancelled`, **devolve automaticamente os insumos consumidos ao estoque** e **estorna/cancela os lançamentos financeiros vinculados**. |

#### Tela Dedicada: Registrar Novo Pedido (`create`)
- Seleção de cliente, data de emissão, prazo de entrega (`dueDate`), prioridade, responsável.
- Seção **`Produtos e Peças do Pedido`**: seleção de produto + quantidade + preço unitário + botão **`Vincular Item`** / **`Adicionar`**, remoção de linha, cálculo automático de subtotal/total (`calculateOrderTotals`).
- **Botões finais:** **`Cancelar`** e **`Adicionar Pedido`** (cria pedido, gera tarefa de produção, baixa/reserva estoque e registra receita/recebível).

---

### 6.3 Produção & Chão de Fábrica Kanban (`production`)

**Arquivo:** `src/components/ProductionView.tsx` (913 linhas).

#### KPIs & Abas Superiores
- **4 StatCards:** `Ativos no Fluxo`, `Em Produção`, `Prontos`, `Concluídos`.
- **2 Abas (`Tabs`):**
  1. **Quadro Kanban (Chão de Fábrica)**
  2. **Pedidos Arquivados & Histórico**

#### Aba 1: Quadro Kanban (7 Colunas com `@dnd-kit`)
Colunas droppables em ordem sequencial do fluxo produtivo:
1. **Pedido Recebido** (`received`)
2. **Separação de Materiais** (`approved`)
3. **Produção** (`production`)
4. **Acabamento** (`finishing`)
5. **Embalagem** (`packing`)
6. **Pronto para Entrega** (`ready`)
7. **Concluído** (`completed`)

- **Sensores de Drag & Drop:** `PointerSensor` (distância 6px), `TouchSensor` (delay 180ms), `KeyboardSensor`.
- **Filtro Mobile de Coluna:** pills horizontais para filtrar por etapa em telas pequenas (`all` ou etapa específica).

#### Conteúdo e Botões de Cada Card no Kanban
| Elemento / Botão | Ação |
| :--- | :--- |
| **Alça `GripVertical` (`Arrastar pedido`)** | Permite arrastar o card para qualquer coluna, atualizando `order.status` instantaneamente com toast. |
| **Lista de Insumos Calculada (`getOrderMaterials`)** | Explode automaticamente a composição (BOM) de todos os produtos do pedido multiplicada pela quantidade, exibindo exatamente o que o artesão precisa separar. |
| **Campo/Botão de Artesão Responsável** | Clique abre editor inline (`Ex: Rosana Santos`) com botões **`Salvar`** e **`✕`**. |
| **Botão Avançar Etapa (`→`)** | Move o pedido para a próxima coluna na sequência (`received → approved → production → finishing → packing → ready → completed`). |
| **Botão Arquivar Manualmente (`Archive`)** | Disponível em pedidos concluídos; marca `isArchived: true` preservando todo o histórico. |
| **Botão Simular 30 Dias (`Clock` / `Simular passagem de 30 dias`)** | Retroage `archivedAt` em 31 dias para demonstrar/testar a regra de **arquivamento automático após 30 dias da conclusão**. |
| **Botão Cancelar Pedido** | Abre `ConfirmDialog` **`Confirmar Cancelamento de Pedido`** executando estorno completo de estoque e financeiro. |

#### Aba 2: Arquivados & Histórico
- **Filtros:** Busca (`Buscar por cliente, pedido ou item...`), período (`Mensal`, `Trimestral`, `Semestral`, `Anual`, `Por Ano`, `Personalizado` com data início/fim) e paginação.
- **Botão `Restaurar para Produção`:** restaura pedidos arquivados para o quadro ativo (bloqueado para pedidos cancelados, que não podem voltar à produção).

---

### 6.4 Orçamentos & Propostas (`quotes`)

**Arquivo:** `src/components/QuotesView.tsx` (1.272 linhas).

#### Tela Principal (Lista)
- **4 StatCards:** `Total de Orçamentos`, `Em Negociação` (`pending` ou `analysis`), `Aprovados / Pedidos` (`approved` ou `converted`), `Pipeline Ativo` (valor em aberto).
- **Botão Principal:** **`Novo Orçamento`**.

#### Botões por Orçamento
| Botão | Ação |
| :--- | :--- |
| **`Converter em Pedido`** | Valida disponibilidade real de estoque para todos os itens (incluindo `customComposition` vinda do Studio 3D). Se faltar insumo, abre o modal **`Insumos Insuficientes`** detalhando o déficit (botão **`Compreendido`**). Se houver saldo, converte via `/api/quotes/[id]/convert`, cria o Pedido de Venda, cria ordem no Kanban e marca o orçamento como `converted`. |
| **`Baixar PDF`** | Gera proposta comercial editorial em PDF (`jspdf`) usando o `DocumentSnapshot` gravado no orçamento (garante fidelidade histórica mesmo se a marca mudar no futuro). |
| **`Enviar por WhatsApp`** | Monta mensagem formatada com itens, valores, validade e abre o link de compartilhamento para o WhatsApp do cliente. |
| **`Duplicar`** | Cria cópia instantânea do orçamento como novo rascunho/pendente. |
| **`Editar`** | Abre formulário dedicado para alterar cliente, itens, desconto, frete, validade (`validUntil`), status e observações. |
| **`Excluir`** | Soft-delete com confirmação. |

#### Tela Dedicada: Novo / Editar Orçamento
- Seção **`Adicionar Peças ao Orçamento`**: seleção de produto do catálogo, quantidade, preço unitário, botão **`Adicionar`**.
- Campos financeiros com validação `calculateOrderTotals`: `Subtotal`, `Desconto` (validado `<= subtotal`), `Frete`, `Total`, `Validade da Proposta`, `Observações`.
- Botões **`Cancelar`** e **`Salvar Orçamento`**.

---

### 6.5 Clientes & Paróquias — CRM (`clients`)

**Arquivo:** `src/components/ClientsView.tsx` (1.306 linhas).

#### Tela Principal (Lista)
- **4 StatCards:** `Base de Clientes`, `Pessoa Física (PF)`, `Pessoa Jurídica (PJ)` (Paróquias e instituições), `Carteira Histórica` (faturamento acumulado).
- **Filtros:** Busca por nome/CPF/CNPJ/e-mail/telefone, filtro PF/PJ e paginação.
- **Botão Principal:** **`Novo Cliente`**.

#### Botões por Cliente
| Botão | Ação |
| :--- | :--- |
| **Visualizar Dossiê** | Abre tela **`Histórico & Dossiê do Cliente`** exibindo dados cadastrais, endereços, **`Histórico de Pedidos`** e **`Histórico de Orçamentos`** + botão **`Retornar ao CRM`**. |
| **`Editar`** | Abre formulário de edição completo. |
| **`Excluir`** | Arquiva/remove cliente (`isDeleted: true`) após confirmação. |

#### Tela Dedicada: Novo / Editar Cliente
- **Seletor de Tipo:** `PF` (CPF, Nome) ou `PJ` (CNPJ, Razão Social, Nome Fantasia, Responsável).
- **Botão `Buscar Receita` (para PJ):** consulta dados cadastrais públicos pelo CNPJ e autopreenche campos da instituição/paróquia.
- **Contato:** E-mail, Telefone, WhatsApp.
- **Seção `Endereços para Remessa / Logística`:** suporte a múltiplos endereços (`ClientAddress[]` com CEP, Rua, Número, Complemento, Bairro, Cidade, UF, Rótulo e checkbox `Endereço Principal`), com botões para adicionar, editar (**`Cancelar Edição de Endereço`**) e remover endereços.
- **Botões finais:** **`Cancelar`** e **`Salvar Cliente`**.

---

### 6.6 Produtos & Composição BOM (`products`)

**Arquivo:** `src/components/ProductsView.tsx` (2.555 linhas).

#### Tela Principal (Catálogo)
- **4 StatCards:** `Total de Produtos`, `Preço Médio de Venda`, `Margem Média Catálogo`, `Tempo Médio de Montagem`.
- **Gráficos & Painéis:** Gráfico `Preço de Venda vs Custo Base (BOM + MO)`, cards `Categorias & Fichas Técnicas`, `Maiores Margens do Catálogo` e `Atenção na Composição`.
- **Botões Principais:** **`Novo Produto`** / **`+ Novo`** (e **`Cadastrar Primeiro Produto`** no estado vazio).
- **Ações por Produto:** **`Ver Ficha Técnica`** (`Ficha Técnica & DRE`), **`Editar Produto`** (`Ajustar`), **`Arquivar Produto`** (soft-delete).

#### Tela Dedicada: Criar / Editar Produto (3 Blocos + DRE em Tempo Real)
1. **Bloco 1 — Identificação do Artigo Religioso:** Nome, SKU (ex: `PROD-1001`), Categoria, Preço de Venda (`R$`), Tempo de Produção (min), Peso Final (g), URL/Upload da **Foto do Artigo**, Descrição detalhada, Status (`active`/`inactive`).
2. **Bloco 2 — Composição de Insumos (BOM - Ficha Técnica):** Seleção de insumo real do estoque + quantidade consumida + botão **`Vincular Insumo`**. Cada linha exibe custo unitário, subtotal e botão **`Remover insumo`**.
3. **Bloco 3 — Mão de Obra e Custos Indiretos:** `% Perda técnica`, `Valor Hora de Mão de Obra (R$/h)`, `Embalagem (R$)`, `Energia (R$)`, `Ferramentas (R$)`, `Operacional (R$)`, `% Margem Desejada`.
4. **Painel Lateral Vivo — `DRE e Custeio Automático` + `Variações por Forma de Pagamento`:**
   - Calcula automaticamente via `calculateProductCostBreakdown`: Custo de Materiais, Perda, Mão de Obra, Indiretos, Custo Base Total e tabela comparativa para **Pix / Dinheiro**, **Cartão 1x**, **Cartão 12x Sem Juros** e **Marketplace (Shopee/E-commerce)**.
   - **Botão `Aplicar Sugerido`:** transfere instantaneamente o preço sugerido calculado pela fórmula oficial para o campo `sellingPrice`.
- **Botões finais:** **`Voltar`** / **`Cancelar e Voltar à Lista`** e **`Salvar Produto`**.

#### Tela Dedicada: Ficha Técnica & DRE (Visualização)
- Exibe foto, descrição, composição BOM linha a linha, DRE completo, tabela de canais de pagamento e margens.
- **Botões:** **`Voltar ao Catálogo`**, **`Imprimir Ficha`** (`window.print()`) e **`Editar Produto`**.

---

### 6.7 Motor de Precificação Científica (`pricing`)

**Arquivo:** `src/components/PricingView.tsx` (1.413 linhas).

Simulador financeiro autônomo e editor dos parâmetros globais de margem do ateliê.

- **4 StatCards:** `Preço Base (Pix)`, `Custo Total Real (Base)`, `Margem Líquida (Pix)`, `Carga Média de Taxas`.
- **Gráfico Comparativo:** `Preço Aplicado vs Lucro Líquido por Canal`.
- **Seção 1 — Identificação e Tempo de Produção:** Carregar produto existente ou simular novo artigo, minutos de bancada, valor hora, perda %, custos indiretos (embalagem, energia, ferramentas, operacional).
- **Seção 2 — Matérias-Primas do Estoque (BOM):** Selecionar insumo + `Qtd` + botão **`+ Incluir`** e botão **`Remover insumo`**.
- **Seção 3 — Calculadora & Variação de Preço por Canal:**
  - **Toggle `Alternar repasse automático de taxas`:** alterna entre absorver a taxa do gateway na margem ou repassar via `Preço = PreçoBase / (1 - taxa)` para preservar o lucro líquido em reais.
  - Botão **`Limpar`** (reseta simulação) e ação para salvar/atualizar preço no catálogo.
- **Seção 4 — `Parâmetros Globais do Ateliê e Taxas de Venda`:** Edita padrões globais (valor hora, custos indiretos, margem padrão/mínima/ideal, impostos, comissões) + botão **`Salvar Parâmetros Globais do Ateliê`**.
- **Se assinatura expirada:** exibe aviso com botão **`Ver Opções de Renovação`**.

---

### 6.8 Estoque & Almoxarifado Inteligente (`inventory`)

**Arquivos:** `InventoryView.tsx` (2.136 linhas) + 6 sub-telas dedicadas em `src/components/inventory/`.

#### Recursos Diferenciais da Tela Principal (`InventoryView.tsx`)
- **Toggle `Modo Comercial / Vitrine para Clientes`:** oculta todos os custos unitários, margens e fornecedores para que o artesão possa mostrar o catálogo de contas, cristais e crucifixos presencialmente ao cliente! Exibe faixa `Modo Comercial Ativo — Vitrine para Clientes · Custos Ocultos`.
- **3 Modos de Visualização (botões de layout):**
  1. `Catálogo Visual com Fotos Grandes` (com clique em **`Ampliar Foto`**)
  2. `Cards Administrativos`
  3. `Tabela de Dados com Miniaturas`
- **KPIs & Gráficos:** `Total de Insumos`, `Pronta Entrega / Alto Saldo`, `Sob Encomenda / Críticos`, gráfico `Saldo Físico vs Estoque Mínimo por Categoria`, painéis `Categorias & Consulta Rápida`, `Movimentações Recentes` e `Aguardando Reposição`.
- **Botões da Barra de Ações:**
  - **`Novo Insumo`** / **`+ Novo`** → abre `InventoryAddScreen`
  - **`Exportar PDF`** / **`Gerar PDF com Fotos`** → abre `InventoryExportPdfScreen`
  - **Ações em Lote (quando checkboxes selecionados):** **`Movimentar Lote`** (abre `InventoryBatchAdjustScreen`) e **`Excluir`** (modal de exclusão em lote)
- **Botões por Insumo:** **`Ficha Técnica`** (`InventoryDetailsScreen`), **`Movimentar Saldo`** / **`Repor`** (`InventoryAdjustScreen`), **`Editar Insumo`** (`InventoryEditScreen`), **`Ampliar Foto`**.

#### Sub-tela 1: `InventoryAddScreen.tsx` (Novo Insumo Inteligente)
4 seções + Card de Ficha Técnica ao vivo:
1. **Identificação do Insumo:** Nome, Código, Categoria, Tipo de Material (`ABS`, `Cristal`, `Metal Ouro Velho`, `Madeira`), Dimensões (`8 mm`, `45x30 mm`), Fornecedor, Link de Compra (Shopee/ML), Foto (URL ou upload local), Descrição e Observações/Gaveta.
2. **Unidades de Medida e Conversões Inteligentes (3 Unidades Independentes):**
   - `Unidade de Compra` (`pacote`, `rolo`, `caixa`, `kg`, `cento`, `milheiro`, `cartela`, `tubo`, `unidade`, `metro`)
   - `Unidade de Estoque` (`unidade`, `grama`, `metro`, `cm`, `ml`)
   - `Unidade de Consumo` na receita (`unidade`, `grama`, `cm`, `metro`, `ml`)
   - Quantidade utilizável por embalagem, peso da embalagem (g), origem da contagem (`estimado`, `fornecedor`, `conferido`) e fator de conversão automático/manual.
3. **Aquisição & Custeio (Fórmula Oficial):** Preço da embalagem − Desconto + Frete + Impostos + Despesas Acessórias → calcula automaticamente `Custo Total de Aquisição`, `Custo Unitário` e `Custo por Grama`.
4. **Gestão, Estoque Inicial e Reposição:** Saldo inicial, estoque mínimo, ponto de reposição, método de cálculo (`fixed` ou `weight`), status.
- **Botões:** **`Voltar ao Almoxarifado`**, **`Cancelar`**, **`Gravar Matéria-Prima no Estoque`**.

#### Sub-tela 2: `InventoryEditScreen.tsx` (Editar Ficha)
- Mesma estrutura de 4 seções pré-preenchida para edição + recalibração de CMP.
- **Botões:** **`Voltar ao Almoxarifado`**, **`Cancelar e Voltar`**, **`Salvar Alterações do Insumo`**.

#### Sub-tela 3: `InventoryDetailsScreen.tsx` (Ficha Técnica Completa & Auditoria)
- Exibe: **3 Unidades Independentes & Fator de Conversão**, **Parâmetros de Compra & Fornecedor** (com link clicável de recompra), **Identificação e Observações**, **Orçamentos em Aberto (Reservas Ativas)**, **Pedidos de Venda (Consumo Efetivo)**, **Receitas de Produtos (BOM) que Consomem este Insumo**, **Gráfico de Evolução do Saldo Físico** e **Histórico Filtrável de Movimentações**.
- **Botões:** **`Voltar ao Almoxarifado`**, **`Conferência Física`** (abre modal para registrar inventário por contagem/pesagem de amostragem com **`Cancelar`** e **`Confirmar Conferência`**), **`Movimentar Saldo`** e **`Editar Ficha`**.

#### Sub-tela 4: `InventoryAdjustScreen.tsx` (Movimentar Saldo)
- Permite registrar `entrada`, `saida`, `ajuste`, `perda` ou `devolucao`, com pré-visualização **`Impacto no Saldo`** (antes → depois), custo unitário (recalcula CMP), fornecedor e motivo.
- **Botões:** **`Voltar ao Estoque`**, **`Cancelar e Voltar`**, **`Confirmar Movimentação`**.

#### Sub-tela 5: `InventoryBatchAdjustScreen.tsx` (Movimentação em Lote)
- Aplica entrada/saída/ajuste simultaneamente a N insumos selecionados, exibindo **`Resumo da Operação em Lote`**.
- **Botões:** **`Voltar ao Estoque`**, **`Cancelar e Voltar`**, **`Salvar Movimentação em Lote`**.

#### Sub-tela 6: `InventoryExportPdfScreen.tsx` (Exportação de Catálogo/Relatório PDF)
- **Seção 1 — Formato do Documento:** **`Catálogo Visual Ilustrado`** (cards com fotos grandes, ideal para clientes ou vitrine) ou **`Relatório em Tabela Analítica`** (saldos, custos, mínimos).
- **Seção 2 — Filtros e Seleção das Peças:** busca, categoria, status, incluir/ocultar preços e seleção individual de itens.
- **Resumo da Emissão + Botões:** **`Voltar ao Estoque`**, **`Cancelar e Voltar`**, **`Voltar sem Gerar`** e **`Gerar PDF`**.

---

### 6.9 Compras Necessárias & MRP (`purchases`)

**Arquivo:** `src/components/PurchasesView.tsx` (1.090 linhas).

Motor MRP (*Material Requirements Planning*) que cruza **Tarefas de Produção pendentes (`productionTasks`) × Pedidos ativos × Composição BOM dos Produtos × Saldo Disponível no Estoque**.

#### Tela Principal (MRP)
- **4 KPIs (Vault Cards):** `Materiais Faltantes`, `Custo Estimado MRP`, `Cobertura de Estoque (%)` (gauge), `Tarefas de Produção`.
- **Gráfico Spline (`VaultSplineChartCard`):** `Demanda Necessária vs Saldo Disponível` paginável (`chartOffset`).
- **Card `Recomendação MRP` (`VaultRecommendationCard`)** + **Pendências por Fornecedor** (agrupamento de valor a comprar por fornecedor).
- **Filtros:** Busca por nome/código/fornecedor, **`Filtro por Fornecedor`**, toggle `Somente Faltantes` (`onlyMissingFilter`) e paginação.
- **Botão por Item:** **`Comprar`** / **`Registrar Compra`** → abre tela dedicada `register_purchase`.

#### Tela Dedicada: Registrar Compra de Insumo (`register_purchase`)
- Exibe ficha resumida do insumo, déficit calculado, custo unitário e **`Resumo da Operação`** (`Total Gasto = Qtd × Custo Unitário`).
- Campos: Quantidade a Comprar (pré-preenchida com o `shortfall`), Observações da compra.
- **Botões:** **`Cancelar e Voltar`** e **`Confirmar Compra`** (executa `adjustStock`, soma saldo físico, atualiza CMP e **lança automaticamente a despesa no módulo Financeiro**!).

---

### 6.10 Studio Virtual 3D — Painel de Gestão (`studio-admin`)

**Arquivo:** `src/components/StudioAdminView.tsx` (962 linhas).

Central administrativa dentro do ERP que controla tudo o que aparece na vitrine pública `/studio` para os clientes externos.

| Seção / Botão | Funcionalidade |
| :--- | :--- |
| **Card `Link Exclusivo para Clientes Externos`** | Exibe a URL pública (`/studio?tenant=<tenantId>`), botão para **copiar link** e botão para **abrir o Studio em nova aba/visualização**. |
| **Botão `Atualizar`** | Recarrega catálogo, criações e orçamentos via `GET /api/studio/admin`. |
| **Botão Sincronizar Insumos (`POST /api/studio/admin/sync`)** | Sincroniza o estoque do ERP com o Studio, inferindo automaticamente `role` (Ave-Maria, Pai-Nosso, Entremeio, Crucifixo, Separador, Fio/Corrente, Embalagem), acabamento, formato e tamanho em mm (`inferComponentRole`, `inferMaterialFinish`, `inferBeadShape`, `inferBeadSizeMm`). |
| **Gestão de Materiais do Acervo** | Para cada insumo do estoque: toggle **Habilitar no Studio**, seletor de **Papel do Componente**, **Acabamento** (`perola`, `cristal`, `metal_dourado`, `metal_prata`, `metal_envelhecido`, `madeira`, `pedra_natural`, `resina`, `cordao`, `corrente`), **Formato** (`sphere`, `faceted`, `baroque`, `oval`, `cylinder`, `cross`, `medal`, `rondelle`, `cord`), **Tamanho (mm)**, **Cor HEX + Nome da Cor**, **Recorte automático de fundo (`imageProcessor.ts`)** e opção `Usar foto original`. |
| **Seção `Regras de Personalização & Visibilidade de Preço`** | Toggles e parâmetros (`StudioRulesConfig`): Ativar Studio, Mostrar preços estimados, Permitir gravação personalizada + limite de caracteres (padrão 36), Permitir personalização por dezena, Permitir ajuste de tamanho (mm min/max), Margem padrão %, Valor hora padrão, Mensagem de boas-vindas, Exigir login para salvar. Salva via `PATCH /api/studio/admin`. |
| **Gestão de Templates de Terço** | Habilita/desabilita e configura os 4 modelos estruturais (Mariano Tradicional, Noiva & Gala, Dezena de Mão, Sacerdotal/Franciscano). |
| **Lista `Criações dos Clientes`** | Visualiza todos os terços salvos pelos clientes com miniatura, BOM, preço estimado, link de compartilhamento e status (`saved`, `quote_requested`, `quoted`, `converted`). |
| **Lista `Solicitações de Orçamento via Studio`** | Exibe orçamentos originados no `/studio` com botão **`Abrir em Orçamentos`** (`onNavigate('quotes')`). |

---

### 6.11 Financeiro & Controladoria (`financial`)

**Arquivos:** `FinancialView.tsx` (978 linhas), `PayablesTab.tsx` (792 linhas), `ReceivablesTab.tsx` (800 linhas) e `GatewayTab.tsx` (938 linhas).

#### Abas do Módulo Financeiro
1. **Fluxo de Caixa (`dashboard`)**
2. **Contas a Pagar (`payables`)**
3. **Contas a Receber (`receivables`)**
*(e componente `GatewayTab` integrado para Pagamentos Online & PIX com endpoints `/api/financial/gateway/*`)*

#### Aba 1: Fluxo de Caixa (`FinancialView.tsx`)
- **4 StatCards:** `Saldo Atual em Caixa`, `Entradas Acumuladas`, `Saídas Acumuladas`, `Resultado Operacional`.
- **Gráfico de Área (Recharts):** `Evolução do Fluxo Financeiro (Últimos Meses)` (6 meses — Entradas vs Saídas).
- **Filtros:** Busca (`Buscar lançamento, categoria ou contato...`), tipo (`Todos`, `Entradas`, `Saídas`) e paginação.
- **Botões Principais:**
  - **`Nova Entrada`** / **`Nova Saída`** → abre tela dedicada **`Novo Lançamento no Fluxo de Caixa`** (tipo, categoria, contato, valor, data, forma de pagamento `pix`/`credit_card`/`debit_card`/`cash`/`bank_slip`/`bank_transfer`, observações) com **`Voltar para o Fluxo de Caixa`** e **`Salvar Lançamento`**.
  - **`Exportar PDF`** → gera relatório financeiro editorial via `jspdf` respeitando os filtros ativos.
- **Botão por Linha:** **`Excluir lançamento`** (abre `ConfirmDialog` `Excluir Lançamento`).

#### Aba 2: Contas a Pagar (`PayablesTab.tsx`)
- **3 StatCards:** `Total Pendente`, `Títulos Vencidos`, `Total Já Quitado`.
- **Botão Principal:** **`Nova Conta a Pagar`** → tela dedicada com descrição, fornecedor, categoria, valor, número de parcelas (usa `calculateInstallments` cent-perfect!), data de emissão/vencimento, código de barras, chave PIX e observações (**`Salvar Conta a Pagar`** / **`Voltar para Contas a Pagar`**).
- **Botões por Título:**
  - **`Baixar`** → abre tela **`Liquidar Conta a Pagar`** (suporta pagamento total ou parcial, data, meio de pagamento e comprovante; lança saída automática no Fluxo de Caixa). Botões: **`Cancelar`** e **`Confirmar Baixa`**.
  - **`Excluir título`** → confirmação e remoção.

#### Aba 3: Contas a Receber (`ReceivablesTab.tsx`)
- **3 StatCards:** `Total a Receber`, `Recebíveis em Atraso`, `Total Já Recebido`.
- **Botão Principal:** **`Nova Conta a Receber`** → tela dedicada com cliente, vínculo opcional a pedido, categoria, valor, parcelas, vencimento e observações (**`Salvar Conta a Receber`**).
- **Botões por Cobrança:**
  - **`Baixar`** → abre tela **`Registrar Recebimento`** (baixa parcial/total + entrada automática no Fluxo de Caixa).
  - **`Excluir cobrança`** → confirmação e remoção.

#### Gateway de Pagamentos Online & PIX (`GatewayTab.tsx`)
- **Header & Proteção:** exibe selo **`Anti-Duplicação Ativo`** (chave de idempotência `idempotencyKey` em cada cobrança).
- **Botões Principais:**
  - **`Nova Cobrança Online`** → abre modal para gerar cobrança (`PIX`, `Cartão de Crédito` com parcelas ou `Boleto`) com nome, CPF/CNPJ e valor (**`Gerar Cobrança`** / **`Cancelar`**). Ao gerar, exibe QR Code PIX, botão **`Copiar`** (Copia e Cola) e **`Simular Pagamento Imediato`**.
  - **`Configurar Gateway`** → modal para escolher provedor (`stripe`, `asaas`, `mercadopago`, `pix_bacen`), Chave PIX, modo Sandbox e Auto-Conciliação (**`Salvar Configurações`** / **`Cancelar`**).
- **Botões por Cobrança na Lista:** **`Copiar Chave PIX`**, **`Simular Webhook`** (confirma pagamento e concilia automaticamente no caixa/recebível) e **`Estornar`** (modal de motivo + **`Confirmar Estorno`**).

#### Recursos Backend Complementares do Financeiro
- **OCR de Recibos com IA (`POST /api/ocr/receipt`):** envia foto/PDF base64 de nota fiscal ou cupom; utiliza `GoogleGenAI` (`ai.interactions.create` com `gemini-4-hydrogen`) para extrair fornecedor, data, valor total, categoria (`materiais`, `embalagens`, `ferramentas`, `indireto`) e lista de itens com quantidades e preços unitários (com fallback demonstrativo caso `GEMINI_API_KEY` não esteja configurada).
- **Importação e Exportação CSV (`POST /api/financial/import`, `GET /api/financial/export`):** parser RFC-4180 com autodetecção de `;` ou `,` e suporte a formatos monetários `pt-BR` (`1.234,56`) e contábeis `(150,00)`.

---

### 6.12 Configurações, Perfil, Segurança & Assinatura (`settings`)

**Arquivos:** `SettingsView.tsx` (2.170 linhas), `SubscriptionBillingView.tsx` (986 linhas), `UserProfileView.tsx`, `AccountSecurityView.tsx`.

Consolida **7 abas unificadas** (respeitando RBAC: `profile` e `security` sempre visíveis; `subscription` exige `subscription:manage`; demais exigem `settings:manage` ou `firstSetup`):

| Aba | Conteúdo & Todos os Botões |
| :--- | :--- |
| **1. Identidade & Ateliê (`atelier`)** | • **Identificação:** Nome Fantasia, Razão Social, CNPJ, Inscrição Estadual, Slogan/Tagline, Frases, Endereço, Telefone, WhatsApp, E-mail, Website, Redes Sociais, Foto Institucional.<br>• **Logotipo & Ícone:** URL ou botão **`Enviar arquivo de logotipo`**, botão **`Usar apenas o ícone do sistema`**, grade de ícones de marca (`BRAND_ICON_OPTIONS`), Favicon.<br>• **Tema Global & Paleta do Design System:** Toggle `Claro`/`Escuro`, presets de paleta (`BRAND_THEME_PRESETS`), seletores HEX (`Primária`, `Secundária`, `Destaque`), preview ao vivo (`Botão Primário`, `Secundário`), botão **`Restaurar Padrão`** e botão **`Salvar Identidade & Tema`**. |
| **2. Motor Financeiro (`financial`)** | Valor/hora de Mão de Obra, Custos Indiretos fixos, Margem Padrão %, Margem Mínima %, Margem Ideal %, Impostos %, Comissões %, Desconto Padrão %. Botão: **`Salvar Margens e Custos`**. |
| **3. Documentos & Recibos (`documents`)** | Logotipo para documentos (usa o principal se vazio), Cabeçalho institucional, Rodapé, Mensagem final de agradecimento, Assinatura digital/texto, Observações e cláusulas padrão para PDFs. Botão: **`Gravar Textos e Cláusulas`**. |
| **4. Sistema & Preferências (`system`)** | Idioma (`pt-BR`), Moeda (`BRL`), Formato de Data (`DD/MM/YYYY`), Padrão de Numeração Automática (`PED-YYYY-XXXX`), Frequência de Backup (`daily`/`weekly`/`monthly`/`manual`), Toggle de Notificações. Botões: **`Gravar Definições`** e botão de perigo **`Resetar Todo o Sistema`** (abre `ConfirmDialog` destrutivo). |
| **5. Meu Perfil (`profile`)** | Upload de avatar (`Camera`), Nome Completo, E-mail, Telefone/WhatsApp, Empresa/Ateliê. Botão: **`Salvar Dados do Perfil`**. |
| **6. Segurança & Permissões (`security`)** | • **Alterar Senha:** Senha Atual, Nova Senha (mín. 6 caracteres), Confirmação, toggle mostrar/ocultar senha (`Eye`/`EyeOff`), botão **`Atualizar Senha de Acesso`**.<br>• **2FA:** botão toggle **`Ativar 2FA` / `Ativado`**.<br>• **Sessões & Dispositivos Conectados:** lista dispositivos com badge `Este Dispositivo`, IP e último acesso; botão **`Desconectar Outros`** e lixeira individual para revogar sessão específica.<br>• **Matriz de Permissões (RBAC):** grade visual indicando cada uma das 23 permissões como liberada (verde) ou `Restrito`. |
| **7. Assinatura & Faturas (`subscription`)** | Renderiza `SubscriptionBillingView` com 2 sub-abas:<br>• **Visão Geral:** Card de status (`Assinatura Válida` ou `Vencida · Modo Limitado`), barra de progresso de dias restantes, seletor dos **4 Ciclos** (Mensal/Trimestral/Semestral/Anual) com botão **`Escolher Período e Renovar Agora`** → Modal de confirmação com **`Confirmar e Ativar Acesso`** (dispara `/api/stripe/checkout` quando Stripe configurado ou renovação imediata), contadores de **`Recursos & Cadastros Sincronizados`**, e **`Ferramentas de Simulação`** com botões **`Simular Vencimento (Testar Modo Limitado)`** e **`Restaurar Assinatura Válida (30 dias)`**.<br>• **Histórico de Faturas & Recibos:** filtro por ano, paginação, botão **`Visualizar`** em cada fatura abrindo modal de recibo imprimível (`Imprimir` / `Fechar`). |

---

## 7. Portal Público do Cliente: Studio Virtual 3D (`/studio`)

**Rota:** `/studio` (suporta `?tenant=<id>`, `?atelier=<id>` e `?share=<slug>` para abrir criações compartilhadas).  
**Arquivos:** `StudioVirtualApp.tsx`, `Rosary3DViewport.tsx`, `RosaryVisualAssembler.tsx`, `PhotoTo3DModal.tsx`, `StudioShowcaseView.tsx`, `StudioClientAuthModal.tsx`.

### 7.1 Fluxo da Experiência do Cliente no `/studio`

1. **Cabeçalho do Studio:**
   - Identidade do ateliê (logo + nome), link para abrir **Suas Criações Salvas**, botão **`Entrar / Criar Conta`** (abre `StudioClientAuthModal`: Login ou Cadastro de Cliente do Studio com Nome, WhatsApp, E-mail e Senha) ou **`Sair da conta`**, e botão **`Atualizar saldo do estoque`**.
2. **Seletor de Modelo Estrutural (4 Templates):**
   - `Terço Mariano Tradicional` (5 Mistérios · 59 Contas · 1,8m fio · ~45 min)
   - `Terço de Noiva & Gala` (5 Mistérios · Com Separadores · 2,2m fio · ~65 min)
   - `Dezena / Terço de Mão` (1 Mistério · 11 Contas · 0,6m fio · ~20 min)
   - `Terço Sacerdotal / Franciscano` (5 Mistérios · Estrutura Robusta · 2,0m fio · ~55 min)
3. **Catálogo de Materiais Reais do Estoque (`Materiais do Acervo`):**
   - Abas por componente: `Ave-Maria`, `Pai-Nosso`, `Entremeio`, `Crucifixo`, `Separador`, `Fio / Corrente`, `Embalagem`.
   - Campo de busca (`Buscar conta, cristal, cruz...`), badge de estoque real (`available`, `low`, `out_of_stock`), opção de clique para aplicar ou **arrastar e soltar (Drag & Drop)** diretamente sobre o Viewport 3D!
   - Personalização avançada: alteração **por dezena individual** (`decadeOverrides`) e até **por conta específica** (`customBeadOverrides`).
4. **Viewport 3D Interativo Three.js (`Rosary3DViewport.tsx` — 1.216 linhas):**

| Grupo / Aba do Dock 3D | Controles e Botões |
| :--- | :--- |
| **Barra de Exportação & Foto→3D** | • **`Foto → 3D`:** abre o `PhotoTo3DModal` para esculpir um crucifixo ou entremeio 3D real a partir de fotos.<br>• **`.GLB`:** exporta a malha 3D completa do terço em formato binário glTF (`.glb`).<br>• **`.HTML 3D`:** exporta um arquivo HTML autônomo interativo para o cliente girar o terço 3D em qualquer navegador offline. |
| **Aba 1: Câmera (`camera`)** | • **Enquadrar:** **`Terço Completo`** (`front`), **`Entremeio`** (`entremeio`), **`Crucifixo`** (`crucifix`).<br>• **Movimento:** **`Manual`**, **`Turntable`** (rotação de vitrine), **`Dolly + Rotate`**, **`Full Loop 360°`**.<br>• **Vista Explodida:** slider `0` a `1` (separa as peças no espaço para inspeção técnica) + botão **`Reagrupar`** (`RotateCcw`). |
| **Aba 2: Estúdio & Luz (`studio`)** | • **Ambientes HDRI (`STUDIO_HDRI_PRESETS`):** alterna iluminação global e fundo (claro/escuro).<br>• **Rig de Iluminação 4-Pontos (`STUDIO_LIGHTING_RIGS`):** presets fotográficos de joalheria.<br>• **Sliders:** `Ângulo Luz` (`0°–360°`), `Exposição` (`0.75–1.45`) e checkbox **`Pedestal`**. |
| **Aba 3: Polimento PBR (`polish`)** | • **Presets de Acabamento (`STUDIO_POLISH_PRESETS`):** ajusta brilho/refração de cristais, pérolas e metais.<br>• **Sliders finos:** `Rugosidade` (`0.02–0.75`) e `Clearcoat` (`0–1`). |

5. **Modal Conversor `Foto → Peça 3D Polida` (`PhotoTo3DModal.tsx`):**
   - Seletor de peça alvo: **`Crucifixo`** ou **`Entremeio / Medalha`** + botão **`Restaurar Peça Padrão`** (quando há malha customizada ativa).
   - 4 slots de fotografia: `Frente (Principal)`, `Verso (Opcional)`, `Lateral (Opcional)`, `Detalhe (Opcional)`.
   - Controles de polimento (`roughness`, `clearcoat`, `stripNoisyMaps`).
   - **Motor Híbrido:** tenta primeiro geração neural multi-ângulo via **Meshy AI** (`POST/GET /api/studio/image-to-3d` quando `MESHY_API_KEY` configurada) e faz fallback automático transparente para o **Conversor PBR Local (`photoTo3dEngine.ts`)** que recorta o fundo e constrói geometria 3D chanfrada com mapas PBR reais, aplicando no terço em tempo real e permitindo download `.GLB`.
6. **Personalização da Peça & Resumo BOM:**
   - Campos: Nome da criação (`Ex: Terço Nossa Senhora das Graças`), Gravação (`Nome, iniciais ou data especial`), Ocasião (`Casamento, Batizado, Primeira Eucaristia`), Dedicatória/Notas.
   - Resumo automático com peso total estimado (g), preço estimado (se habilitado nas regras), validação de estoque real por componente e botões **`Gerar Vitrine Digital`** / **`Finalizar & Ver Vitrine do Produto`**.
7. **Vitrine Digital & Solicitação de Orçamento (`StudioShowcaseView.tsx`):**
   - Exibe imagem renderizada, tabela **`Componentes Reais Selecionados`**, link compartilhável (`?share=<slug>`).
   - **Botões:** **`Voltar para Edição`**, **`Baixar Ficha PDF`**, **`Criar Outro Modelo`** e formulário **`Solicitar Orçamento Personalizado`** (Nome, E-mail, WhatsApp) → envia `POST /api/studio/quotes`, criando automaticamente o cliente (se novo) e um Orçamento formal no ERP com `customComposition` pronta para conversão em pedido!

---

## 8. Motor Matemático, Fórmulas Oficiais & Regras de Negócio

Todas as fórmulas centrais estão isoladas em `src/utils/` e validadas por **57 testes unitários automatizados** (`npm test` → `test/calculations.test.ts`):

1. **Arredondamento Monetário (`roundCurrency` em `finance.ts`):**
   $$\text{roundCurrency}(v) = \frac{\text{round}((v + \epsilon) \times 100)}{100}$$
   Protegido contra imprecisão IEEE-754 (`0.1 + 0.2 = 0.30`, `1.005 → 1.01`, `NaN`/`Infinity → 0`).

2. **Custo de Aquisição de Insumo (`calculateAcquisitionBreakdown` em `units.ts`):**
   $$\text{Custo Total Aquisição} = \max(0,\; \text{Preço} - \text{Descontos} + \text{Frete} + \text{Impostos} + \text{Despesas})$$
   $$\text{Custo Unitário} = \frac{\text{Custo Total Aquisição}}{\text{Qtd Utilizável na Embalagem}}$$

3. **Custo Médio Ponderado Móvel — CMP (`calculateMovingAverageCost` / `calculateWeightedAverageCost`):**
   $$\text{CMP}_{\text{novo}} = \frac{(\text{Saldo}_{\text{atual}} \times \text{CMP}_{\text{atual}}) + (\text{Qtd}_{\text{entrada}} \times \text{Custo}_{\text{entrada}})}{\text{Saldo}_{\text{atual}} + \text{Qtd}_{\text{entrada}}}$$

4. **Custo de Componente com Perda Técnica (`calculateComponentCostWithLoss` em `units.ts`):**
   $$\text{Custo com Perda} = \text{Qtd} \times \left(1 + \frac{\%\text{Perda}}{100}\right) \times \text{Custo Unitário}$$

5. **Fórmula Oficial de Precificação (`calculateOfficialProductPrice` em `costing.ts`):**
   $$\text{Preço de Venda} = \frac{\text{Custo Fabricação} + \text{Custos Fixos Alocados}}{1 - \text{Taxas Variáveis} - \text{Margem Desejada}}$$
   *(Com trava de segurança caso $\text{Taxas} + \text{Margem} \ge 99.9\%$)*

6. **Repasse de Taxa de Canal de Pagamento (`calculatePaymentMethodPricing` em `finance.ts`):**
   - A taxa incide sempre sobre o **preço bruto cobrado do cliente**, nunca sobre o custo de produção.
   - Com repasse ativo: $\text{Preço Final} = \frac{\text{Preço Base}}{1 - \text{Taxa}}$.

7. **Totais de Orçamento e Pedido (`calculateOrderTotals` em `finance.ts`):**
   $$\text{Subtotal} = \sum (\text{Qtd}_i \times \text{Preço}_i), \quad 0 \le \text{Desconto} \le \text{Subtotal}$$
   $$\text{Total} = \max(0,\; \text{Subtotal} - \text{Desconto} + \text{Frete} + \text{Acréscimo})$$

8. **Parcelamento Cent-Perfect (`calculateInstallments` em `finance.ts`):**
   - Converte o valor para centavos inteiros, divide por $N$ (1 a 36 parcelas) e distribui os centavos de resto (`remainderCents`) nas primeiras parcelas, garantindo que $\sum \text{Parcelas} \equiv \text{Total}$ com zero centavos perdidos.

9. **Cálculo MRP de Necessidade de Compra (`calculatePurchaseNeed` em `finance.ts`):**
   $$\text{Déficit (shortfall)} = \max(0,\; (\text{Necessário p/ Pedidos} + \text{Estoque Mínimo}) - \text{Saldo Disponível})$$
   - Status: `critical` se $\text{Disponível} < \text{Necessário}$; `low` se $\text{Disponível} \le \text{Mínimo}$; senão `ok`.

10. **Datas Timezone-Safe (`src/utils/date.ts`):**
    - Manipulação explícita em calendário local (`YYYY-MM-DD`) com *clamping* de virada de mês (ex: `31/01 + 1 mês → 28/02` ou `29/02` em ano bissexto) e detecção de atraso sem desvio UTC.

---

## 9. Catálogo Completo da API Backend (77 Rotas `/api/*`)

Todas as rotas estão em `src/app/api/`. Legenda de autenticação: **Pública/Webhook**, **ERP-JWT** (`Authorization: Bearer <token>`), **Studio-JWT** (token de cliente externo do Studio).

### 9.1 Saúde, Documentação & Snapshot
| Rota | Métodos | Auth | Roles | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Pública | — | Status do runtime e flags (`supabaseClient`, `supabaseAdmin`, `stripe`, `resend`, `geminiOcr`). |
| `/api/docs` | `GET` | Pública | — | Especificação/documentação da API. |
| `/api/database` | `GET` | ERP-JWT | Todos | Retorna snapshot completo filtrado por `tenantId` autenticado. |
| `/api/logs` | `GET` | ERP-JWT | `ADMIN` | Trilha de auditoria (`auditLogs`) do tenant. |

### 9.2 Autenticação & Conta (9 rotas)
| Rota | Métodos | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `/api/auth/login` | `POST` | Pública | Autentica por e-mail/usuário + senha (`scrypt`), retorna JWT + perfil + tenants. |
| `/api/auth/register` | `POST` | Pública | Cria novo usuário, tenant e assinatura inicial. |
| `/api/auth/logout` | `POST` | ERP-JWT | Encerra sessão e registra auditoria. |
| `/api/auth/refresh` | `POST` | Pública | Renova token JWT a partir do refresh token. |
| `/api/auth/callback` | `GET` | Pública | Callback OAuth (Supabase Auth). |
| `/api/auth/profile` | `GET`, `PUT` | ERP-JWT | Consulta e atualiza dados do perfil do operador logado. |
| `/api/auth/change-password` | `POST` | ERP-JWT | Valida senha atual e grava novo hash `scrypt`. |
| `/api/auth/recover-password` | `POST` | Pública | Gera token de recuperação de senha (e envia e-mail se Resend ativo). |
| `/api/auth/reset-password` | `POST` | Pública | Valida token de recuperação e redefine a senha. |

### 9.3 Multi-Tenant, Ateliês & Usuários (8 rotas)
| Rota | Métodos | Auth | Roles | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `/api/tenants` | `GET`, `POST` | ERP-JWT | `ADMIN` | Lista e cria organizações/tenants. |
| `/api/tenants/[id]` | `GET`, `PUT`, `DELETE` | ERP-JWT | `ADMIN` | Detalha, atualiza ou remove tenant. |
| `/api/ateliers` | `GET`, `POST` | ERP-JWT | `ADMIN` | Lista e cria unidades operacionais/bancadas. |
| `/api/ateliers/[id]` | `GET`, `PUT`, `DELETE` | ERP-JWT | `ADMIN` | Detalha, edita ou exclui ateliê. |
| `/api/ateliers/[id]/operators` | `POST` | ERP-JWT | `ADMIN` | Vincula operador a um ateliê. |
| `/api/ateliers/[id]/operators/[operatorId]` | `DELETE` | ERP-JWT | `ADMIN` | Desvincula operador de um ateliê. |
| `/api/users` | `GET`, `POST` | ERP-JWT | `ADMIN` | Lista e cadastra operadores/usuários do tenant. |
| `/api/users/[id]` | `PUT`, `DELETE` | ERP-JWT | `ADMIN` | Atualiza permissões/perfil ou desativa usuário. |

### 9.4 Assinatura, Billing & Stripe (10 rotas)
| Rota | Métodos | Auth | Roles | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `/api/billing/plans` | `GET` | ERP-JWT | Todos | Lista planos disponíveis. |
| `/api/billing/subscription` | `GET` | ERP-JWT | Todos | Retorna assinatura ativa e histórico de faturas. |
| `/api/billing/renew` | `POST` | ERP-JWT | `ADMIN` | Renova assinatura por ciclo (30/90/180/365 dias) e gera fatura. |
| `/api/billing/upgrade` | `POST` | ERP-JWT | `ADMIN` | Realiza upgrade de plano. |
| `/api/billing/downgrade` | `POST` | ERP-JWT | `ADMIN` | Realiza downgrade de plano. |
| `/api/billing/cancel` | `POST` | ERP-JWT | `ADMIN` | Agenda/executa cancelamento de assinatura. |
| `/api/billing/reactivate` | `POST` | ERP-JWT | `ADMIN` | Reativa assinatura cancelada/expirada. |
| `/api/billing/simulate-status` | `POST` | ERP-JWT | `ADMIN` | Simula status `expired` ou `active` para testes do Modo Limitado. |
| `/api/stripe/checkout` | `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Cria sessão Stripe Checkout para assinatura ou pagamento avulso. |
| `/api/stripe/webhook` | `POST` | Webhook | — | Recebe eventos assinados do Stripe (`checkout.session.completed`, `invoice.paid`, etc.). |

### 9.5 Operação Comercial, Estoque & Produção (14 rotas)
| Rota | Métodos | Auth | Roles | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `/api/clients` | `GET`, `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Lista e cria clientes PF/PJ. |
| `/api/clients/[id]` | `PUT`, `DELETE` | ERP-JWT | `VENDEDOR`/`ADMIN` (`DELETE`: `ADMIN`) | Edita ou exclui (soft-delete) cliente. |
| `/api/inventory` | `GET`, `POST` | ERP-JWT | `ADMIN` (`POST`) | Lista e cadastra insumos com 3 unidades e custeio. |
| `/api/inventory/[id]` | `PUT`, `DELETE` | ERP-JWT | `ADMIN`, `PRODUÇÃO`, `ESTOQUISTA` (`DELETE`: `ADMIN`) | Atualiza ficha ou movimenta saldo/CMP do insumo. |
| `/api/products` | `GET`, `POST` | ERP-JWT | `ADMIN` | Lista e cria produtos com ficha técnica (BOM). |
| `/api/products/[id]` | `PUT`, `DELETE` | ERP-JWT | `ADMIN` | Atualiza composição/preço ou arquiva produto. |
| `/api/quotes` | `GET`, `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Lista e cria orçamentos com snapshot de marca. |
| `/api/quotes/[id]` | `PUT`, `DELETE` | ERP-JWT | `VENDEDOR`, `ADMIN` | Edita ou exclui orçamento. |
| `/api/quotes/[id]/convert` | `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Converte orçamento em pedido validando estoque disponível. |
| `/api/orders` | `GET`, `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Lista e cria pedidos de venda com timeline. |
| `/api/orders/[id]` | `PUT` | ERP-JWT | Todos | Atualiza etapa, responsável, prioridade, arquivamento. |
| `/api/orders/[id]/cancel` | `POST` | ERP-JWT | Todos | Cancela pedido com estorno atômico de estoque e financeiro. |
| `/api/production` | `GET` | ERP-JWT | Todos | Lista tarefas de produção. |
| `/api/production/[id]` | `PUT` | ERP-JWT | `PRODUÇÃO`, `ADMIN` | Atualiza status e tempo gasto na tarefa de produção. |

### 9.6 Financeiro, Contas, Gateway, OCR & E-mail (17 rotas)
| Rota | Métodos | Auth | Roles | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `/api/financial` | `GET`, `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Lista e cria movimentações no fluxo de caixa. |
| `/api/financial/[id]` | `DELETE` | ERP-JWT | `ADMIN` | Remove lançamento do fluxo de caixa. |
| `/api/financial/export` | `GET` | ERP-JWT | `VENDEDOR`, `ADMIN` | Exporta lançamentos financeiros em CSV. |
| `/api/financial/import` | `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Importa lançamentos financeiros via CSV. |
| `/api/financial/payables` | `GET`, `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Lista e cria contas a pagar (com parcelamento). |
| `/api/financial/payables/[id]` | `PUT`, `DELETE` | ERP-JWT | `VENDEDOR`/`ADMIN` (`DELETE`: `ADMIN`) | Edita ou exclui conta a pagar. |
| `/api/financial/payables/[id]/settle` | `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Baixa (parcial/total) conta a pagar e gera saída no caixa. |
| `/api/financial/receivables` | `GET`, `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Lista e cria contas a receber. |
| `/api/financial/receivables/[id]` | `PUT`, `DELETE` | ERP-JWT | `VENDEDOR`/`ADMIN` (`DELETE`: `ADMIN`) | Edita ou exclui conta a receber. |
| `/api/financial/receivables/[id]/settle` | `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Baixa recebimento e gera entrada no caixa. |
| `/api/financial/gateway/config` | `GET`, `PUT` | ERP-JWT | `ADMIN` | Lê e salva configurações do gateway online e Chave PIX. |
| `/api/financial/gateway/checkout` | `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Cria cobrança PIX/Cartão/Boleto com `idempotencyKey`. |
| `/api/financial/gateway/charges/[id]/status` | `GET` | ERP-JWT | Todos | Consulta status atual de uma cobrança. |
| `/api/financial/gateway/webhook` | `POST` | Webhook | — | Processa confirmação de pagamento e conciliação automática. |
| `/api/financial/gateway/refund` | `POST` | ERP-JWT | `ADMIN` | Executa estorno/reembolso de cobrança paga. |
| `/api/ocr/receipt` | `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Extrai dados de recibo/nota fiscal via Gemini AI (`gemini-4-hydrogen`). |
| `/api/email/send` | `POST` | ERP-JWT | `VENDEDOR`, `ADMIN` | Dispara e-mails transacionais via Resend. |

### 9.7 Configurações & Notificações (4 rotas)
| Rota | Métodos | Auth | Roles | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `/api/settings` | `GET`, `PUT` | ERP-JWT | `ADMIN` (`PUT`) | Lê e grava `SystemSettings` do tenant. |
| `/api/notifications` | `GET`, `DELETE` | ERP-JWT | Todos | Lista ou limpa notificações do tenant. |
| `/api/notifications/[id]/read` | `PUT` | ERP-JWT | Todos | Marca notificação individual como lida. |
| `/api/notifications/read-all` | `POST` | ERP-JWT | Todos | Marca todas as notificações como lidas. |

### 9.8 Studio Virtual 3D — Admin & Público (11 rotas)
| Rota | Métodos | Auth | Roles | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `/api/studio/admin` | `GET`, `PATCH` | ERP-JWT | Leitura: todos; `PATCH`: `ADMIN` | Lê e atualiza materiais, regras, templates e criações do Studio. |
| `/api/studio/admin/sync` | `POST` | ERP-JWT | Todos | Sincroniza insumos do estoque para o catálogo 3D com inferência automática. |
| `/api/studio/catalog` | `GET` | Pública | — | Retorna catálogo público habilitado + saldo real disponível + templates + regras + info do ateliê. |
| `/api/studio/auth/register` | `POST` | Pública | — | Cadastra conta de cliente externo do Studio Virtual. |
| `/api/studio/auth/login` | `POST` | Pública | — | Autentica cliente externo e emite Studio-JWT (`type: 'studio_client'`). |
| `/api/studio/auth/me` | `GET` | Studio-JWT | Cliente | Retorna perfil e criações do cliente logado no Studio. |
| `/api/studio/creations` | `GET`, `POST` | Studio-JWT | Cliente | Lista e salva novas criações 3D com `shareSlug` único. |
| `/api/studio/creations/[id]` | `GET`, `PATCH`, `DELETE` | Studio-JWT | Cliente | Carrega, edita ou exclui criação salva. |
| `/api/studio/quotes` | `POST` | Studio-JWT / Pública | Cliente | Converte uma criação 3D do cliente em Orçamento oficial no ERP (`customComposition`). |
| `/api/studio/image-proxy` | `GET` | Pública | — | Proxy seguro de imagens de insumos para evitar bloqueio CORS em texturas WebGL/Canvas. |
| `/api/studio/image-to-3d` | `POST`, `GET` | Pública | — | Inicia geração neural 3D via Meshy AI (ou sinaliza fallback PBR local), consulta progresso e faz proxy de download `.GLB`. |

---

## 10. Modelo de Dados, Schema PostgreSQL (Supabase) & RLS

### 10.1 As 12 Tabelas PostgreSQL (`supabase/migrations/001_initial_schema.sql`)

| # | Tabela | Chave / Prefixo | Relacionamentos & Campos-Chave |
| :--- | :--- | :--- | :--- |
| 1 | `public.tenants` | `tenant_*` | Organização raiz (`slug` único, `primary_color`, `plan_id`, `status`, `settings` JSONB). |
| 2 | `public.profiles` | `UUID` (`auth.users`) | Perfil do operador vinculado a `tenant_id`, `atelier_id`, `role`, `is_owner`, `preferences`. |
| 3 | `public.ateliers` | `atl_*` | Bancadas/unidades operacionais (`code`, `address`, `is_active`). |
| 4 | `public.subscriptions` | `sub_*` | Assinatura 1:1 com `tenant_id`, `billing_cycle`, `stripe_customer_id`, `stripe_subscription_id`, `current_period_end`. |
| 5 | `public.billing_invoices` | `inv_*` | Faturas emitidas (`invoice_number`, `amount_brl`, `status`, `stripe_invoice_id`, `hosted_invoice_url`). |
| 6 | `public.clients` | `cli_*` | CRM PF/PJ (`document`, `whatsapp`, `address` JSONB, `is_deleted`). |
| 7 | `public.inventory_items` | `mat_*` | Insumos (`code`, `category`, `unit`, `quantity`, `min_quantity`, `unit_value`, `calc_method`). |
| 8 | `public.products` | `prd_*` | Produtos (`sku`, `production_time_min`, `final_weight_g`, `selling_price`, `composition` JSONB). |
| 9 | `public.quotes` | `quo_*` | Orçamentos (`client_id`, `items` JSONB, `subtotal`, `discount`, `shipping`, `total`, `status`). |
| 10 | `public.orders` | `ord_*` | Pedidos & Kanban (`order_number`, `status`, `priority`, `responsible`, `due_date`, `timeline` JSONB, `is_archived`, `is_cancelled`). |
| 11 | `public.financial_transactions` & `public.payment_charges` | `fin_*` / `chg_*` | Fluxo de caixa (`income`/`expense`) + cobranças online (`external_session_id`, `idempotency_key` únicos). |
| 12 | `public.audit_logs` | `log_*` | Trilha imutável de auditoria (`actor_email`, `action`, `details`, `created_at`). |

### 10.2 Segurança Multi-Tenant (RLS — `002_rls_policies.sql`)
- **Funções auxiliares `SECURITY DEFINER`:** `public.current_user_tenant_id()` e `public.is_current_user_admin()`.
- **Provisionamento Automático:** trigger `on_auth_user_created` em `auth.users` cria automaticamente `tenant`, `profile` (como `Administrador Titular`) e `subscription` (`trialing`, R$ 49,90) ao registrar um usuário no Supabase Auth.
- **Isolamento Estrito:** todas as 12 tabelas possuem `ENABLE ROW LEVEL SECURITY` e políticas garantindo que cada consulta/escrita só enxergue registros com `tenant_id = public.current_user_tenant_id()`.

### 10.3 Fallback Local Estruturado (`data/database.json` + `src/lib/server/erp-backend.ts`)
- Quando `NEXT_PUBLIC_SUPABASE_URL` não está configurado, todas as 77 APIs operam sobre `data/database.json` com `ErpDatabaseSchema` completo (incluindo `payables`, `receivables`, `studioClients`, `studioCreations`, `studioConfigs`, `notifications`, `passwordResetTokens`, `tenantSettings` e `tenantPaymentConfigs`), criptografia AES-256-CBC para campos sensíveis e autenticação JWT HMAC-SHA256.

---

## 11. Fluxos End-to-End (E2E) & Roteiro de QA / Validação

### Fluxo E2E 1 — Ciclo Completo de Suprimento, Produto, Venda e Produção
1. **Login:** Acessar `/` → clicar em **`Acessar com 1 Clique`** (entra como `admin@atelie.com`).
2. **Cadastrar Insumo:** Ir em `Estoque` → **`Novo Insumo`** → configurar 3 unidades (ex: Pacote 500g = 2000 unid de Cristal 8mm, R$ 45,00 + R$ 15,00 frete = R$ 0,03/unid) → **`Gravar Matéria-Prima no Estoque`**.
3. **Criar Produto (BOM):** Ir em `Produtos` → **`Novo Produto`** → vincular 59 unidades do Cristal + 1 Crucifixo + 1 Entremeio + 1,8m Fio → conferir DRE automático → clicar em **`Aplicar Sugerido`** → salvar.
4. **Emitir Orçamento:** Ir em `Orçamentos` → **`Novo Orçamento`** → selecionar cliente e produto → conferir total → salvar → testar **`Baixar PDF`** e **`Enviar por WhatsApp`**.
5. **Converter em Pedido:** No orçamento criado, clicar em **`Converter em Pedido`** → validar criação automática em `Pedidos` e na coluna `Pedido Recebido` do Kanban em `Produção`.
6. **Produzir no Kanban:** Ir em `Produção` → atribuir artesão responsável no card → arrastar o card entre as 7 colunas (`Pedido Recebido` → `Separação de Materiais` → `Produção` → `Acabamento` → `Embalagem` → `Pronto para Entrega` → `Concluído`).
7. **Conferir Financeiro:** Ir em `Financeiro` → validar entrada no caixa/recebível → testar **`Exportar PDF`**.

### Fluxo E2E 2 — Do Studio Virtual 3D Público ao Pedido no ERP
1. **Configurar no ERP:** Ir em `Studio Virtual` (`studio-admin`) → sincronizar insumos → habilitar contas/crucifixos/entremeios → copiar o link exclusivo `/studio?tenant=tenant_atelie_sagrado`.
2. **Montar Terço em 3D:** Abrir `/studio` → escolher template `Terço de Noiva & Gala` → arrastar cristais/crucifixo para o canvas 3D → testar câmera `Full Loop 360°`, `Explodida`, `HDRI`, `Foto → 3D` e exportar `.GLB` / `.HTML 3D`.
3. **Personalizar & Solicitar Orçamento:** Inserir gravação e nome da peça → clicar em **`Finalizar & Ver Vitrine do Produto`** → preencher Nome, E-mail e WhatsApp em **`Solicitar Orçamento Personalizado`**.
4. **Receber no ERP:** Voltar ao ERP → verificar criação em `Studio Virtual` → clicar em **`Abrir em Orçamentos`** → converter em Pedido de Venda com a `customComposition` exata escolhida pelo cliente.

### Fluxo E2E 3 — Planejamento MRP & Reposição Automática
1. Criar um pedido cujo consumo de contas exceda o saldo disponível.
2. Ir em `Compras` (`purchases`) → verificar o insumo listado no topo com status crítico, `shortfall` exato e custo estimado.
3. Clicar em **`Comprar`** → confirmar quantidade → **`Confirmar Compra`**.
4. Verificar simultaneamente: (a) saldo aumentado em `Estoque`, (b) CMP recalculado em `Ficha Técnica` e (c) despesa registrada automaticamente em `Financeiro`.

### Fluxo E2E 4 — Cancelamento com Estorno Atômico
1. Em `Pedidos` ou `Produção`, clicar em **`Cancelar Pedido`** → confirmar no modal.
2. Validar que: (a) status muda para `cancelled`, (b) insumos são devolvidos ao saldo do `Estoque`, (c) movimentação financeira vinculada é estornada e (d) o pedido move-se para `Arquivados` sem possibilidade de restauração para produção.

### Fluxo E2E 5 — Arquivamento Automático de 30 Dias
1. Concluir um pedido na coluna `Concluído` do Kanban.
2. Clicar no botão **`Simular passagem de 30 dias`** no card.
3. Verificar remoção automática do Kanban ativo e exibição na aba `Arquivados` (filtrável por período).

### Fluxo E2E 6 — Modo Comercial (Vitrine Presencial) & Catálogo PDF
1. Em `Estoque`, ativar o toggle **`Modo Comercial`** → confirmar ocultação de todos os custos unitários e fornecedores.
2. Clicar em **`Exportar PDF`** → escolher **`Catálogo Visual Ilustrado`** → gerar PDF com fotos dos insumos.

### Fluxo E2E 7 — Assinatura Expirada (Modo Limitado) & Renovação
1. Ir em `Configurações` → aba `Assinatura` → clicar em **`Simular Vencimento (Testar Modo Limitado)`**.
2. Confirmar aparecimento do banner âmbar no topo do sistema e bloqueio de novas inserções mantendo leitura total.
3. Clicar em **`Renovar Assinatura`** → escolher ciclo (ex: `Semestral`) → **`Confirmar e Ativar Acesso`** → validar retorno ao acesso integral e geração de fatura no histórico.

### Fluxo E2E 8 — Personalização White-Label & Identidade Visual
1. Ir em `Configurações` → `Identidade & Ateliê` → alterar Nome Fantasia, Tagline, logotipo, paleta de cores e tema (`Claro`/`Escuro`) → **`Salvar Identidade & Tema`**.
2. Conferir aplicação imediata no Header, Sidebar, gráficos Recharts, tela de Login e próximos PDFs emitidos.

### Fluxo E2E 9 — Gateway Online & PIX (Anti-Duplicação + Estorno)
1. Abrir `GatewayTab` → clicar em **`Nova Cobrança Online`** → gerar PIX → copiar código Copia e Cola.
2. Clicar em **`Simular Pagamento Imediato`** (Webhook) → verificar mudança para `paid` e conciliação automática.
3. Testar **`Estornar`** informando motivo → confirmar status `refunded`.

### Fluxo E2E 10 — Busca Global (`Ctrl+K`) & OCR de Recibo
1. Pressionar `Ctrl+K` (ou `⌘K`) de qualquer tela → digitar parte do nome de um produto, cliente ou pedido → navegar com `↑`/`↓` + `Enter`.
2. Enviar foto/PDF de nota fiscal para `POST /api/ocr/receipt` → verificar extração estruturada em JSON via `gemini-4-hydrogen`.

---

## 12. Variáveis de Ambiente, Scripts, Testes e Deploy

### 12.1 Variáveis de Ambiente (`.env.example`)

| Grupo | Variáveis | Obrigatória? |
| :--- | :--- | :--- |
| **Runtime** | `PORT=3000`, `NODE_ENV`, `NEXT_PUBLIC_APP_URL` | Opcional (defaults prontos) |
| **Supabase** | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Opcional (sem elas usa `data/database.json`) |
| **Stripe** | `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_QUARTERLY`, `STRIPE_PRICE_SEMIANNUAL`, `STRIPE_PRICE_ANNUAL` | Opcional (fallback local de renovação) |
| **Resend** | `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Opcional (e-mails transacionais) |
| **Gemini AI** | `GEMINI_API_KEY` | Opcional (OCR de recibos ao vivo com `gemini-4-hydrogen`) |
| **Meshy AI** | `MESHY_API_KEY` | Opcional (Foto → 3D neural; fallback PBR local sempre ativo) |
| **Segurança** | `JWT_SECRET`, `ENCRYPTION_KEY`, `GATEWAY_WEBHOOK_SECRET` | Opcional (gera chaves aleatórias em runtime se omitidas) |

### 12.2 Scripts NPM (`package.json`)

```bash
npm run dev     # Servidor de desenvolvimento Next.js (node scripts/next-cli.mjs dev)
npm run build   # Build de produção (.next/) com NODE_OPTIONS=--max-old-space-size=1536
npm start       # Servidor de produção na porta PORT (ou 3000) em 0.0.0.0
npm run lint    # Validação estrita de tipos TypeScript (tsc --noEmit)
npm test        # Executa os 57 testes de precisão financeira e custeio (tsx test/calculations.test.ts)
npm run clean   # Remove dist/, .next/ e .next-dev/
```

### 12.3 Notas de Infraestrutura & Deploy
- `scripts/next-cli.mjs` separa `.next-dev` (desenvolvimento) de `.next` (produção) via `next.config.mjs`, vinculando sempre em `0.0.0.0` (compatível com Cloud Run, Docker e Vercel).
- Cabeçalhos de segurança globais aplicados em `next.config.mjs`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-XSS-Protection: 1; mode=block`.
- `vercel.json` configura região `gru1` (São Paulo), `Cache-Control: no-store` em `/api/*` e `maxDuration` estendido para Stripe e Resend.
