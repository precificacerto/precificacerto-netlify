# As 96 tipologias de fora da carga Euro Door (#532), COM A LINHA de cada uma

**Correção de 14/12/2026.** A primeira versão desta lista não dizia a linha, e a leitura no WVetro procurou todas como `MINIMALISTA-…`.
Só 2 são Minimalista. **Procure cada código no WVetro DENTRO DA LINHA da coluna "Linha"**, com o código exatamente como está (ex.: `PC501` da
Linha 45 Euro Door — não `MINIMALISTA-PC501`). A leitura de 14/12 valeu para MINIMALISTA-PC200, MINIMALISTA-PC402 e as variáveis do PCP JUMBO.

**Atualização de 15/12/2026 — 83 entraram** (migrações `20261215000100` a `20261215000600`, 6 lotes), com a leitura do WVetro de 14/12/2026
(Linha VEZA | EURODOOR, 104 tipologias): CR, MA, NYL800 e NYL900 não existem na Euro Door (as linhas de insumo com CR/MA na condição saíram; NYL-800 e
NYL-900 viram falta nomeada no cálculo); nas 6 em que o arquivo punha as opções do reforço no P (JC230, JC232, JC432, JCP310, JCP610, PCB310), elas
são o G e o P é a altura digitada. Cada uma reproduz (±1 mm) o comprimento de cada perfil do teste do WVetro na medida deduzida. Pendência do
WVetro: na PCT406 o PAR4265N tem a condição `(PVV-0)` (na PCT406CT, `(PVV=0)`): corrigida para `(PVV=0)` pela migração `20261215000700` (dono do produto, 15/12/2026).

**O que ler, por grupo:** variável sem definição → a linha de cada variável nomeada (descrição, padrão, opções com o valor, condição); NYL800/NYL900
→ se forem insumos, a regra (código, quantidade, condição); sem comprimento de teste, perfis/vidro não batem, recusa no cálculo → o relatório de
corte e o de vidros de uma simulação, com a medida usada; PCP JUMBO → as fórmulas HFOL, HMC, LFOL, LMC, LRV, T e TRAV (o motor as cita).

