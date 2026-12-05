---
name: construcao-comercial
description: Etapa "Comercial" do Precifica Certo. Use ao mexer em orçamentos, pedidos, vendas, conversão orçamento → pedido → venda, desconto e limite de desconto, motor RRO / reapuração de margem (MRM V17 e V16), decomposição, snapshot de itens, PDF do orçamento, relatório de vendas ou comissões da venda.
---

# Comercial

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Levar do orçamento à venda sem perder margem.
- **Regras:**
  - Documento emitido congela o retrato.
  - Desconto acima do limite exige autorização.
  - Custos não encolhem com o desconto.
- **Ordem de construção:**
  1. Mudar a regra numa função, não na tela.
  2. Conferir orçamento, pedido e venda.
  3. Conferir o que é gravado.
  4. Testar falha no meio da conversão.
- **Instruções:**
  - Não criar outro caminho de desconto.
  - Citar a especificação do RRO usada.

## Conceito (macro)

O ciclo de venda é **orçamento → pedido → venda**. Cada passo congela um retrato (snapshot) dos itens com preço,
tributos e decomposição. Sobre o preço formado entram **desconto** (com limite e autorização acima dele) e a
**reapuração de margem / resultado residual operacional (RRO)**, que mostra para onde vai cada real.

## Onde mora (micro)

| Peça | Arquivo | Grava em |
|---|---|---|
| Orçamentos | `src/pages/orcamentos/index.tsx` (~4000 linhas) | `budgets`, `budget_items`, `budget_installment_rows`, e na conversão `orders`, `sales`, `cash_entries` |
| Pedidos | `src/pages/pedidos/index.tsx` | `orders` |
| Vendas | `src/pages/vendas/index.tsx` | `sales`, `sale_items`; cancelamento volta `budgets`/`orders` |
| Snapshot das telas | `src/lib/document-snapshot.ts` (`calculateMotorV17ForPageFull`) | — |
| Snapshot gravado | `src/lib/items-snapshot.ts` (grava `tax_breakdown` com **V16**) | itens |
| Motor V17 | `src/utils/mrm-engine-v17.ts`, `src/utils/mrm-engine-v17/` (`consolidate`, `motor-rro`, `absorption`, `legacy-adapter`) | — |
| Motor V16 | `src/utils/margin-reapuration.ts`, `mrm-orchestrator.ts`, `mrm-policies.ts` | — |
| Desconto | `src/utils/calculate-discount.ts`, `distribute-discount.ts`, `limite-de-desconto.ts` | — |
| Distribuição do resultado | `src/utils/residual-distribution.ts`, `decomposition-dre.ts` | — |
| PDFs | `src/lib/create-budget-pdf.ts`, `create-cascade-pdf.ts`, `decomposition-pdf.ts`, `contract-pdf.ts` | — |
| Exclusão | `src/pages/api/delete/{budgets,orders,sales,sales-permanent}.ts` | — |
| Flags | `src/config/feature-flags.ts` (`mrm.legacy_modes_visible`, `shadow_mode_enabled`) | — |

## Como mudar

- **Regra de desconto:** leia `.claude/rules/limite-do-desconto.md`; mude em `src/utils` (não inline na página) e
  confira as três telas (orçamentos, pedidos, vendas), que importam o mesmo módulo.
- **Decomposição/RRO:** leia `.claude/rules/decomposicao-na-tela.md` e `.claude/rules/cascata-lucro-real.md`; mude no
  V17; verifique se o que é **gravado** (V16 em `items-snapshot.ts`) continua batendo (`rro-apurado-bate-com-o-reservado`).
- **Conversão entre etapas:** hoje são vários `insert`/`update` em sequência no cliente (não atômicos). Mudança aqui
  é nível 3 e deve considerar falha no meio do caminho.

## Cópias que andam juntas

- V17 (telas) × V16 (gravação) × `legacy-adapter.ts`.
- Desconto: `calculate-discount.ts` se diz canônico, mas a produção calcula inline em orçamentos e agenda.
- Três telas (orçamentos, pedidos, vendas) repetem lógica de limite e snapshot.
- Agenda também cria `sales` e `cash_entries`.

## Regras que valem

`.claude/rules/limite-do-desconto.md`, `.claude/rules/decomposicao-na-tela.md`, `.claude/rules/cascata-lucro-real.md`,
`docs/regras/fato-vs-referencia.md`, `docs/regras/copia-divergente.md`, `docs/regras/faltou-dado-recusa-nomeada.md`.

## Segurança e multiempresa

- RLS de `orders`, `sales`, `budgets`: tenant + (admin OU criador OU responsável pelo cliente).
- Autorização de desconto acima do limite é decisão de quem tem permissão; não a conceda por default.

## Portão

Rótulo: nível 1. Qualquer coisa de valor, desconto, snapshot, conversão ou exclusão: **nível 3**.

## Armadilhas conhecidas

- Dois motores MRM vivos (V17 exibe, V16 grava).
- `scripts/check-no-legacy-discount-modes.js` reprova hoje, não está no CI e contradiz o ADR-009.
- `docs/motor-reapuracao-margem.md` descreve o V5; a fonte é o código V17 e as ADRs em `docs/architecture/`.
- Especificações do RRO em `docs/referencias/motor-rro/`, várias versões sem uma canônica: cite a que usou no PR.

## Não fazer

- Não recalcule documento já emitido com cadastro atual (fato histórico congela).
- Não crie um terceiro caminho de desconto.
