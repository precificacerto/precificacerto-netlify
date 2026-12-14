# As 96 tipologias de fora da carga Euro Door (#532), COM A LINHA de cada uma

**Correção de 14/12/2026.** A primeira versão desta lista não dizia a linha, e a leitura no WVetro procurou todas como `MINIMALISTA-…`.
Só 2 são Minimalista. **Procure cada código no WVetro DENTRO DA LINHA da coluna "Linha"**, com o código exatamente como está (ex.: `PC501` da
Linha 45 Euro Door — não `MINIMALISTA-PC501`). A leitura de 14/12 valeu para MINIMALISTA-PC200, MINIMALISTA-PC402 e as variáveis do PCP JUMBO.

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
| `JC233` | Linha 45 Euro Door | JANELA 03 FOLHAS DE CORRER, 01 PARA TELA COM PEITORIL FIXO | recusa no cálculo | a ler |
| `JCIF02` | Linha 45 Euro Door | JANELA INTEGRADA SIMPLES 02 FOLHAS DE CORRER + 01 PARA TELA COM PEITORIL FIXO COM TRAVESSA | recusa no cálculo | a ler |
| `JCIF03` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 03 FOLHAS DE CORRER, 01 PARA TELA COM PEITORIL FIXO | recusa no cálculo | a ler |
| `JCIF04` | Linha 45 Euro Door | JANELA INTEGRADA SIMPLES 02 FOLHAS DE CORRER COM PEITORIL FIXO | recusa no cálculo | a ler |
| `JCIF05` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 02 FOLHAS DE CORRER COM PEITORIL FIXO | recusa no cálculo | a ler |
| `JCIF06` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 04 FOLHAS DE CORRER COM PEITORIL FIXO SEM REFORÇO | recusa no cálculo | a ler |
| `JCT433` | Linha 45 Euro Door | JANELA 06 FOLHAS DE CORRER 02 PARA TELA COM PEITORIL FIXO | recusa no cálculo | a ler |
| `PCP JUMBO/VEZA` | PORTÃO CONTRA PESO | PCP | variável sem definição: HFOL, HMC, LFOL, LMC, LRV, T, TRAV | variáveis lidas em 14/12; faltam as fórmulas |
| `PCP JUMBO/VEZA CF` | PORTÃO CONTRA PESO | PCP | variável sem definição: HFOL, HMC, LFOL, LMC, LRV, T, TRAV | variáveis lidas em 14/12; faltam as fórmulas |
| `PCP JUMBO/VEZA CP` | PORTÃO CONTRA PESO | PCP | variável sem definição: HFOL, HMC, LFOL, LMC, LRV, T, TRAV | variáveis lidas em 14/12; faltam as fórmulas |
| `MINIMALISTA-PC200` | STRONG LINE MINIMALISTA | PC | variável sem definição: CR, MA | LIDA em 14/12 (CR, MA) |
| `PC501` | Linha 45 Euro Door | PORTA 05 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | a ler |
| `PC501CT` | Linha 45 Euro Door | PORTA 05 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | a ler |
| `PC200` | Linha 45 Euro Door | PORTA 02 FOLHAS DE CORRER | variável sem definição: CR, MA | a ler |
| `PC200CT` | Linha 45 Euro Door | PORTA 02 FOLHAS DE CORRER | variável sem definição: CR, MA | a ler |
| `PC230` | Linha 45 Euro Door | PORTA 02 FOLHAS DE CORRER COM BANDEIRA FIXA | variável sem definição: CR, MA | a ler |
| `PC301` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | a ler |
| `PC301CT` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | a ler |
| `PC401` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER | variável sem definição: CR, MA | a ler |
| `PC401CT` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER | variável sem definição: CR, MA | a ler |
| `PC403` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | a ler |
| `PC403CT` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | a ler |
| `PC600` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER | variável sem definição: CR, MA | a ler |
| `PC600CT` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER | variável sem definição: CR, MA | a ler |
| `PC604` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER PARA O MESMO LADO | variável sem definição: CR, MA | a ler |
| `PC604CT` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER PARA O MESMO LADO COM TRAVESSA | variável sem definição: CR, MA | a ler |
| `PC800` | Linha 45 Euro Door | PORTA 08 FOLHAS DE CORRER | variável sem definição: CR, MA | a ler |
| `PC800CT` | Linha 45 Euro Door | PORTA 08 FOLHAS DE CORRER | variável sem definição: CR, MA | a ler |
| `PCB432` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER COM BANDEIRA FIXA | variável sem definição: CR, MA | a ler |
| `PCBT433` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER 02 PARA TELA COM BANDEIRA FIXA | variável sem definição: CR, MA | a ler |
| `PCI403` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA | a ler |
| `PCI403CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA | a ler |
| `PCT405` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER 02 PARA TELA | variável sem definição: CR, MA | a ler |
| `PCT405CT` | Linha 45 Euro Door | PORTA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA | a ler |
| `MINIMALISTA-PC402` | STRONG LINE MINIMALISTA | PC | variável sem definição: MA | LIDA em 14/12 (MA; CR não existe) |
| `PCT503` | Linha 45 Euro Door | PORTA 05 FOLHAS DE CORRER PARA O MESMO LADO, + 01 PARA TELA | variável sem definição: MA | a ler |
| `PC202` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | a ler |
| `PC202CT` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | a ler |
| `PC232` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER 01 PARA TELA COM BANDEIRA FIXA | variável sem definição: MA | a ler |
| `PC402` | Linha 45 Euro Door | PORTA 04 FOLHAS 02 DE CORRER E 02 FIXAS | variável sem definição: MA | a ler |
| `PC402CT` | Linha 45 Euro Door | PORTA 04 FOLHAS 02 DE CORRER E 02 FIXAS | variável sem definição: MA | a ler |
| `PC603` | Linha 45 Euro Door | PORTA 06 FOLHAS, 04 DE CORRER E 02 FIXAS | variável sem definição: MA | a ler |
| `PC603CT` | Linha 45 Euro Door | PORTA 06 FOLHAS, 04 DE CORRER E 02 FIXAS | variável sem definição: MA | a ler |
| `PC803CT` | Linha 45 Euro Door | PORTA 08 FOLHAS, 06 DE CORRER E 02 FIXAS | variável sem definição: MA | a ler |
| `PCI200` | Linha 45 Euro Door | PORTA INTEGRADA SIMPLES 02 FOLHAS DE CORRER | variável sem definição: MA | a ler |
| `PCI200CT` | Linha 45 Euro Door | PORTA INTEGRADA SIMPLES 02 FOLHAS DE CORRER | variável sem definição: MA | a ler |
| `PCI201` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 02 FOLHAS DE CORRER | variável sem definição: MA | a ler |
| `PCI201CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 02 FOLHAS DE CORRER | variável sem definição: MA | a ler |
| `PCI202` | Linha 45 Euro Door | PORTA INTEGRADA SIMPLES 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | a ler |
| `PCI202CT` | Linha 45 Euro Door | PORTA INTEGRADA SIMPLES 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | a ler |
| `PCI203` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | a ler |
| `PCI203CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA | a ler |
| `PCI300` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 03 FOLHAS DE CORRER | variável sem definição: MA | a ler |
| `PCI300CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 03 FOLHAS DE CORRER | variável sem definição: MA | a ler |
| `PCI400` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 04 FOLHAS DE CORRER | variável sem definição: MA | a ler |
| `PCI400CT` | Linha 45 Euro Door | PORTA INTEGRADA DUPLA 04 FOLHAS DE CORRER | variável sem definição: MA | a ler |
| `PCT303` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER PARA O MESMO LADO + 01 PARA TELA | variável sem definição: MA | a ler |
| `PCT303CT` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER PARA O MESMO LADO, + 01 PARA TELA | variável sem definição: MA | a ler |
| `PCT403` | Linha 45 Euro Door | PORTA 04 FOLHAS DE CORRER PARA O MESMO LADO, + 01 PARA TELA | variável sem definição: MA | a ler |
| `PCT406` | Linha 45 Euro Door | PORTA 06 FOLHAS 02 DE CORRER 02 FIXAS 02 PARA TELA | variável sem definição: MA | a ler |
| `PCT406CT` | Linha 45 Euro Door | PORTA 06 FOLHAS, 02 DE CORRER 02 FIXAS 02 PARA TELA | variável sem definição: MA | a ler |
| `JC230` | Linha 45 Euro Door | JANELA 02 FOLHAS DE CORRER COM PEITORIL FIXO | variável sem definição: G | a ler |
| `JC232` | Linha 45 Euro Door | JANELA 03 FOLHAS DE CORRER, 01 PARA TELA COM PEITORIL FIXO | variável sem definição: G | a ler |
| `JC432` | Linha 45 Euro Door | JANELA 04 FOLHAS DE CORRER COM PEITORIL FIXO | variável sem definição: G | a ler |
| `JCP310` | Linha 45 Euro Door | JANELA 03 FOLHAS DE CORRER COM PEITORIL FIXO | variável sem definição: G | a ler |
| `JCP610` | Linha 45 Euro Door | JANELA 06 FOLHAS DE CORRER COM PEITORIL FIXO | variável sem definição: G | a ler |
| `JC231` | Linha 45 Euro Door | JANELA 02 FOLHAS DE CORRER COM PEITORIL FIXO SEM TRAVESSA | sem comprimento de teste para conferir | a ler |
| `JCI200` | Linha 45 Euro Door | JANELA INTEGRADA SIMPLES 02 FOLHAS DE CORRER | sem comprimento de teste para conferir | a ler |
| `JCI201` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 02 FOLHAS DE CORRER | sem comprimento de teste para conferir | a ler |
| `JCI202` | Linha 45 Euro Door | JANELA INTEGRADA SIMPLES 03 FOLHAS DE CORRER 01 PARA TELA | sem comprimento de teste para conferir | a ler |
| `JCI203` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 03 FOLHAS DE CORRER 01 PARA TELA | sem comprimento de teste para conferir | a ler |
| `JCI400` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 04 FOLHAS DE CORRER | sem comprimento de teste para conferir | a ler |
| `JCI401` | Linha 45 Euro Door | JANELA INTEGRADA DUPLA 06 FOLHAS DE CORRER 02 PARA TELA | sem comprimento de teste para conferir | a ler |
| `JCS200` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 02 FOLHAS DE CORRER | variável sem definição: NYL800, NYL900 | a ler |
| `JCS300` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 03 FOLHAS DE CORRER | variável sem definição: NYL800, NYL900 | a ler |
| `JCS400` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 04 FOLHAS DE CORRER | variável sem definição: NYL800, NYL900 | a ler |
| `JCST201` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: NYL800, NYL900 | a ler |
| `JCST401` | Linha 45 Euro Door | JANELA SANFONADA ITALIANA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: NYL800, NYL900 | a ler |
| `PCB310` | Linha 45 Euro Door | PORTA 03 FOLHAS DE CORRER COM BANDEIRA FIXA | variável sem definição: CR, G, MA | a ler |
| `PCS200` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 02 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | a ler |
| `PCS200CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 02 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | a ler |
| `PCS300` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 03 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | a ler |
| `PCS300CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 03 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | a ler |
| `PCS400` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 04 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | a ler |
| `PCS400CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 04 FOLHAS DE CORRER | variável sem definição: MA, NYL800, NYL900 | a ler |
| `PCST201` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA, NYL800, NYL900 | a ler |
| `PCST201CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 03 FOLHAS DE CORRER, 01 PARA TELA | variável sem definição: MA, NYL800, NYL900 | a ler |
| `PCST401` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA, NYL800, NYL900 | a ler |
| `PCST401CT` | Linha 45 Euro Door | PORTA SANFONADA ITALIANA 06 FOLHAS DE CORRER, 02 PARA TELA | variável sem definição: CR, MA, NYL800, NYL900 | a ler |

**Total: 96.**
