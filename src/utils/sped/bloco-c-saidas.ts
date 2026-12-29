/**
 * O BLOCO C DAS SAÍDAS (C100 e C190 de emissão própria) e o 0150 dos destinatários, a partir das NF-e de saída importadas em Fiscal › SPED com o
 * XML guardado (dono do produto, 30/12/2026). Puro. Regras do Guia Prático 3.2.5 aplicadas:
 *  - C100, Exceção 2: "NF-e de emissão própria: regra geral, devem ser apresentados somente os registros C100 e C190" — o C170 só com C176,
 *    C177, C180 ou C181, que este gerador não escreve. Por isso as saídas NÃO levam C170 nem 0200;
 *  - C100: IND_OPER 1, IND_EMIT 0, COD_PART do adquirente, COD_SIT 00, SER com 3 posições, DT_E_S só se a nota traz a saída dentro do mês
 *    (campo 11: "informado apenas se o contribuinte possuir este dado"; e, pela data de emissão, "se a data de saída for maior que a data final do
 *    período, este campo não pode ser preenchido"); VL_BC_ICMS, VL_ICMS, VL_IPI = soma dos C190; PIS e COFINS vazios (EFD-Contribuições);
 *  - C190 por CST_ICMS + CFOP + alíquota: VL_OPR = mercadoria + frete + seguro + outras + ST + FCP-ST + IPI − desconto (campo 05); VL_RED_BC no
 *    CST 20/70 (campo 10, maior que zero).
 * O QUE É RECUSA NOMEADA (fica com a contabilidade, nunca adivinhado): ICMS-ST na saída (exige o E200, Guia: "obrigatório se a soma do VL_ICMS_ST
 * dos C190 for maior que zero"), a partilha EC 87/15 (C101 e E300), o FCP próprio, o emitente do Simples (CSOSN), a exportação, a nota
 * complementar ou de ajuste (COD_SIT 06/08), e o contribuinte do IPI sem o CST do IPI no item.
 */
import { dinheiro, digitos, numero, texto } from './formato'
import { CST_IPI_DE_SAIDA } from './leiaute'
import type { Falta } from './gerador'
import type { NotaDeSaida } from './nfe-de-saida'

/** A parcela do E510 (por CFOP e CST_IPI) de um item: valor contábil, base e IPI. */
export type ParcelaDoIpi = { cfop: string; cstIpi: string; contabil: number; base: number; ipi: number }
export type BlocoCDeSaida = { c: string[][]; participantes: Array<{ documento: string; linha: string[] }>; ipi: ParcelaDoIpi[] }

const ONDE = 'Fiscal › SPED › Saídas (o XML da nota)'
const CONTABILIDADE = 'a contabilidade (escrituração desta saída)'
const n0 = (v: number | null) => v ?? 0
const r2 = (v: number) => Math.round(v * 100) / 100

/**
 * `codigoDoParticipante(doc)`: o COD_PART já usado para o mesmo CNPJ/CPF (o fornecedor que também compra), ou nulo para criar `C<doc>`.
 */
