/**
 * O QUE O BLOCO C PRECISA DO XML DA NF-e e o leitor do estoque (`src/utils/estoque/nfe.ts`) não devolve: o cadastro do emitente para o 0150
 * (IE, endereço, código do município), a modalidade do frete (`transp/modFrete`, o IND_FRT do C100) e a origem da mercadoria de cada item
 * (`imposto/ICMS/ICMSxx/orig`, o primeiro dígito do CST_ICMS) e a base do IPI (`imposto/IPI/IPITrib/vBC`, o VL_BC_IPI do E510). Lê o mesmo XML guardado (`nota_fiscal_xml`, migração 20261229000002) pelo mesmo
 * leitor seguro (sem DOCTYPE, sem ENTITY, com os limites). Campo ausente é nulo. Puro.
 */
import { filho, filhos, lerXml, textoEm } from '@/utils/estoque/xml-seguro'

export type ComplementoDaNfe = {
    emitente: { ie: string | null; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; codMun: string | null }
    modFrete: string | null
    /** A origem (0 a 8) de cada item, pelo nItem. */
    origemDoItem: Record<number, string | null>
    /** A base do IPI (IPITrib/vBC) de cada item, pelo nItem: o VL_BC_IPI do E510. */
    baseDoIpiDoItem: Record<number, number | null>
}

export function lerComplementoDaNfe(xml: string): ComplementoDaNfe | null {
    let raiz
    try { raiz = lerXml(xml) } catch { return null }
    const nfe = raiz.nome === 'nfeProc' ? filho(raiz, 'NFe') : raiz.nome === 'NFe' ? raiz : null
    const inf = filho(nfe, 'infNFe')
    if (!inf) return null
    const emit = filho(inf, 'emit')
    const end = filho(emit, 'enderEmit')
    const origemDoItem: Record<number, string | null> = {}
    const baseDoIpiDoItem: Record<number, number | null> = {}
    for (const det of filhos(inf, 'det')) {
        const n = Number(det.atributos.nItem)
        const icms = filho(filho(det, 'imposto'), 'ICMS')
        origemDoItem[n] = textoEm(icms?.filhos[0] ?? null, 'orig')
        const bc = textoEm(filho(filho(filho(det, 'imposto'), 'IPI'), 'IPITrib'), 'vBC')
        baseDoIpiDoItem[n] = bc !== null && /^\d{1,15}(\.\d{1,10})?$/.test(bc) ? Number(bc) : null
    }
    return {
        emitente: { ie: textoEm(emit, 'IE'), logradouro: textoEm(end, 'xLgr'), numero: textoEm(end, 'nro'), complemento: textoEm(end, 'xCpl'), bairro: textoEm(end, 'xBairro'), codMun: textoEm(end, 'cMun') },
        modFrete: textoEm(inf, 'transp/modFrete'),
        origemDoItem,
        baseDoIpiDoItem,
    }
}
