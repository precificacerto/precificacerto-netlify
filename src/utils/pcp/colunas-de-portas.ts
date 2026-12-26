/**
 * AS COLUNAS DE PORTAS do quadro (dono do produto, 26/12/2026): "ali está escrito portas, mas eu preciso saber se aquele pedido tem portas
 * internas, se é portas em ACM, se é portão de garagem [...] pode manter portão de garagem, porque são coisas que existem nas obras."
 *
 * O catálogo de categorias é GLOBAL (`orcamentista_categoria_catalogo`) e tem UMA categoria "Porta" (PORTA): ele não muda aqui. O quadro EXIBE a
 * categoria PORTA em três colunas, pela FAMÍLIA da precificação I.A. de onde o material veio:
 *  - PORTA_INTERNA ("Portas internas"): as famílias de porta interna MEDIDAS no catálogo de famílias em 26/12/2026 — PORTA_INTERNA_MJ e
 *    PORTA_INTERNA_NV (os motores "Porta Interna MJ v1" e "Porta Interna NV v1");
 *  - PORTA_ACM ("Portas em ACM") e PORTAO_GARAGEM ("Portão de garagem"): NENHUMA família existe hoje (medido em 26/12/2026). As colunas aparecem
 *    sempre ("—" quando a obra não tem); a família entra nesta lista quando for criada no catálogo — não se adivinha pelo nome.
 * Porta de família fora da lista não é posta em coluna nenhuma: a célula diz "Porta sem tipo: FAMÍLIA" (`faltou-dado-recusa-nomeada`).
 *
 * As chaves das colunas seguem a forma da `categoria_chave` de `pcp_prazo_categoria` e `pcp_pedido_de_compra` (`^[A-Z][A-Z0-9_]{0,39}$`, sem FK
 * para o catálogo): os prazos e os pedidos gravam por coluna.
 */
export const CATEGORIA_PORTA = 'PORTA'
/** O rótulo e o rótulo CURTO da folha impressa (as três abreviadas pela regra comum dariam "Port." nas três: ambíguo). */
export const COLUNAS_DE_PORTA = [
    { chave: 'PORTA_INTERNA', rotulo: 'Portas internas', curto: 'P. int.' },
    { chave: 'PORTA_ACM', rotulo: 'Portas em ACM', curto: 'P. ACM' },
    { chave: 'PORTAO_GARAGEM', rotulo: 'Portão de garagem', curto: 'Portão' },
] as const
/** O rótulo curto de uma coluna de porta; nulo nas outras (a tela abrevia pela regra comum). */
export const rotuloCurtoDaPorta = (chave: string): string | null => COLUNAS_DE_PORTA.find((c) => c.chave === chave)?.curto ?? null
export type ColunaDePorta = (typeof COLUNAS_DE_PORTA)[number]['chave']
export const FAMILIAS_DA_COLUNA_DE_PORTA: Readonly<Record<ColunaDePorta, readonly string[]>> = {
    PORTA_INTERNA: ['PORTA_INTERNA_MJ', 'PORTA_INTERNA_NV'],
    PORTA_ACM: [],
    PORTAO_GARAGEM: [],
}

export const ehColunaDePorta = (chave: string): chave is ColunaDePorta => COLUNAS_DE_PORTA.some((c) => c.chave === chave)

/** A coluna de porta da família (a chave crua, sem normalizar); nula quando a família não está em nenhuma lista. */
export function colunaDaPorta(familia: string | null): ColunaDePorta | null {
    if (familia === null) return null
    for (const c of COLUNAS_DE_PORTA) if (FAMILIAS_DA_COLUNA_DE_PORTA[c.chave].includes(familia)) return c.chave
    return null
}

/** A coluna do quadro de um material: a própria categoria; na PORTA, a coluna da família — ou a recusa nomeada. */
export function colunaDeExibicao(categoria: string, familia: string | null): { coluna: string; recusa?: undefined } | { recusa: string; coluna?: undefined } {
    if (categoria !== CATEGORIA_PORTA) return { coluna: categoria }
    const coluna = colunaDaPorta(familia)
    return coluna ? { coluna } : { recusa: `Porta sem tipo: ${familia ?? 'sem família'}` }
}

/** A categoria do catálogo de uma coluna do quadro: as três de porta são a PORTA; as outras, elas mesmas. */
export const categoriaDoCatalogo = (coluna: string): string => (ehColunaDePorta(coluna) ? CATEGORIA_PORTA : coluna)

/** As categorias do quadro: o catálogo, na ordem, com a PORTA trocada pelas três colunas de porta (na posição dela, com o uso dela). */
export function categoriasDeExibicao<T extends { chave: string; rotulo: string; ordem: number; usada: boolean }>(catalogo: readonly T[]): T[] {
    return catalogo.flatMap((c) => (c.chave === CATEGORIA_PORTA ? COLUNAS_DE_PORTA.map((p) => ({ ...c, chave: p.chave, rotulo: p.rotulo })) : [c]))
}
