---
name: construcao-agenda-e-recorrencia
description: Etapa "Agenda e recorrência" do Precifica Certo. Use ao mexer na Agenda (eventos, profissionais, jornada, folgas, atendimento concluído), agendamento público por link (agendar/[token]), lembretes por WhatsApp, recorrência de clientes ou crons de envio.
---

# Agenda e recorrência

## Conceito (macro)

A agenda organiza atendimentos por profissional e, ao concluir, **gera venda, caixa e baixa de estoque**. O cliente
final pode agendar por link público. Lembretes e mensagens de recorrência saem por WhatsApp em fila.

> **Recorrência está oculta** (decisão do dono do produto, 05/12/2026): fora do menu desktop e da gaveta
> mobile (`hidden: true`) e o bloco de configuração some dos cadastros de produto, serviço e cliente (interruptor
> `recorrencia.visivel` em `src/config/feature-flags.ts`; testes `recorrencia-oculta-no-menu` e
> `recorrencia-oculta-nos-cadastros`). O dado gravado não muda. A rota `/recorrencia`,
> a API de envio e a gravação da fila pelas vendas e pela agenda **continuam existindo**. O envio só é chamado pela
> tela aberta; com ela oculta, a fila acumula e volta a sair (1 a cada 30 min, das 09h às 17h) se alguém abrir a rota
> direto.

## Onde mora (micro)

| Peça | Arquivo | Tabelas |
|---|---|---|
| Agenda | `src/pages/agenda/index.tsx` (~3000 linhas) | `calendar_events`, `schedule_employees`, `employee_working_hours`, `employee_time_off`, `completed_services`, `customer_service_history`, `comprovantes`, `pending_receivables`, e também `sales`, `sale_items`, `cash_entries`, `stock`, `stock_movements` |
| Relatório da agenda | `src/pages/relatorios` (rótulo "Relatório Agenda") | — |
| Agendamento público | `src/pages/agendar/[token]`, `src/pages/api/public/agenda/[token]/*`, `src/lib/agendamento-publico.ts` | `tenant_booking_settings` |
| Link e grade | `src/pages/api/agendamento/{gerar-link,aplicar-grade}.ts`, `src/utils/agendamento-token.ts`, `agendamento-config.ts` | — |
| Recorrência | `src/pages/recorrencia/index.tsx`, `src/lib/customer-recurrence.ts` | `recurrence_records`, `recurrence_messages`, `recurrence_dispatch_queue` |
| Envio | `src/pages/api/whatsapp/send-recurrence.ts`, `send-reminder.ts`, `src/lib/wuzapi-send.ts` | `whatsapp_dispatches` |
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

- **`src/pages/api/whatsapp/send-recurrence.ts` não tem autenticação** e usa `supabaseAdmin`: qualquer POST dispara a
  fila. Corrigir antes de ampliar.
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

- Não crie envio em massa sem fila e sem limite por janela (o envio atual respeita 09h–17h e 1 por 30 min).