| Código | Linha (no WVetro) | Grupo | O que falta | Situação |
|---|---|---|---|---|
| `BL40-JC203VZ` | BELÍSSIMA 40 | JC | perfis não batem com a simulação | a ler |
| `ACOPLE. PVN02 LBA` | ACOPLE | ACOPLE | perfis não batem com a simulação | a ler |
| `BL65-PCI201` | BELÍSSIMA 65 | PCI | vidro não bate com a simulação | a ler |
| `BELMAX-204` | MAXIM-AR |  | vidro não bate com a simulação | a ler |
| `BELMAX-200` | MAXIM-AR |  | vidro não bate com a simulação | a ler |
| `ROMAX-200` | MAXIM-AR |  | vidro não bate com a simulação | a ler |
| `ACOPLE. PVNRIPADO` | ACOPLE | ACOPLE | recusa no cálculo | a ler |
| `JC233` | Linha 45 Euro Door | JANELA 03 FOLHAS DE CORRER, 01 PARA TELA COM PEITORIL FIXO | recusa no cálculo | **ENTROU** (lote 1, migração 2026121500100) |
| `JCIF02` | Linha 45 Euro Door | JANELA INTEGRADA SIMPLES 02 FOLHAS DE CORRER + 01 PARA TELA COM PEITORIL FIXO COM TRAVESSA | recusa no cálculo | **ENTROU** (lote 1, migração 2026121500100) |
| `JCIF03` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 03 FOLHAS DE CORRER, 01 PARA TELA COM PEITORIL FIXO | recusa no cálculo | **ENTROU** (lote 1, migração 2026121500100) |
| `JCIF04` | Linha 45 Euro Door | JANELA INTEGRADA SIMPLES 02 FOLHAS DE CORRER COM PEITORIL FIXO | recusa no cálculo | **ENTROU** (lote 1, migração 2026121500100) |
| `JCIF05` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 02 FOLHAS DE CORRER COM PEITORIL FIXO | recusa no cálculo | **ENTROU** (lote 2, migração 2026121500200) |
| `JCIF06` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 04 FOLHAS DE CORRER COM PEITORIL FIXO SEM REFORÇO | recusa no cálculo | **ENTROU** (lote 2, migração 2026121500200) |
| `JCT433` | Linha 45 Euro Door | JANELA 06 FOLHAS DE CORRER 02 PARA TELA COM PEITORIL FIXO | recusa no cálculo | **ENTROU** (lote 2, migração 2026121500200) |
| `PCP JUMBO/VEZA` | PORTÃO CONTRA PESO | PCP | variável sem definição: HFOL, HMC, LFOL, LMC, LRV, T, TRAV | variáveis lidas em 14/12; faltam as fórmulas |
| `PCP JUMBO/VEZA CF` | PORTÃO CONTRA PESO | PCP | variável sem definição: HFOL, HMC, LFOL, LMC, LRV, T, TRAV | variáveis lidas em 14/12; faltam as fórmulas |
| `PCP JUMBO/VEZA CP` | PORTÃO CONTRA PESO | PCP | variável sem definição: HFOL, HMC, LFOL, LMC, LRV, T, TRAV | variáveis lidas em 14/12; faltam as fórmulas |
| `MINIMALISTA-PC200` | STRONG LINE MINIMALISTA | PC | variável sem definição: CR, MA | LIDA em 14/12 (CR, MA) |
| `PC501` | Linha 45 Euro Door | PORTA 05 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC501CT` | Linha 45 Euro Door | PORTA 05 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC200` | Linha 45 Euro Door | PORTA 02 FOLHAS DE CORRER | variável sem definição: CR, MA | **ENTROU** (lote 2, migração 2026121500200) |
| `PC200CT` | Linha 45 Euro Door | PORTA 02 FOLHAS DE CORRER | variável sem definição: CR, MA | **ENTROU** (lote 2, migração 2026121500200) |
| `PC230` | Linha 45 Euro Door | PORTA 02 FOLHAS DE CORRER COM BANDEIRA FIXA | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC301` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC301CT` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC401` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC401CT` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC403` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC403CT` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC600` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC600CT` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC604` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC604CT` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER PARA O MESMO LADO COM TRAVESSA | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC800` | Linha 45 Euro Door | PORTA 08 FOLHAS DE CORRER | variável sem definição: CR, MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC800CT` | Linha 45 Euro Door | PORTA 08 FOLHAS DE CORRER | variável sem definição: CR, MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCB432` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER COM BANDEIRA FIXA | variável sem definição: CR, MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCBT433` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER 02 PARA TELA COM BANDEIRA FIXA | variável sem definição: CR, MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI403` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA | **ENTROU** (lote 5, migração 2026121500500) |
| `PCI403CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA | fora: o arquivo não traz comprimento de teste para conferir |
| `PCT405` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER 02 PARA TELA | variável sem definição: CR, MA | **ENTROU** (lote 6, migração 2026121500600) |
| `PCT405CT` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA | **ENTROU** (lote 6, migração 2026121500600) |
| `MINIMALISTA-PC402` | STRONG LINE MINIMALISTA | PC | variável sem definição: MA | LIDA em 14/12 (MA; CR não existe) |
| `PCT503` | Linha 45 Euro Door | PORTA 05 FOLHAS DE CORRER PARA O MESMO LADO, + 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 6, migração 2026121500600) |
| `PC202` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 2, migração 2026121500200) |
| `PC202CT` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 2, migração 2026121500200) |
| `PC232` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER 01 PARA TELA COM BANDEIRA FIXA | variável sem definição: MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC402` | Linha 45 Euro Door | PORTA 04 FOLHAS 02 DE CORRER E 02 FIXAS | variável sem definição: MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC402CT` | Linha 45 Euro Door | PORTA 04 FOLHAS 02 DE CORRER E 02 FIXAS | variável sem definição: MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC603` | Linha 45 Euro Door | PORTA 06 FOLHAS, 04 DE CORRER E 02 FIXAS | variável sem definição: MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC603CT` | Linha 45 Euro Door | PORTA 06 FOLHAS, 04 DE CORRER E 02 FIXAS | variável sem definição: MA | **ENTROU** (lote 3, migração 2026121500300) |
| `PC803CT` | Linha 45 Euro Door | PORTA 08 FOLHAS, 06 DE CORRER E 02 FIXAS | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI200` | Linha 45 Euro Door | PORTA INTEGRADA SIMPLES 02 FOLHAS DE CORRER | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI200CT` | Linha 45 Euro Door | PORTA INTEGRADA SIMPLES 02 FOLHAS DE CORRER | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI201` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 02 FOLHAS DE CORRER | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI201CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 02 FOLHAS DE CORRER | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI202` | Linha 45 Euro Door | PORTA INTEGRADA SIMPLES 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI202CT` | Linha 45 Euro Door | PORTA INTEGRADA SIMPLES 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI203` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI203CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI300` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 03 FOLHAS DE CORRER | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI300CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 03 FOLHAS DE CORRER | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI400` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 04 FOLHAS DE CORRER | variável sem definição: MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCI400CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 04 FOLHAS DE CORRER | variável sem definição: MA | **ENTROU** (lote 5, migração 2026121500500) |
| `PCT303` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER PARA O MESMO LADO + 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 6, migração 2026121500600) |
| `PCT303CT` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER PARA O MESMO LADO, + 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 6, migração 2026121500600) |
| `PCT403` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER PARA O MESMO LADO, + 01 PARA TELA | variável sem definição: MA | **ENTROU** (lote 6, migração 2026121500600) |
| `PCT406` | Linha 45 Euro Door | PORTA 06 FOLHAS 02 DE CORRER 02 FIXAS 02 PARA TELA | variável sem definição: MA | **ENTROU** (lote 6, migração 2026121500600) |
| `PCT406CT` | Linha 45 Euro Door | PORTA 06 FOLHAS, 02 DE CORRER 02 FIXAS 02 PARA TELA | variável sem definição: MA | **ENTROU** (lote 6, migração 2026121500600) |
| `JC230` | Linha 45 Euro Door | JANELA 02 FOLHAS DE CORRER COM PEITORIL FIXO | variável sem definição: G | **ENTROU** (lote 1, migração 2026121500100) |
| `JC232` | Linha 45 Euro Door | JANELA 03 FOLHAS DE CORRER, 01 PARA TELA COM PEITORIL FIXO | variável sem definição: G | **ENTROU** (lote 1, migração 2026121500100) |
| `JC432` | Linha 45 Euro Door | JANELA 04 FOLHAS DE CORRER COM PEITORIL FIXO | variável sem definição: G | **ENTROU** (lote 1, migração 2026121500100) |
| `JCP310` | Linha 45 Euro Door | JANELA 03 FOLHAS DE CORRER COM PEITORIL FIXO | variável sem definição: G | **ENTROU** (lote 2, migração 2026121500200) |
| `JCP610` | Linha 45 Euro Door | JANELA 06 FOLHAS DE CORRER COM PEITORIL FIXO | variável sem definição: G | **ENTROU** (lote 2, migração 2026121500200) |
| `JC231` | Linha 45 Euro Door | JANELA 02 FOLHAS DE CORRER COM PEITORIL FIXO SEM TRAVESSA | sem comprimento de teste para conferir | **ENTROU** (lote 1, migração 2026121500100) |
| `JCI200` | Linha 45 Euro Door | JANELA INTEGRADA SIMPLES 02 FOLHAS DE CORRER | sem comprimento de teste para conferir | **ENTROU** (lote 1, migração 2026121500100) |
| `JCI201` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 02 FOLHAS DE CORRER | sem comprimento de teste para conferir | **ENTROU** (lote 1, migração 2026121500100) |
| `JCI202` | Linha 45 Euro Door | JANELA INTEGRADA SIMPLES 03 FOLHAS DE CORRER 01 PARA TELA | sem comprimento de teste para conferir | **ENTROU** (lote 1, migração 2026121500100) |
| `JCI203` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 03 FOLHAS DE CORRER 01 PARA TELA | sem comprimento de teste para conferir | **ENTROU** (lote 1, migração 2026121500100) |
| `JCI400` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 04 FOLHAS DE CORRER | sem comprimento de teste para conferir | **ENTROU** (lote 1, migração 2026121500100) |
| `JCI401` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 06 FOLHAS DE CORRER 02 PARA TELA | sem comprimento de teste para conferir | **ENTROU** (lote 1, migração 2026121500100) |
| `JCS200` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 02 FOLHAS DE CORRER | variável sem definição: NYL800, NYL900 | **ENTROU** (lote 2, migração 2026121500200) |
| `JCS300` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 03 FOLHAS DE CORRER | variável sem definição: NYL800, NYL900 | **ENTROU** (lote 2, migração 2026121500200) |
| `JCS400` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 04 FOLHAS DE CORRER | variável sem definição: NYL800, NYL900 | **ENTROU** (lote 2, migração 2026121500200) |
| `JCST201` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: NYL800, NYL900 | **ENTROU** (lote 2, migração 2026121500200) |
| `JCST401` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: NYL800, NYL900 | **ENTROU** (lote 2, migração 2026121500200) |
| `PCB310` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER COM BANDEIRA FIXA | variável sem definição: CR, G, MA | **ENTROU** (lote 4, migração 2026121500400) |
| `PCS200` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 02 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | **ENTROU** (lote 5, migração 2026121500500) |
| `PCS200CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 02 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | **ENTROU** (lote 5, migração 2026121500500) |
| `PCS300` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 03 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | **ENTROU** (lote 5, migração 2026121500500) |
| `PCS300CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 03 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | **ENTROU** (lote 5, migração 2026121500500) |
| `PCS400` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 04 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | **ENTROU** (lote 5, migração 2026121500500) |
| `PCS400CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 04 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | **ENTROU** (lote 5, migração 2026121500500) |
| `PCST201` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA, NYL800, NYL900 | **ENTROU** (lote 5, migração 2026121500500) |
| `PCST201CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA, NYL800, NYL900 | **ENTROU** (lote 5, migração 2026121500500) |
| `PCST401` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA, NYL800, NYL900 | **ENTROU** (lote 6, migração 2026121500600) |
| `PCST401CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA, NYL800, NYL900 | **ENTROU** (lote 6, migração 2026121500600) |

**Total: 96.**
