# REGRA — O puxador é variável do item da porta pivotante (dono do produto, 09/12/2026)

Caso: orçamento do Anderson (planta + relatório de medição + áudios). A porta de entrada é pivotante de alumínio (lambri) com
"puxador de 1000 mm". O texto do agente tratava o puxador como opcional e, quando especial, como **adicional no fim da proposta**.
O motor VEZA (`L30-PPILB-020`) não tem variável de puxador nem de rolete; no PVC (DP-168/169/170) existe só `UP` ("USA PUXADOR?").

## O critério, nas palavras do dono do produto

> "Sobre os materiais, os componentes, perfil que vão na tipologia, eles não são a variável, eles são o que precisa existir para
> aquilo se formar na esquadria. Variável é o quê? Vidro. Puxador, que pode ser um ou outro, pode ser um puxador preto, branco,
> enfim. [...] Eu defino como regra que o puxador deve estar descrito como uma variável dentro do item da porta pivotante."

- **Componente** — perfil, rolete, peça que forma a esquadria: está na tipologia, não se pergunta.
- **Variável** — o que pode ser um OU outro: vidro (temperado 8, temperado 6, comum 4), puxador (tamanho, acabamento).

## A regra

1. A porta **pivotante** (alumínio e PVC) traz **automaticamente rolete + puxador**. Não se pergunta "fechadura ou puxador".
2. O **puxador se define sempre**: **tamanho** (400, 600, 800, 1000, 1200 mm) e **acabamento** (polido, cromado, cromo acetinado,
   preto, branco…). O que o vendedor, a planta ou o relatório já disseram não se pergunta de novo.
3. **Fechadura com maçaneta** no lugar do puxador: só quando o vendedor diz ("dificilmente usado").
4. O puxador aparece **no item da porta** — no levantamento e na proposta. **Nunca como adicional** no fim da proposta (a regra
   "PUXADOR ESPECIAL … ADICIONAL" saiu na migração `20261209000900`).

## O que está implementado (PR desta regra)

- **Texto do agente** (migração `20261209000900`): LEVANTAMENTO, Passo 6 (seção 16) e CROQUI, critério 8.
- **Código** (`escolhas-da-tipologia.ts`): as variáveis `FPP`, `TPX` e `APX` são reconhecidas. Quando a tipologia as tem, `TPX` e
  `APX` viram **pendência da esquadria** até o vendedor dizer — mesmo com padrão no motor; `FPP` vale 1 (rolete + puxador) quando
  ninguém disse outro, e `FPP = 2` (dito pelo vendedor) dispensa o puxador. A tipologia sem essas variáveis não muda.
- **Linha OBS** (`obs-do-item.ts`): "puxador 1000 mm cromado com rolete", "a definir: tamanho do puxador", "fechadura com
  maçaneta". Sem as variáveis no motor, a pivotante sem puxador dito mostra "a definir: puxador (tamanho e acabamento)".

## O que falta — ESPECIFICAÇÃO para o arquivo do motor e para a tabela de ferragens (não é código)

Enquanto o motor não tiver as variáveis, o puxador fica na observação do item e **não entra no preço**.

### Aba Variáveis do motor — em toda tipologia pivotante (VEZA: Linha 30/42/Suprema; Wolff PVC: DP-168, DP-169, DP-170)

| Variável | Descrição | Opções | Padrão | Condição |
|---|---|---|---|---|
| `FPP` | FECHAMENTO DA PORTA PIVOTANTE | `1 = ROLETE + PUXADOR; 2 = FECHADURA COM MAÇANETA` | `1` | `sempre` |
| `TPX` | TAMANHO DO PUXADOR | `400 = 400 MM; 600 = 600 MM; 800 = 800 MM; 1000 = 1000 MM; 1200 = 1200 MM` | vazio | `(FPP=1)` |
| `APX` | ACABAMENTO DO PUXADOR | `1 = POLIDO; 2 = CROMADO; 3 = CROMO ACETINADO; 4 = PRETO; 5 = BRANCO` | vazio | `(FPP=1)` |

- A **chave** da opção de `TPX` é o tamanho em mm (como a `PP` da persiana: 37, 57).
- `AP` já existe no motor ("ACABAMENTO DA PORTA") — por isso o acabamento do puxador é `APX`.
- No PVC, `UP` ("USA PUXADOR?") pode sair ou ficar com a condição dela; quem decide a peça passa a ser `FPP`.

### Aba Regras (Insumos) do motor — o que cada escolha puxa

