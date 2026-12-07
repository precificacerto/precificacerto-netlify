---
name: construcao-agenda
description: Etapa "Agenda" do Precifica Certo. Use ao mexer na Agenda (eventos, profissionais, jornada, folgas, atendimento concluído), no agendamento público por link (agendar/[token]), nos lembretes de agendamento por WhatsApp ou no cron de lembretes.
---

# Agenda

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Organizar atendimentos e transformá-los em venda.
- **Regras:**
  - Atendimento concluído gera venda, caixa e estoque.
  - Link público só pelo token da empresa.
  - Envio de WhatsApp com limite de horário.
- **Ordem de construção:**
  1. Ver se mexe em venda, caixa ou estoque.
  2. Carregar as skills dessas etapas.
  3. Rota pública registrada e com token.
- **Instruções:**
  - Não aceitar empresa vinda do cliente final.
  - Desconto da agenda usa o mesmo cálculo.

## Conceito (macro)

A agenda organiza atendimentos por profissional e, ao concluir, **gera venda, caixa e baixa de estoque**. O cliente
final pode agendar por link público. Lembretes do agendamento saem por WhatsApp.

## Onde mora (micro)

| Peça | Arquivo | Tabelas |
|---|---|---|
| Agenda | `src/pages/agenda/index.tsx` (~3000 linhas) | `calendar_events`, `schedule_employees`, `employee_working_hours`, `employee_time_off`, `completed_services`, `customer_service_history`, `comprovantes`, `pending_receivables`, e também `sales`, `sale_items`, `cash_entries`, `stock`, `stock_movements` |
| Relatório da agenda | `src/pages/relatorios` (rótulo "Relatório Agenda") | — |
| Agendamento público | `src/pages/agendar/[token]`, `src/pages/api/public/agenda/[token]/*`, `src/lib/agendamento-publico.ts` | `tenant_booking_settings` |
| Link e grade | `src/pages/api/agendamento/{gerar-link,aplicar-grade}.ts`, `src/utils/agendamento-token.ts`, `agendamento-config.ts` | — |
| Lembretes | `src/pages/api/whatsapp/send-reminder.ts`, `src/lib/wuzapi-send.ts`, `src/utils/mensagens-agendamento-padrao.ts` | `whatsapp_dispatches` |
| Cron | `src/pages/api/cron/whatsapp-reminders.ts` (a cada minuto, `vercel.json`) | — |

## Como mudar

- Conclusão de atendimento que mexe em venda/caixa/estoque: carregue também `construcao-comercial`,
  `construcao-financeiro` e `construcao-cadastros`.
- Mensagem padrão: `src/utils/mensagens-agendamento-padrao.ts`.
- Rota pública nova: só por token, com escopo de um tenant, e listada em `src/constants/rotas-publicas.ts`.

## Cópias que andam juntas

- Agenda cria venda e lançamento por um caminho próprio, paralelo ao do comercial.
- Desconto calculado inline na agenda (fora de `calculate-discount.ts`).

## Regras que valem

`docs/regras/copia-divergente.md`, `docs/regras/fato-vs-referencia.md`, `docs/regras/instrumento-que-se-enxerga.md`
(laços de fila com prazo).

## Segurança e multiempresa

- Link público: o token determina o tenant; nunca aceite `tenant_id` do cliente final.
- Envio por WhatsApp fala com cliente final: mudança de texto ou gatilho é responsabilidade da empresa; deixe
  configurável por ela.

## Portão

Texto de mensagem: nível 1. Tela/agenda sem gravação de dinheiro: nível 2. Venda, caixa, estoque, rota pública, envio:
**nível 3**.

## Armadilhas conhecidas

- Página da agenda grava em mais de 20 tabelas direto do cliente.
- `cron/check-mrm-divergences` existe mas não está no `vercel.json`.

## Não fazer

- Não crie envio em massa sem fila e sem limite por janela de horário.
