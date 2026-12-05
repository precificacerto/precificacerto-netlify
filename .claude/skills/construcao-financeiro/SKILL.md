---
name: construcao-financeiro
description: Etapa "Financeiro" do Precifica Certo. Use ao mexer em Fluxo de Caixa, Caixa mensal, Controle Financeiro, Análise Financeira (DFC), DRE, baixa de lançamentos, despesas fixas e recorrentes, notas de compra, períodos de imposto, Comissão de Vendedor ou RT Comissões.
---

# Financeiro

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Registrar e analisar o dinheiro da empresa.
- **Regras:**
  - Toda venda e despesa vira lançamento.
  - Comissão passada não muda com tabela nova.
  - Permissão checada no servidor.
- **Ordem de construção:**
  1. Regra do valor em função testada.
  2. Gravar pelas rotas do servidor.
  3. Conferir comercial e agenda, que também lançam.
- **Instruções:**
  - Não criar relatório repetido.
  - Apagar em lote só com autorização.

## Conceito (macro)

Toda venda e despesa vira **lançamento de caixa** (`cash_entries`). O financeiro projeta, dá baixa, fecha o caixa do
mês e analisa (DFC, DRE). Comissões de vendedor e RT saem das vendas e das tabelas de comissão.

## Onde mora (micro)

| Peça | Tela / API | Tabelas |
|---|---|---|
| Fluxo de Caixa | `src/pages/fluxo-de-caixa/index.tsx` (~3600 linhas) | `cash_entries`, `recurring_expense_rules`, `fixed_expenses`, `purchase_invoices`, `tenant_settings` |
| Caixa mensal | `src/pages/caixa/[year]/[month].tsx`, `src/page-parts/cashier` | `cash_entries`, `cashier_months` |
| Controle Financeiro | `src/pages/controle-financeiro/index.tsx` | `cash_entries` |
| Análise Financeira | `src/pages/dfc/index.tsx`, `src/utils/export-dfc-excel.ts`, `dfc-regime-label.ts` | — |
| DRE | `src/pages/dre/[year].tsx` (sem link de entrada) | — |
| Baixa | `src/pages/api/cash-entries/{baixa,baixa-em-lote,update}.ts` (`exigirPermissaoDeEdicao`) | `cash_entries` |
| Exclusão | `src/pages/api/delete/{cash-entries,cash-entry-series}.ts` (checam módulo) | — |
| Imposto do período | `src/pages/api/tax-periods` | — |
| Comissões | `src/pages/comissao-vendedor`, `src/pages/rt-comissoes`, `src/pages/relatorio-vendas` (`?tab=COMMISSIONS`) | `employee_commission_tables`, `sales` |
| Utilitários | `src/utils/cash-entry-amount.ts`, `projecao-de-caixa.ts`, `cash-flow-types.ts`, `export-cash-flow-excel.ts` | — |

## Como mudar

- Regra de valor do lançamento: em `src/utils/cash-entry-amount.ts` (função pura) com teste, não na tela.
- Gravação de lançamento: preferir as APIs `cash-entries/*` (checam permissão) a `insert` direto do cliente.
- Novo relatório: veja se não é uma terceira visão do mesmo dado (Fluxo × Controle × Caixa já se sobrepõem).

## Cópias que andam juntas

- Lançamentos são criados por: comercial (conversão em venda), agenda (atendimento concluído) e o próprio fluxo de
  caixa. Mudança no formato de `cash_entries` atravessa os três.
- Fluxo de Caixa e Controle Financeiro usam o mesmo módulo (`cash_flow`); Caixa usa `cashier` no desktop e
  `cash_flow` no mobile.
- Três entradas de comissão em duas seções do menu.

## Regras que valem

`docs/regras/fato-vs-referencia.md`, `docs/regras/ausente-vs-falso.md`, `docs/regras/copia-divergente.md`,
`.claude/rules/tabela-que-a-importacao-apaga.md`.

## Segurança e multiempresa

- Lançamento é dado financeiro da empresa: tenant da sessão, permissão de edição checada no servidor.
- `hideForRepresentative` no menu é código morto: não conte com ele para esconder caixa.

## Portão

Rótulo: nível 1. Tela de leitura: nível 2. Valor, baixa, exclusão, comissão: **nível 3**.

## Armadilhas conhecidas

- Telas enormes com gravação direta do cliente.
- `dre/[year]` não tem link de entrada.

## Não fazer

- Não apague lançamento em lote sem a linha `-- AUTORIZADO-PO` quando for por migração.
- Não recalcule comissão de venda passada com a tabela de comissão atual.
