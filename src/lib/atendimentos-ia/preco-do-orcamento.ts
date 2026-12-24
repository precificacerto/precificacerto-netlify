/**
 * O PREÇO DO ORÇAMENTO I.A. FORMADO NO SERVIDOR — a cadeia do "sim" (dono do produto, 11/11/2026: "o sim do levantamento dispara TUDO, sem
 * intervenção humana"), com a condição (c): NENHUMA terceira cópia. A conta é a dos dois módulos que a tela também chama —
 * `calcularNoMotorDoProduto` (o `doProductCalc`) e `formarPrecoDoProduto` (o `ProductPrice`) —, e este módulo só LIGA as entradas como a tela
 * as liga no modo orçamento de industrialização (`content.component.tsx`, `ehOrcamentoDeIndustrializacao`):
 *
 * - sem produto: personalizado nulo, IRPJ adicional 0, frete/seguro/acessórias 0, IS 0, IPI 0, códigos de base nulos, redução nula, não revenda;
 * - os três percentuais com que o orçamento chegou (nulo entra como 0) e os minutos da fabricação dos itens (`entradaDoMotor`);
 * - os impostos da EMPRESA: o ICMS interno da UF dela (só LR, LP e Simples Híbrido o leem); o PIS/COFINS da referência do regime (LR e LP);
 *   o IBS e a CBS de referência (nulo não entra, nem como zero);
 * - as faltas, o preço não formado e a interna pelas MESMAS funções do salvar da tela (`faltasDaPrecificacao`, `internaParaGravar`).
 *
 * A prova de que a ligação é a da tela é o teste permanente `o-servidor-forma-o-preco-da-tela.test.tsx` (servidor = tela, ao centavo, com a
 * mutação de um centavo que tem de morrer). Módulo puro: a leitura do banco fica em `preco-do-orcamento-servidor.ts`.
 */
import { calcularNoMotorDoProduto, tipoDeCalculoEfetivo } from '@/utils/motor-do-produto'
import { formarPrecoDoProduto, type PrecoDoProduto } from '@/utils/preco-do-produto'
import { faltasDosTributosDoPreco } from '@/utils/tributo-por-dentro-informado'
import { tributosUsados } from './tributos-manuais'
import { PRODUCT_PRICE_INFO_BASE } from '@/utils/product-price-info-base'
import { pisCofinsDaReferenciaDoTenant } from '@/utils/ncm-pis-cofins'
import { resolveReducoesDoItem } from '@/utils/classificacao-fiscal'
import { resolveMonthlyWorkload } from '@/utils/resolve-monthly-workload'
import type { CalcBaseType } from '@/types/calc-base.type'
import type { LoggedUser } from '@/types/logged-user.type'
import {
    entradaDoMotor, FALTA_DA_ALIQUOTA_DO_DAS, faltasDaPrecificacao, internaParaGravar, PRESET_DA_COMERCIALIZACAO, somaDasLinhas, tipoDoProdutoDoOrcamento,
    type OrcamentoNaPrecificacao,
} from './precificacao-do-orcamento'

export type EmpresaDoPreco = {
    usuario: Pick<LoggedUser, 'calcType' | 'taxableRegime' | 'monthlyWorkloadInMinutes' | 'unitMeasure' | 'numProductiveSectorEmployee'>
    calcBase: CalcBaseType
    /** O ICMS interno da UF da empresa, em %; `null` = a UF ou a alíquota não estão cadastradas. */
    icmsDaUf: number | null
    /** `ibs_reference_pct`/`cbs_reference_pct` da empresa; `null` = não informado (não entra, nem como zero). */
    ibsDaEmpresa: number | null
    cbsDaEmpresa: number | null
    /**
     * O CNPJ a que a FAMÍLIA do orçamento pertence (dono do produto, 06/12/2026): a revenda de portas internas é de um CNPJ do Simples Nacional,
     * e a compra e a venda saem por ele. `undefined`/`null` = a família não tem CNPJ vinculado: vale o regime da empresa, como sempre. No Simples,
     * IRPJ, CSLL, ICMS e PIS/COFINS viram UMA linha, o DAS, na alíquota que o onboarding gravou; comissão, lucro, reserva e despesas seguem.
     */
    cnpjDaFamilia?: { regime: 'LUCRO_REAL' | 'SIMPLES_NACIONAL'; dasPct: number | null } | null
}

