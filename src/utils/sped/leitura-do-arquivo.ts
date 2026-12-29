/**
 * A LEITURA DO ARQUIVO EFD para as abas de Fiscal › SPED (dono do produto, 31/12/2026: "dentro do menu Fiscal fica o SPED, e em abas ele
 * apresenta o resultado de cada bloco — K, H, C, E — que é exatamente a leitura a ser feita pela contabilidade").
 *
 * UMA FONTE SÓ (`docs/regras/copia-divergente.md`): as abas não recalculam nada. Elas leem as LINHAS que o gerador (`gerarEfd`) escreveu para o
 * mês — as mesmas que "Gerar arquivo" baixa — e as separam por bloco, com o nome de cada campo tirado do leiaute (`REGISTROS`). O único
 * cálculo aqui é a SOMA de campos do próprio arquivo (os C190 agrupados por CST/CFOP/alíquota e a origem de um número do E110/E520), em
 * centavos, para mostrar de onde o número vem; o validador estrutural já confere essas igualdades no arquivo.
 *
 * Campo vazio no arquivo é AUSENTE (`docs/regras/ausente-vs-falso.md`): `valorDoCampo('')` é nulo e a tela mostra "—", nunca zero.
 * Puro: sem banco, sem rede.
 */
import { REGISTROS } from './leiaute'

export type Registro = { reg: string; numeroDaLinha: number; campos: Record<string, string> }

/** Uma linha `|REG|c1|c2|...|` em registro com o nome de cada campo do leiaute. Registro fora do leiaute é erro de programação. */
export function lerRegistro(linha: string, numeroDaLinha: number): Registro {
    const partes = linha.replace(/\r?\n$/, '').split('|').slice(1, -1)
    const def = REGISTROS[partes[0]]
    if (!def) throw new Error(`registro fora do leiaute: ${partes[0]}`)
    const campos: Record<string, string> = {}
    def.campos.forEach((nome, i) => { campos[nome] = partes[i] ?? '' })
    return { reg: partes[0], numeroDaLinha, campos }
}

export type DocumentoDoC = { c100: Registro; c170: Registro[]; c190: Registro[] }
export type ItemDo0200 = { r0200: Registro; r0220: Registro[] }
export type ProducaoDoK = { k230: Registro; k235: Registro[] }

export type ArquivoLido = {
    r0000: Registro | null
    r0002: Registro | null
    r0005: Registro | null
    r0100: Registro | null
    participantes: Registro[]
    unidades: Registro[]
    itens: ItemDo0200[]
    /** IND_MOV do C001: '0' com dados, '1' sem dados. */
    c001: string | null
    documentos: DocumentoDoC[]
    e100: Registro | null
    e110: Registro | null
    e116: Registro[]
    e500: Registro | null
    e510: Registro[]
    e520: Registro | null
    h001: string | null
    h005: Registro | null
    h010: Registro[]
    k001: string | null
    k010: Registro | null
    k100: Registro | null
    k200: Registro[]
    producoes: ProducaoDoK[]
    r1010: Registro | null
    /** A contagem do 9900 (o que o arquivo declara de cada registro). */
    contagem: Record<string, number>
    totalDeLinhas: number
}

