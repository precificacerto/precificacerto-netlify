/**
 * PORTA INTERNA — A MEDIDA PADRÃO É REGRA INVIOLÁVEL (dono do produto, 04/12/2026; reafirmada em 05/12/2026: "quando falar de porta interna, é regra, é o padrão").
 * Até 800 mm de largura por 2100 mm de altura, marco padrão, sem adicional. Gravada com a obs abaixo; o agente NUNCA pergunta a medida da porta interna.
 * Fora do padrão só quando o vendedor informa (marco acima de 185 mm ou altura acima de 2150 mm = adicional da MJ, que o motor calcula).
 */
export const MEDIDA_PADRAO_DA_PORTA_INTERNA = { largura_mm: 800, altura_mm: 2100, obs: 'medida padrão (confirmar na medição)' } as const

type DonaDaTipologia = { familia: string; formato?: string | null }
type ItemComPortaInterna = { tipologia: string | null; largura_mm: number | null; altura_mm: number | null; obs?: string | null; familia?: string | null }

/**
 * A MEDIDA PADRÃO DA PORTA INTERNA NUM ITEM JÁ GRAVADO (regra inviolável, PO, 05/12/2026): o "Atualize o levantamento N" relê os itens que já estão no
 * banco, e uma porta interna sem medida recebe 800 × 2100 com a obs, em vez de virar pergunta. Só PI- de formato REVENDA; o lado que o vendedor disse fica.
 * Devolve o que mudou (vazio = nada a fazer), sem tocar no item: quem chama grava e aplica.
 */
export function medidaPadraoDoItemGravado(item: ItemComPortaInterna, donasDoCodigo: (tipologia: string) => readonly DonaDaTipologia[]):
    { largura_mm: number; altura_mm: number; obs: string; ladosPreenchidos: Array<'largura_mm' | 'altura_mm'> } | null {
    if (item.tipologia === null || !item.tipologia.startsWith('PI-') || (item.largura_mm !== null && item.altura_mm !== null)) return null
    const donas = donasDoCodigo(item.tipologia)
    const dona = typeof item.familia === 'string' ? donas.filter((o) => o.familia === item.familia) : donas
    if (dona.length === 0 || !dona.every((o) => o.formato === 'REVENDA')) return null
    const ladosPreenchidos: Array<'largura_mm' | 'altura_mm'> = []
    if (item.largura_mm === null) ladosPreenchidos.push('largura_mm')
    if (item.altura_mm === null) ladosPreenchidos.push('altura_mm')
    const obs = [item.obs, MEDIDA_PADRAO_DA_PORTA_INTERNA.obs].filter((x): x is string => typeof x === 'string' && x.trim() !== '' && !x.includes(MEDIDA_PADRAO_DA_PORTA_INTERNA.obs))
        .concat(MEDIDA_PADRAO_DA_PORTA_INTERNA.obs).join(' · ')
    return { largura_mm: item.largura_mm ?? MEDIDA_PADRAO_DA_PORTA_INTERNA.largura_mm, altura_mm: item.altura_mm ?? MEDIDA_PADRAO_DA_PORTA_INTERNA.altura_mm, obs, ladosPreenchidos }
}
