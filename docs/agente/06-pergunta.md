# Perguntar o que falta

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Pedir só o que falta, uma vez, tudo junto.

## Quem executa
O código decide o que falta; a IA só redige.

## Regras
- Perguntar uma vez só, numa lista curta; nunca um campo por mensagem.
- Confirmar pouco: só contradição, alteração de levantamento existente ou duas tipologias que a pergunta nomeia em palavras de obra (o tamanho do lambri, simples ou dupla).
- Tipologias que nada do que foi dito separa não viram pergunta: o código assume a principal e a resposta diz "P3: assumi “…”; se for outra, me diga." — com o código da ficha (30/12/2026).
- A linha e a série também não se perguntam: a menor que comporta a medida é assumida e dita com a linha (Belíssima 40 antes de 65); a pergunta única da série saiu (dono do produto, 30/12/2026: "Assumir a 40").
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
- Listar nomes do catálogo ("Este item pode ser A ou B ou C…, Qual é?").

## Exemplo
- Certo: "Item 2: falta a cor. Item 3: persiana manual ou motorizada?"
- Errado: "Qual a cor do item 2?" e, na mensagem seguinte, "E o vidro?"

## O que vem da empresa
Políticas da empresa (o que não se pergunta).

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / Passo 6: o que perguntar e como
- LEVANTAMENTO / Passo 6: o que perguntar (padrões)
- LEVANTAMENTO (depois da lista) / Padrões da empresa: não perguntar
