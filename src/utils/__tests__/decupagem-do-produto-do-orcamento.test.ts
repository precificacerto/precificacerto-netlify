/**
 * @jest-environment node
 *
 * PORTÃO — A DECUPAGEM DO PRODUTO DO ORÇAMENTO DEVOLVE A PRECIFICAÇÃO (dono do produto, 23/12/2026: "a decupagem serve para aferir, auditar exatamente
 * os percentuais e os valores que foram considerados na margem de contribuição aplicados na precificação [...] o valor precificado tem que ser
 * apresentado aqui. E a partir do desconto aplicado, vai ocorrer uma decomposição.").
 *
 * O caso é o do IA-24 medido em produção: a precificação com o ICMS e o PIS/COFINS editados À MÃO (10 e 5) e a empresa em IBS 0,1 e CBS 0,9. Antes, o
 * produto levava os SUGERIDOS das credenciais (17 e 7,6775) e IBS/CBS em 0, e a decupagem do Novo Orçamento — que lê o produto — mostrava lucro de
 * R$ 736,69 onde a precificação formou R$ 4.110,20.
 *
 * A travessia é a do Novo Orçamento, pelas MESMAS funções: o produto gravado (`camposDoProdutoDoOrcamento`) → `resolveProductCostAndLabor` e
 * `buildItemTaxRatesFromProduct` (o que `itemComProduto` chama) → `buildBudgetDecompositionInput` → `buildDecomposition`. As despesas são as da empresa
 * (a mesma `calcBase` com que a precificação foi formada — a decupagem do Novo Orçamento lê as da configuração de hoje; ver a quinta rodada no PR).
 *
 * R15–R20 (`cascata-lucro-real.md`, Parte 5, teste 3): com desconto ZERO a decomposição devolve os % e os R$ da construção — ICMS, PIS/COFINS, IBS,
 * CBS, custo, despesas, RT, comissão, lucro, IRPJ e CSLL —, e o residual é zero. Com desconto, decompõe a partir deles (o lucro cai, o residual segue zero).
 */
import { formarPrecoDoOrcamento, type EmpresaDoPreco } from '@/lib/atendimentos-ia/preco-do-orcamento'
import { camposDoProdutoDoOrcamento } from '@/lib/atendimentos-ia/produto-do-orcamento'
import type { ItemNaPrecificacao, OrcamentoNaPrecificacao } from '@/lib/atendimentos-ia/precificacao-do-orcamento'
import { buildItemTaxRatesFromProduct, resolveProductCostAndLabor } from '@/utils/item-tax-rates'
import { buildBudgetDecompositionInput } from '@/utils/budget-decomposition-input'
import { buildDecomposition } from '@/utils/decomposition-dre'
import { avisosDaDecupagem, lucroPrecificadoDoProduto } from '@/utils/precificacoes-ia-no-orcamento'

const CUSTO_MENSAL = 40813.03
const USUARIO = {
    tenant_id: 'tenant-1', taxableRegime: 'LUCRO_REAL', calcType: 'INDUSTRIALIZATION',
    monthlyWorkloadInMinutes: 220, unitMeasure: 'HOURS', numProductiveSectorEmployee: 4, taxableRegimeValue: 0,
} as unknown as EmpresaDoPreco['usuario']
// a configuração de despesas da De Paula em 23/12/2026 (medida): MOI 7,53 · fixa 5,91 · variável 5,75 · financeira 0,35 · compromissos 3,46
const CALC_BASE = {
    laborCostMonthly: CUSTO_MENSAL, adminLaborCostMonthly: 9000, fixedExpenseMonthly: 15000, laborPercent: 0,
    indirectLaborPct: 7.53, fixedExpensePct: 5.91, financialCommitmentsPct: 3.46, variableExpensePct: 5.75, financialExpensePct: 0.35,
    structurePct: 23, taxPct: 0, taxLabel: '', isMei: false, productiveValuePerMinute: 0, monthlyWorkloadMinutes: 0,
} as unknown as EmpresaDoPreco['calcBase']
const VALOR_DO_MINUTO = CUSTO_MENSAL / 52800
const item = (k: number, liquido: number, minutos: number, quantidade = 1): ItemNaPrecificacao => ({
    id: `00000000-0000-4000-8000-00000000000${k}`, ordem: k, tipologia: 'DP-02', largura_mm: 1500, altura_mm: 1200, quantidade,
    calculo_id: 'c-1', calculado_em: '2026-11-09T12:00:00.000Z', atualizado_em: '2026-11-09T12:00:00.000Z',
    custo_bruto_materiais: liquido * 1.2, custo_liquido_materiais: liquido, tempo_fabricacao_min: minutos, valor_minuto: VALOR_DO_MINUTO,
    custo_fabricacao: minutos * VALOR_DO_MINUTO, custo_liquido_total: liquido + minutos * VALOR_DO_MINUTO,
})
const ITENS = [item(1, 9388.14, 120, 2), item(2, 2958.73, 60)]
const ORCAMENTO: OrcamentoNaPrecificacao = {
    id: 'o-24', numero: 24, numero_exibido: '43-ALU', nome: 'Anderson Mateus Fuhr', comissao_percentual: 2, reserva_tecnica_percentual: 1, lucro_projetado_percentual: 10,
    valor_total_bruto: 0, valor_total_liquido: ITENS.reduce((t, i) => t + (i.custo_liquido_total ?? 0), 0),
    valor_venda: null, valor_operacao_interna: null, ncm_code: null, sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null,
    formato: { formato: 'FABRICACAO' }, itens: ITENS,
    tributos_manuais: { icms: { pct: 10 }, pis_cofins: { pct: 5 } },
}
const EMPRESA: EmpresaDoPreco = { usuario: USUARIO, calcBase: CALC_BASE, icmsDaUf: 17, ibsDaEmpresa: 0.1, cbsDaEmpresa: 0.9 }

