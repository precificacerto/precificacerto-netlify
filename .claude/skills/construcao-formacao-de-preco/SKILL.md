---
name: construcao-formacao-de-preco
description: Etapa "Formação de preço" do Precifica Certo. Use ao mexer no motor de preço (pricing-engine), na matriz fiscal regime × segmento, em tributos (ICMS, PIS/COFINS, IPI, ISS, IBS/CBS, Simples, Presumido, Real, RET, ST, DIFAL), despesas e mão de obra no preço, ou na edge function calc-tax-engine.
---

# Formação de preço

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Formar o preço certo para cada regime e segmento.
- **Regras:**
  - Preço calculado "por dentro".
  - A tabela de impostos decide se o imposto existe.
  - Falta de alíquota é recusa, não zero.
- **Ordem de construção:**
  1. Ler as regras da cascata.
  2. Teste com o número esperado.
  3. Mudar o motor ou a tabela de impostos.
  4. Copiar o motor para o servidor.
  5. Rodar os conferidores do motor.
- **Instruções:**
  - Nunca arredondar para o teste passar.
  - Não editar a cópia do servidor à mão.

## Conceito (macro)

O preço é construído **"por dentro"**: `coef = 1 − Σ%efetivada` e `%efet = %orig/(1−c)`. Quem decide se um tributo
existe, e de que lado incide (dentro ou por fora), é a **matriz regime × segmento**; a alíquota vem dos dados da
empresa. O motor é **puro** (sem I/O) e é a fonte única.

## Onde mora (micro)

| Peça | Arquivo |
|---|---|
| Motor | `src/utils/pricing-engine.ts` (`calculatePricing`, `TAX_MATRIX`, `placementOf`) |
| Matriz | `src/utils/matriz-fiscal.ts` (`MATRIZ_FISCAL`, `colocacaoVigente`, `celulaDe`) |
| Por fora / IVA dual | `src/utils/iva-dual-outside.ts`, `iva-dual-reduction-factor.ts`, `por-fora-por-regime.ts` |
| Simples e Presumido | `src/utils/simples-anexos.ts`, `simples-hibrido.ts`, `presuncao-do-presumido.ts` |
| Outros tributos | `src/utils/icms-st-difal.ts`, `ncm-pis-cofins.ts`, `item-tax-rates.ts`, `product-tax-percent.ts` |
| Chamadores | `src/utils/motor-do-produto.ts`, `product-price-construction.ts`, `compute-service-price.ts`, `src/lib/atendimentos-ia/preco-do-orcamento.ts` |
| Edge (Deno) | `supabase/functions/calc-tax-engine/` — `index.ts` à mão; `pricing-engine.ts`, `matriz-fiscal.ts`, `types.ts` são **espelhos gerados** |
| Espelho | `scripts/sync-pricing-engine.js` |
| Oráculo | `src/utils/__oraculos__/pricing-engine-antes-da-campanha.ts` (NÃO EDITAR) |
| Testes | `src/utils/__tests__/pricing-engine*.test.ts`, `concordancia-da-matriz`, `exaustividade-do-regime`, `regressao-motor-antes-e-depois` |

## Como mudar

1. Leia `.claude/rules/cascata-lucro-real.md` e `.claude/rules/regime-e-segmento-determinam-a-construcao.md`.
2. Escreva o teste vermelho com o caso numérico (fonte: planilha ou documento do PO citado).
3. Mude o motor ou a matriz. Matriz decide colocação; nunca deduza colocação de alíquota.
4. Rode `node scripts/sync-pricing-engine.js` para regerar o espelho da edge; não edite os espelhos à mão.
5. Se mudou a **entrada** do motor, ajuste também `supabase/functions/calc-tax-engine/index.ts`, que a monta à parte.
6. `npm run check-pricing-engine` e `npm run check-edge-imports`.

## Cópias que andam juntas

- Motor × espelho da edge (o portão pega) × `index.ts` da edge (o portão **não** pega).
- Regra fiscal da matriz × telas que exibem percentual (decomposição, cards).

## Regras que valem

`.claude/rules/cascata-lucro-real.md`, `.claude/rules/regime-e-segmento-determinam-a-construcao.md`,
`.claude/rules/razao-longe-da-restricao.md`, `docs/regras/faltou-dado-recusa-nomeada.md`,
`docs/regras/custo-liquido-por-fracao.md`, `docs/regras/construtor-empobrecido.md`,
`docs/regras/decisao-sob-regra-da-epoca.md`.

## Segurança e multiempresa

- Motor sem I/O: quem lê dado da empresa é o chamador, com o tenant da sessão.
- A IA nunca calcula nem vê preço (ver `construcao-agente-orcamentista`).

## Portão

Sempre **nível 3** (dinheiro e imposto), inclusive mutações do trecho do motor.

## Armadilhas conhecidas

- ADR-005 manda aposentar a edge `calc-tax-engine`; ela ainda é chamada por `src/pages/produtos/index.tsx`.
- O cabeçalho de `pricing-engine.ts` diz que o sync copia um arquivo só; desde 12/10 ele espelha o grafo inteiro.
- Oráculo congelado: diferença contra ele precisa ser explicada no PR, não "atualizada".

## Não fazer

- Não arredonde nem aproxime para fechar teste; número que não fecha é medição incompleta.
- Não crie default de alíquota quando o dado falta: recuse com nome.
