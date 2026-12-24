# Dashboard White

Painel de trabalho com IA: conversas, imagens, projetos, arquivos e equipe em um só lugar, com tema claro e escuro.

![Tela inicial do Dashboard White](docs/imagens/claro-inicio.jpg)

## Telas

| Projetos | Conversas |
| :---: | :---: |
| ![Lista de projetos](docs/imagens/claro-projetos.jpg) | ![Conversa com a IA](docs/imagens/claro-conversa.jpg) |
| **Dentro de um projeto** | **Uso** |
| ![Tela de um projeto](docs/imagens/claro-projeto.jpg) | ![Gráficos de uso](docs/imagens/claro-uso.jpg) |
| **Modelos** | **Tema escuro** |
| ![Modelos prontos](docs/imagens/claro-modelos.jpg) | ![Gráficos de uso no tema escuro](docs/imagens/escuro-uso.jpg) |

### Tela inicial no tema escuro

![Tela inicial no tema escuro](docs/imagens/escuro-inicio.jpg)

### No celular

![Início, conversa e projetos no celular](docs/imagens/celular.jpg)

Os nomes e números das imagens são fictícios.

## O que tem

- **Criar:** conversas com a IA, imagens, projetos, documentos, base de conhecimento, prompts e modelos.
- **Espaço:** equipe com convites e papéis, uso, créditos e cobrança.
- **Conta:** login, recuperação de senha e verificação em duas etapas.

## Feito com

Next.js, React, TypeScript, Tailwind CSS, Supabase, Claude (Anthropic), Stripe e Resend.

## Rodar no computador

Precisa de Node.js, da [CLI do Supabase](https://supabase.com/docs/guides/local-development) e do [Colima](https://github.com/abiosoft/colima).

```bash
npm install
npm run banco
npm run semear
npm run dev -- -p 3310
```

Abra `http://localhost:3310`. O `npm run banco` cria o `.env.local` com as chaves locais; o modelo está em [.env.example](.env.example). Nunca envie o `.env.local` para o repositório.
