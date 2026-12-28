/**
 * O CUSTO DA ENTRADA NO ESTOQUE, item a item (dono do produto, 28/12/2026: "Calcula, por item, o CRÉDITO RECUPERÁVEL (sai do custo) e o NÃO
 * RECUPERÁVEL (entra no custo: IPI não creditável, ST, DIFAL, frete, seguro, outras despesas, menos desconto), PELA MATRIZ regime × segmento que já
 * existe no sistema. Não invente regra. Faltou dado: recusa nomeada."). Puro.
 *
 * A MATRIZ é a de `custo-liquido-do-item.ts` (`resolverFlagsDoItem`): regime × destinação × segmento × o CST da nota de compra decidem se cada
 * tributo credita. Nada é reescrito aqui. A destinação sai do SEGMENTO da empresa, sem escolha: INDUSTRIALIZACAO compra INSUMO, REVENDA compra para
 * REVENDA. Os outros segmentos (SERVICO) não têm destinação de estoque definida pelo dono do produto: recusa nomeada, nunca um padrão.
 *
 * OS VALORES são os da NOTA, em R$ (vICMS, vPIS, vCOFINS, vIPI, vICMSST, vFCPST), nunca recalculados por alíquota: a nota já traz o apurado
 * (o mesmo princípio de `difalValor` em `custo-liquido-do-item.ts`, "quem tem o número na mão não deve ser obrigado a reproduzi-lo").
 *
 *   valor bruto      = vProd − vDesc + vFrete + vSeg + vOutro + vIPI + vICMSST + vFCPST + vIS  (o que o item custou na nota)
 *   crédito          = ICMS + PIS + COFINS + IPI, cada um só quando a matriz diz que credita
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
import { cstIcmsGeraCredito, cstIpiGeraCredito, cstPisCofinsGeraCredito, resolverFlagsDoItem, type DestinacaoItem } from '@/utils/custo-liquido-do-item'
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

    // a matriz, com o CST de cada tributo (PIS e COFINS têm CST próprio na nota; cada um passa pela sua)
    const base = { regime, destinacao, segmento }
    const flagsPis = resolverFlagsDoItem({ ...base, cstIcms: t.icmsCst, cstIpi: t.ipiCst, cstPisCofins: t.pisCst }, {})
    const flagsCofins = resolverFlagsDoItem({ ...base, cstPisCofins: t.cofinsCst }, {})
    const semCredito: Partial<Record<keyof Creditos, string>> = {}

    // O VALOR que credita: o da nota; o CST que diz que há imposto e o valor ausente é falta de dado, não zero
    const exige = (valor: number | null, cstCredita: boolean | null, nome: string, cst: string | null): number | { recusa: string } => {
        if (valor !== null) return valor
        if (cstCredita === true) return { recusa: `${onde}: ${nome} com CST ${cst} sem o valor do imposto na nota` }
        return 0
    }
    const icmsNota = t.icmsCsosn ? (t.icmsCreditoSimples ?? 0) : exige(t.icmsValor, cstIcmsGeraCredito(t.icmsCst), 'ICMS', t.icmsCst)
    const pisNota = exige(t.pisValor, cstPisCofinsGeraCredito(t.pisCst), 'PIS', t.pisCst)
    const cofinsNota = exige(t.cofinsValor, cstPisCofinsGeraCredito(t.cofinsCst), 'COFINS', t.cofinsCst)
    const ipiNota = exige(t.ipiValor, cstIpiGeraCredito(t.ipiCst), 'IPI', t.ipiCst)
    for (const v of [icmsNota, pisNota, cofinsNota, ipiNota]) if (typeof v !== 'number') return { ok: false, recusa: v.recusa }

    const credito = (ativo: boolean, valor: number, chave: keyof Creditos, motivo: string | undefined): number => {
        if (ativo) return valor
        if (valor > 0) semCredito[chave] = motivo ?? 'não credita pelo padrão da destinação (matriz regime × segmento)'
        return 0
    }
    const creditos: Creditos = {
        icms: centavos(credito(flagsPis.ICMS.ativo, icmsNota as number, 'icms', flagsPis.ICMS.motivo)),
        pis: centavos(credito(flagsPis.PIS_COFINS.ativo, pisNota as number, 'pis', flagsPis.PIS_COFINS.motivo)),
        cofins: centavos(credito(flagsCofins.PIS_COFINS.ativo, cofinsNota as number, 'cofins', flagsCofins.PIS_COFINS.motivo)),
        ipi: centavos(credito(flagsPis.IPI.ativo, ipiNota as number, 'ipi', flagsPis.IPI.motivo)),
    }
    const ipi = ipiNota as number
    const st = (t.icmsStValor ?? 0) + (t.fcpStValor ?? 0) + (t.isValor ?? 0)
    const acessorios = (item.frete ?? 0) + (item.seguro ?? 0) + (item.outras ?? 0) - (item.desconto ?? 0)
    const valorBruto = centavos(item.valorProduto + acessorios + ipi + st)
    const creditoTotal = centavos(creditos.icms + creditos.pis + creditos.cofins + creditos.ipi)
    const naoRecuperavel = centavos((ipi - creditos.ipi) + st + acessorios)
    const valorLiquido = centavos(valorBruto - creditoTotal)
    if (valorLiquido < 0) return { ok: false, recusa: `${onde}: o crédito (R$ ${creditoTotal.toFixed(2)}) passa do valor do item (R$ ${valorBruto.toFixed(2)})` }
    return { ok: true, valorBruto, creditos, creditoTotal, naoRecuperavel, valorLiquido, semCredito, informativo: { ibs: t.ibsValor, cbs: t.cbsValor, is: t.isValor } }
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