export function montarSaidas(notas: readonly NotaDeSaida[], contribuinteIpi: boolean, faltas: Falta[], codigoDoParticipante: (doc: string) => string | null): BlocoCDeSaida {
    const falta = (registro: string, campo: string, oQue: string, onde: string) => faltas.push({ registro, campo, oQue, onde })
    const c: string[][] = []
    const participantes = new Map<string, { documento: string; linha: string[] }>()
    const ipi: ParcelaDoIpi[] = []
    for (const n of [...notas].sort((a, b) => (a.emitidaEm < b.emitidaEm ? -1 : a.emitidaEm > b.emitidaEm ? 1 : a.chave < b.chave ? -1 : 1))) {
        const rotulo = `NF-e de saída ${n.numero}-${n.serie}`
        const ds = n.destinatario
        if (n.finalidade !== '1' && n.finalidade !== '4') { falta('C100', 'COD_SIT', `a ${rotulo} é complementar ou de ajuste (finNFe ${n.finalidade ?? 'ausente'}): a escrituração (COD_SIT 06 ou 08) é da contabilidade`, CONTABILIDADE); continue }
        if (ds.estrangeiro || (ds.codPais !== null && ds.codPais !== '1058')) { falta('C100', 'COD_PART', `a ${rotulo} é de exportação (destinatário no exterior): o 0150 sem CNPJ e o 1100 ficam com a contabilidade`, CONTABILIDADE); continue }
        if (n.difal > 0.005) { falta('C101', 'VL_ICMS_UF_DEST', `a ${rotulo} tem a partilha do ICMS da EC 87/15 (consumidor final de outra UF): o C101 e a apuração do E300 ficam com a contabilidade`, CONTABILIDADE); continue }
        const doc = digitos(ds.cnpj) || digitos(ds.cpf)
        if (!doc) { falta('0150', 'CNPJ', `a ${rotulo} não tem o CNPJ nem o CPF do destinatário`, ONDE); continue }
        const codPart = codigoDoParticipante(doc) ?? `C${doc}`
        if (!participantes.has(codPart) && !codigoDoParticipante(doc)) {
            if (!/^\d{7}$/.test(ds.codMun ?? '')) falta('0150', 'COD_MUN', `o destinatário ${ds.nome ?? doc} não tem o código do município no XML da ${rotulo}`, ONDE)
            if (!(ds.logradouro ?? '').trim()) falta('0150', 'END', `o destinatário ${ds.nome ?? doc} não tem o endereço no XML da ${rotulo}`, ONDE)
            if (!(ds.nome ?? '').trim()) falta('0150', 'NOME', `o destinatário da ${rotulo} não tem o nome (xNome)`, ONDE)
            const ie = ds.indIEDest === '1' ? (ds.ie ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase() : ''
            participantes.set(codPart, { documento: doc, linha: ['0150', codPart, texto(ds.nome ?? '', 100).valor, '1058', doc.length === 14 ? doc : '', doc.length === 11 ? doc : '', ie, ds.codMun ?? '', '',
                texto(ds.logradouro ?? '', 60).valor, texto(ds.numero ?? '', 10).valor, texto(ds.complemento ?? '', 60).valor, texto(ds.bairro ?? '', 60).valor] })
        }
        if (n.valorTotal === null) falta('C100', 'VL_DOC', `a ${rotulo} não tem o total (vNF) no XML`, ONDE)
        if (!['0', '1', '2', '3', '4', '9'].includes(n.modFrete ?? '')) falta('C100', 'IND_FRT', `a ${rotulo} não tem a modalidade do frete (modFrete) válida no XML`, ONDE)
        const grupos = new Map<string, { cst: string; cfop: string; aliq: string; opr: number; bc: number; icms: number; red: number; ipi: number }>()
        let ok = true
        for (const it of [...n.itens].sort((a, b) => a.numero - b.numero)) {
            const nome = `item ${it.numero} (${it.descricao}) da ${rotulo}`
            const cfop = digitos(it.cfop)
            if (cfop.length !== 4 || (cfop[0] !== '5' && cfop[0] !== '6')) { falta('C190', 'CFOP', `o ${nome} tem o CFOP ${it.cfop ?? '(vazio)'}, que não é de saída no país (5 ou 6): a escrituração é da contabilidade`, CONTABILIDADE); ok = false; continue }
            if (it.csosn) { falta('C190', 'CST_ICMS', `o ${nome} é do Simples Nacional (CSOSN ${it.csosn}): a escrituração da saída do optante é da contabilidade`, CONTABILIDADE); ok = false; continue }
            if (!it.cst || !/^\d$/.test(it.origem ?? '')) { falta('C190', 'CST_ICMS', `o ${nome} não tem a origem e o CST do ICMS no XML`, ONDE); ok = false; continue }
            if (n0(it.vSt) > 0.005 || n0(it.vFcpSt) > 0.005) { falta('E200', 'VL_ICMS_ST', `o ${nome} tem ICMS retido por substituição tributária: a apuração do ST (E200/E210) fica com a contabilidade`, CONTABILIDADE); ok = false; continue }
            if (n0(it.vFcp) > 0.005) { falta('C191', 'VL_FCP_OP', `o ${nome} tem FCP próprio: o C191 e o recolhimento do FCP ficam com a contabilidade`, CONTABILIDADE); ok = false; continue }
            if (contribuinteIpi && !it.cstIpi) { falta('E510', 'CST_IPI', `o ${nome} não tem o grupo do IPI (CST) e a empresa é contribuinte do IPI (IND_ATIV 0)`, ONDE); ok = false; continue }
            if (contribuinteIpi && it.cstIpi && !CST_IPI_DE_SAIDA.includes(it.cstIpi)) { falta('E510', 'CST_IPI', `o ${nome} tem o CST do IPI ${it.cstIpi}, que não é de saída (50 a 55, 99)`, ONDE); ok = false; continue }
            const cst = `${it.origem}${it.cst}`
            const debita = n0(it.vIcms) > 0.005
            if (debita && (it.bcIcms === null || it.aliqIcms === null)) { falta('C190', 'VL_BC_ICMS', `o ${nome} destaca ICMS e o XML não traz a base ou a alíquota`, ONDE); ok = false; continue }
            const aliq = debita ? numero(it.aliqIcms as number, 2) : ''
            const operacao = it.valorProduto - n0(it.desconto) + n0(it.frete) + n0(it.seguro) + n0(it.outras)
            const chave = `${cst}|${cfop}|${aliq}`
            const g = grupos.get(chave) ?? { cst, cfop, aliq, opr: 0, bc: 0, icms: 0, red: 0, ipi: 0 }
            g.opr += operacao + n0(it.vIpi)
            if (debita) {
                g.bc += it.bcIcms as number; g.icms += it.vIcms as number
                if (/^(20|70)$/.test(it.cst)) g.red += Math.max(0, operacao - (it.bcIcms as number))
            }
            g.ipi += n0(it.vIpi)
            grupos.set(chave, g)
            if (contribuinteIpi) ipi.push({ cfop, cstIpi: it.cstIpi as string, contabil: operacao + n0(it.vIpi), base: n0(it.vIpi) > 0.005 ? n0(it.bcIpi) : 0, ipi: n0(it.vIpi) })
        }
        if (!ok) continue
        const c190 = [...grupos.values()].sort((a, b) => (a.cst + a.cfop + a.aliq < b.cst + b.cfop + b.aliq ? -1 : 1))
        for (const g of c190) if (/^\d(20|70)$/.test(g.cst) && r2(g.red) <= 0) falta('C190', 'VL_RED_BC', `a ${rotulo} tem o CST ${g.cst} (redução de base) e a base não é menor que o valor da operação`, ONDE)
        const linhas190 = c190.map((g) => ['C190', g.cst, g.cfop, g.aliq, dinheiro(g.opr), dinheiro(g.bc), dinheiro(g.icms), '0,00', '0,00', dinheiro(g.red), dinheiro(g.ipi), ''])
        const soma = (i: number) => linhas190.reduce((s, l) => s + Math.round(Number(l[i].replace(',', '.')) * 100), 0) / 100
        const fim = `${n.emitidaEm.slice(0, 7)}-31`
        const dtEs = n.saidaEm && n.saidaEm >= n.emitidaEm && n.saidaEm.slice(0, 7) === n.emitidaEm.slice(0, 7) && n.saidaEm <= fim ? n.saidaEm.split('-').reverse().join('') : ''
        const itensSoma = (f: (i: NotaDeSaida['itens'][number]) => number | null) => n.itens.reduce((s, i) => s + n0(f(i)), 0)
        c.push(['C100', '1', '0', codPart, '55', '00', n.serie.padStart(3, '0'), n.numero, n.chave, n.emitidaEm.split('-').reverse().join(''), dtEs,
            dinheiro(n.valorTotal ?? 0), n.indPgto, dinheiro(itensSoma((i) => i.desconto)), '', dinheiro(itensSoma((i) => i.valorProduto)), n.modFrete ?? '',
            dinheiro(itensSoma((i) => i.frete)), dinheiro(itensSoma((i) => i.seguro)), dinheiro(itensSoma((i) => i.outras)),
            dinheiro(soma(5)), dinheiro(soma(6)), '0,00', '0,00', dinheiro(soma(10)), '', '', '', ''])
        c.push(...linhas190)
    }
    return { c, participantes: [...participantes.values()], ipi }
}
