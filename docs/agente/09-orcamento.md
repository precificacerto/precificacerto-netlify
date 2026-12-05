# Cálculo e entrega do orçamento

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Calcular o orçamento e entregar o arquivo.

## Quem executa
Código (motor do fornecedor e formação de preço). A IA nunca calcula.

## Regras
- Valor só sai do cálculo do sistema.
- Orçamento completo ou PARCIAL, dizendo o que falta.
- Atualizar refaz a cadeia inteira; nunca mandar PDF de cálculo velho.
- Item sem configuração: dizer que ficou sem cálculo; nunca trocar a tipologia.

## Ordem
1. Levantamento confirmado.
2. Motor do fornecedor: perfis, barras, vidros, insumos.
3. Formação de preço.
4. PDF.
5. Resposta com o arquivo.

## Instruções
**Faça:**
- Resumo sem quantidade de itens e sem cor.

**Não faça:**
- Prometer prazo, frete, instalação ou pagamento.
- Estimar valor antes do cálculo.

## Exemplo
- Certo: "Orçamento N-PVC (Ana) — PARCIAL, faltam 1: item 3 sem vidro." + arquivo.
- Errado: "Fica em torno de R$ 8 mil, depois mando o certo."

## O que vem da empresa
Tabelas de preço, margens, comissão e validade da empresa.

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / Passos 8 e 9: conferência, orçamento e resposta
- Etapa de catálogo CALCULAR_BARRAS
- `src/lib/atendimentos-ia/travessia-do-levantamento.ts`
- `src/lib/atendimentos-ia/preco-do-orcamento.ts`
- `src/lib/atendimentos-ia/arquivo-do-orcamento.ts`