export type PrecoDoOrcamento = {
    valor_venda: number
    valor_operacao_interna: number
    comissao_percentual: number
    reserva_tecnica_percentual: number
    lucro_projetado_percentual: number
}

/** As frases que a tela também diz (`content.component.tsx`, `salvarOrcamento`): o servidor recusa pelas mesmas. */
export const FALTA_DA_CARGA_HORARIA = 'a carga horária da equipe produtiva (Configurações → Equipe): sem ela o valor do minuto não existe'
/** A família é do Simples Nacional e o CNPJ dela não tem a alíquota do DAS: a frase mora em `precificacao-do-orcamento.ts` (a tela e o servidor dizem a mesma). */
export { FALTA_DA_ALIQUOTA_DO_DAS }
export const FALTA_DO_PRECO_FORMADO = 'o preço formado: a precificação não saiu (confira os percentuais e a margem)'

/**
 * O QUE A CONTA JÁ CALCULOU, exposto para o gravador do PRODUTO do orçamento (`produto-do-orcamento.ts`, 23/12/2026): o produto `IA-<número>` grava
 * os campos que a tela gravava a partir destes mesmos números (`productPriceInfo` = `info`, o `ProductPrice` = `p`, os tributos em uso = `em`).
 * Não muda o preço: é o retorno do que já estava aqui.
 */
export type ContaDoPrecoDoOrcamento = {
    /** O `productPriceInfo` da tela: `productCost`, `totalProductPrice` e os três percentuais. */
    info: Record<string, unknown>
    p: PrecoDoProduto
    em: ReturnType<typeof tributosUsados>
    /** Os sugeridos das credenciais da empresa — o estado da tela (`icmsPct`, `pisCofinsLRPct`), que é o que ela gravava em `icms_pct`/`pis_cofins_pct`. */
    sugeridos: { icms: number | null; pisCofinsEfetivo: number | null }
    das: number | null
    usuario: EmpresaDoPreco['usuario']
    calcBase: CalcBaseType
    productType: 'PRODUZIDO' | 'REVENDA'
    /** A referência de IBS e CBS da empresa (`tenant_settings`), lida como a tela a lê. */
    ibsDaEmpresa: number | null
    cbsDaEmpresa: number | null
}

/**
 * `faltas` com `conta`: o preço NÃO se forma hoje, mas a conta chegou a rodar (a falta é a reconciliação, o formato, o preço não formado…). O gravador do
 * produto usa essa conta para os tributos e grava o preço da PRECIFICAÇÃO GRAVADA (23/12/2026, `produto-do-orcamento-servidor.ts`). As faltas de
 * antes da conta (a alíquota do DAS, a carga horária) vêm sem `conta`. O preço continua não se formando: quem grava preço lê só `preco`.
 */
