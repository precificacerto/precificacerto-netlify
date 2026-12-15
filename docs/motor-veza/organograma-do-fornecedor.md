# O organograma do fornecedor — fornecedor, linha, série, tipologia

> Decisão do dono do produto, 15/12/2026. Gravado em `orcamentista_fornecedor_tipologia` pela migração `20261216000200`.

## A regra

- **A árvore depende da família** (dono do produto, 15/12/2026, migração `20261216000300`):
  - **Alumínio:** fornecedor → linha → série → tipologia.
  - **PVC:** fornecedor → linha → tipologia. A série fica NULA: "Se não tem série, então vai direto para linha, tipologia."
  Com a tipologia na mão, o caminho de volta é único.
- **Linha é a espessura do perfil** (25, 30, 32, 42, 45), com o nome comercial entre parênteses quando existe: LINHA 25 (Belíssima), LINHA 32 (Romana),
  LINHA 45 (Eurodoor). Linha 30 e Linha 42 não têm nome comercial no catálogo.
- **Série é a altura da folha** (40, 58, 60, 65, 80, 100, 125), lida no perfil da folha ("FOLHA PORTA DE GIRO (100)") ou no código (BL40, RO60).
  Onde a altura não existe no perfil nem no catálogo, a série leva o **nome do tipo** (MAXIM-AR, FIXO) ou **ÚNICA** (Eurodoor). Nunca vazia.
- **O que não tem espessura de folha** que defina a linha fica em **INDEPENDENTES**, com a série pelo nome: PORTÃO JUMBO, ACOPLE, REVESTIMENTO.
- **O que ainda não se sabe** fica em **INDEPENDENTES / A DEFINIR**, para constar na árvore até a decisão.
- **Cada tipologia tem um rótulo único:** "DESCRIÇÃO — CÓDIGO". 35 descrições se repetem no VEZA; o código desempata.

## O VEZA (263 tipologias)

| Linha | Séries (tipologias) |
|---|---|
| LINHA 25 (Belíssima) — 64 | 40 (17) · 58 (10, L25-…) · 65 (30) · 80 (2) · MAXIM-AR (4, BELMAX-…) · FIXO (1, FIXO L-25) |
| LINHA 30 — 40 | 60 (9) · 100 (23) · MAXIM-AR (5, MAXL-30-…) · FIXO (3: 30-003, 30-052, 30-052/VZ) |
| LINHA 32 (Romana) — 29 | 60 (20) · 80 (6) · 125 (1) · MAXIM-AR (1, ROMAX-200) · FIXO (1, LG-083) |
| LINHA 42 — 9 | 100 (9, com o FIXO L-42) |
| LINHA 45 (Eurodoor) — 99 | ÚNICA (99) |
| INDEPENDENTES — 22 | PORTÃO JUMBO (5) · ACOPLE (6) · REVESTIMENTO (4) · A DEFINIR (7) |

**A DEFINIR (pendente do dono do produto):** Pivotante Minimalista (MINIMALISTAPIVO HV e HV08, folha PIV-082 de 100 × 48), Strong Line Minimalista
(MINIMALISTA-JC200 e FIXO MINIMALISTA, folha LM-055 de 55,7 × 81), e as três da Linha 30 que usam as folhas de 60 e de 100 (L30-PG106CV, L-30-PCLB2F,
L-30-PCVZ). A mudança é um UPDATE de duas colunas, por migração.

## A Wolf (170 tipologias) — PVC, sem série

| Linha | Tipologias |
|---|---|
| LINHA 42 (Europa) | 111 (DP-02 … DP-112, correr) |
| LINHA 60 (Europa) | 58 (DP-113 … DP-170: giro, maxim-ar, fixo, oscilo-batente, pivotante) |
| LINHA DESIGN | 1 (DP-01) |

Antes (`20261216000200`) a Wolf tinha entrado pelo texto do arquivo (EUROPA / 42 e 60, DESIGN / ÚNICA). A `20261216000300` a pôs na regra do PVC, com
a autorização do dono do produto para tirar a obrigatoriedade da série: "diferente do alumínio, o PVC [...] não tem tantas ramificações e, portanto,
ele deve ser tratado diferente".

## Como o agente usa o caminho (15/12/2026)

- **Na lista de tipologias ao modelo:** cada tipologia leva `| caminho: LINHA 25 (BELÍSSIMA) › 40` (ou só a linha, no PVC), com uma instrução
  no cabeçalho (`INSTRUCAO_DO_CAMINHO`, PR #551).
- **No padrão que o código decide** (`tipologia-padrao.ts`, `doCaminhoDito` e `daSerieDita`): a linha dita pelo vendedor — pelo nome comercial
  ("Belíssima", "Romana", "Design"), pelo número ("linha 30") ou pelo nome com número quando o nome se repete ("Europa 60") — deixa só as
  tipologias dessa linha; a série dita ("Belíssima 65", "série 40") escolhe DEPOIS do tipo (o fixo da Belíssima tem a série FIXO, e o "65" não o
  tira). O dito no item vale antes do dito no pedido inteiro. O caso que originou (Anderson, 15/12/2026): "em alumínio Belíssima 65 preto" no
  pedido e três fixos na ficha — o código perguntava entre os sete fixos do VEZA; agora sai o FIXO L-25.
- **Na pergunta que sobra:** quando duas opções têm a mesma descrição, cada uma ganha a linha ("Fixo 01 módulo na horizontal — LINHA 30").

## Onde mora e por quê

- **No fornecedor, não no motor:** o motor se atualiza trocando o arquivo (motor novo, id novo); o organograma sobrevive a cada troca.
- **O cálculo não mudou:** ele continua lendo o texto da coluna `linha` do motor (`formulasDaLinha`, as fórmulas da família). Esse texto não foi tocado.
  As colunas `pasta_linha` e `serie` da tipologia do motor (`20261216000100`) são só a leitura desse texto — não são o organograma.
- **Remover o fornecedor** pelo catálogo leva o organograma dele, logado linha a linha (um passo a mais no arrasto do tipo fornecedor).
- **Ainda não feito:** a tela de tipologias e a lista de tipologias que vai ao agente passarem a mostrar o caminho do organograma.
