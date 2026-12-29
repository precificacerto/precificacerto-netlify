/**
 * O BLOCO C DAS ENTRADAS (C100, C170, C190) e o 0150 dos fornecedores, a partir das NF-e de compra importadas no estoque com o XML guardado
 * (migração 20261229000002). Puro. Regras do Guia Prático 3.2.5 (C100, C170, C190) aplicadas:
 *  - "para documentos de entrada, os campos de valor de imposto, base de cálculo e alíquota só devem ser informados se o adquirente tiver direito
 *    à apropriação do crédito (enfoque do declarante)": o direito é o que o estoque JÁ decidiu no lote (`credito_icms`, `credito_ipi`, pela
 *    matriz regime × destinação × segmento, `resolverFlagsDoItem`); nenhuma regra nova aqui;
 *  - Perguntas e respostas do C100 (3): o ICMS-ST e o IPI destacados SEM direito ao crédito somam ao VL_ITEM (e ao VL_MERC), porque compõem o
 *    custo; o VL_OPR do C190 soma mercadoria, despesas, ST, FCP-ST e o IPI destacado, menos o desconto;
 *  - CST_ICMS = origem + CST da nota; o CFOP é o de ENTRADA (1xxx dentro do estado, 2xxx de fora) pela destinação do item.
 *  - PIS e COFINS ficam vazios: o Guia dispensa quem entrega a EFD-Contribuições (C100, campos 26 a 29), que é da contabilidade.
 *  - CST_IPI, com o crédito apropriado, é o de entrada 00 (o 50 do fornecedor é de saída e o PVA o recusa na entrada). Para o CONTRIBUINTE do
 *    IPI (IND_ATIV 0) o campo é sempre preenchido (Guia, C170 campo 20: "deverá ser preenchido somente se o declarante for contribuinte do
 *    IPI"), pelo espelho do CST do fornecedor (`cstIpiDeEntrada`); para o não contribuinte, só o 00 do crédito, como antes;
 *  - cada item dá a sua parcela do E510 (CFOP + CST_IPI: valor contábil, base e IPI creditado), para o contribuinte do IPI.
 * O QUE É RECUSA NOMEADA (nunca adivinhado): emitente do Simples (CSOSN: o CST "sob o enfoque do declarante" pelo Convênio s/n de 1970 é
 * decisão da contabilidade), CFOP que não é de compra (remessa, bonificação, devolução…), destinação que o segmento não diz, item sem lote.
 */
import { numero, dinheiro, digitos, texto } from './formato'
import { cstIpiDeEntrada } from './leiaute'
import type { Falta } from './gerador'
import type { ParcelaDoIpi } from './bloco-c-saidas'

export type ItemDaEntrada = {
    numero: number
    /** O item do estoque (COD_ITEM) que o lote desta linha recebeu; nulo = a linha não tem lote. */
    codigoItem: string | null
    tipoDoItem: string | null
    unidadeDoItem: string | null
    descricao: string
    quantidade: number
    unidade: string
    valorProduto: number
    desconto: number | null
    frete: number | null
    seguro: number | null
    outras: number | null
    cfop: string | null
    origem: string | null
    cst: string | null
    csosn: string | null
    bcIcms: number | null
    aliqIcms: number | null
    vIcms: number | null
    vSt: number | null
    cstIpi: string | null
    /** A base do IPI no XML (vBC do IPITrib): o VL_BC_IPI do E510 quando o crédito do IPI é apropriado. */
    bcIpi: number | null
    vIpi: number | null
    /** O crédito que o lote apropriou (o direito do adquirente). */
    creditoIcms: number
    creditoIpi: number
}
export type NotaDeEntrada = {
    rotulo: string
    chave: string
    numero: string
    serie: string
    emitidaEm: string
    dataEntrada: string
    valorTotal: number | null
    indPgto: '0' | '1' | '2'
    modFrete: string | null
    participante: { cnpj: string; nome: string; ie: string | null; codMun: string | null; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null }
    itens: ItemDaEntrada[]
}
export type BlocoC = { c: string[][]; participantes: Array<{ documento: string; linha: string[] }>; unidades: Array<{ codigo: string; unidade: string }>; itens: string[]; ipi: ParcelaDoIpi[] }

