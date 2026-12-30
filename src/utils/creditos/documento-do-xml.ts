/**
 * O DOCUMENTO DA DESPESA LIDO DO XML (dono do produto, 28/12/2026: "enviar um XML de NF-e, NFS-e, NF3e ou NFCom, se o parse for viável com
 * segurança; se não for, aceite PDF ou imagem como anexo e o lançamento manual dos valores"). Puro, no servidor.
 *
 *  - NF-e (modelo 55): lida pelo MESMO leitor do estoque (`lerNfe`, sobre o leitor seguro `xml-seguro.ts`: sem DOCTYPE/ENTITY, limite de
 *    tamanho, profundidade e elementos). Daqui saem a identificação (chave, número, série, emitente, emissão, total) e a SUGESTÃO de crédito de
 *    ICMS (a soma dos destacados dos itens cujo CST admite crédito, `cstIcmsGeraCredito`), CBS e IBS (os destacados: o crédito deles se
 *    condiciona à liquidação, não ao CST de ICMS). O IS só informa. A sugestão é conferida pelo usuário e pela matriz (regime × destinação).
 *  - PIS e COFINS NÃO são sugeridos pelo destacado (dono do produto, 30/12/2026): o vPIS/vCOFINS é o débito do fornecedor. Saem daqui as
 *    AQUISIÇÕES de cada item (a base do comprador e o CST de saída do fornecedor), e o servidor calcula o crédito pela regra do comprador
 *    (`creditoPisCofinsDaDespesa`, a mesma função da nota de material). Até 30/12/2026 a sugestão somava o vPIS/vCOFINS.
 *  - NFS-e, NF3e e NFCom: o leiaute de cada um não foi conferido contra um arquivo real nesta rodada. Ler os valores sem essa conferência seria
 *    aproximar (`faltou-dado-recusa-nomeada.md`): o XML é recusado com o nome do documento, e o caminho é o anexo (PDF ou imagem) com os
 *    valores informados à mão.
 */
import { lerNfe } from '@/utils/estoque/nfe'
import { lerXml, XmlRecusado } from '@/utils/estoque/xml-seguro'
import { cstIcmsGeraCredito } from '@/utils/custo-liquido-do-item'
import { basePisCofinsDaAquisicao } from './credito-pis-cofins'
import type { AquisicaoDaDespesa, CreditosInformados } from './credito-da-despesa'

export type DocumentoLido = {
    tipo: 'NFE'; chave: string; numero: string; serie: string; emitenteCnpj: string; emitenteNome: string; emitidaEm: string; valorTotal: number | null
    /** A sugestão de crédito de ICMS, CBS e IBS (só os que têm valor); o usuário confere antes de salvar. PIS e COFINS não: são calculados. */
    sugestao: CreditosInformados
    /** Por item: a base do crédito de PIS/COFINS do comprador e o CST de saída do fornecedor (o que veda). */
    aquisicoesPisCofins: AquisicaoDaDespesa[]
    /** O IS destacado: não credita (é custo), só informa. Nulo = a nota não destaca. */
    isDestacado: number | null
    /** O destinatário da nota (o CNPJ da empresa, quando a nota é dela). */
    destinatarioCnpj: string | null
}

const NOMES_DE_OUTROS: Readonly<Record<string, string>> = {
    NF3e: 'NF3e (energia elétrica)', nf3eProc: 'NF3e (energia elétrica)', NFCom: 'NFCom (telecomunicação)', nfcomProc: 'NFCom (telecomunicação)',
    NFSe: 'NFS-e', CompNfse: 'NFS-e', ConsultarNfseResposta: 'NFS-e', GerarNfseResposta: 'NFS-e',
}
export const CAMINHO_DO_ANEXO = 'anexe o PDF ou a imagem do documento e informe os valores à mão'

const c2 = (v: number) => Math.round(v * 100) / 100

export function lerDocumentoDoXml(xml: string): { ok: true; documento: DocumentoLido } | { ok: false; motivo: string } {
    let raiz: string
    try { raiz = lerXml(xml).nome } catch (e) {
        return { ok: false, motivo: e instanceof XmlRecusado ? `XML recusado: ${e.message}` : 'XML ilegível' }
    }
    const outro = NOMES_DE_OUTROS[raiz]
    if (outro) return { ok: false, motivo: `O XML de ${outro} ainda não é lido aqui (o leiaute não foi conferido com um arquivo real): ${CAMINHO_DO_ANEXO}.` }
    const l = lerNfe(xml)
    if ('motivo' in l) return { ok: false, motivo: `${l.motivo}. Se não for NF-e, ${CAMINHO_DO_ANEXO}.` }
    const n = l.nota
    let icms = 0; let cbs = 0; let ibs = 0; let is: number | null = null
    const aquisicoesPisCofins: AquisicaoDaDespesa[] = []
    for (const it of n.itens) {
        const t = it.tributos
        const icmsOk = t.icmsCst ? cstIcmsGeraCredito(t.icmsCst) !== false : true
        if (icmsOk) icms += t.icmsCsosn ? t.icmsCreditoSimples ?? 0 : t.icmsValor ?? 0
        aquisicoesPisCofins.push({
            base: c2(basePisCofinsDaAquisicao({ valorDaMercadoria: it.valorProduto, desconto: it.desconto, frete: it.frete, seguro: it.seguro, outras: it.outras,
                icmsDestacado: t.icmsCsosn ? null : t.icmsValor })),
            cstPis: t.pisCst, cstCofins: t.cofinsCst,
        })
        cbs += t.cbsValor ?? 0
        ibs += t.ibsValor ?? 0
        if (t.isValor !== null) is = c2((is ?? 0) + t.isValor)
    }
    const sugestao: CreditosInformados = {}
    for (const [k, v] of [['ICMS', icms], ['CBS', cbs], ['IBS', ibs]] as const) if (c2(v) > 0) sugestao[k] = c2(v)
    return {
        ok: true,
        documento: {
            tipo: 'NFE', chave: n.chave, numero: n.numero, serie: n.serie, emitenteCnpj: n.emitente.cnpj, emitenteNome: n.emitente.nome, emitidaEm: n.emitidaEm,
            valorTotal: n.valorTotal, sugestao, aquisicoesPisCofins, isDestacado: is, destinatarioCnpj: n.destinatario.cnpj,
        },
    }
}
