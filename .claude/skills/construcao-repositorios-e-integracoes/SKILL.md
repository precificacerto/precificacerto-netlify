---
name: construcao-repositorios-e-integracoes
description: Etapa transversal "Repositórios e integrações" do Precifica Certo. Use ao começar uma sessão, ao configurar ou trocar de repositório (precificacerto-netlify, precificacerto-ai-bridge), ao mexer em variável de ambiente, deploy na Vercel, cron, GitHub Actions, ou numa integração externa (Supabase, Stripe, WhatsApp/WuzAPI, Anthropic, transcrição de áudio, e-mail SMTP, Eduzz, Slack), e ao decidir qual conector ou MCP o Claude usa.
---

# Repositórios e integrações

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Organizar onde o código mora e como o sistema fala com os serviços.
- **Regras:**
  - Chave só no servidor, nunca no repositório.
  - Claude lê e propõe; o dono configura e faz merge.
  - Empresa vem da conexão, nunca do texto.
- **Ordem de construção:**
  1. Ler as regras do projeto e o branch.
  2. Conferir na fonte o estado externo.
  3. Chave nova: nome no .env.example, valor com o dono.
  4. Rota com autenticação e falha fechada.
  5. Teste sem sair para a rede.
- **Instruções:**
  - Deploy é na Vercel, apesar do nome.
  - Não aplicar SQL de escrita em produção.

## Conceito (macro)

O sistema vive em **dois repositórios** e fala com **serviços externos**. O código fica num só repositório; o outro
leva as tarefas. Toda integração tem três partes: a **chave**, que fica só no servidor e nunca no repositório; a
**rota** que fala com o serviço; e o **dono** que pode mudar a configuração. O Claude **lê** e **propõe**; quem
configura chave, faz deploy e merge é o dono do produto.

## Os dois repositórios

| Repositório | Papel | Regra de ouro |
|---|---|---|
| `precificacerto/precificacerto-netlify` | O sistema inteiro: Next.js, migrações Supabase, edge functions, testes, skills (`.claude/skills/`) | Trabalho em branch `claude/...`; PR e merge são do dono do produto |
| `precificacerto/precificacerto-ai-bridge` | Canal entre o Claude do chat (especifica) e o Claude Code (implementa). Não tem código de produção | Uma tarefa por vez; nada sensível em tarefa ou resposta |

Ciclo do bridge (`README.md` do bridge):
1. O chat grava o pedido em `canal/PEDIDOS-DO-CHAT.md` (vem do Drive por Apps Script, `ferramentas/gatilho-do-bridge.gs`).
2. O push acorda `.github/workflows/executor.yml`.
3. O Code implementa no netlify e abre o PR sem merge.
4. A resposta vai em `respostas/NNNN-*.md`, e o estado em `ESTADO.md` e `PENDENTES.md`.
5. As regras do ciclo ficam em `regras/` (`CLAUDE.md`, `AUTORIZACOES.md`, `REFERENCIA_UNICA.md`).

## Onde mora (micro)

| Peça | Onde |
|---|---|
| Deploy e crons | Vercel. `vercel.json` (crons: `whatsapp-reminders` a cada minuto, `expire-trials` de hora em hora, `reconcile-stripe` às 03:00) |
| CI | `.github/workflows/ci.yml` (portões) |
| Aplicação de migração | `.github/workflows/migrar.yml` + `scripts/migracoes/` (secret `SUPABASE_ACCESS_TOKEN`) |
| Banco de produção | Supabase, projeto `jvthwpkwzpangnwhuyvj` (PrecificaCerto-Adabtech). O outro projeto da organização (`DAMA-Consultoria`) **não** é deste sistema |
| Edge functions | `supabase/functions/calc-tax-engine` (espelho gerado), `supabase/functions/transcribe-audio` |
| Variáveis | `.env.example` (só nomes; o modelo ainda é o do AIOS e lista chaves que o sistema não usa) |

## Integrações

