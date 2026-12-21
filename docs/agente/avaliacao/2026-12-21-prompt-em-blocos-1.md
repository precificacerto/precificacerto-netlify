# Avaliação do agente — prompt-em-blocos-1

Data: 2026-12-21T20:09:26.927Z. Casos: 7. Nota média: **69.4**. Chamadas ao modelo: 20 reais, 6 repetidas da gravação (modo repetir).

| caso | nota | achadas | inventadas | cliente | escritas bloqueadas | tempo |
|---|---:|---:|---:|---|---:|---:|
| 01-lista-por-ambiente | 100 | 8/8 | 0 | certo | 0 | 43 s |
| 02-porta-e-janela | 85.7 | 2/2 | 0 | certo | 0 | 9 s |
| 03-lista-longa-descritiva | 100 | 7/7 | 0 | certo | 0 | 28 s |
| 04-tabela-com-codigos | 0 | 0/13 | 0 | errado | 0 | 22 s |
| 05-croqui-pdf | 100 | 10/10 | 0 | certo | 0 | 27 s |
| 06-croqui-pdf-completo | 100 | 12/12 | 0 | certo | 0 | 32 s |
| 07-ficha-belissima | 0 | 0/14 | 0 | errado | 0 | 47 s |

## 01-lista-por-ambiente

Lista curta por grupos (o Levantamento 42 de produção), cor perguntada e respondida no 2º turno.

**Turno 1:**

> Não consegui: o vidro do item 1 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 2 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 3 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 4 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 5 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6); o vidro do item 6 não foi alterado: “Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6).
> 
> Levantamento Ana Teste (Cidade Teste) montado em PVC amadeirado. Um item pede sua definição antes de seguir.
> 
> Item 1: Qual o vidro?
> Item 2: Qual o vidro?
> Item 3: Qual o vidro?
> Item 4: Qual o vidro?
> Item 5: Qual o vidro?
> Item 6: Qual o vidro?

**Turno 2:**

> [Levantamento 1 - Ana Teste.pdf]
> Cor Amadeirado Golden Oak anotada para a obra toda. Continuo esperando o vidro: me diga a composição do duplo (espessuras de cada vidro e da câmara) e o tipo, se não for float.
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

> Item 2: Este item pode ser “Porta 02 folhas de correr - belíssima 65” ou “Porta de correr 02 folhas móveis” ou “Porta de correr para vidro - linha 30” ou “Porta de correr para vidro 2 folhas - linha 30” ou “Porta 02 folhas de correr — LINHA 45 (EURODOOR)” ou “Porta 02 folhas de correr — LINHA 45 (EURODOOR)” ou “Porta interna de correr instalada e com ferragem, com kit de guarnição 2 lados” ou “Porta interna de correr instalada e com ferragem, com kit de guarnição 2 lados” ou “Porta 02 folhas de correr - romana 60” ou “Porta 02 folhas de correr - romana 80”, e nada do que foi dito separa uma da outra. Qual é?

- 1500x1200: certo
- 2500x2400: tipologia: esperado DP-39, obtido nulo

Gravadas (largura x altura, quantidade, ambientes):

- 1500x1200 x1: sem ambiente
- 2500x2400 x1: sem ambiente

## 03-lista-longa-descritiva

Sete itens descritos em blocos, todos em PVC branco.

**Turno 1:**

> Não consegui: o vidro do item 2 não foi alterado: “Mini-boreal comum, espessura de 4 mm” serve para mais de um vidro da tabela; o vidro do item 4 não foi alterado: “Mini-boreal comum, espessura de 4 mm” serve para mais de um vidro da tabela.
> 
> Item 2: Qual o vidro?
> Item 4: Qual o vidro?

- 700x1200: certo
- 700x600: certo
- 1600x1400: certo
- 800x600: certo
- 1200x1000: certo
- 4750x2300: certo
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

> Diego Teste é cliente novo, então começo o levantamento. Antes, uma pergunta: é PVC ou alumínio?

