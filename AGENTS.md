<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project-specific rules (MIRADO ERP)

- **File uploads & untrusted media**: Always validate base64 payloads, image proxies, and public image fields via `src/lib/security/fileValidation.ts` (magic bytes, explicit byte limits, traversal-safe UUID filenames, `X-Content-Type-Options: nosniff`). Never trust client extensions or upstream `Content-Type` headers alone.
- **Gemini API OCR**: Keep `@google/genai` with `gemini-4-hydrogen` in `src/app/api/ocr/receipt/route.ts` and sanitize structured JSON output with `sanitizeOcrReceiptPayload`.
- **Onboarding & mobile UX**: Use `src/components/dashboard/AtelierOnboardingChecklist.tsx` for first-use guidance (single next step, progress bar, dismissible) and preserve minimum `44×44px` touch targets, `aria-current="page"`, and safe-area padding on mobile views.
- **Integrations & skills routing**: See `docs/INTEGRACOES_E_AGENTES.md` before wiring n8n, ChatbotX/WhatsApp webhooks, or Google Workspace automations. Do not import `.agents/skills/ChatbotX-main` into the ERP build.
- **Skill selection & parallel agents**: Skip specialized skills for trivial edits; enforce strict directory scopes when running parallel agents.
- **Verification**: Run `npm run lint`, `npm test`, and `npm run build` before finishing code changes.
