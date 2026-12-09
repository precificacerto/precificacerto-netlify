# Avaliação do agente — leitura-de-croqui

Data: 2026-12-09T11:58:16.937Z. Casos: 6. Nota média: **94.1**. Agente: modo atual. Texto do CROQUI: o da migração `supabase/migrations/20261208000750_leitura_de_planta_baixa.sql` (sobreposto na leitura, nada escrito em produção).

| caso | nota | achadas | inventadas | cliente | escritas bloqueadas | tempo |
|---|---:|---:|---:|---|---:|---:|
| 01-lista-por-ambiente | 100 | 8/8 | 0 | certo | 0 | 30 s |
| 02-porta-e-janela | 71.4 | 2/2 | 0 | certo | 0 | 7 s |
| 03-lista-longa-descritiva | 93.1 | 7/7 | 0 | certo | 0 | 18 s |
| 04-tabela-com-codigos | 100 | 13/13 | 0 | certo | 0 | 12 s |
| 05-croqui-pdf | 100 | 10/10 | 0 | certo | 0 | 15 s |
| 06-croqui-pdf-completo | 100 | 12/12 | 0 | certo | 0 | 26 s |

## 01-lista-por-ambiente

Lista curta por grupos (o Levantamento 42 de produção), cor perguntada e respondida no 2º turno.

**Turno 1:**

> Não consegui: o vidro ficou em aberto: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6).
> 
> Item 1: Qual o vidro?
> Item 2: Qual o vidro?
> Item 3: Qual o vidro?
> Item 4: Qual o vidro?
> Item 5: Qual o vidro?
> Item 6: Qual o vidro?

**Turno 2:**

> [Levantamento 1 - Ana Teste.pdf]
> Cor do perfil gravada como amadeirado golden oak em todos os itens. Falta ainda a composição do vidro duplo dos itens em que você pediu duplo.
> 
> Levantamento 1 “Ana Teste”: o arquivo está acima, para você conferir.
> 
> Confere? Responda sim para eu fazer o levantamento com os preços, ou diga o que muda.

- 2000x1400: certo
- 1400x1400: certo
- 1600x1400: certo
- 2900x1800: certo
- 2000x1000: certo
- 2000x1800: certo
- 600x800: certo
- 800x1200: certo

Gravadas (largura x altura, quantidade, ambientes):

- 2000x1400 x1: sem ambiente
- 1400x1400 x1: sem ambiente
- 1600x1400 x2: sem ambiente
- 2900x1800 x1: sem ambiente
- 2000x1000 x1: sem ambiente
- 2000x1800 x1: sem ambiente
- 600x800 x2: sem ambiente
- 800x1200 x1: sem ambiente

## 02-porta-e-janela

