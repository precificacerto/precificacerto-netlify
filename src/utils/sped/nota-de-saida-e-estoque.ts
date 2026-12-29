/**
 * A NOTA DE SAÍDA NÃO MOVE O ESTOQUE (decisão do dono do produto, 31/12/2026, que substitui o desenho do #648): "A nota não vai dar baixa na
 * saída, porque não existe esse produto pronto. O que dá baixa no estoque é somente em Pedidos, quando for marcado como finalizado: os
 * relatórios daquelas obras finalizadas são abatidos do estoque. Nota não faz abatimento nenhum do estoque."
 *  - a NF-e de saída importada no SPED (`sped_nota_saida`) serve à escrituração (C100/C190) e à apuração (E110/E520), e nada mais;
 *  - a única baixa é a finalização da produção em Pedidos (`estoque_finalizar_obra`, K230/K235).
 * A mesma frase da recusa mora no gatilho da migração 20261231000200 (as tabelas `estoque_saida*` recusam gravação).
 */
export const NOTA_DE_SAIDA_NAO_MOVE_O_ESTOQUE = 'a nota de saída não move o estoque (decisão do dono, 31/12/2026)'

/** A ajuda da tela Fiscal › SPED. */
export const AJUDA_DAS_SAIDAS_NO_ESTOQUE = 'As notas de saída servem à apuração; o estoque só baixa na finalização da produção em Pedidos.'
