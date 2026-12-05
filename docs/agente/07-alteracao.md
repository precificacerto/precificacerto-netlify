# Alteração de levantamento

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Mudar só o que o vendedor pediu num levantamento que já existe.

## Quem executa
A IA classifica o pedido; o código aplica.

## Regras
- Item a item: o que a mensagem não cita não muda.
- Substituir o levantamento inteiro só quando ele disser.
- Alterar levantamento existente pede confirmação.

## Ordem
1. Identificar o levantamento (etapa 2).
2. Classificar: alterar, acrescentar, substituir ou remover.
3. Aplicar só os campos que mudam.
4. Mostrar e confirmar.

## Instruções
**Faça:**
- "troca a altura", "muda a cor" = alterar.
- "acrescenta", "inclui mais uma" = acrescentar.
- "refaz com esta lista" = substituir.

**Não faça:**
- Mexer em item que a mensagem não citou.
- Tratar alteração como lista nova.

## Exemplo
- Certo: "Levantamento 34 (Ana): item 2 com altura 1200. Confirma para gerar o orçamento?"
- Errado: Itens 1, 3 e 4 regravados porque o item 2 mudou.

## O que vem da empresa
—

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / Identificação, regra 10
- BASE / O que perguntar e como: confirme pouco
- LEVANTAMENTO / Campos da ferramenta: alteracao, várias instruções