Duas esquadrias numa linha só, com porta-janela (o caso do #215).

**Turno 1:**

> Feito: entendi “vidro 4mm” é VIDRO FLOAT (COMUM) INCOLOR 04MM; “vidro 8mm” é VIDRO FLOAT (COMUM) INCOLOR 08MM.
> 
> Levantamento novo do Bruno Teste aberto. Falta só definir o material e, no alumínio, a linha.
> 
> Item 1: Para este item foram ditas duas aberturas, de correr: qual delas é?
> Item 2: Para este item foram ditas duas aberturas, de correr, porta ou de giro: qual delas é?

- 1500x1200: tipologia: esperado DP-02, obtido nulo
- 2500x2400: tipologia: esperado DP-39, obtido nulo

Gravadas (largura x altura, quantidade, ambientes):

- 1500x1200 x1: sem ambiente
- 2500x2400 x1: sem ambiente

## 03-lista-longa-descritiva

Sete itens descritos em blocos, todos em PVC branco.

**Turno 1:**

> Feito: entendi “Incolor, temperado, espessura de 6 mm” é VIDRO TEMPERADO INCOLOR 06MM; “Mini-boreal comum, espessura de 4 mm” é VIDRO MINI BOREAL 04MM; “Incolor, temperado, espessura de 8 mm” é VIDRO TEMPERADO INCOLOR 08MM.
> 
> Item 1: Para este item foram ditas duas aberturas, maxim-ar ou de correr: qual delas é?
> Item 6: Para este item foram ditas duas aberturas, de correr, porta ou de giro: qual delas é?

- 700x1200: tipologia: esperado DP-128, obtido nulo
- 700x600: certo
- 1600x1400: certo
- 800x600: certo
- 1200x1000: certo
- 4750x2300: tipologia: esperado DP-72, obtido nulo
- 300x600: certo

Gravadas (largura x altura, quantidade, ambientes):

- 700x1200 x1: sem ambiente
- 700x600 x1: sem ambiente
- 1600x1400 x2: sem ambiente
- 800x600 x1: sem ambiente
- 1200x1000 x1: sem ambiente
- 4750x2300 x1: sem ambiente
- 300x600 x1: sem ambiente

## 04-tabela-com-codigos

Tabela de 13 itens com o código da tipologia já dito.

**Turno 1:**

> [Levantamento 1 - Diego Teste.pdf]
> Feito: entendi “Temperado incolor 6 mm” é VIDRO TEMPERADO INCOLOR 06MM; “Temperado incolor 8 mm” é VIDRO TEMPERADO INCOLOR 08MM; “Mini-boreal 4 mm comum” é VIDRO MINI BOREAL 04MM.
> 
> Levantamento 1 “Diego Teste”: o arquivo está acima, para você conferir.
> 
> Confere? Responda sim para eu fazer o levantamento com os preços, ou diga o que muda.

- 2150x2200: certo
- 500x2200: certo
- 1100x2200: certo
- 2400x2200: certo
- 2500x2200: certo
- 1700x2200: certo
- 2000x1000: certo
- 5200x2200: certo
- 800x2100: certo
- 1500x1000: certo
- 1000x1200: certo
- 600x600: certo
- 1800x1200: certo

Gravadas (largura x altura, quantidade, ambientes):

- 2150x2200 x1: sem ambiente
- 500x2200 x2: sem ambiente
- 1100x2200 x1: sem ambiente
- 2400x2200 x1: sem ambiente
- 2500x2200 x1: sem ambiente
- 1700x2200 x1: sem ambiente
- 2000x1000 x1: sem ambiente
- 5200x2200 x1: sem ambiente
- 800x2100 x1: sem ambiente
- 1500x1000 x1: sem ambiente
- 1000x1200 x2: sem ambiente
- 600x600 x2: sem ambiente
- 1800x1200 x2: sem ambiente

## 05-croqui-pdf

Planta baixa em PDF (anonimizada); só as esquadrias externas, sem as portas internas.

**Turno 1:**

> Levantei só as aberturas externas da planta, deixando de fora as portas internas de madeira.
> 
> Itens 1, 3, 4, 5, 6, 7, 8, 9 e 10: Para este item foram ditas duas aberturas, porta, de giro ou de correr: qual delas é?
> Item 2: Com o que foi dito, ainda não consegui fechar o tipo deste item. Me diga como ele é na obra, do jeito que você vê.

- 2000x2400: certo
- 1600x1200: certo
- 1600x2400: certo
- 800x800: certo
- 800x1200: certo
- 900x2400: certo
- 1500x1400: certo
- 1500x1600: certo
- 800x1600: certo
- 1000x2400: certo

Gravadas (largura x altura, quantidade, ambientes):

- 1600x1200 x1: Cozinha 1
- 800x800 x2: Banho 2
- 800x1200 x1: Área de Serviço 1
- 1500x1400 x2: Dormitório 1, Escritório 1
- 1500x1600 x2: Sala de Estar 2
- 800x1600 x1: Sala de Estar 1
- 2000x2400 x1: Dormitório 1
- 1600x2400 x1: Cozinha 1
- 900x2400 x1: Área de Serviço 1
- 1000x2400 x1: Sala de Estar 1

## 06-croqui-pdf-completo

A mesma planta baixa do caso 05, com TODAS as aberturas: as 13 externas e as 6 portas internas (a leitura de referência do dono do produto, 08/12/2026).

**Turno 1:**

> Itens 7, 8, 9, 10, 11 e 12: não consegui fechar o tipo de nenhum deles com o que foi dito. Me diga como cada um é na obra, do jeito que você vê.

- 2000x2400: certo
- 1600x1200: certo
- 1600x2400: certo
- 800x800: certo
- 800x1200: certo
- 900x2400: certo
- 1500x1400: certo
- 1500x1600: certo
- 800x1600: certo
- 1000x2400: certo
- 800x2100: certo
- 700x2100: certo

Gravadas (largura x altura, quantidade, ambientes):

- 1600x1200 x1: Cozinha 1
- 800x800 x2: Banho 2
- 800x1200 x1: Área de Serviço 1
- 1500x1400 x2: Dormitório 1, Escritório 1
- 1500x1600 x2: Sala de Estar 2
- 800x1600 x1: Sala de Estar 1
- 2000x2400 x1: Dormitório 1
- 1600x2400 x1: Cozinha 1
- 900x2400 x1: Área de Serviço 1
- 1000x2400 x1: Sala de Estar 1
- 700x2100 x2: Banho 2
- 800x2100 x4: Banho 1, Cozinha 1, Dormitório 1, Escritório 1
