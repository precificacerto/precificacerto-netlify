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

O agente **entende**; o código **decide**. Na foto e no PDF, a seção é a **linha fixa** que a leitura já escreve por item:

`N) qtd | largura x altura (em mm) | ambiente | coluna marcada | o que está escrito | adicionais`

O código (`src/lib/atendimentos-ia/secao-do-item.ts`) a lê coluna por coluna, sem pedir nada a mais ao modelo. A primeira tentativa (campos
novos por item na ferramenta) foi medida e descartada no mesmo dia: a ficha de 14 itens estourou o prazo de 45 s e a leitura caiu para 9 itens.

| campo da seção | de onde sai |
|---|---|
| ordem, quantidade, largura, altura, ambiente | as três primeiras colunas (a medida em mm é a última da coluna) |
| funcionamento, extras, abertura | a coluna marcada, traduzida pelo **dicionário de colunas** ("Persiana + vidros de correr" → correr + persiana; "Porta externa giro" → giro, porta) |
| abertura | a palavra porta ou janela escrita na linha vence a do dicionário ("porta janela" é porta) |
| linha, série | o escrito: "Linha 25"; o nome de linha do motor com o número ("Belíssima 65" → Belíssima, 65) |
| extras do escrito | bandeira; peitoril ("FE", fixo embaixo) |
| variáveis | puxador com mm, lambri com o tamanho, travessa com ou sem |
| vidro | a sigla dos adicionais ("6T", "MIV", "8 mm") |
| família | Alumínio ou PVC escritos na coluna ou na linha |

**Onde mora o vocabulário (dono do produto, 21/12/2026, passo 2):** a estrutura é PADRÃO, não da De Paula — "a referência é o nosso agente e a
família de cada fornecedor (Wolff, Veza), e a gente replica para os outros".
- **O vocabulário de obra comum** (os nomes de coluna e os termos: persiana + vidros de correr, porta externa giro, maxim ar, fixo…) mora no
  `DICIONARIO_GERAL`, no código, com teste. Não é tabela: o Dicionário do banco saiu em 07/12/2026 (PR #500).
- **O que é de cada família** — os nomes de linha e de série — vem do **organograma do motor** (`linhasDoMotor`): "Linha 25" e "Belíssima"
  casam com "LINHA 25 (BELÍSSIMA)", e o número depois é a série quando é uma série dela. Toda empresa que usa a família herda.
- Respostas do dono do produto, 21/12/2026: "Porta externa" (sem mais nada) é porta de giro; "Portinhola" é de giro; "Portão contrapeso" e
  "Marco livre" ficam **fora do orçamento**; o grupo "Pet" é a família Porta Interna MJ.

**Regras do contrato:** nenhum padrão na seção (ausente fica ausente); as pré-definições são do aplicador (etapa 4).

**Estado em 21/12/2026:** a seção é lida e medida no rastro (`secoes=N/com funcionamento`). A tipologia continua escolhida pelo caminho de
antes até o aplicador.
