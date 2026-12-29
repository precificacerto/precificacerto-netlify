/**
 * A RECUSA DO MÊS FECHADO (migração 20261229000100): o gatilho do estoque recusa, com 22023 e o texto 'mes fechado: ...' (ASCII no corpo da
 * função), todo movimento com data num mês fechado ou antes do último fechado. Aqui o texto ganha a acentuação de volta para a tela — o mesmo
 * para a nota, o ajuste, a pendência e a finalização da obra.
 */
export const ehMesFechado = (mensagem: string | null | undefined) => (mensagem ?? '').startsWith('mes fechado:')

export function traduzirMesFechado(mensagem: string): string {
    return mensagem.replace(/^mes fechado: o movimento de (\S+) cai no estoque fechado ate (\S+); reabra o mes \(administrador, com o motivo\) antes de lancar$/,
        'Mês fechado: o lançamento de $1 cai no estoque fechado até $2. Reabra o mês (administrador, com o motivo) antes de lançar.')
}
