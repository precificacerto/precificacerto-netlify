# As 96 tipologias de fora da carga Euro Door (#532) e o que falta ler no WVetro

Medido em 14/12/2026 na conversão dos arquivos `Linha45_EuroDoor_com_formulas_5`, `Belissima_25_com_formulas_6`, `Bloco4..._com_formulas_6` e
`Pivotante_Minimalista_com_ferragens_4`. Uma tipologia só entra no motor quando reproduz a simulação do WVetro (perfis por código, quantidade e
comprimento ±1 mm; vidros; insumos) e calcula sem recusa em outras medidas.

**O que ler no WVetro, por grupo:**

- **variável sem definição**: abrir a tipologia, aba Variáveis, e trazer a linha de cada variável nomeada (descrição, padrão, opções com o valor de cada uma, condição). Para `NYL800`/`NYL900`, se forem insumos e não variáveis, trazer a regra (código, quantidade, condição).
- **sem comprimento de teste**: rodar a simulação numa medida (L × H) e trazer o relatório de corte (código, quantidade, comprimento).
- **perfis / vidro não batem** e **recusa no cálculo**: trazer o relatório de corte e o de vidros da simulação, com a medida usada.

| Grupo | Qtde | Tipologias |
|---|---:|---|
| perfis não batem com a simulação | 2 | BL40-JC203VZ, ACOPLE. PVN02 LBA |
| vidro não bate com a simulação | 4 | BL65-PCI201, BELMAX-204, BELMAX-200, ROMAX-200 |
| recusa no cálculo | 8 | ACOPLE. PVNRIPADO, JC233, JCIF02, JCIF03, JCIF04, JCIF05, JCIF06, JCT433 |
| variável sem definição: HFOL, HMC, LFOL, LMC, LRV, T, TRAV | 3 | PCP JUMBO/VEZA, PCP JUMBO/VEZA CF, PCP JUMBO/VEZA CP |
| variável sem definição: CR, MA | 24 | MINIMALISTA-PC200, PC501, PC501CT, PC200, PC200CT, PC230, PC301, PC301CT, PC401, PC401CT, PC403, PC403CT, PC600, PC600CT, PC604, PC604CT, PC800, PC800CT, PCB432, PCBT433, PCI403, PCI403CT, PCT405, PCT405CT |
| variável sem definição: MA | 27 | MINIMALISTA-PC402, PCT503, PC202, PC202CT, PC232, PC402, PC402CT, PC603, PC603CT, PC803CT, PCI200, PCI200CT, PCI201, PCI201CT, PCI202, PCI202CT, PCI203, PCI203CT, PCI300, PCI300CT, PCI400, PCI400CT, PCT303, PCT303CT, PCT403, PCT406, PCT406CT |
| variável sem definição: G | 5 | JC230, JC232, JC432, JCP310, JCP610 |
| sem comprimento de teste para conferir | 7 | JC231, JCI200, JCI201, JCI202, JCI203, JCI400, JCI401 |
| variável sem definição: NYL800, NYL900 | 5 | JCS200, JCS300, JCS400, JCST201, JCST401 |
| variável sem definição: CR, G, MA | 1 | PCB310 |
| variável sem definição: MA, NYL800, NYL900 | 8 | PCS200, PCS200CT, PCS300, PCS300CT, PCS400, PCS400CT, PCST201, PCST201CT |
| variável sem definição: CR, MA, NYL800, NYL900 | 2 | PCST401, PCST401CT |
| **total** | **96** | |

## Códigos da Euro Door ainda sem preço (depois da `20261214000200`)

- **Esperando a decisão da embalagem** (o preço do WVetro é da unidade ou do pacote?): CAL-19528 (natural 6,70 / preto 2,33), DRE-450 ("2 UN", 6,48), SUP-650P ("6UN", 4,90); e fora do motor de hoje: CON-320 e CON-321 ("10 UN"), TAM-017 e TAM-018 ("20 UNI").
- **Não estavam na planilha**: BAT-050, CNX-200, ESQ-201, GUI-880, GUI-900, RAL-250, TMP-101.