- 2150x2200: NÃO ACHADA
- 500x2200: NÃO ACHADA
- 1100x2200: NÃO ACHADA
- 2400x2200: NÃO ACHADA
- 2500x2200: NÃO ACHADA
- 1700x2200: NÃO ACHADA
- 2000x1000: NÃO ACHADA
- 5200x2200: NÃO ACHADA
- 800x2100: NÃO ACHADA
- 1500x1000: NÃO ACHADA
- 1000x1200: NÃO ACHADA
- 600x600: NÃO ACHADA
- 1800x1200: NÃO ACHADA

## 05-croqui-pdf

Planta baixa em PDF (anonimizada); só as esquadrias externas, sem as portas internas.

**Turno 1:**

> Itens 5, 6 e 9: Este item pode ser “Porta 02 folhas de correr - belíssima 65” ou “Porta de correr 02 folhas móveis” ou “Porta de correr para vidro - linha 30” ou “Porta de correr para vidro 2 folhas - linha 30” ou “Porta 02 folhas de correr — LINHA 45 (EURODOOR)” ou “Porta 02 folhas de correr — LINHA 45 (EURODOOR)” ou “Porta interna de correr instalada e com ferragem, com kit de guarnição 2 lados” ou “Porta interna de correr instalada e com ferragem, com kit de guarnição 2 lados” ou “Porta 02 folhas de correr - romana 60” ou “Porta 02 folhas de correr - romana 80”, e nada do que foi dito separa uma da outra. Qual é?
> Item 1: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 2: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 3: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 4: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 7: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 8: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 10: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?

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

- 2000x2400 x1: Dormitório 1
- 1600x1200 x1: Cozinha 1
- 1600x2400 x1: Cozinha 1
- 800x800 x2: Banho 2
- 800x1200 x1: Área de Serviço 1
- 900x2400 x1: Área de Serviço 1
- 1500x1400 x2: Dormitório 1, Escritório 1
- 1500x1600 x2: Sala de Estar 2
- 800x1600 x1: Sala de Estar 1
- 1000x2400 x1: Sala de Estar 1

## 06-croqui-pdf-completo

A mesma planta baixa do caso 05, com TODAS as aberturas: as 13 externas e as 6 portas internas (a leitura de referência do dono do produto, 08/12/2026).

**Turno 1:**

> Levantei as externas e as portas internas da planta, com medida anotada. Ficam em aberto o material, a cor, o vidro e o tipo de abertura de cada uma.
> 
> Item 1: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 3: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 6: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 10: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 11: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?
> Item 12: Como ela abre: de correr, de abrir, maxim-ar, pivotante ou fixa?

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

- 2000x2400 x1: Dormitório 1
- 1600x1200 x1: Cozinha 1
- 1600x2400 x1: Cozinha 1
- 800x800 x2: Banho 2
- 800x1200 x1: Área de Serviço 1
- 900x2400 x1: Área de Serviço 1
- 1500x1400 x2: Dormitório 1, Escritório 1
- 1500x1600 x2: Sala de Estar 2
- 800x1600 x1: Sala de Estar 1
- 1000x2400 x1: Sala de Estar 1
- 700x2100 x2: Banho 2
- 800x2100 x4: Banho 1, Cozinha 1, Dormitório 1, Escritório 1

## 07-ficha-belissima

Ficha de medição em foto (o levantamento 43 de produção, 15/12/2026), alumínio Veza: 14 itens, Belíssima 40/65, maxim-ar, pivotante e fixos; e a resposta do vendedor às dúvidas no 2º turno.

**Turno 1:**

> Não consegui processar a sua mensagem agora: o serviço de IA demorou demais para responder. Nada foi gravado; me mande de novo.

**Turno 2:**

> Para eu anotar, me diga o nome do cliente — por exemplo: Cliente João Silva. Se for sobre um levantamento que você já fez, me diga de quem é.

- 1500x1350: NÃO ACHADA
- 1500x1550: NÃO ACHADA
- 1500x2350: NÃO ACHADA
- 750x2350: NÃO ACHADA
- 2000x2750: NÃO ACHADA
- 1500x1450: NÃO ACHADA
- 1000x1450: NÃO ACHADA
- 1000x1300: NÃO ACHADA
- 750x850: NÃO ACHADA
- 1250x2050: NÃO ACHADA
- 1000x2300: NÃO ACHADA
- 750x1500: NÃO ACHADA
- 1000x1500: NÃO ACHADA
- 2000x600: NÃO ACHADA
