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

- BASE / Passo 3: anotação dos itens
- LEVANTAMENTO / Papel do agente de levantamento
- LEVANTAMENTO / Passo 3: anotação dos itens (campos)
- LEVANTAMENTO (depois da lista) / Códigos internos
- `src/lib/atendimentos-ia/levantamento-em-montagem.ts`

## A seção do item — o contrato entre o agente e o código (dono do produto, 21/12/2026)

> "Nós vamos fazer o código decidindo [...] e nós temos que entregar as informações corretas ao código. [...] Cada item, lendo o arquivo em PDF,
> cada item ele é um bloco, é uma seção."

O agente **entende**; o código **decide**. De cada item, o agente entrega em campos o que está marcado ou escrito na linha dele, e o que vale
para todos vai em `notas_gerais`. O código confere cada campo contra a fonte (a mensagem e o texto lido da foto ou do PDF) em
`src/lib/atendimentos-ia/secao-do-item.ts`, e depois aplica as pré-definições.

| campo do item | o que é | exemplo |
|---|---|---|
| `funcionamento` | como a folha se move, marcado ou escrito | correr, giro, pivotante, maxim-ar, fixo, oscilobatente, basculante, camarao |
| `abertura` | a palavra dita | porta, janela |
| `linha`, `serie` | escritas na linha do item | "Belíssima", "65" |
| `extras` | marcados ou escritos | persiana, bandeira, peitoril |
| `variaveis_ditas` | o dito que não tem campo próprio | puxador = 1000 mm; lambri = 155; travessa = com |
| `largura_mm`, `altura_mm`, `quantidade`, `cor_perfil`, `vidro`, `ambientes` | como antes | |

`notas_gerais`: família, linha, série, cor e vidro escritos para a ficha toda (rodapé, cabeçalho, legenda).

**Regras do contrato:**
- campo que não está na fonte cai (a IA não marca o que não está escrito);
- nenhum padrão é aplicado na seção: ausente fica ausente;
- as pré-definições (a linha pelo funcionamento, porta ou janela pela altura, o lambri da porta de giro, a persiana integrada) são do aplicador,
  a etapa seguinte, numa tabela de regras por empresa.

**Estado em 21/12/2026:** o contrato está na ferramenta e é conferido e medido no rastro (`secoes=N/campos`). O aplicador que o lê é a próxima
etapa; até ela, a tipologia continua sendo escolhida pelo caminho de antes.