function formar(orcamento: OrcamentoNaPrecificacao = ORCAMENTO) {
    const r = formarPrecoDoOrcamento(orcamento, EMPRESA)
    if ('faltas' in r) throw new Error(r.faltas.join('; '))
    return r
}
/** O produto como o gravador o grava, e a decupagem do Novo Orçamento dele. */
function decupar(produto: Record<string, unknown>, desconto: number) {
    const { costTotal, productiveLaborUnit } = resolveProductCostAndLabor({ ...produto, product_items: [], pricing_calculations: [], labor_costs: [] })
    const params = buildBudgetDecompositionInput({
        items: [{
            key: 'ia-24', label: 'IA-24', productType: String(produto.product_type), quantity: 1, unitPrice: Number(produto.sale_price), costUnit: costTotal, productiveLaborUnit,
            commissionPct: Number(produto.commission_percent), profitPct: Number(produto.profit_percent), rtPct: Number(produto.rt_reserve_percent),
            rates: buildItemTaxRatesFromProduct(produto) as never, acrescimos: 0, acrescimosFiscais: null,
        }],
        discountPct: desconto,
        despesas: {
            fixa: 0.0591, compromisso: 0.0346, variavel: 0.0575, financeira: 0.0035, indireta: 0.0753, moProdutiva: 0,
        },
        tenantCalcType: 'INDUSTRIALIZACAO', regime: 'LUCRO_REAL',
    })
    const d = buildDecomposition(params.input)
    const linha = (k: string) => {
        const x = d.rows.find((r) => r.key === k)
        if (!x) throw new Error(`linha ausente: ${k}`)
        return Math.abs(x.total)
    }
    return { d, linha }
}
const produtoGravado = (r: ReturnType<typeof formar>) => camposDoProdutoDoOrcamento({
    tenantId: 'tenant-1', codigo: 'IA-24', nome: '43-ALU — Anderson Mateus Fuhr', tabelaId: 't', itens: ITENS, conta: r.conta, agora: new Date('2026-12-23T21:00:00Z'),
})
const centavos = (v: number) => Math.round(v * 100) / 100

