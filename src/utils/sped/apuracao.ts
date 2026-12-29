/**
 * A APURAÇÃO DO ICMS E DO IPI (Bloco E) E A DECLARAÇÃO DO BLOCO 1 (1010) do arquivo EFD ICMS/IPI (dono do produto, 30/12/2026: "Resolva esses
 * erros, da apuração, da declaração"). Puro. Fonte: Guia Prático 3.2.5 (E001, E100, E110, E116 nas págs. 225 a 232; E500, E510, E520 nas págs.
 * 251 a 253; 1001 e 1010 nas págs. 289 e 290).
 *
 *  - E100: o período do arquivo (um período, sem lacuna). E110, com os valores das OPERAÇÕES PRÓPRIAS, a partir dos C190 do próprio arquivo:
 *    VL_TOT_DEBITOS = Σ VL_ICMS dos C190 das saídas (C100 IND_OPER 1); VL_TOT_CREDITOS = Σ VL_ICMS dos C190 das entradas (IND_OPER 0; só têm valor
 *    as com direito ao crédito, Guia C100 "IMPORTANTE"). Ajustes, estornos, deduções e débitos especiais: ZERO, porque o sistema não escreve E111
 *    nem C197 (nada inventado). VL_SLD_CREDOR_ANT: o saldo credor transportado (abaixo). Saldo = débitos − créditos − saldo anterior: ≥ 0 é o
 *    VL_SLD_APURADO e o VL_ICMS_RECOLHER; < 0, o valor absoluto vai ao VL_SLD_CREDOR_TRANSPORTAR (campos 11, 13 e 14).
 *  - E116 (campo 13: "VL_ICMS_RECOLHER + DEB_ESP = Σ VL_OR do E116"): um registro quando há ICMS a recolher, COD_OR 000 (ICMS a recolher, Tabela
 *    5.4), o código de receita da UF e o dia do vencimento no mês seguinte, ambos da configuração (sem padrão: faltando, recusa nomeada).
 *  - E500/E510/E520, só para o contribuinte do IPI (IND_ATIV 0; E001: "deverão ser informados os registros E500 e seus filhos"): período MENSAL
 *    (IND_APUR 0: o período de apuração do IPI é mensal, art. 259 do RIPI/2010, Decreto 7.212; o decendial é exceção de produtos específicos);
 *    E510 por CFOP + CST_IPI (o valor contábil, a base e o IPI dos itens: C170 das entradas, os itens da NF-e de emissão própria nas saídas); E520
 *    com VL_DEB_IPI = Σ E510 dos CFOP 5/6, VL_CRED_IPI = Σ E510 dos CFOP 1/2/3, outros débitos e créditos zero (sem E530), e o saldo credor.
 *  - 1001/1010: as 13 respostas S/N da Configuração do SPED; sem resposta, recusa; "S" obriga um registro que o sistema não escreve: recusa.
 *  - O SALDO CREDOR ANTERIOR (`saldoCredorAnterior`): no primeiro mês apurado pelo sistema (configurado), o saldo digitado na configuração (zero
 *    só se o usuário digitar zero); nos meses seguintes, o VL_SLD_CREDOR_TRANSPORTAR (e o VL_SC_IPI) da última geração do MÊS ANTERIOR. Sem a
 *    geração do mês anterior, recusa: "gere antes o arquivo de MM/AAAA".
 */
import { dinheiro } from './formato'
import { PERGUNTAS_DO_1010 } from './leiaute'
import type { Falta } from './gerador'
import type { ParcelaDoIpi } from './bloco-c-saidas'

export type RespostasDo1010 = Record<string, 'S' | 'N' | null>
export type SaldoInicial = { competencia: string | null; icms: number | null; ipi: number | null }
export type ApuracaoGravada = { competencia: string; icms: number | null; ipi: number | null }
export type ObrigacaoDoIcms = { codReceita: string | null; diaVencimento: number | null }
export type ResultadoDaApuracao = { registros: string[][]; icmsTransportar: number; ipiTransportar: number | null; icmsRecolher: number; ipiRecolher: number | null }

const CONFIG = 'Fiscal › SPED › Configuração do arquivo'
const mesExtenso = (c: string) => c.split('-').reverse().join('/')
const centavos = (v: string) => Math.round(Number(v.replace(',', '.')) * 100)
const ddmmaaaa = (iso: string) => iso.split('-').reverse().join('')

