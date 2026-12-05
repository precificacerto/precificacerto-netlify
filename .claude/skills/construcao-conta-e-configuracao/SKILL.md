---
name: construcao-conta-e-configuracao
description: Etapa "Conta e configuração" do Precifica Certo. Use ao mexer em cadastro de conta, onboarding, tela de Configurações (empresa, fiscal/tributário, equipe, cálculo, dicionário), regime tributário, segmento (calc_type), planos, assinatura Stripe, trial ou bloqueio de tenant.
---

# Conta e configuração

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Garantir que cada empresa nasça e se configure certo.
- **Regras:**
  - Campo sem dado fica vazio, nunca valor padrão.
  - Regime e segmento decidem os impostos.
  - Só o admin da conta configura.
- **Ordem de construção:**
  1. Escolher a tabela do campo.
  2. Criar a migração.
  3. Pôr o campo na tela de Configurações.
  4. Ajustar tudo que lê o campo.
  5. Testar com o campo vazio.
- **Instruções:**
  - Empresa vem da sessão, nunca do pedido.
  - "Segmento" tem dois sentidos: conferir os dois.

## Conceito (macro)

Cada empresa (tenant) nasce pelo cadastro pago, completa o onboarding (CNPJ e segmento) e configura **regime
tributário, segmento de cálculo, equipe e despesas**. Esses parâmetros alimentam a formação de preço: um campo errado
aqui muda o preço de tudo. O plano só limita o número de usuários.

## Onde mora (micro)

| Peça | Arquivo | Grava em |
|---|---|---|
| Cadastro / checkout | `src/pages/cadastro`, `src/pages/assinar.tsx`, `src/pages/api/stripe/*` | Stripe, `tenants` |
| Onboarding | `src/pages/onboarding.tsx` → `src/pages/api/onboarding/complete.ts` | `users`, `tenants`, `tenant_settings` |
| Configurações | `src/pages/configuracoes/index.tsx` (abas a partir da linha ~1087) | ver abaixo |
| ↳ Empresa | aba Empresa | `tenants` (razão social, CNPJ, `segment` texto livre, endereço) |
| ↳ Fiscal/Tributário | `TaxTabContent` | `tenant_settings` (regime, anexo do Simples, presunções LP, RET, IBS/CBS, ISS) |
| ↳ Equipe | aba Equipe | `tenant_settings` (produtivos, administrativos, carga horária) |
| ↳ Cálculo | aba Configurações de Cálculo | `tenant_settings.calc_type`, `workload_unit`, `tenant_expense_config` |
| ↳ Dicionário | `DicionarioDoAgente` | `/api/atendimentos-ia/dicionario` |
| Minha conta | `src/pages/minha-conta` | `users` |
| Planos | `src/constants/plans.ts`, `src/pages/planos` | Stripe |
| Guarda de conta | `src/pages/_app.tsx` (`AuthGuard`), `src/contexts/auth.context.tsx` | — |
| Crons | `src/pages/api/cron/expire-trials.ts`, `reconcile-stripe.ts` (em `vercel.json`) | `tenants` |

## Como mudar

- **Campo novo de configuração:** decida a tabela (`tenant_settings` para parâmetro de cálculo, `tenants` para dado
  cadastral) → migração (skill `construcao-banco-e-entrega`) → aba de Configurações → **todo leitor** do campo
  (motor, edge, onboarding) → teste do leitor com o campo ausente.
- **Regime ou segmento novo:** é mudança de formação de preço; carregue também `construcao-formacao-de-preco` e leia
  `.claude/rules/regime-e-segmento-determinam-a-construcao.md`.
- **Plano novo:** `src/constants/plans.ts` + produto no Stripe + `api/employees/send-invite.ts` (limite de usuários).

## Cópias que andam juntas

- Campo lido pelo motor também é lido pela edge `supabase/functions/calc-tax-engine/index.ts`, que monta a entrada
  por conta própria.
- Segmento tem dois sentidos: `tenants.segment` (texto livre) e `calc_type`; e dois vocabulários
  (`INDUSTRIALIZATION` × `INDUSTRIALIZACAO`).

## Regras que valem

`docs/regras/ausente-vs-falso.md`, `docs/regras/faltou-dado-recusa-nomeada.md`,
`.claude/rules/regime-e-segmento-determinam-a-construcao.md`, `.claude/rules/razao-longe-da-restricao.md`.

## Segurança e multiempresa

- `configuracoes`, `minha-conta` e `planos` exigem admin da conta (`src/hooks/use-require-account-admin.hook.ts`).
- Webhook do Stripe valida assinatura (`api/stripe/webhook`). `api/stripe/confirm-checkout-session` aceita só
  `sessionId`: não amplie o que ele faz sem autenticar.
- Super admin não tem tenant: código de configuração não pode assumir `tenant_id` presente para ele.

## Portão

Texto e rótulo: nível 1. Tela sem gravação nova: nível 2. Campo que entra no preço, migração ou gravação: **nível 3**.

## Armadilhas conhecidas

- `onboardingCompleted = cnpj_cpf && segment` (`auth.context.tsx:282`): apagar o "Segmento" em Configurações manda o
  admin de volta ao onboarding.
- `src/pages/onboarding-expenses` é tela órfã (ninguém aponta para ela).
- Aba Dicionário aparece mesmo sem a seção I.A. ligada.

## Não fazer

- Não use default "neutro" para campo de cálculo ausente (`docs/regras/construtor-empobrecido.md`).
- Não leia `tenant_id` do corpo da requisição.
