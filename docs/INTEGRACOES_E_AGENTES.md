# Guia de Integrações, Agentes e Skills — MIRADO ERP

Este documento consolida como as skills adicionadas em `.agents/skills/` se aplicam ao **MIRADO ERP**, separando o que está implementado no código do que depende de serviços externos/OAuth.

## 1. Skills aplicadas diretamente ao código

| Skill | Aplicação no MIRADO ERP |
| --- | --- |
| `file-uploads` | Validador centralizado em `src/lib/security/fileValidation.ts` (magic bytes, limites de tamanho decodificado, sanitização de nomes sem path traversal, bloqueio de `data:image/svg+xml`/`javascript:`). Aplicado em `/api/ocr/receipt`, `/api/financial/import`, `/api/studio/image-proxy`, `/api/studio/requests` e uploads client-side. |
| `gemini-api-dev` | Hardening do endpoint `/api/ocr/receipt` mantendo `@google/genai` v3.12.0 e `gemini-4-hydrogen`, com validação real de MIME por magic bytes, limite de 10 MB, sanitização estrita do JSON estruturado (`sanitizeOcrReceiptPayload`) e `Cache-Control: no-store`. |
| `onboarding-psychologist` | Novo componente `AtelierOnboardingChecklist.tsx` substituindo o guia que sumia após o 1º item. Define a primeira conquista real (primeiro orçamento), destaca apenas o próximo passo recomendado, exibe progresso persistente (`X/4`) e permite ocultar voluntariamente. |
| `frontend-mobile-development-component-scaffold` | `AtelierOnboardingChecklist.tsx` construído com TypeScript estrito, `role="progressbar"`, defaults preservando `0`/`false`/`''` e helper puro testado (`computeOnboardingProgress`). |
| `ios-screens` | `MobileBottomNav.tsx` atualizado com `aria-current="page"`, sheet modal com `role="dialog"` / `aria-modal` / fechamento via `Escape`, alvos de toque mínimos de 44×44px e `viewport.themeColor` adaptável a light/dark em `src/app/layout.tsx`. |
| `github-actions-templates` | `.github/workflows/ci.yml` atualizado com `permissions: { contents: read }` (least privilege), `timeout-minutes: 15` e verificação de vulnerabilidades de dependências (`npm audit --omit=dev --audit-level=high`). |

## 2. Arquitetura recomendada para Agentes (n8n + ChatbotX / WhatsApp)

A pasta `.agents/skills/ChatbotX-main` contém um repositório monorepo de referência completo (Turborepo/pnpm/BullMQ/Drizzle) — **ele não é importado nem instalado no MIRADO ERP** para manter o projeto enxuto e seguro.

Ao integrar o MIRADO ERP com **n8n** ou **ChatbotX** (atendimento omnichannel WhatsApp):

1. **Validação de telefone**: Reutilize `normalizeBrWhatsapp()` de `src/lib/studio/whatsapp.ts` para normalizar números `+55`.
2. **Isolamento multi-tenant & autenticação**:
   - Webhooks externos devem validar `GATEWAY_WEBHOOK_SECRET` (como em `/api/financial/gateway/webhook`) com comparação em tempo constante (`crypto.timingSafeEqual`).
   - Nunca confie em `tenantId`, `userId` ou `sessionId` vindos de prompts de IA (`$fromAI`); injete esses valores deterministicamente no fluxo.
3. **Human-in-the-loop obrigatório**: Ações com efeito financeiro ou externo (enviar orçamento final, confirmar/estornar pagamento, alterar conta) devem passar por nó de aprovação humana exibindo os parâmetros reais (`{{ $tool.parameters.<campo> }}`), nunca paráfrases do modelo.
4. **Anti-loop de chatbots**: Filtre sempre o `userId` do próprio bot no gatilho ou no primeiro nó antes de responder.
5. **Privacidade pública**: Endpoints públicos como `POST /api/studio/requests` continuam **sem expor** preço interno, custos, fornecedores ou saldo exato de estoque.
6. **Binários e mídia**: Nunca envie bytes/base64 diretamente para ferramentas de agente. Faça upload prévio para storage seguro (com validação de magic bytes), passe apenas a chave do objeto e busque internamente.

## 3. Camadas de Memória (`memory-systems`)

No contexto do MIRADO ERP (Supabase/PostgreSQL):

- **Curto prazo (sessão)**: Estado de tela e preferências leves via `safeStorage` (por tenant, nunca segredos).
- **Longo prazo / Entidades**: Tabelas de clientes, paróquias, insumos, produtos, orçamentos e pedidos com relacionamento explícito (`tenant_id`).
- **Temporal**: Histórico de status de `studio_requests` (`history[]`), trilhas de auditoria (`/api/logs`) e snapshots de custo (`costSnapshot`) preservando validade histórica sem sobrescrever registros originais.

## 4. Skills externas / operacionais (não exigem alteração no ERP)

- **Google Workspace (`google-sheets-automation`, `googlesheets-automation`, `google-drive-automation`, `google-docs-automation`, `google-calendar-automation`)**: Fluxos externos de automação que requerem OAuth Google Workspace / credenciais próprias ou Rube MCP. Não adicione scripts Python/OAuth no runtime Next.js.
- **`nanobanana-ppt-skills`**: Ferramenta de geração de apresentações PPT; acionada apenas sob demanda quando o usuário solicitar slides.
- **`antigravity-skill-orchestrator` e `antigravity-agent-manager`**: Guias de orquestração multiagente e seleção mínima de skills (evitar sobre-engenharia em tarefas simples e isolar escopos de pasta ao rodar agentes paralelos).
