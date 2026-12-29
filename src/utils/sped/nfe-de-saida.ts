/**
 * A NF-e DE SAÍDA da própria empresa, lida do XML (dono do produto, 30/12/2026: "a apuração só é verdadeira com as notas de saída"; o sistema
 * não emite NF-e, e a empresa emite em outro emissor e importa o XML aqui). Puro. Usa o MESMO leitor seguro do estoque (`lerNfe`, sem DOCTYPE,
 * sem ENTITY, com os limites) e relê o XML para o que o Bloco C de saída pede e o estoque não lê: o tipo (tpNF), a finalidade (finNFe), a data
 * de saída, o destinatário (o 0150), a modalidade do frete, e por item a origem, a base e a alíquota do ICMS, o ST, o IPI e o FCP.
 *
 * Só entra (`lerNotaDeSaida`): NF-e modelo 55 AUTORIZADA (nfeProc com cStat 100 ou 150), de SAÍDA (tpNF = 1), cujo EMITENTE é a própria empresa
 * (o CNPJ do tenant; Guia 3.2.5, C100 campo 03: "emissão própria somente os documentos emitidos pelo estabelecimento informante"). A nota de
 * outro emitente é recusada com o nome. Campo ausente é nulo, nunca zero (`ausente-vs-falso.md`).
 */
import { lerNfe, type NotaFiscalLida } from '@/utils/estoque/nfe'
import { filho, filhos, lerXml, textoEm, type ElementoXml } from '@/utils/estoque/xml-seguro'

export type ItemDaSaida = {
    numero: number
    descricao: string
    cfop: string | null
    valorProduto: number
    desconto: number | null
    frete: number | null
    seguro: number | null
    outras: number | null
    origem: string | null
    cst: string | null
    csosn: string | null
    bcIcms: number | null
    aliqIcms: number | null
    vIcms: number | null
    vBcSt: number | null
    vSt: number | null
    vFcp: number | null
    vFcpSt: number | null
    cstIpi: string | null
    bcIpi: number | null
    vIpi: number | null
}
export type DestinatarioDaSaida = {
    cnpj: string | null; cpf: string | null; estrangeiro: boolean; nome: string | null; ie: string | null; indIEDest: string | null
    logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; codMun: string | null; uf: string | null; codPais: string | null
}
export type NotaDeSaida = {
    chave: string
    numero: string
    serie: string
    emitidaEm: string
    /** A data de saída (dhSaiEnt), se a nota a traz. */
    saidaEm: string | null
    finalidade: string | null
    valorTotal: number | null
    valorProdutos: number | null
    descontoTotal: number | null
    freteTotal: number | null
    seguroTotal: number | null
    outrasTotal: number | null
    /** O ICMS da partilha EC 87/15 (vICMSUFDest + vFCPUFDest + vICMSUFRemet): exige o C101 e o E300. */
    difal: number
    indPgto: '0' | '1' | '2'
    modFrete: string | null
    destinatario: DestinatarioDaSaida
    itens: ItemDaSaida[]
}
export type LeituraDaSaida = { ok: true; nota: NotaDeSaida } | { ok: false; motivo: string }

const numero = (el: ElementoXml | null, caminho: string): number | null => {
    const t = textoEm(el, caminho)
    return t === null || !/^-?\d{1,15}(\.\d{1,10})?$/.test(t) ? null : Number(t)
}
const dataDe = (dh: string | null) => (dh ? /^(\d{4}-\d{2}-\d{2})/.exec(dh)?.[1] ?? null : null)

/** O indicador de pagamento do C100 (0 à vista, 1 a prazo, 2 outros), pelo mesmo critério das entradas. */
export function indicadorDePagamento(p: NotaFiscalLida['pagamento']): '0' | '1' | '2' {
    if (p.duplicatas?.length || p.formas?.some((x) => x.indicador === '1')) return '1'
    return p.formas?.length && p.formas.every((x) => x.indicador === '0') ? '0' : '2'
}

/**
 * Lê a NF-e de saída e confere que é da empresa. `cnpjDaEmpresa`: os 14 dígitos do CNPJ do tenant (nulo = a empresa não tem CNPJ cadastrado,
 * e nada entra).
 */