export function mesAnterior(competencia: string): string {
    const [a, m] = competencia.split('-').map(Number)
    return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}

/** O saldo credor do período anterior (ICMS e, para o contribuinte, IPI), ou as faltas que impedem sabê-lo. */
export function saldoCredorAnterior(competencia: string, contribuinteIpi: boolean, inicial: SaldoInicial, anterior: ApuracaoGravada | null, faltas: Falta[]): { icms: number; ipi: number | null } | null {
    const falta = (campo: string, oQue: string, onde = CONFIG) => faltas.push({ registro: campo === 'VL_SD_ANT_IPI' ? 'E520' : 'E110', campo, oQue, onde })
    if (!inicial.competencia) {
        falta('VL_SLD_CREDOR_ANT', 'o primeiro mês apurado pelo sistema e o saldo credor de ICMS transportado para ele não foram informados (sem padrão: zero só se você digitar zero)')
        return null
    }
    if (competencia < inicial.competencia) {
        falta('VL_SLD_CREDOR_ANT', `${mesExtenso(competencia)} é anterior ao primeiro mês apurado pelo sistema (${mesExtenso(inicial.competencia)}): a apuração dele é da contabilidade`)
        return null
    }
    if (competencia === inicial.competencia) {
        let ok = true
        if (inicial.icms === null) { falta('VL_SLD_CREDOR_ANT', `o saldo credor de ICMS transportado para ${mesExtenso(competencia)} não foi informado (zero só se você digitar zero)`); ok = false }
        if (contribuinteIpi && inicial.ipi === null) { falta('VL_SD_ANT_IPI', `o saldo credor de IPI transportado para ${mesExtenso(competencia)} não foi informado (zero só se você digitar zero)`); ok = false }
        return ok ? { icms: inicial.icms as number, ipi: contribuinteIpi ? (inicial.ipi as number) : null } : null
    }
    const antes = mesAnterior(competencia)
    if (!anterior || anterior.competencia !== antes || anterior.icms === null) {
        falta('VL_SLD_CREDOR_ANT', `gere antes o arquivo de ${mesExtenso(antes)}: o saldo credor anterior de ${mesExtenso(competencia)} é o saldo a transportar do E110 dele`, 'Fiscal › SPED (o mês anterior)')
        return null
    }
    if (contribuinteIpi && anterior.ipi === null) {
        falta('VL_SD_ANT_IPI', `o arquivo de ${mesExtenso(antes)} foi gerado sem a apuração do IPI (E520): gere-o de novo para transportar o saldo credor`, 'Fiscal › SPED (o mês anterior)')
        return null
    }
    return { icms: anterior.icms, ipi: contribuinteIpi ? anterior.ipi : null }
}

/** O 1010 das respostas da configuração; sem resposta ou com "S" (registro que o sistema não escreve), falta nomeada. */
export function registro1010(respostas: RespostasDo1010, faltas: Falta[]): string[] {
    const linha = ['1010']
    for (const p of PERGUNTAS_DO_1010) {
        const r = respostas[p.chave] ?? null
        if (r === null) faltas.push({ registro: '1010', campo: p.campo, oQue: `sem resposta: "${p.pergunta}"`, onde: `${CONFIG} › Declarações do Bloco 1` })
        else if (r === 'S') faltas.push({ registro: p.registro, campo: p.campo, oQue: `a resposta "Sim" a "${p.pergunta}" obriga o registro ${p.registro}, que o sistema não escreve: este arquivo fica com a contabilidade`, onde: 'a contabilidade' })
        linha.push(r ?? '')
    }
    return linha
}

/** Os totais do ICMS dos C190, separados pelo IND_OPER do C100 a que pertencem. */
export function icmsDosC190(registros: readonly string[][]): { debitos: number; creditos: number } {
    let operacao = ''
    let debitos = 0, creditos = 0
    for (const r of registros) {
        if (r[0] === 'C100') operacao = r[1]
        else if (r[0] === 'C190') { if (operacao === '1') debitos += centavos(r[6]); else if (operacao === '0') creditos += centavos(r[6]) }
    }
    return { debitos: debitos / 100, creditos: creditos / 100 }
}

