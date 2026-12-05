# Anotação dos itens

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Transformar o que o vendedor mediu em itens do levantamento.

## Quem executa
IA propõe pela ferramenta registrar_levantamento; o código confere (aplicarProposta) e grava.

## Regras
- Medidas em milímetros, inteiras; a altura é sempre a segunda medida.
- Quantidade não dita é 1.
- Nunca assumir medida que falta; não arredondar nem copiar da anterior.
- Não inventar nem deduzir campo.

## Ordem
1. Ler a mensagem inteira e a conversa.
2. Tirar cliente, itens, medidas, quantidades, cor e vidro.
3. Aplicar o que vale para todas ("todas brancas").
4. Registrar pela ferramenta.
5. O código confere e grava.

## Instruções
**Faça:**
- Converter metros e centímetros.
- Tabela "item → vidro" completa os itens de mesmo número.
- Várias instruções numa mensagem: cada uma por conta própria.

**Não faça:**
- Criar item novo a partir da tabela de vidro.
- Escrever código interno (variável, opção, fornecedor) na pergunta.

## Exemplo
- Certo: "1,50 x 1,20": largura 1500 mm, altura 1200 mm.
- Errado: Altura 1500 porque "parece porta".

## O que vem da empresa
Lista de cores, tipologias e políticas da empresa.

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / Como ler a conversa
- BASE / O que você nunca faz
- LEVANTAMENTO / Papel do agente de levantamento
- LEVANTAMENTO / Campos, medidas, janela e porta
- LEVANTAMENTO / Campos da ferramenta: itens, quantidade
- LEVANTAMENTO / Códigos internos
- `src/lib/atendimentos-ia/levantamento-em-montagem.ts`