describe('a decupagem do produto do orçamento devolve a precificação', () => {
    it('o produto leva os tributos EM USO: o ICMS e o PIS/COFINS editados à mão, e o IBS e a CBS da empresa — não os sugeridos', () => {
        const r = formar()
        const p = produtoGravado(r)
        expect([p.icms_pct, p.pis_cofins_pct, p.ibs_pct, p.cbs_pct]).toEqual([10, 4.5, 0.1, 0.9])
        expect([p.ibs_value, p.cbs_value]).toEqual([r.conta.p.taxIbsValue, r.conta.p.taxCbsValue])
    })

    it('DESCONTO ZERO: cada linha da decupagem é a da precificação, em R$ — ao centavo — e o residual é zero', () => {
        const r = formar()
        const { p } = r.conta
        const { d, linha } = decupar(produtoGravado(r), 0)
        const construcao = {
            icms: p.valorDa('icms'), pis_cofins: p.valorDa('pisCofins'), por_fora_ibs: p.taxIbsValue, por_fora_cbs: p.taxCbsValue,
            custos: p.costTotal,
            despesas: p.valorDa('labor') + p.valorDa('fixed') + p.valorDa('variable') + p.valorDa('financial') + p.valorDa('compromissosFinanceiros'),
            rt: p.valorDa('rt'), comissao: p.valorDa('commission'), lucro: p.valorDa('profit'), irpj: p.valorDa('irpj'), csll: p.valorDa('csll'),
        }
        const decupagem = Object.fromEntries(Object.keys(construcao).map((k) => [k, centavos(linha(k))]))
        expect(decupagem).toEqual(Object.fromEntries(Object.entries(construcao).map(([k, v]) => [k, centavos(v)])))
        // e os percentuais: lucro 10%, comissão 2%, RT 1% — os da precificação
        expect([p.profitPct, p.commissionPct, p.rtReservePct]).toEqual([10, 2, 1])
        expect(centavos(linha('lucro'))).toBeGreaterThan(0)
        expect(d.residual.total).toBeCloseTo(0, 6)
    })

    it('CONTRASTE — o produto como a tela gravava (os sugeridos, IBS/CBS em 0): a decupagem NÃO devolve a precificação', () => {
        const r = formar()
        const comoATela = { ...produtoGravado(r), icms_pct: 17, pis_cofins_pct: 7.6775, ibs_pct: 0, cbs_pct: 0 }
        const lucro = decupar(comoATela, 0).linha('lucro')
        expect(centavos(lucro)).not.toBe(centavos(r.conta.p.valorDa('profit')))
        expect(lucro).toBeLessThan(r.conta.p.valorDa('profit'))
    })

    it('O AVISO DA DECUPAGEM: com o produto certo, nenhum; com o produto como a tela gravava, o aviso com os dois lucros', () => {
        const r = formar()
        const certo = produtoGravado(r)
        // o lucro que a precificação formou sai do PRODUTO gravado: o % de lucro × a operação interna
        expect(centavos(lucroPrecificadoDoProduto(certo, 1) as number)).toBe(centavos(r.conta.p.valorDa('profit')))
        const lucroDe = (prod: Record<string, unknown>) => decupar(prod, 0).d.rows.find((x) => x.key === 'lucro')?.perItem ?? []
        const item = (prod: Record<string, unknown>) => [{ rotulo: '43-ALU — Anderson Mateus Fuhr', ehPrecificacao: true, lucroPrecificado: lucroPrecificadoDoProduto(prod, 1) }]
        expect(avisosDaDecupagem(item(certo), lucroDe(certo))).toEqual([])
        const comoATela = { ...certo, icms_pct: 17, pis_cofins_pct: 7.6775, ibs_pct: 0, cbs_pct: 0 }
        const [aviso] = avisosDaDecupagem(item(comoATela), lucroDe(comoATela))
        expect(aviso).toMatch(/^A decupagem de "43-ALU — Anderson Mateus Fuhr" usa as despesas da configuração de hoje — a precificação não guardou as dela: sem desconto, o lucro sai R\$ [\d.]+,\d\d, e a precificação formou R\$ [\d.]+,\d\d\.$/)
        // o produto que não é de precificação não ganha aviso
        expect(avisosDaDecupagem([{ ...item(comoATela)[0], ehPrecificacao: false }], lucroDe(comoATela))).toEqual([])
    })

    it('o IA-14 medido: IBS 1 e CBS 11 À MÃO, com 50% de redução — o produto leva as reduções, e a decupagem devolve o por fora e o lucro', () => {
        const r = formar({ ...ORCAMENTO, tributos_manuais: { icms: { pct: 10 }, pis_cofins: { pct: 0 }, ibs: { pct: 1 }, cbs: { pct: 11 }, reducao_ibs: { pct: 50 }, reducao_cbs: { pct: 50 } } })
        const prod = produtoGravado(r)
        expect([prod.ibs_pct, prod.cbs_pct, prod.iva_reduction_ibs_pct, prod.iva_reduction_cbs_pct]).toEqual([1, 11, 50, 50])
        const { linha } = decupar(prod, 0)
        const { p } = r.conta
        expect([centavos(linha('por_fora_ibs')), centavos(linha('por_fora_cbs')), centavos(linha('lucro'))])
            .toEqual([centavos(p.taxIbsValue), centavos(p.taxCbsValue), centavos(p.valorDa('profit'))])
        expect(p.taxCbsValue).toBeGreaterThan(0)
    })

    it('COM DESCONTO (5%): decompõe a partir da precificação — o lucro cai, os congelados ficam, o residual segue zero', () => {
        const r = formar()
        const sem = decupar(produtoGravado(r), 0).linha
        const com = decupar(produtoGravado(r), 0.05)
        expect(com.linha('lucro')).toBeLessThan(sem('lucro'))
        expect(centavos(com.linha('custos'))).toBe(centavos(sem('custos')))
        expect(centavos(com.linha('despesas'))).toBe(centavos(sem('despesas')))
        expect(com.d.residual.total).toBeCloseTo(0, 6)
    })
})
