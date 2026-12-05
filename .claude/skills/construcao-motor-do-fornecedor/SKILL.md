---
name: construcao-motor-do-fornecedor
description: Etapa "Motor do fornecedor" (esquadrias) do Precifica Certo. Use ao mexer em tipologias, perfis, fórmulas, variáveis, vidro, cor, barras, relatório de corte e de materiais, catálogo de motores, tabela de fornecedor (Wolff, WVetro, Veza) ou na importação de tabelas do catálogo.
---

# Motor do fornecedor

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Calcular quanto material cada esquadria consome.
- **Regras:**
  - Vidro tem preço por m².
  - A cor vem do código do perfil.
  - O código do item é a identidade.
- **Ordem de construção:**
  1. Achar o gabarito do fornecedor.
  2. Teste com o caso do gabarito.
  3. Mudar o motor.
  4. Tabela nova: copiar o motor antes.
- **Instruções:**
  - Sem conta aproximada nas fórmulas.
  - Não "ajustar" a fórmula só para bater.

## Conceito (macro)

Para esquadrias, o preço depende de **quanto material** cada peça consome. O motor do fornecedor lê as abas da
tabela (Detalhe Tipologias, Variáveis, Fórmulas, Perfis, Validações), avalia as fórmulas com aritmética exata e devolve
peças, barras, vidro e cortes. Cada **família** tem etapas (`GERAR_LEVANTAMENTO`, `CALCULAR_BARRAS`) ligadas a um
motor. Uma tabela de fornecedor = uma categoria do catálogo.

## Onde mora (micro)

| Peça | Arquivo |
|---|---|
| Avaliador de fórmulas | `src/lib/atendimentos-ia/avaliador-de-formulas.ts` (racional exato em BigInt, sem `eval`) |
| Família → motor | `src/lib/atendimentos-ia/motor-da-familia.ts`, `etapas-da-familia.ts`, `familias-do-catalogo.ts` |
| Tipologia | `tipologias-candidatas.ts`, `tipologia-padrao.ts`, `ordem-das-tipologias.ts`, `escolhas-da-tipologia.ts` |
| Vidro e cor | `vidro.ts`, `vidro-da-tabela.ts`, `vidro-padrao.ts`, `cor-canonica.ts`, `cores-do-fornecedor.ts` |
| Barras e corte | `agrupador-de-barras.ts`, `levantamento-de-barras.ts`, `barras-do-pedido.ts`, `relatorio-de-corte.ts`, `relatorio-de-materiais.ts` |
| Custo | `custo-do-orcamento.ts`, `orcamento-calculado.ts`, `precificacao-do-orcamento.ts` |
| Catálogo | `src/utils/atendimentos-ia-catalogo-de-motores.ts`, `src/utils/atendimentos-ia-motor.ts`, `src/utils/atendimentos-ia-abas-do-motor.ts`; perfis por cor: `scripts/perfis-por-cor/` |
| Dados | `src/lib/atendimentos-ia/abas-do-motor-wolff-DP-02.json`, `docs/fornecedor/motor_abas_spec.json` |
| Gabaritos | `docs/gabaritos/Gabarito_WVetro_*.md` |
| Telas (super admin) | `src/pages/super-admin/atendimentos-ia/{fornecedores,motores,tabelas,catalogo}` |

Todos os `.ts` acima, salvo indicação, em `src/lib/atendimentos-ia/`.

## Como mudar

1. Ache o gabarito (WVetro ou planilha do fornecedor) que dá o número esperado.
2. Teste vermelho com o caso do gabarito (`src/utils/__tests__/gabarito-wvetro-*`, `motor-veza-*`).
3. Mude o motor; nunca ajuste a fórmula para "bater" sem entender a diferença.
4. Tabela nova de fornecedor: leia `.claude/rules/tabela-de-preco-por-categoria.md` (copie o motor antes de mexer na
   tabela da Wolff; a chave da categoria não muda).

## Cópias que andam juntas

- JSON das abas no repositório × abas importadas no banco.
- Baterias de teste versionadas (`motor-veza` e `motor-veza-v2`) se sobrepõem.

## Regras que valem

`docs/regras/codigo-do-motor-nao-se-normaliza.md`, `docs/regras/cor-afirmada-pelo-codigo.md`,
`docs/regras/vidro-por-metro-quadrado.md`, `docs/regras/dito-que-confere-com-a-tipologia.md`,
`docs/regras/custo-liquido-por-fracao.md`, `.claude/rules/tabela-de-preco-por-categoria.md`,
`.claude/rules/tabela-que-a-importacao-apaga.md`, `.claude/rules/a-coluna-que-parece-enumeracao.md`.

## Segurança e multiempresa

- Catálogo é global (super admin); a tabela de preço usada é da empresa.
- Importação de tabela apaga e regrava: siga `.claude/rules/tabela-que-a-importacao-apaga.md`.

## Portão

Sempre **nível 3** quando muda quantidade, custo ou vidro.

## Armadilhas conhecidas

- Vidro: `custo` é R$/m²; `unidade` e `vendido_por` mentem.
- Código cru é a identidade; normalizar quebra o casamento.
- `orcamentista_conta_tabela` está parada (ver `repositorio.ts`).

## Não fazer

- Não use `eval` nem ponto flutuante nas fórmulas.
- Não deduza cor pela palavra se o sufixo do código diz outra.
