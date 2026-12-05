# Conferência e "sim"

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Mostrar o levantamento e receber a confirmação do vendedor.

## Quem executa
Código.

## Regras
- Levantamento e orçamento são etapas separadas; levantamento não tem preço.
- Só o "sim" à pergunta "Confirma para gerar o orçamento?" calcula.
- Outro comando cancela a espera do "sim".
- Medida fora do limite pede autorização antes.

## Ordem
1. Mostrar o levantamento: "Levantamento N (Cliente):".
2. Perguntar "Confirma para gerar o orçamento?".
3. Receber o "sim".
4. Seguir para o cálculo.

## Instruções
**Faça:**
- "orçamento N" ou "gerar orçamento do levantamento N" calcula direto.

**Não faça:**
- Calcular sem o "sim".
- Valer um "sim" que respondia outra pergunta.

## Exemplo
- Certo: "Levantamento 34 (Ana): … Confirma para gerar o orçamento?" → "sim" → cálculo.
- Errado: Orçamento gerado quando o vendedor só pediu para ver o levantamento.

## O que vem da empresa
Limites de medida da empresa.

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / Passos 8 e 9: conferência, orçamento e resposta
- BASE / Núcleo: as duas etapas
- `src/lib/atendimentos-ia/cadeia-do-sim.ts`
- `src/lib/atendimentos-ia/autorizacao-do-limite.ts`
