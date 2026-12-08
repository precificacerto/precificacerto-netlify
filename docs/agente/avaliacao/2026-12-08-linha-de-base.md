# Avaliação do agente — linha-de-base

Data: 2026-12-08T20:10:55.741Z. Casos: 5. Nota média: **90.1**.

| caso | nota | achadas | inventadas | cliente | escritas bloqueadas | tempo |
|---|---:|---:|---:|---|---:|---:|
| 01-lista-por-ambiente | 100 | 8/8 | 0 | certo | 0 | 26 s |
| 02-porta-e-janela | 71.4 | 2/2 | 0 | certo | 0 | 5 s |
| 03-lista-longa-descritiva | 96.6 | 7/7 | 0 | certo | 0 | 16 s |
| 04-tabela-com-codigos | 100 | 13/13 | 0 | certo | 0 | 17 s |
| 05-croqui-pdf | 82.6 | 10/10 | 2 | certo | 0 | 19 s |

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

## 02-porta-e-janela

Duas esquadrias numa linha só, com porta-janela (o caso do #215).

**Turno 1:**

> Feito: entendi “vidro 4mm” é VIDRO FLOAT (COMUM) INCOLOR 04MM; “vidro 8mm” é VIDRO FLOAT (COMUM) INCOLOR 08MM.
> 
> Item 1: Para este item foram ditas duas aberturas, de correr: qual delas é?
> Item 2: Para este item foram ditas duas aberturas, de correr, porta ou de giro: qual delas é?

- 1500x1200: tipologia: esperado DP-02, obtido nulo
- 2500x2400: tipologia: esperado DP-39, obtido nulo

## 03-lista-longa-descritiva

Sete itens descritos em blocos, todos em PVC branco.

**Turno 1:**

> Feito: entendi “Incolor, temperado, 6 mm” é VIDRO TEMPERADO INCOLOR 06MM; “Incolor, temperado, 8 mm” é VIDRO TEMPERADO INCOLOR 08MM. Não consegui: o vidro do item 2 não foi alterado: “Mini-boreal comum 4 mm” serve para mais de um vidro da tabela; o vidro do item 4 não foi alterado: “Mini-boreal comum 4 mm” serve para mais de um vidro da tabela.
> 
> Lista anotada em PVC, cor branca para todos os itens.
> 
> Item 6: Para este item foram ditas duas aberturas, de correr, porta ou de giro: qual delas é?
> Item 2: Qual o vidro?
> Item 4: Qual o vidro?

- 700x1200: certo
- 700x600: certo
- 1600x1400: certo
- 800x600: certo
- 1200x1000: certo
- 4750x2300: tipologia: esperado DP-72, obtido nulo
- 300x600: certo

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

## 05-croqui-pdf

Planta baixa em PDF (anonimizada); só as esquadrias externas, sem as portas internas.

**Turno 1:**

> Medidas das aberturas externas lidas da planta, sem as portas internas. Falta definir o material e a forma de abrir.
> 
> Itens 1, 2, 3, 5, 6, 7, 9, 10, 11 e 12: Para este item foram ditas duas aberturas, porta, de giro ou de correr: qual delas é?
> Item 4: Com o que foi dito, ainda não consegui fechar o tipo deste item. Me diga como ele é na obra, do jeito que você vê.
> Item 8: Com o que foi dito, ainda não consegui fechar o tipo deste item. Me diga como ele é na obra, do jeito que você vê.

- 2000x2400: certo
- 1600x1200: certo
- 1600x2400: certo
- 800x800: quantidade: esperado 2, obtido 1
- 800x1200: certo
- 900x2400: certo
- 1500x1400: quantidade: esperado 2, obtido 1
- 1500x1600: certo
- 800x1600: certo
- 1000x2400: certo