const ONDE_NOTA = 'Produção › Movimentações › Notas e contas a pagar'
const ONDE_CONTABILIDADE = 'a contabilidade (escrituração desta entrada)'
const COMPRAS = ['101', '102', '103', '104', '105', '106']
const COMPRAS_COM_ST = ['401', '403', '405']
/**
 * O CST_IPI do C170 é o do DECLARANTE (Tabela 4.3.2): na entrada, 00 a 49. O do XML é o do fornecedor, de saída (50 a 99); o PVA 6.2.1 recusa
 * o 50 numa entrada ("CFOP iniciando por 1, 2 ou 3, o CST_IPI deve ser menor que 50"). Só se escreve com o crédito apropriado, e então a
 * entrada é "00 - Entrada com recuperação de crédito", que só corresponde à saída tributada (50); outro CST do fornecedor é recusa nomeada.
 */
const CST_IPI_SAIDA_TRIBUTADA = '50'
const CST_IPI_ENTRADA_COM_CREDITO = '00'
const r2 = (v: number) => Math.round(v * 100) / 100
const n0 = (v: number | null) => v ?? 0

/** O destino do item comprado: uso e consumo pelo tipo (07); senão o segmento (o mesmo que a matriz do crédito usa). */
function destino(tipo: string | null, segmento: string | null): 'industrializacao' | 'revenda' | 'uso_consumo' | null {
    if (tipo === '07') return 'uso_consumo'
    const s = (segmento ?? '').toUpperCase()
    return s === 'INDUSTRIALIZACAO' ? 'industrializacao' : s === 'REVENDA' ? 'revenda' : null
}

/**
 * O CFOP de entrada a partir do de saída do fornecedor, SÓ para os de compra (5/6 101–106 e 401/403/405): a mesma correspondência da
 * `cfopDeEntrada` da demonstração do Fiscal (`demonstracao-fiscal.component.tsx`), restrita às vendas. Outro CFOP → nulo (recusa nomeada).
 */
export function cfopDaEntrada(cfopFornecedor: string | null, dest: 'industrializacao' | 'revenda' | 'uso_consumo'): string | null {
    const c = digitos(cfopFornecedor)
    if (c.length !== 4 || (c[0] !== '5' && c[0] !== '6')) return null
    const ini = c[0] === '5' ? '1' : '2'
    const fim = c.slice(1)
    if (COMPRAS.includes(fim)) return `${ini}${dest === 'industrializacao' ? '101' : dest === 'revenda' ? '102' : '556'}`
    if (COMPRAS_COM_ST.includes(fim)) return `${ini}${dest === 'industrializacao' ? '401' : dest === 'revenda' ? '403' : '407'}`
    return null
}

