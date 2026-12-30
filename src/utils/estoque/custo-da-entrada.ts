/**
 * O CUSTO DA ENTRADA NO ESTOQUE, item a item (dono do produto, 28/12/2026: "Calcula, por item, o CRÉDITO RECUPERÁVEL (sai do custo) e o NÃO
 * RECUPERÁVEL (entra no custo: IPI não creditável, ST, DIFAL, frete, seguro, outras despesas, menos desconto), PELA MATRIZ regime × segmento que já
 * existe no sistema. Não invente regra. Faltou dado: recusa nomeada."). Puro.
 *
 * A MATRIZ é a de `custo-liquido-do-item.ts` (`resolverFlagsDoItem`): regime × destinação × segmento × o CST da nota de compra decidem se cada
 * tributo credita. Nada é reescrito aqui. A destinação sai do SEGMENTO da empresa, sem escolha: INDUSTRIALIZACAO compra INSUMO, REVENDA compra para
 * REVENDA. Os outros segmentos (SERVICO) não têm destinação de estoque definida pelo dono do produto: recusa nomeada, nunca um padrão.
 *
 * OS VALORES DE ICMS E IPI são os da NOTA, em R$ (vICMS, vIPI, vICMSST, vFCPST), nunca recalculados por alíquota: a nota já traz o apurado
 * (o mesmo princípio de `difalValor` em `custo-liquido-do-item.ts`, "quem tem o número na mão não deve ser obrigado a reproduzi-lo").
 *
 * O PIS E A COFINS NÃO (dono do produto, 30/12/2026: "o cálculo de identificação do PIS e COFINS é diferente do ICMS"): o vPIS/vCOFINS da
 * nota é o DÉBITO do fornecedor, pela alíquota dele. O crédito é do COMPRADOR, calculado por ele — `creditoPisCofinsDoComprador`, a fonte
 * única em `src/utils/creditos/credito-pis-cofins.ts` (base = vProd − vDesc + vFrete + vSeg + vOutro − vICMS; 1,65% e 7,6% no Lucro Real).
 * Até 30/12/2026 esta função copiava o vPIS/vCOFINS da nota.
 *
 *   valor bruto      = vProd − vDesc + vFrete + vSeg + vOutro + vIPI + vICMSST + vFCPST + vIS  (o que o item custou na nota)
 *   crédito          = ICMS + PIS + COFINS + IPI, cada um só quando a matriz diz que credita (PIS e COFINS pela regra do comprador)
 *   não recuperável  = IPI que não credita + ST + FCP-ST + IS + frete + seguro + outras − desconto (o que entra no custo além do produto)
 *   valor líquido    = bruto − crédito
 *
 * O ICMS de emitente do Simples (CSOSN) credita o `vCredICMSSN` que a nota declara (LC 123/2006 art. 23 §1º), quando a matriz deixa o ICMS
 * creditar; sem o campo, nada.
 *
 * IBS e CBS (LC 214/2025): NÃO entram no custo do lote. O crédito deles é condicionado à LIQUIDAÇÃO e se apropria parcela a parcela no livro de
 * créditos (`credito_lancamento`, migração 20261228000002); em 2026, ano de teste, sem efeito.
 *
 * O IS (Imposto Seletivo, `vIS`) NÃO gera crédito: é sempre custo, não recuperável (dono do produto, 28/12/2026).
 *
 * O DIFAL de quem compra de outro estado é pago em guia própria, fora da nota: o XML não o traz, e esta conta não o inventa. A entrada manual
 * (nota em papel ou acerto) aceita o valor em `outras`.
 */
import { cstIcmsGeraCredito, cstIpiGeraCredito, resolverFlagsDoItem, type DestinacaoItem } from '@/utils/custo-liquido-do-item'
import { basePisCofinsDaAquisicao, creditoPisCofinsDoComprador } from '@/utils/creditos/credito-pis-cofins'
import type { TributosDoItem } from './nfe'

export type ValoresDaEntrada = {
    numero: number
    valorProduto: number
    frete: number | null
    seguro: number | null
    desconto: number | null
    outras: number | null
    tributos: TributosDoItem
}

export type ContextoFiscal = { regime: string | null; segmento: string | null }

