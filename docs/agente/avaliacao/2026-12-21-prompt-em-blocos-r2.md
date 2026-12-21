# Avaliação do agente — prompt-em-blocos-r2

Data: 2026-12-21T20:12:50.133Z. Casos: 2. Nota média: **83.3**. Chamadas ao modelo: 14 reais, 0 repetidas da gravação (modo nova).

| caso | nota | achadas | inventadas | cliente | escritas bloqueadas | tempo |
|---|---:|---:|---:|---|---:|---:|
| 04-tabela-com-codigos | 100 | 13/13 | 0 | certo | 0 | 19 s |
| 07-ficha-belissima | 66.7 | 14/14 | 0 | certo | 0 | 80 s |

## 04-tabela-com-codigos

Tabela de 13 itens com o código da tipologia já dito.

**Turno 1:**

> Não consegui: o vidro do item 12 não foi alterado: “Mini-boreal 4 mm comum” serve para mais de um vidro da tabela.
> 
> Diego Teste: faltam duas coisas.
> Item 3 (1.100 x 2.200 mm, porta pivotante, lambri): qual o puxador?
> Item 12 (600 x 600 mm, maxim-ar): é mini-boreal 4 mm comum mesmo?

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

## 07-ficha-belissima

Ficha de medição em foto (o levantamento 43 de produção, 15/12/2026), alumínio Veza: 14 itens, Belíssima 40/65, maxim-ar, pivotante e fixos; e a resposta do vendedor às dúvidas no 2º turno.

**Turno 1:**

> O item 11 (1.000 x 2.300): como ele é na obra?

**Turno 2:**

> O item 11 (1.000 x 2.300): como ele é na obra?

- 1500x1350: tipologia: esperado BL40-JCI200, obtido BL65-JC200; cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 1500x1550: tipologia: esperado BL40-JCI200, obtido BL65-JC200; cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 1500x2350: tipologia: esperado BL40-PCI200, obtido BL65-PC201; cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 750x2350: cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 2000x2750: cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 1500x1450: tipologia: esperado BL40-JC200, obtido BL65-JC200; cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 1000x1450: tipologia: esperado BL40-JC200, obtido BL65-JC200; cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 1000x1300: tipologia: esperado BL40-JC200, obtido BL65-JC200; cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 750x850: cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 1250x2050: tipologia: esperado BL65-JC200, obtido BL65-PC201; cor_perfil: esperado BRANCO, obtido PINTURA PRETO FOSCO
- 1000x2300: certo
- 750x1500: certo
- 1000x1500: certo
- 2000x600: certo

Gravadas (largura x altura, quantidade, ambientes):

- 1500x1350 x2: Dorm 2
- 1500x1550 x1: Suíte 1
- 1500x2350 x1: Suíte 1
- 750x2350 x2: Estar 2
- 2000x2750 x1: Estar 1
- 1500x1450 x1: Jantar 1
- 1000x1450 x1: Cozinha 1
- 1000x1300 x1: Lava-depto 1
- 750x850 x1: WC Social 1
- 1250x2050 x1: WC Social 1
- 1000x2300 x1: Hall 1
- 750x1500 x1: Telhado Fundos 1
- 1000x1500 x1: Superior a Porta 1
- 2000x600 x1: Telhado Fundos 1