/** As linhas do arquivo (sem o CR LF), na ordem, separadas por bloco. Os filhos (C170, C190, 0220, K235) ficam sob o pai que os precede. */
export function lerArquivo(linhas: string[]): ArquivoLido {
    const a: ArquivoLido = {
        r0000: null, r0002: null, r0005: null, r0100: null, participantes: [], unidades: [], itens: [], c001: null, documentos: [], e100: null, e110: null, e116: [],
        e500: null, e510: [], e520: null, h001: null, h005: null, h010: [], k001: null, k010: null, k100: null, k200: [], producoes: [], r1010: null, contagem: {}, totalDeLinhas: 0,
    }
    linhas.forEach((l, i) => {
        if (!l.trim()) return
        const r = lerRegistro(l, i + 1)
        a.totalDeLinhas += 1
        switch (r.reg) {
            case '0000': a.r0000 = r; break
            case '0002': a.r0002 = r; break
            case '0005': a.r0005 = r; break
            case '0100': a.r0100 = r; break
            case '0150': a.participantes.push(r); break
            case '0190': a.unidades.push(r); break
            case '0200': a.itens.push({ r0200: r, r0220: [] }); break
            case '0220': a.itens[a.itens.length - 1]?.r0220.push(r); break
            case 'C001': a.c001 = r.campos.IND_MOV; break
            case 'C100': a.documentos.push({ c100: r, c170: [], c190: [] }); break
            case 'C170': a.documentos[a.documentos.length - 1]?.c170.push(r); break
            case 'C190': a.documentos[a.documentos.length - 1]?.c190.push(r); break
            case 'E100': a.e100 = r; break
            case 'E110': a.e110 = r; break
            case 'E116': a.e116.push(r); break
            case 'E500': a.e500 = r; break
            case 'E510': a.e510.push(r); break
            case 'E520': a.e520 = r; break
            case 'H001': a.h001 = r.campos.IND_MOV; break
            case 'H005': a.h005 = r; break
            case 'H010': a.h010.push(r); break
            case 'K001': a.k001 = r.campos.IND_MOV; break
            case 'K010': a.k010 = r; break
            case 'K100': a.k100 = r; break
            case 'K200': a.k200.push(r); break
            case 'K230': a.producoes.push({ k230: r, k235: [] }); break
            case 'K235': a.producoes[a.producoes.length - 1]?.k235.push(r); break
            case '1010': a.r1010 = r; break
            case '9900': a.contagem[r.campos.REG_BLC] = Number(r.campos.QTD_REG_BLC); break
            default: break
        }
    })
    return a
}

/** O número do campo (vírgula decimal, sem milhar); vazio é AUSENTE (nulo), nunca zero. */
export function valorDoCampo(v: string | undefined): number | null {
    if (v === undefined || v === '') return null
    const n = Number(v.replace(',', '.'))
    return Number.isFinite(n) ? n : null
}

/** A soma de campos monetários do arquivo, em centavos (sem erro de ponto flutuante). Todos vazios: nulo. */
export function somaDoCampo(registros: Registro[], campo: string): number | null {
    let centavos = 0
    let algum = false
    for (const r of registros) {
        const v = valorDoCampo(r.campos[campo])
        if (v === null) continue
        algum = true
        centavos += Math.round(v * 100)
    }
    return algum ? centavos / 100 : null
}

/** ddmmaaaa → dd/mm/aaaa; vazio fica vazio. */
export const dataDoCampo = (v: string | undefined) => (v && /^\d{8}$/.test(v) ? `${v.slice(0, 2)}/${v.slice(2, 4)}/${v.slice(4)}` : '')

/** O participante (0150) pelo COD_PART, para dar nome ao C100. */
export const participanteDe = (a: ArquivoLido, codPart: string) => a.participantes.find((p) => p.campos.COD_PART === codPart) ?? null
/** O item (0200) pelo COD_ITEM, para dar nome ao K200, K230, K235, H010 e C170. */
export const itemDe = (a: ArquivoLido, codItem: string) => a.itens.find((i) => i.r0200.campos.COD_ITEM === codItem)?.r0200 ?? null

export type Operacao = 'todas' | 'entradas' | 'saidas'
/** Os documentos do Bloco C pelo IND_OPER do C100 (0 entrada, 1 saída). */
export function documentosDa(a: ArquivoLido, op: Operacao): DocumentoDoC[] {
    if (op === 'todas') return a.documentos
    return a.documentos.filter((d) => d.c100.campos.IND_OPER === (op === 'entradas' ? '0' : '1'))
}