export type Creditos = { icms: number; pis: number; cofins: number; ipi: number }
export type CustoDaEntrada =
    | {
        ok: true
        valorBruto: number
        creditos: Creditos
        creditoTotal: number
        naoRecuperavel: number
        valorLiquido: number
        /** Por que cada tributo não creditou (o motivo da matriz), para a pré-visualização. */
        semCredito: Partial<Record<keyof Creditos, string>>
        informativo: { ibs: number | null; cbs: number | null; is: number | null }
        /** O CST DE ENTRADA do PIS e da COFINS do comprador (50 com crédito; 70 a 75 sem; nulo fora do não cumulativo). */
        cstEntrada: { pis: string | null; cofins: string | null }
    }
    | { ok: false; recusa: string }

const REGIMES = new Set(['SIMPLES_NACIONAL', 'MEI', 'SIMPLES_HIBRIDO', 'LUCRO_PRESUMIDO', 'LUCRO_REAL'])
const DESTINACAO_DO_SEGMENTO: Record<string, DestinacaoItem> = { INDUSTRIALIZACAO: 'INSUMO', REVENDA: 'REVENDA' }

/** Arredonda ao centavo (os valores da nota já vêm em centavos; a soma não pode carregar 0,1 + 0,2). */
export const centavos = (v: number) => Math.round(v * 100) / 100

export function recusaDoContexto(ctx: ContextoFiscal): string | null {
    const regime = (ctx.regime ?? '').trim().toUpperCase()
    if (!regime) return 'A empresa não tem o regime tributário configurado (Configurações › Fiscal): o crédito da nota não se calcula sem ele.'
    if (!REGIMES.has(regime)) return `O regime tributário "${regime}" não está na matriz de crédito: o crédito da nota não se calcula.`
    const segmento = (ctx.segmento ?? '').trim().toUpperCase()
    if (!segmento) return 'A empresa não tem o segmento configurado (Configurações › Cálculo): a destinação da compra (insumo ou revenda) não se decide sem ele.'
    if (!DESTINACAO_DO_SEGMENTO[segmento]) return `O segmento ${segmento} não tem destinação de estoque definida (só INDUSTRIALIZACAO → insumo e REVENDA → revenda): o crédito não se calcula.`
    return null
}