export function montarBlocoC(notas: readonly NotaDeEntrada[], segmento: string | null, contribuinteIpi: boolean, faltas: Falta[]): BlocoC {
    const falta = (registro: string, campo: string, oQue: string, onde: string) => faltas.push({ registro, campo, oQue, onde })
    const c: string[][] = []
    const participantes = new Map<string, string[]>()
    const ipi: ParcelaDoIpi[] = []
    const unidades: BlocoC['unidades'] = []
    const itens = new Set<string>()
    for (const n of [...notas].sort((a, b) => (a.dataEntrada < b.dataEntrada ? -1 : a.dataEntrada > b.dataEntrada ? 1 : a.chave < b.chave ? -1 : 1))) {
        const p = n.participante
        const codPart = `F${p.cnpj}`
        if (!participantes.has(codPart)) {
            if (!/^\d{7}$/.test(p.codMun ?? '')) falta('0150', 'COD_MUN', `o fornecedor ${p.nome} não tem o código do município no XML da ${n.rotulo}`, ONDE_NOTA)
            if (!(p.logradouro ?? '').trim()) falta('0150', 'END', `o fornecedor ${p.nome} não tem o endereço no XML da ${n.rotulo}`, ONDE_NOTA)
            const ie = (p.ie ?? '').toUpperCase() === 'ISENTO' ? '' : (p.ie ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()
            participantes.set(codPart, ['0150', codPart, texto(p.nome, 100).valor, '1058', p.cnpj, '', ie, p.codMun ?? '', '', texto(p.logradouro ?? '', 60).valor,
                texto(p.numero ?? '', 10).valor, texto(p.complemento ?? '', 60).valor, texto(p.bairro ?? '', 60).valor])
        }
        if (n.valorTotal === null) falta('C100', 'VL_DOC', `a ${n.rotulo} não tem o total (vNF) no XML`, ONDE_NOTA)
        if (!['0', '1', '2', '3', '4', '9'].includes(n.modFrete ?? '')) falta('C100', 'IND_FRT', `a ${n.rotulo} não tem a modalidade do frete (modFrete) válida no XML`, ONDE_NOTA)
        const linhas170: string[][] = []
        const grupos = new Map<string, { cst: string; cfop: string; aliq: string; opr: number; bc: number; icms: number; red: number; ipi: number }>()
        let merc = 0, desc = 0, frt = 0, seg = 0, out = 0
        for (const it of [...n.itens].sort((a, b) => a.numero - b.numero)) {
            const nome = `item ${it.numero} (${it.descricao}) da ${n.rotulo}`
            if (!it.codigoItem) { falta('C170', 'COD_ITEM', `o ${nome} não tem lote no estoque`, ONDE_NOTA); continue }
            itens.add(it.codigoItem)
            const dest = destino(it.tipoDoItem, segmento)
            if (!dest) { falta('C170', 'CFOP', `o ${nome}: o segmento da empresa não diz a destinação (industrialização ou revenda) e o item não é de uso e consumo`, 'Configurações › Fiscal'); continue }
            const cfop = cfopDaEntrada(it.cfop, dest)
            if (!cfop) { falta('C170', 'CFOP', `o ${nome} tem o CFOP ${it.cfop ?? '(vazio)'}, que não é de compra: a escrituração desta entrada é da contabilidade`, ONDE_CONTABILIDADE); continue }
            if (it.csosn) { falta('C170', 'CST_ICMS', `o ${nome} vem de emitente do Simples (CSOSN ${it.csosn}): o CST de entrada sob o enfoque do declarante é decisão da contabilidade`, ONDE_CONTABILIDADE); continue }
            if (!it.cst || !/^\d$/.test(it.origem ?? '')) { falta('C170', 'CST_ICMS', `o ${nome} não tem a origem e o CST do ICMS no XML`, ONDE_NOTA); continue }
            const cst = `${it.origem}${it.cst}`
            const creditaIcms = it.creditoIcms > 0.005
            const creditaIpi = it.creditoIpi > 0.005
            if (creditaIcms && (it.bcIcms === null || it.aliqIcms === null || it.vIcms === null)) { falta('C170', 'VL_ICMS', `o ${nome} credita ICMS e o XML não traz a base, a alíquota e o valor`, ONDE_NOTA); continue }
            const vIpi = n0(it.vIpi)
            const vSt = n0(it.vSt)
            const vlItem = r2(it.valorProduto + (creditaIpi ? 0 : vIpi) + vSt)
            if (it.unidade.length > 6) falta('C170', 'UNID', `a unidade ${it.unidade} do ${nome} tem mais de 6 caracteres`, ONDE_NOTA)
            if (it.unidadeDoItem && it.unidade.toUpperCase() !== it.unidadeDoItem) unidades.push({ codigo: it.codigoItem, unidade: it.unidade.toUpperCase() })
            const aliq = creditaIcms ? numero(it.aliqIcms as number, 2) : ''
            const cstIpi = contribuinteIpi ? cstIpiDeEntrada(it.cstIpi, creditaIpi) : creditaIpi ? CST_IPI_ENTRADA_COM_CREDITO : ''
            linhas170.push(['C170', String(it.numero), it.codigoItem, texto(it.descricao, 255).valor, numero(it.quantidade, 5), it.unidade.toUpperCase(), dinheiro(vlItem),
                it.desconto ? dinheiro(it.desconto) : '', '0', cst, cfop, '',
                creditaIcms ? dinheiro(it.bcIcms as number) : '', aliq, creditaIcms ? dinheiro(it.vIcms as number) : '', '', '', '',
                '', cstIpi ?? '', '', '', '', creditaIpi ? dinheiro(vIpi) : '',
                '', '', '', '', '', '', '', '', '', '', '', '', '', ''])
            if (creditaIpi && !it.cstIpi) falta('C170', 'CST_IPI', `o ${nome} credita IPI e o XML não traz o CST do IPI`, ONDE_NOTA)
            else if (creditaIpi && it.cstIpi !== CST_IPI_SAIDA_TRIBUTADA) falta('C170', 'CST_IPI', `o ${nome} credita IPI e o XML traz o CST ${it.cstIpi}, que não é de saída tributada (50): o CST de entrada é decisão da contabilidade`, ONDE_CONTABILIDADE)
            else if (cstIpi === null) falta('C170', 'CST_IPI', `o ${nome} traz o CST do IPI ${it.cstIpi}, que não é de saída (50 a 55, 99): o CST de entrada é decisão da contabilidade`, ONDE_CONTABILIDADE)
            if (contribuinteIpi && creditaIpi && it.bcIpi === null) falta('E510', 'VL_BC_IPI', `o ${nome} credita IPI e o XML não traz a base do IPI (vBC)`, ONDE_NOTA)
            const chave = `${cst}|${cfop}|${aliq}`
            const g = grupos.get(chave) ?? { cst, cfop, aliq, opr: 0, bc: 0, icms: 0, red: 0, ipi: 0 }
            const operacao = it.valorProduto - n0(it.desconto) + n0(it.frete) + n0(it.seguro) + n0(it.outras)
            g.opr += operacao + vSt + vIpi
            if (creditaIcms) {
                g.bc += it.bcIcms as number; g.icms += it.vIcms as number
                if (/^(20|70)$/.test(it.cst)) g.red += Math.max(0, operacao - (it.bcIcms as number))
            }
            if (creditaIpi) g.ipi += vIpi
            grupos.set(chave, g)
            if (contribuinteIpi && cstIpi) ipi.push({ cfop, cstIpi, contabil: operacao + vSt + vIpi, base: creditaIpi ? n0(it.bcIpi) : 0, ipi: creditaIpi ? vIpi : 0 })
            merc += vlItem; desc += n0(it.desconto); frt += n0(it.frete); seg += n0(it.seguro); out += n0(it.outras)
        }
        const c190 = [...grupos.values()].sort((a, b) => (a.cst + a.cfop + a.aliq < b.cst + b.cfop + b.aliq ? -1 : 1))
            .map((g) => ['C190', g.cst, g.cfop, g.aliq, dinheiro(g.opr), dinheiro(g.bc), dinheiro(g.icms), '0,00', '0,00', dinheiro(g.red), dinheiro(g.ipi), ''])
        const soma = (i: number) => c190.reduce((s, l) => s + Math.round(Number(l[i].replace(',', '.')) * 100), 0) / 100
        c.push(['C100', '0', '1', codPart, '55', '00', n.serie.padStart(3, '0'), n.numero, n.chave, n.emitidaEm.split('-').reverse().join(''), n.dataEntrada.split('-').reverse().join(''),
            dinheiro(n.valorTotal ?? 0), n.indPgto, dinheiro(desc), '', dinheiro(merc), n.modFrete ?? '', dinheiro(frt), dinheiro(seg), dinheiro(out),
            dinheiro(soma(5)), dinheiro(soma(6)), '0,00', '0,00', dinheiro(soma(10)), '', '', '', ''])
        c.push(...linhas170, ...c190)
    }
    return { c, participantes: [...participantes.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, l]) => ({ documento: l[4], linha: l })), unidades, itens: [...itens], ipi }
}
