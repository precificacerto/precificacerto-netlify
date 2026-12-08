/**
 * A largura dos painéis laterais (Drawer) das telas de Estoque, Produtos e Compras (dono do produto, 03/12/2026): "pode abrir a
 * totalidade da tela do sistema, apresentando somente o menu do lado na borda esquerda". No celular, a tela inteira.
 */
export function larguraDoPainel(): string {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return '100vw'
    return 'calc(100vw - var(--sidebar-width, 230px))'
}