export function custoDaEntrada(item: ValoresDaEntrada, ctx: ContextoFiscal): CustoDaEntrada {
    const recusa = recusaDoContexto(ctx)
    if (recusa) return { ok: false, recusa }
    const onde = `item ${item.numero}`
    const regime = (ctx.regime as string).trim().toUpperCase()
    const segmento = (ctx.segmento as string).trim().toUpperCase()
    const destinacao = DESTINACAO_DO_SEGMENTO[segmento]
    const t = item.tributos
    if (t.icmsCst && t.icmsCsosn) return { ok: false, recusa: `${onde}: a nota traz CST (${t.icmsCst}) e CSOSN (${t.icmsCsosn}) no ICMS ao mesmo tempo` }

    // a matriz, com o CST do ICMS e do IPI da nota. O CST de PIS/COFINS do fornecedor NÃO passa por ela: é o CST de SAÍDA dele, e quem o lê
    // é a regra do comprador (`creditoPisCofinsDoComprador`), que veda só a aquisição não sujeita ao pagamento (02 a 09).
    const flags = resolverFlagsDoItem({ regime, destinacao, segmento, cstIcms: t.icmsCst, cstIpi: t.ipiCst }, {})
    const semCredito: Partial<Record<keyof Creditos, string>> = {}

    // O VALOR que credita: o da nota; o CST que diz que há imposto e o valor ausente é falta de dado, não zero
    const exige = (valor: number | null, cstCredita: boolean | null, nome: string, cst: string | null): number | { recusa: string } => {
        if (valor !== null) return valor
        if (cstCredita === true) return { recusa: `${onde}: ${nome} com CST ${cst} sem o valor do imposto na nota` }
        return 0
    }
    const icmsNota = t.icmsCsosn ? (t.icmsCreditoSimples ?? 0) : exige(t.icmsValor, cstIcmsGeraCredito(t.icmsCst), 'ICMS', t.icmsCst)
    const ipiNota = exige(t.ipiValor, cstIpiGeraCredito(t.ipiCst), 'IPI', t.ipiCst)
    for (const v of [icmsNota, ipiNota]) if (typeof v !== 'number') return { ok: false, recusa: v.recusa }

    // PIS e COFINS: o crédito do COMPRADOR, sobre a aquisição menos o ICMS DESTACADO (o vICMS próprio; o CSOSN do Simples não destaca)
    const basePisCofins = basePisCofinsDaAquisicao({
        valorDaMercadoria: item.valorProduto, desconto: item.desconto, frete: item.frete, seguro: item.seguro, outras: item.outras,
        icmsDestacado: t.icmsCsosn ? null : t.icmsValor,
    })
    const pc = creditoPisCofinsDoComprador({
        credita: flags.PIS_COFINS.ativo, motivoDaMatriz: flags.PIS_COFINS.motivo ?? null, regime, base: basePisCofins,
        cstPis: t.pisCst, cstCofins: t.cofinsCst, onde,
    })
    if ('recusa' in pc) return { ok: false, recusa: pc.recusa }

    const credito = (ativo: boolean, valor: number, chave: keyof Creditos, motivo: string | undefined): number => {
        if (ativo) return valor
        if (valor > 0) semCredito[chave] = motivo ?? 'não credita pelo padrão da destinação (matriz regime × segmento)'
        return 0
    }
    // o PIS e a COFINS sem crédito ganham o motivo quando havia o que creditar: no não cumulativo (o CST de entrada existe), ou quando a nota
    // destacou o tributo (como antes, para os outros regimes: o motivo diz por que o destacado não vira crédito)
    const motivo = (c: typeof pc.pis, destacado: number | null): string | null =>
        c.valor === 0 && c.base > 0 && c.motivo && (c.cstEntrada !== null || (destacado ?? 0) > 0) ? c.motivo : null
    const mp = motivo(pc.pis, t.pisValor); if (mp) semCredito.pis = mp
    const mc = motivo(pc.cofins, t.cofinsValor); if (mc) semCredito.cofins = mc
    const creditos: Creditos = {
        icms: centavos(credito(flags.ICMS.ativo, icmsNota as number, 'icms', flags.ICMS.motivo)),
        pis: pc.pis.valor,
        cofins: pc.cofins.valor,
        ipi: centavos(credito(flags.IPI.ativo, ipiNota as number, 'ipi', flags.IPI.motivo)),
    }
    const ipi = ipiNota as number
    const st = (t.icmsStValor ?? 0) + (t.fcpStValor ?? 0) + (t.isValor ?? 0)
    const acessorios = (item.frete ?? 0) + (item.seguro ?? 0) + (item.outras ?? 0) - (item.desconto ?? 0)
    const valorBruto = centavos(item.valorProduto + acessorios + ipi + st)
    const creditoTotal = centavos(creditos.icms + creditos.pis + creditos.cofins + creditos.ipi)
    const naoRecuperavel = centavos((ipi - creditos.ipi) + st + acessorios)
    const valorLiquido = centavos(valorBruto - creditoTotal)
    if (valorLiquido < 0) return { ok: false, recusa: `${onde}: o crédito (R$ ${creditoTotal.toFixed(2)}) passa do valor do item (R$ ${valorBruto.toFixed(2)})` }
    return {
        ok: true, valorBruto, creditos, creditoTotal, naoRecuperavel, valorLiquido, semCredito, informativo: { ibs: t.ibsValor, cbs: t.cbsValor, is: t.isValor },
        cstEntrada: { pis: pc.pis.cstEntrada, cofins: pc.cofins.cstEntrada },
    }
}

/**
 * A CONVERSÃO para a unidade de estoque (`custo-liquido-por-fracao.md`: a cascata roda na unidade de COMPRA; depois divide pela medida). O fator
 * é quantas unidades de estoque há em UMA unidade comercial da nota (1 barra = 6 m → 6). Fator ausente, zero ou negativo: recusa, nunca 1.
 */
export function naUnidadeDeEstoque(quantidadeComercial: number, valorLiquido: number, fator: number | null):
    { ok: true; quantidade: number; custoUnitario: number } | { ok: false; recusa: string } {
    if (fator === null || !Number.isFinite(fator) || !(fator > 0)) return { ok: false, recusa: 'o fator de conversão para a unidade de estoque não foi informado (ou não é positivo)' }
    const quantidade = Math.round(quantidadeComercial * fator * 1e6) / 1e6
    if (!(quantidade > 0)) return { ok: false, recusa: 'a quantidade na unidade de estoque não é positiva' }
    return { ok: true, quantidade, custoUnitario: Math.round((valorLiquido / quantidade) * 1e6) / 1e6 }
}
