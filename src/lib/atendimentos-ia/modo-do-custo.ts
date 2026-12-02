/** O modo de custo do perfil, como o usuário o lê (pedido 0107): módulo puro, servido à tela, ao PDF e à conversa. */
/**
 * Os DOIS nomes do modo de custo do perfil (dono do produto, 02/12/2026, pedido 0107): só eles aparecem ao usuário, em todo lugar. Os nomes
 * internos do banco (`consumo_do_item`/`SEM`, `pedido_total`/`COM`) ficam.
 */
export const PELO_CONSUMO = 'Pelo consumo' as const
export const PELA_BARRA_INTEIRA = 'Pela barra inteira' as const
export type RotuloDoModo = typeof PELO_CONSUMO | typeof PELA_BARRA_INTEIRA
/** A linha explicativa de cada modo, como o dono do produto a escreveu. */
export const EXPLICACAO_DO_MODO: Readonly<Record<RotuloDoModo, string>> = {
    [PELO_CONSUMO]: 'Cobra só o perfil consumido nas peças. A sobra volta ao estoque.',
    [PELA_BARRA_INTEIRA]: 'Cobra todas as barras compradas para o pedido, com a sobra.',
}
/** O rótulo do modo do orçamento: só dois, e o padrão é PELO CONSUMO (sempre o menor valor). */
export const modoDoOrcamento = (origem: string | null | undefined): RotuloDoModo => (origem === 'pedido_total' ? PELA_BARRA_INTEIRA : PELO_CONSUMO)
