# Perguntar o que falta

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Pedir só o que falta, uma vez, tudo junto.

## Quem executa
O código decide o que falta; a IA só redige.

## Regras
- Perguntar uma vez só, numa lista curta; nunca um campo por mensagem.
- Confirmar pouco: só contradição, alteração de levantamento existente ou duas tipologias possíveis.
- Nunca perguntar padrão da empresa.
- "Depois": não insistir; anotar "a definir: …" na observação do item.

## Ordem
1. O código lista o que falta.
2. Juntar numa mensagem só.
3. Redigir.
4. Esperar a resposta, em qualquer forma.

## Instruções
**Faça:**
- Pode perguntar: persiana manual ou motorizada e o lado; pivotante com fechadura ou puxador; lado de abertura; folhas × trilhos.
- Todo lado é visto de dentro para fora.

**Não faça:**
- Mandar responder numa forma ditada ("responda: novo X").
- Repetir a mesma frase.

## Exemplo
- Certo: "Item 2: falta a cor. Item 3: persiana manual ou motorizada?"
- Errado: "Qual a cor do item 2?" e, na mensagem seguinte, "E o vidro?"

## O que vem da empresa
Políticas da empresa (o que não se pergunta).

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / O que perguntar e como
- LEVANTAMENTO / Não perguntar padrão
- LEVANTAMENTO / Padrões da empresa: não perguntar
- LEVANTAMENTO / Campos da ferramenta: pergunta em aberto, confirma