/** O dia do vencimento no MÊS SEGUINTE ao da apuração; o dia que não existe naquele mês é falta (nunca o último dia no lugar). */
export function vencimento(competencia: string, dia: number): string | null {
    const [a, m] = competencia.split('-').map(Number)
    const [ano, mes] = m === 12 ? [a + 1, 1] : [a, m + 1]
    const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
    return dia > ultimo ? null : `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

export function montarApuracao(o: {
    competencia: string; inicio: string; fim: string; contribuinteIpi: boolean; registrosDoC: readonly string[][]; ipi: readonly ParcelaDoIpi[]
    saldo: { icms: number; ipi: number | null }; obrigacao: ObrigacaoDoIcms; faltas: Falta[]
}): ResultadoDaApuracao {
    const r: string[][] = []
    const { debitos, creditos } = icmsDosC190(o.registrosDoC)
    const c = (v: number) => Math.round(v * 100)
    const expressao = c(debitos) - c(creditos) - c(o.saldo.icms)
    const apurado = expressao >= 0 ? expressao : 0
    const transportar = expressao < 0 ? -expressao : 0
    const recolher = apurado
    r.push(['E100', ddmmaaaa(o.inicio), ddmmaaaa(o.fim)])
    r.push(['E110', dinheiro(debitos), '0,00', '0,00', '0,00', dinheiro(creditos), '0,00', '0,00', '0,00', dinheiro(o.saldo.icms), dinheiro(apurado / 100), '0,00',
        dinheiro(recolher / 100), dinheiro(transportar / 100), '0,00'])
    if (recolher > 0) {
        const { codReceita, diaVencimento } = o.obrigacao
        const onde = `${CONFIG} › Recolhimento do ICMS`
        if (!codReceita) o.faltas.push({ registro: 'E116', campo: 'COD_REC', oQue: `há ICMS a recolher (${dinheiro(recolher / 100)}) e o código de receita da UF não foi informado`, onde })
        if (diaVencimento === null) o.faltas.push({ registro: 'E116', campo: 'DT_VCTO', oQue: `há ICMS a recolher (${dinheiro(recolher / 100)}) e o dia do vencimento não foi informado`, onde })
        const venc = diaVencimento === null ? null : vencimento(o.competencia, diaVencimento)
        if (diaVencimento !== null && !venc) o.faltas.push({ registro: 'E116', campo: 'DT_VCTO', oQue: `o dia ${diaVencimento} não existe no mês seguinte a ${mesExtenso(o.competencia)}: informe o dia de vencimento que a UF fixa para esse mês`, onde })
        r.push(['E116', '000', dinheiro(recolher / 100), venc ? ddmmaaaa(venc) : '', codReceita ?? '', '', '', '', '', `${o.competencia.slice(5, 7)}${o.competencia.slice(0, 4)}`])
    }
    let ipiTransportar: number | null = null
    let ipiRecolher: number | null = null
    if (o.contribuinteIpi) {
        r.push(['E500', '0', ddmmaaaa(o.inicio), ddmmaaaa(o.fim)])
        const grupos = new Map<string, { cfop: string; cst: string; cont: number; bc: number; ipi: number }>()
        for (const p of o.ipi) {
            const k = `${p.cfop}|${p.cstIpi}`
            const g = grupos.get(k) ?? { cfop: p.cfop, cst: p.cstIpi, cont: 0, bc: 0, ipi: 0 }
            g.cont += c(p.contabil); g.bc += c(p.base); g.ipi += c(p.ipi)
            grupos.set(k, g)
        }
        let deb = 0, cred = 0
        for (const g of [...grupos.values()].sort((a, b) => (a.cfop + a.cst < b.cfop + b.cst ? -1 : 1))) {
            r.push(['E510', g.cfop, g.cst, dinheiro(g.cont / 100), dinheiro(g.bc / 100), dinheiro(g.ipi / 100)])
            if ('56'.includes(g.cfop[0])) deb += g.ipi; else cred += g.ipi
        }
        const exp = deb - c(o.saldo.ipi ?? 0) - cred
        ipiTransportar = exp < 0 ? -exp / 100 : 0
        ipiRecolher = exp >= 0 ? exp / 100 : 0
        r.push(['E520', dinheiro(o.saldo.ipi ?? 0), dinheiro(deb / 100), dinheiro(cred / 100), '0,00', '0,00', dinheiro(ipiTransportar), dinheiro(ipiRecolher)])
    }
    return { registros: r, icmsTransportar: transportar / 100, ipiTransportar, icmsRecolher: recolher / 100, ipiRecolher }
}