export type TotalDoC190 = { operacao: 'Entrada' | 'Saída'; cst: string; cfop: string; aliquota: string; vlOpr: number | null; vlBc: number | null; vlIcms: number | null; vlIpi: number | null; registros: number }
/** Os C190 do arquivo agrupados por operação, CST, CFOP e alíquota (a leitura da contabilidade), somados em centavos. */
export function totaisDoC190(a: ArquivoLido, op: Operacao): TotalDoC190[] {
    const grupos = new Map<string, { operacao: TotalDoC190['operacao']; cst: string; cfop: string; aliquota: string; regs: Registro[] }>()
    for (const d of documentosDa(a, op)) {
        const operacao = d.c100.campos.IND_OPER === '1' ? 'Saída' : 'Entrada'
        for (const r of d.c190) {
            const chave = `${operacao}|${r.campos.CST_ICMS}|${r.campos.CFOP}|${r.campos.ALIQ_ICMS}`
            const g = grupos.get(chave) ?? { operacao, cst: r.campos.CST_ICMS, cfop: r.campos.CFOP, aliquota: r.campos.ALIQ_ICMS, regs: [] }
            g.regs.push(r)
            grupos.set(chave, g)
        }
    }
    return [...grupos.values()].sort((x, y) => (x.operacao < y.operacao ? -1 : x.operacao > y.operacao ? 1 : x.cfop < y.cfop ? -1 : x.cfop > y.cfop ? 1 : x.cst < y.cst ? -1 : 1)).map((g) => ({
        operacao: g.operacao, cst: g.cst, cfop: g.cfop, aliquota: g.aliquota,
        vlOpr: somaDoCampo(g.regs, 'VL_OPR'), vlBc: somaDoCampo(g.regs, 'VL_BC_ICMS'), vlIcms: somaDoCampo(g.regs, 'VL_ICMS'), vlIpi: somaDoCampo(g.regs, 'VL_IPI'), registros: g.regs.length,
    }))
}

export type OrigemDoNumero = { titulo: string; registros: Array<{ documento: string; registro: Registro }>; campo: string; soma: number | null }

/**
 * De onde vem um número da apuração (Guia 3.2.5, E110 campos 02 e 06; E520 campos 03 e 04):
 *  - E110 VL_TOT_DEBITOS: os C190 das SAÍDAS (C100 IND_OPER 1), campo VL_ICMS;
 *  - E110 VL_TOT_CREDITOS: os C190 das ENTRADAS (IND_OPER 0), campo VL_ICMS;
 *  - E520 VL_DEB_IPI: os E510 dos CFOP iniciados em 5, 6 ou 7, campo VL_IPI;
 *  - E520 VL_CRED_IPI: os E510 dos CFOP iniciados em 1, 2 ou 3, campo VL_IPI.
 * Nulo para os demais campos (saldo anterior, ajustes: não vêm de registro do arquivo).
 */
export function origemDe(a: ArquivoLido, campo: string): OrigemDoNumero | null {
    const doc = (d: DocumentoDoC) => `NF ${d.c100.campos.NUM_DOC}-${d.c100.campos.SER}`
    if (campo === 'VL_TOT_DEBITOS' || campo === 'VL_TOT_CREDITOS') {
        const saidas = campo === 'VL_TOT_DEBITOS'
        const regs = documentosDa(a, saidas ? 'saidas' : 'entradas').flatMap((d) => d.c190.map((registro) => ({ documento: doc(d), registro })))
        return { titulo: saidas ? 'Débitos: o ICMS dos C190 das saídas' : 'Créditos: o ICMS dos C190 das entradas', registros: regs, campo: 'VL_ICMS', soma: somaDoCampo(regs.map((x) => x.registro), 'VL_ICMS') }
    }
    if (campo === 'VL_DEB_IPI' || campo === 'VL_CRED_IPI') {
        const iniciais = campo === 'VL_DEB_IPI' ? ['5', '6', '7'] : ['1', '2', '3']
        const regs = a.e510.filter((r) => iniciais.includes(r.campos.CFOP.charAt(0))).map((registro) => ({ documento: `CFOP ${registro.campos.CFOP} · CST ${registro.campos.CST_IPI}`, registro }))
        return { titulo: campo === 'VL_DEB_IPI' ? 'Débitos de IPI: os E510 das saídas' : 'Créditos de IPI: os E510 das entradas', registros: regs, campo: 'VL_IPI', soma: somaDoCampo(regs.map((x) => x.registro), 'VL_IPI') }
    }
    return null
}

/** O bloco da EFD a que a falta pertence (a aba que a mostra): '0', 'C', 'E', 'H', 'K' ou '1'. */
export function blocoDaFalta(registro: string): '0' | 'C' | 'E' | 'H' | 'K' | '1' | null {
    const b = registro.charAt(0)
    return b === '0' || b === 'C' || b === 'E' || b === 'H' || b === 'K' || b === '1' ? b : null
}
