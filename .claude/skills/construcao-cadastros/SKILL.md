---
name: construcao-cadastros
description: Etapa "Cadastros" do Precifica Certo. Use ao mexer em Custos Itens (insumos), Produtos (composição e ficha), Serviços, Estoque e movimentações, Clientes (ficha, histórico, anexos) ou Funcionários (cargo, comissão, jornada).
---

# Cadastros

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Manter correta a matéria-prima do preço.
- **Regras:**
  - Custo na unidade de compra, dividido pela medida.
  - Orçamento emitido não muda com cadastro novo.
  - O código do item não se altera.
- **Ordem de construção:**
  1. Ver se o campo mexe no custo.
  2. Se mexe, tratar como preço (nível 3).
  3. Excluir sempre pelo servidor.
  4. Conferir as outras telas que usam o item.
- **Instruções:**
  - Regra de cálculo sai da tela para função testada.
  - Não presumir que o vendedor só vê os seus clientes.

## Conceito (macro)

Os cadastros são a matéria-prima do preço: **itens de custo** compõem **produtos** e **serviços**; o **estoque**
movimenta itens e produtos; **clientes** e **funcionários** entram no comercial (responsável, comissão). Item custa
na unidade de compra; produto converte por fração.

## Onde mora (micro)

| Cadastro | Tela | Tabelas |
|---|---|---|
| Custos Itens | `src/pages/itens/index.tsx`, `src/page-parts/items` | `items`, `pricing_calculations`, `stock`, `stock_movements` |
| Produtos | `src/pages/produtos/{index,criar,[id]}.tsx`, `src/page-parts/products` | `products`, `product_items` |
| Serviços | `src/pages/servicos/*`, `src/page-parts/services` | `services`, `service_items` (só segmento `calc_type = SERVICO`) |
| Estoque | `src/pages/estoque/index.tsx` | `stock`, `stock_movements` |
| Clientes | `src/pages/clientes/{index,novo,[id]}.tsx`, `src/page-parts/clientes` | `customers`, `customer_attachments`, `customer_service_history` |
| Funcionários | `src/pages/funcionarios/index.tsx`, `src/pages/api/employees/*` | `employees`, `commission_tables`, `employee_commission_tables` |
| Exclusão | `src/pages/api/delete/{items,products,services,stock,customers}.ts` | idem |

Preço do produto: a tela chama o motor (`src/utils/motor-do-produto.ts`) e a edge
`calc-tax-engine` (`src/pages/produtos/index.tsx:670,761`) — ver `construcao-formacao-de-preco`.

## Como mudar

- **Campo novo de item ou produto que entra no custo:** é formação de preço (nível 3). Leia
  `docs/regras/custo-liquido-por-fracao.md` e `docs/regras/fato-vs-referencia.md` (o custo gravado num orçamento
  congela; o cadastro é referência viva).
- **Campo cadastral sem efeito no preço** (telefone, observação): nível 2.
- **Exclusão:** passa pela API `delete/*` (checa admin no servidor), nunca `delete` direto do cliente.

## Cópias que andam juntas

- `itens/index.tsx` também lê e grava `products`, `services`, `product_items`, `service_items`, `stock`: mudança no
  modelo do item atravessa essas telas.
- Agenda também movimenta `stock` e `stock_movements` (ver `construcao-agenda`).
- Mapeamentos de produto para orçamento: procure a segunda cópia (`docs/regras/copia-divergente.md`).

## Regras que valem

`docs/regras/custo-liquido-por-fracao.md`, `docs/regras/fato-vs-referencia.md`, `docs/regras/ausente-vs-falso.md`,
`docs/regras/copia-divergente.md`, `.claude/rules/tabela-de-preco-por-categoria.md`,
`.claude/rules/a-coluna-que-parece-enumeracao.md`.

## Segurança e multiempresa

- Toda tabela com `tenant_id` e RLS por tenant.
- `customers`: a política permissiva `customers_tenant_isolation` anula a restrição por responsável; não presuma que
  um usuário só vê os próprios clientes.
- Páginas de detalhe (`clientes/[id]`, `produtos/[id]`, `servicos/[id]`) não checam `canView`.

## Portão

Rótulo: nível 1. Campo cadastral: nível 2. Custo, fração, estoque, exclusão: **nível 3**.

## Armadilhas conhecidas

- `src/pages/producao` existe mas está escondida do menu.
- Páginas grandes (milhares de linhas) gravam direto do cliente; mudanças de regra tendem a ficar na tela, não numa
  função testável. Extraia para `src/utils` antes de mudar a regra.

## Não fazer

- Não recalcule custo de orçamento já gravado a partir do cadastro atual.
- Não normalize código de item (`docs/regras/codigo-do-motor-nao-se-normaliza.md`).