| Código (ferragens) | Condição | Quantidade |
|---|---|---|
| rolete da pivotante | `(FPP=1)` | 1 por folha |
| puxador 400 mm, acabamento N | `(FPP=1) and (TPX=400) and (APX=N)` | 1 |
| … um código por tamanho × acabamento (5 × 5 = 25) | … | 1 |
| fechadura com maçaneta | `(FPP=2)` | 1 |

### Tabela de FERRAGENS do fornecedor (categoria FERRAGENS, do fornecedor principal)

- 1 item **rolete** da pivotante;
- 25 itens **puxador** (400/600/800/1000/1200 × polido/cromado/cromo acetinado/preto/branco), com o código que a regra cita;
- 1 item **fechadura com maçaneta**.

Código que a regra cita e a tabela não tem é **recusa nomeada** no cálculo (`faltou-dado-recusa-nomeada`), nunca preço estimado.

## O que entrou no motor VEZA — dono do produto, 14/12/2026 (migração `20261214000100`)

Decisões, registradas como foram ditas: "o padrão é o rolete 1710, que vai em uma folha. [...] Quando necessita um perfil mais robusto, que eu acho
que entra na parte dos 40, 45, aí se usa a 4910, mas é muito raramente. [...] Quando for a maior, vai ser informado. O puxador deve estar por unidade
na precificação, né? Mas é a unidade do par, tá? O puxador sempre anda em par. Demais acabamentos entram depois."

**Nas 11 pivotantes VEZA** (L30-PPILB-020, -075, -075EI, L30-PPIVVID, L30-PV201ST, L30-PPILB-008VIE, L42-PPVLB-010/020/030, MINIMALISTAPIVO HV e HV08):

| Variável | Opções | Padrão |
|---|---|---|
| `FPP` | `1 = ROLETE + PUXADOR; 2 = FECHADURA COM MAÇANETA` | `1` |
| `TPX` | `300, 400, 600, 800, 1000, 1200, 1400, 1500, 2000` (mm) | vazio — o agente sempre pergunta |
| `RLT` | `1 = FECHADURA ROLETE 1710; 2 = FECHADURA ROLETE 4910 (perfil robusto, 40/45)` | `1` |

- **Insumos:** o rolete (1 por porta, `(FPP=1) and (RLT=n)`) e o puxador da medida (`(FPP=1) and (TPX=n)`), **1 par por folha** — 2 na L30-PV201ST, 1 nas demais.
- **A FRA-323 (fechadura) só entra com `FPP=2`**: as 8 linhas que ela tinha ganharam `(FPP=2)` na condição (antes entrava sempre e se somaria ao rolete).
- **`APX` (acabamento) NÃO foi criado:** a tabela só tem inox polido. Entra com os outros acabamentos, depois.
- **`RLT` não é perguntado:** fica no padrão 1710 até o vendedor dizer que é o robusto (`ESCOLHAS_DO_ITEM`).
- **Preço:** tabela FERRAGENS ALUMINIO da **Perfix** (9 puxadores GOLDEN 40x10 inox polido, unidade **PAR**), ligada à FERRAGENS da De Paula como
  4ª (não principal: o insumo desce na ordem); os roletes 1710 (R$ 111,45) e 4910 (R$ 394,26) numa tabela FERRAGENS ALUMINIO de **Diversos**.
- **Sem `TPX` dito**, os puxadores viram faltas nomeadas no cálculo, nunca preço estimado.
- **As pivotantes de PVC (DP-168/169/170) ainda não têm as variáveis.**

## O PVC leva as mesmas ferragens — dono do produto, 14/12/2026 (migração `20261214000300`)

"As ferragens do PVC são as mesmas do alumínio, na porta pivotante, rolete e puxador."

- **DP-168, DP-169 e DP-170** (motor Wolf PVC) ganharam `FPP`, `TPX` e `RLT` com as mesmas opções e padrões, e os mesmos insumos (rolete 1710/4910
  e os 9 puxadores Perfix, 1 par por folha).
- **A fechadura de cilindro Celsus (as linhas com `MF`) e o puxador genérico `PUXPIV` (`UP=1`) só entram com `FPP=2`.** Com rolete + puxador (o
  padrão), o vendedor não recebe a fechadura de cilindro nem o `PUXPIV`. Com `FPP=2`, `MF` continua escolhendo monoponto, multiponto ou sem fechadura.
- **O preço:** as tabelas do puxador (Perfix) e dos roletes (Diversos) passaram a "qualquer linha" (sem família), e a Perfix entrou na FERRAGENS do
  PVC da De Paula como 4ª (Celsus, De Toni e Diversos antes).
