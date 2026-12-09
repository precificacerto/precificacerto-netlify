# Avaliação do agente — questionamento

Data: 2026-12-09T15:19:38.354Z. Casos: 6. Nota média: **93.1**. Texto do CROQUI: o da migração `supabase/migrations/20261209000200_questionamento_da_planta_e_do_relatorio.sql` (sobreposto na leitura, nada escrito em produção).

| caso | nota | achadas | inventadas | cliente | escritas bloqueadas | tempo |
|---|---:|---:|---:|---|---:|---:|
| 01-lista-por-ambiente | 100 | 8/8 | 0 | certo | 0 | 37 s |
| 02-porta-e-janela | 71.4 | 2/2 | 0 | certo | 0 | 11 s |
| 03-lista-longa-descritiva | 96.6 | 7/7 | 0 | certo | 0 | 24 s |
| 04-tabela-com-codigos | 100 | 13/13 | 0 | certo | 0 | 21 s |
| 05-croqui-pdf | 90.5 | 9/10 | 0 | certo | 0 | 18 s |
| 06-croqui-pdf-completo | 100 | 12/12 | 0 | certo | 0 | 24 s |

## 01-lista-por-ambiente

Lista curta por grupos (o Levantamento 42 de produção), cor perguntada e respondida no 2º turno.

**Turno 1:**

> Não consegui: o vidro do item 1 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 2 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 3 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 4 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 5 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 6 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6).
> 
> Lista do PVC lançada para a Ana Teste, em Cidade Teste, com todas as janelas e o fixo em amadeirado.
> 
> Item 1: Qual o vidro?
> Item 2: Qual o vidro?
> Item 3: Qual o vidro?
> Item 4: Qual o vidro?
> Item 5: Qual o vidro?
> Item 6: Qual o vidro?

**Turno 2:**

> [Levantamento 1 - Ana Teste.pdf]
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

> Feito: entendi “incolor temperado 6 mm” é VIDRO TEMPERADO INCOLOR 06MM; “mini-boreal comum 4 mm” é VIDRO MINI BOREAL 04MM; “incolor temperado 8 mm” é VIDRO TEMPERADO INCOLOR 08MM.
> 
> Item 6: Para este item foram ditas duas aberturas, de correr, porta ou de giro: qual delas é?

- 700x1200: certo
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

> Levantei só as aberturas externas; as portas internas ficaram de fora. Uma abertura de largura grande entre a sala e o escritório, sem peitoril, não entrou por ser interna, me avise se for externa.
> 
> Itens 1, 2, 3, 4, 6, 7, 8 e 9: Para este item foram ditas duas aberturas, porta, de giro ou de correr: qual delas é?
> Item 5: Com o que foi dito, ainda não consegui fechar o tipo deste item. Me diga como ele é na obra, do jeito que você vê.

- 2000x2400: certo
- 1600x1200: certo
- 1600x2400: certo
- 800x800: certo
- 800x1200: certo
- 900x2400: certo
- 1500x1400: certo
- 1500x1600: certo
- 800x1600: certo
- 1000x2400: NÃO ACHADA

Gravadas (largura x altura, quantidade, ambientes):

- 2000x2400 x1: Dormitório 1
- 1600x2400 x1: Cozinha 1
- 900x2400 x1: Área de Serviço 1
- 1600x1200 x1: Cozinha 1
- 800x800 x2: Banho 2
- 800x1200 x1: Área de Serviço 1
- 1500x1400 x2: Dormitório 1, Escritório 1
- 1500x1600 x2: Sala de Estar 2
- 800x1600 x1: Sala de Estar 1

## 06-croqui-pdf-completo

A mesma planta baixa do caso 05, com TODAS as aberturas: as 13 externas e as 6 portas internas (a leitura de referência do dono do produto, 08/12/2026).

**Turno 1:**

> Itens 7, 8, 9, 10, 11 e 12: não consegui fechar o tipo de nenhum deles com o que você passou.
> 
> Me diga como cada um é na obra, do jeito que você vê.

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
- 1500x1600 x2: Sala de Estar 2
- 800x1600 x1: Sala de Estar 1
- 1500x1400 x2: Dormitório 1, Escritório 1
- 800x800 x2: Banho 2
- 800x1200 x1: Área de Serviço 1
- 2000x2400 x1: Dormitório 1
- 1600x2400 x1: Cozinha 1
- 900x2400 x1: Área de Serviço 1
- 1000x2400 x1: Sala de Estar 1
- 700x2100 x2: Banho 2
- 800x2100 x4: Banho 1, Cozinha 1, Dormitório 1, Escritório 1