export function lerNotaDeSaida(xml: string, cnpjDaEmpresa: string | null): LeituraDaSaida {
    const lida = lerNfe(xml)
    if (!('nota' in lida)) return { ok: false, motivo: lida.motivo }
    const n = lida.nota
    if (!cnpjDaEmpresa || !/^\d{14}$/.test(cnpjDaEmpresa)) return { ok: false, motivo: 'a empresa não tem CNPJ de 14 dígitos em Configurações › Empresa: sem ele, não há como conferir que a nota é dela' }
    if (n.emitente.cnpj !== cnpjDaEmpresa) {
        return { ok: false, motivo: `a NF-e ${n.numero}-${n.serie} é de outro emitente (CNPJ ${n.emitente.cnpj}, ${n.emitente.nome}): em "Importar XML de saída" só entram as notas emitidas pela própria empresa (CNPJ ${cnpjDaEmpresa}); nota de compra entra pelo estoque` }
    }
    if (!n.autorizada) return { ok: false, motivo: `a NF-e ${n.numero}-${n.serie} não traz o protocolo de autorização (nfeProc com cStat 100): importe o XML autorizado, o que o emissor guarda depois da SEFAZ` }
    const raiz = lerXml(xml)
    const inf = filho(raiz.nome === 'nfeProc' ? filho(raiz, 'NFe') : raiz, 'infNFe') as ElementoXml
    const tpNF = textoEm(inf, 'ide/tpNF')
    if (tpNF !== '1') return { ok: false, motivo: `a NF-e ${n.numero}-${n.serie} é de ENTRADA (tpNF ${tpNF ?? 'ausente'}) emitida pela empresa: a escrituração dela é da contabilidade, não das saídas` }
    const dest = filho(inf, 'dest')
    const end = filho(dest, 'enderDest')
    const tot = filho(filho(inf, 'total'), 'ICMSTot')
    const somar = (...v: Array<number | null>) => v.reduce<number>((s, x) => s + (x ?? 0), 0)
    const itens: ItemDaSaida[] = filhos(inf, 'det').map((det) => {
        const imp = filho(det, 'imposto')
        const icms = filho(imp, 'ICMS')?.filhos[0] ?? null
        const ipi = filho(imp, 'IPI')
        const ipiGrupo = filho(ipi, 'IPITrib') ?? filho(ipi, 'IPINT')
        const prod = filho(det, 'prod')
        const daLeitura = n.itens.find((i) => i.numero === Number(det.atributos.nItem))
        return {
            numero: Number(det.atributos.nItem), descricao: daLeitura?.descricao ?? '', cfop: textoEm(prod, 'CFOP'),
            valorProduto: daLeitura?.valorProduto ?? 0, desconto: numero(prod, 'vDesc'), frete: numero(prod, 'vFrete'), seguro: numero(prod, 'vSeg'), outras: numero(prod, 'vOutro'),
            origem: textoEm(icms, 'orig'), cst: textoEm(icms, 'CST'), csosn: textoEm(icms, 'CSOSN'), bcIcms: numero(icms, 'vBC'), aliqIcms: numero(icms, 'pICMS'), vIcms: numero(icms, 'vICMS'),
            vBcSt: numero(icms, 'vBCST'), vSt: numero(icms, 'vICMSST'), vFcp: numero(icms, 'vFCP'), vFcpSt: numero(icms, 'vFCPST'),
            cstIpi: textoEm(ipiGrupo, 'CST'), bcIpi: numero(ipiGrupo, 'vBC'), vIpi: numero(ipiGrupo, 'vIPI'),
        }
    })
    return {
        ok: true,
        nota: {
            chave: n.chave, numero: n.numero, serie: n.serie, emitidaEm: n.emitidaEm, saidaEm: dataDe(textoEm(inf, 'ide/dhSaiEnt') ?? textoEm(inf, 'ide/dSaiEnt')),
            finalidade: textoEm(inf, 'ide/finNFe'), valorTotal: n.valorTotal, valorProdutos: numero(tot, 'vProd'), descontoTotal: numero(tot, 'vDesc'),
            freteTotal: numero(tot, 'vFrete'), seguroTotal: numero(tot, 'vSeg'), outrasTotal: numero(tot, 'vOutro'),
            difal: somar(numero(tot, 'vICMSUFDest'), numero(tot, 'vFCPUFDest'), numero(tot, 'vICMSUFRemet')),
            indPgto: indicadorDePagamento(n.pagamento), modFrete: textoEm(inf, 'transp/modFrete'),
            destinatario: {
                cnpj: textoEm(dest, 'CNPJ'), cpf: textoEm(dest, 'CPF'), estrangeiro: textoEm(dest, 'idEstrangeiro') !== null, nome: textoEm(dest, 'xNome'), ie: textoEm(dest, 'IE'),
                indIEDest: textoEm(dest, 'indIEDest'), logradouro: textoEm(end, 'xLgr'), numero: textoEm(end, 'nro'), complemento: textoEm(end, 'xCpl'), bairro: textoEm(end, 'xBairro'),
                codMun: textoEm(end, 'cMun'), uf: textoEm(end, 'UF'), codPais: textoEm(end, 'cPais'),
            },
            itens,
        },
    }
}