export function formarPrecoDoOrcamento(orcamento: OrcamentoNaPrecificacao, empresa: EmpresaDoPreco): { preco: PrecoDoOrcamento; conta: ContaDoPrecoDoOrcamento } | { faltas: string[]; conta?: ContaDoPrecoDoOrcamento } {
    const { calcBase } = empresa
    // o CNPJ da família no Simples: a conta é a do Simples, com o DAS como o imposto único (`customTaxPercent`, o mesmo campo que a tela usa)
    const simples = empresa.cnpjDaFamilia?.regime === 'SIMPLES_NACIONAL'
    const das = simples ? empresa.cnpjDaFamilia?.dasPct ?? null : null
    if (simples && !(typeof das === 'number' && Number.isFinite(das) && das > 0 && das < 100)) return { faltas: [FALTA_DA_ALIQUOTA_DO_DAS] }
    const usuario = simples ? { ...empresa.usuario, taxableRegime: 'SIMPLES_NACIONAL' } : empresa.usuario
    const regime = usuario.taxableRegime
    const isLucroReal = regime === 'LUCRO_REAL'
    const isLucroPresumido = regime === 'LUCRO_PRESUMIDO'
    const isLRorLP = isLucroReal || isLucroPresumido
    const isLRorLPorSH = isLRorLP || regime === 'SIMPLES_HIBRIDO'
    const modo = { tipo: 'orcamento' as const, itens: orcamento.itens }
    // O TIPO DO PRODUTO pelo formato das famílias (23/11/2026): a REVENDA espelha o produto de revenda da tela de produto — o motor zera a mão
    // de obra de produção e os minutos, e aplica a margem de contribuição. O formato que não vale é falta (`faltasDaPrecificacao`), abaixo
    const productType = tipoDoProdutoDoOrcamento(orcamento)

    const inicial = {
        ...PRODUCT_PRICE_INFO_BASE,
        salesCommissionPercent: orcamento.comissao_percentual ?? 0,
        rtReservePercent: orcamento.reserva_tecnica_percentual ?? 0,
        productProfitPercent: orcamento.lucro_projetado_percentual ?? 0,
        productWorkloadInMinutes: entradaDoMotor(modo, { itemsPriceSum: 0, workloadMinutes: 0 }).productWorkloadMinutes,
    }
    // o bloqueio da carga horária da tela (`isWorkloadBlocking`): a industrialização com minutos e sem a carga da equipe
    const carga = resolveMonthlyWorkload(usuario.monthlyWorkloadInMinutes, usuario.unitMeasure, usuario.numProductiveSectorEmployee)
    if (carga.isUnset && tipoDeCalculoEfetivo(productType, usuario.calcType) !== 'REVENDA' && inicial.productWorkloadInMinutes > 0) {
        return { faltas: [FALTA_DA_CARGA_HORARIA] }
    }

    const conta = calcularNoMotorDoProduto({
        currentUser: usuario, calcBase, productType, productPriceInfo: inicial, additionalIrpjPercent: 0, customTaxPercent: das,
        isLRorLP, modo, itemsPriceSum: 0,
    })
    const info = conta ? { ...inicial, ...conta.campos, ...conta.porProdutoDoServico(inicial) } : inicial

    // os impostos da empresa, como a tela os lê (`fetchIvaRefRates` só roda em LR, LP e Simples Híbrido)
    const icmsDaUf = isLRorLPorSH ? empresa.icmsDaUf : null
    const pisCofinsDaUf = isLRorLP && icmsDaUf !== null ? pisCofinsDaReferenciaDoTenant({ isLucroReal, isLucroPresumido, icmsPct: icmsDaUf }) : null
    const reducoesDaEmpresa = resolveReducoesDoItem({ iva_reduction_ibs_pct: null, iva_reduction_cbs_pct: null, iva_dual_reduction_factor: null })
    // 0077 — O QUE O VENDEDOR EDITOU À MÃO (marca "manual": tributos) É MANTIDO: o preço usa o tributo manual no lugar do sugerido pelas credenciais, como a
    // tela (`tributosUsados`); o resto vem do vigente de hoje. Sem edição manual o resultado é o de antes, byte a byte (as sugestões voltam como estão)
    const em = tributosUsados({
        icms: icmsDaUf, pisCofinsNominal: isLucroReal ? 9.25 : isLucroPresumido ? 3.65 : null, pisCofinsEfetivo: pisCofinsDaUf,
        ibs: isLRorLPorSH ? empresa.ibsDaEmpresa : null, cbs: isLRorLPorSH ? empresa.cbsDaEmpresa : null, is: 0, ipi: 0,
        reducaoIbs: reducoesDaEmpresa.ibs ?? null, reducaoCbs: reducoesDaEmpresa.cbs ?? null,
    }, orcamento.tributos_manuais ?? null)
    const icmsEmUso = em.icms
    const pisCofins = em.pisCofinsEfetivo
    const p = formarPrecoDoProduto({
        currentUser: usuario, calcBase, productPriceInfo: info, customTaxPercent: das, additionalIrpjPercent: 0,
        icmsPct: icmsEmUso ?? 0, pisCofinsLRPct: pisCofins ?? 0, freightValue: 0, insuranceValue: 0, accessoryExpensesValue: 0,
        ibsPct: isLRorLPorSH ? em.ibs : null, cbsPct: isLRorLPorSH ? em.cbs : null, isPct: em.is ?? 0, ipiPct: em.ipi ?? 0,
        ibsBaseCode: null, cbsBaseCode: null, isBaseCode: null, ipiBaseCode: null,
        ivaReductionIbsPct: em.reducaoIbs, ivaReductionCbsPct: em.reducaoCbs,
        // a REVENDA do orçamento (0112) é a do produto de revenda da tela (`content-resale.tsx` passa `isResaleProduct`): a fórmula da revenda, custo líquido ÷ divisor
        isResaleProduct: productType === 'REVENDA',
    })

    const faltas = faltasDaPrecificacao({
        orcamento, fiscal: { ...PRESET_DA_COMERCIALIZACAO }, aliquotaDoNcm: null,
        referenciaDoTenant: isLRorLP ? icmsEmUso !== null : null,
        // sem o motor formado não há custo a reconciliar: a falta é o preço não formado (abaixo), nunca "recalcule", que mandaria refazer um
        // cálculo que está certo (a tela, ali, mantém o custo da rodada anterior do motor e também não acusa a reconciliação)
        custoDoMotor: conta ? Number(info.productCost) || 0 : somaDasLinhas(orcamento.itens),
    })
    // NULO NÃO É ZERO (10/11/2026), aqui como na tela: no Lucro Real e no Presumido, o ICMS ou o PIS/COFINS NÃO INFORMADOS (a UF da empresa sem
    // ICMS interno) não formam preço — a conta acima usa número, e a FALTA é decidida pelo valor informado, pela MESMA função da tela
    // (`tributo-por-dentro-informado.ts`, com o preço formado acima). Sem isso o servidor formaria o preço com o ICMS em zero, e a tela não.
    const semTributo = faltasDosTributosDoPreco({ taxableRegime: regime, preco: p, icmsPct: icmsEmUso, pisCofinsPct: pisCofins }).length > 0
    // o preço que a tela emite: só o positivo, e o não formado o zera (`zerarPrecoNaoFormado`)
    const venda = p.formado && !semTributo && p.finalPriceWithTaxes > 0 ? p.finalPriceWithTaxes : 0
    if (!(venda > 0)) faltas.push(FALTA_DO_PRECO_FORMADO)
    const interna = venda > 0 ? internaParaGravar(p.baseForSalePrice, p.valorPrecificado) : null
    if (interna && 'falta' in interna) faltas.push(interna.falta)
    const daConta: ContaDoPrecoDoOrcamento = {
        info, p, em, sugeridos: { icms: icmsDaUf, pisCofinsEfetivo: pisCofinsDaUf }, das, usuario, calcBase, productType,
        ibsDaEmpresa: empresa.ibsDaEmpresa, cbsDaEmpresa: empresa.cbsDaEmpresa,
    }
    if (faltas.length || !interna || !('interna' in interna)) return { faltas, conta: daConta }
    return {
        preco: {
            valor_venda: venda,
            valor_operacao_interna: interna.interna,
            comissao_percentual: Number(info.salesCommissionPercent) || 0,
            reserva_tecnica_percentual: Number(info.rtReservePercent) || 0,
            lucro_projetado_percentual: Number(info.productProfitPercent) || 0,
        },
        conta: daConta,
    }
}