| Serviço | Para quê | Rotas / arquivos | Variáveis (só nomes) |
|---|---|---|---|
| Supabase | banco, auth, storage, RLS | `src/supabase/`, `supabase/migrations/` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| Stripe | planos, checkout, assinatura, trial | `src/pages/api/stripe/*` (webhook), `api/cron/reconcile-stripe`, `api/cron/expire-trials` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*` (8 preços), `STRIPE_TRIAL_DAYS`, `NEXT_PUBLIC_STRIPE_TRIAL_DAYS` |
| WhatsApp (WuzAPI) | conexão por QR, envio de texto e documento, lembretes, entrada do agente | `src/pages/api/whatsapp/*`, `api/atendimentos-ia/inbound.ts`, `api/cron/whatsapp-reminders` | `WUZAPI_BASE_URL`, `WUZAPI_ADMIN_TOKEN` |
| Anthropic | o agente orçamentista | `src/lib/atendimentos-ia/modelo-da-ia.ts` (lugar único do modelo) | `ANTHROPIC_API_KEY` |
| Transcrição de áudio | áudio do WhatsApp vira texto | edge `transcribe-audio`, `src/lib/atendimentos-ia/transcricao-do-audio.ts` (Groq ou OpenAI) | chave na edge, nunca no cliente |
| E-mail | convite, senha, avisos | SMTP | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `EMAIL_FROM`, `SALES_NOTIFY_EMAIL`, `MRM_ALERT_EMAIL_TO` |
| Eduzz | venda pela Eduzz | `src/pages/api/eduzz/index.ts` | `EDUZZ_API_KEY`, `NEXT_PUBLIC_EDUZZ_API_KEY` (atenção: `NEXT_PUBLIC_` vai para o navegador) |
| Slack | alerta | — | `SLACK_WEBHOOK_URL` |
| Crons | autenticação das rotas de cron | `src/pages/api/cron/*` | `CRON_SECRET` (`Authorization: Bearer`) |
| App | links de convite e senha | — | `NEXT_PUBLIC_APP_URL` (igual ao Site URL do Supabase Auth) |

## O que o Claude usa para agir

| Ferramenta | Pode | Não pode |
|---|---|---|
| `gh api` (REST) | ler PR, checks, abrir PR quando pedido, comentar quando pedido | merge, push na `main`, mudar secret |
| Supabase (MCP ou proxy) | **ler** o banco de produção (`SELECT`), conferir schema e md5 | escrever; schema entra por migração |
| Vercel (MCP) | ler deploy, logs, erros de produção | promover, reverter ou mudar variável sem pedido |
| Google Drive (MCP) | ler planilhas e gabaritos dos fornecedores | apagar ou compartilhar sem pedido |
| Playwright / Chromium | rodar o app, tirar print, gerar imagem | — |

## Como mudar

- **Integração nova:**
  1. A chave fica no servidor (Vercel ou edge), nunca com `NEXT_PUBLIC_`.
  2. Uma rota em `src/pages/api/<servico>/` com autenticação.
  3. O nome da variável vai no `.env.example`.
  4. Teste com o serviço simulado (os testes não saem para a rede: `scripts/jest/portao-de-rede.js`).
  5. O PR diz qual variável o dono precisa cadastrar e onde.
- **Webhook ou cron:**
  - confere a assinatura ou o `CRON_SECRET`, e falha fechado;
  - a empresa vem do dado conferido, nunca do corpo da requisição.
- **Trocar de modelo de IA:** só em `modelo-da-ia.ts`.
- **Começo de sessão:**
  1. Leia `.claude/CLAUDE.md`.
  2. Confira em qual branch está.
  3. Consulte na fonte o estado externo (PR, deploy, schema) antes de tomar como premissa.

## Regras que valem

`.claude/CLAUDE.md`, `docs/regras/estado-relatado-vs-real.md`, `docs/regras/trabalho-que-vive-no-container.md`,
`docs/regras/pr-aberto-no-relato.md`, `.claude/rules/migracao.md`, e `regras/` do bridge.

## Segurança e multiempresa

- Nenhuma chave, senha ou dado de cliente em código, commit, tarefa, resposta ou PR.
- Chave de serviço (`SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `ANTHROPIC_API_KEY`, `WUZAPI_ADMIN_TOKEN`) só no servidor.
- O WhatsApp identifica a empresa pela **conexão**, nunca pelo texto da mensagem.

## Portão

- Texto da skill e de `.env.example`: nível 1.
- Rota de integração: nível 2.
- Webhook de pagamento, cobrança, envio em massa ou gravação de dado de conta: **nível 3**.

## Armadilhas conhecidas

- O nome do repositório diz "netlify", mas o deploy é na **Vercel** (`vercel.json`, `VERCEL_ENV`).
- `.env.example` ainda é o modelo do AIOS (DeepSeek, OpenRouter, Exa…) e não lista Stripe, WuzAPI nem SMTP.
- `src/pages/api/whatsapp/send-recurrence.ts` não exige login.
- Há scripts antigos que aplicam SQL direto (`scripts/run-migration*.js`): o caminho válido é o pipeline `migrar.yml`.

## Não fazer

- Não cadastrar, trocar nem imprimir chave; peça ao dono e diga o nome da variável.
- Não aplicar SQL de escrita em produção, nem por MCP.
- Não fazer deploy, promote, rollback nem merge.
