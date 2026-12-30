/**
 * OS TRIBUTOS PÓS-DESCONTO PELA REGRA DA DECUPAGEM (dono do produto, 30/12/2026, rodada 2 do #654): "A decupagem apresenta detalhadamente como
 * fica recalculado, pós o desconto, o agrupamento dos itens. Após o desconto é OBRIGATÓRIO recalcular o ICMS, o PIS e COFINS e todos os outros
 * impostos, porque muda a base de cálculo. Em tese, é só respeitar a regra que já existe lá na decupagem."
 *
 * A regra reusada é a MESMA função da tela (`buildDecomposition`, `decomposition-dre.ts`, R15–R20 de `cascata-lucro-real.md`): por coluna
 * (agrupamento), a receita de produtos pós-desconto, os por fora (`receita × externalByTax`, com a base do código 4), o ICMS sobre a receita e o
 * PIS/COFINS sobre `P − ICMS − ISS`. Os casos (dados fictícios):
 *  - o orçamento com desconto como a tela de Orçamentos o decupa (preço cheio + desconto global) = a soma dos itens do snapshot = a nota com
 *    todos os itens, por tributo, base e valor, ao centavo, nas duas famílias;
 *  - a base do ICMS de cada item é a receita pós-desconto do item (a regra da decupagem: o total geral do item), e não a base de antes do desconto;
 *  - sem a decupagem congelada (venda anterior), os tributos ficam os gravados na linha, com o aviso nomeado.
 */
import { buildBudgetDecompositionInput, type BudgetDecompositionItem } from '@/utils/budget-decomposition-input'
import { buildDecomposition } from '@/utils/decomposition-dre'
import { distributeDiscountToItems } from '@/utils/distribute-discount'
import { DESPESAS_DA_VENDA_GRAVADA, itensDaVendaGravada } from '@/utils/decomposicao-da-venda-gravada'
import { itemDaNota, reprecificarVenda, tributosDaDecupagem } from '@/utils/nfe/itens-reprecificados'
import { montarRascunho } from '@/utils/nfe/rascunho-da-nfe'
import { ALUMINIO, PVC, linhaIa, precificar } from './fixtures/nfe-familias-ficticias'
import { dados } from './fixtures/nfe-rascunho-ficticio'

const cent = (v: number) => Math.round(v * 100)
const RATES = { icms_pct: 17, pis_pct: 1.65, cofins_pct: 7.6, ipi_pct: 5, ibs_pct: 0.1, cbs_pct: 0.9, is_pct: 0 }
/** O congelado de cada família, como a venda o grava em `tax_breakdown.decomposition_input`. */
const congelado = { isManual: false, isService: false, despesasOperacionaisPct: 0.2, costUnit: 4000, productiveLaborUnit: 500, commissionPct: 5, profitPct: 10, rtPct: 0, rates: RATES }
const BRUTO = { a7: 9540, p8: 4240 }
const DESCONTO = 1 - 13000 / (BRUTO.a7 + BRUTO.p8) // 5,66%: o total cai de 13.780,00 para 13.000,00

// ── a TELA DE ORÇAMENTOS (decupagem): o preço cheio e o desconto global
const orcamento: BudgetDecompositionItem[] = [
    { key: 'si-a7', label: 'Esquadrias de alumínio', productType: 'PRODUZIDO', quantity: 1, unitPrice: BRUTO.a7, costUnit: 4000, productiveLaborUnit: 500, commissionPct: 5, profitPct: 10, rtPct: 0, rates: RATES, despesasOperacionaisPctCongelado: 0.2 },
    { key: 'si-p8', label: 'Esquadrias de PVC', productType: 'PRODUZIDO', quantity: 1, unitPrice: BRUTO.p8, costUnit: 2000, productiveLaborUnit: 300, commissionPct: 5, profitPct: 10, rtPct: 0, rates: RATES, despesasOperacionaisPctCongelado: 0.2 },
]
const decupagemDaTela = buildDecomposition(buildBudgetDecompositionInput({ items: orcamento, discountPct: DESCONTO, despesas: DESPESAS_DA_VENDA_GRAVADA, regime: 'LUCRO_REAL' }).input)

// ── a VENDA: o 1º degrau gravado nas linhas, e o congelado em cada linha
const [u7, u8] = distributeDiscountToItems([{ quantity: 1, unit_price: BRUTO.a7 }, { quantity: 1, unit_price: BRUTO.p8 }], 13000).map((x) => Number(x.unit_price))
const linhasDaVenda = [linhaIa(7, 'si-a7', u7, 9000, 450), linhaIa(8, 'si-p8', u8, 4000, 200)]
const linhasGravadas = [
    { id: 'si-a7', quantity: 1, unit_price: u7, products: { name: 'Esquadrias de alumínio', product_type: 'PRODUZIDO' }, tax_breakdown: { decomposition_input: { ...congelado, costUnit: 4000, productiveLaborUnit: 500 } } },
    { id: 'si-p8', quantity: 1, unit_price: u8, products: { name: 'Esquadrias de PVC', product_type: 'PRODUZIDO' }, tax_breakdown: { decomposition_input: { ...congelado, costUnit: 2000, productiveLaborUnit: 300 } } },
]
const gravada = itensDaVendaGravada(linhasGravadas)
if (gravada.estado !== 'CONGELADA') throw new Error('fixture')
const params = buildBudgetDecompositionInput({ items: gravada.itens, discountPct: 0, despesas: DESPESAS_DA_VENDA_GRAVADA, regime: 'LUCRO_REAL' })
const decupagem = tributosDaDecupagem(buildDecomposition(params.input), params.input.items.map((i) => i.id), new Map(gravada.itens.map((i) => [i.key, i.rates ?? null])))
const P7 = precificar(ALUMINIO, 9000, 9540, { ibs: 9, cbs: 81, ipi: 450 })
const P8 = precificar(PVC, 4000, 4240, { ibs: 4, cbs: 36, ipi: 200 })
const rep = reprecificarVenda({ saleId: 'v1', valorFinal: 13000, linhas: linhasDaVenda, precificacoes: new Map([[7, P7], [8, P8]]), decupagem })

/** O valor e a base que a TELA de decupagem mostra para a coluna (o agrupamento), por linha do DRE. */
function daTela(chave: string, k: number) {
    const row = decupagemDaTela.rows.find((x) => x.key === chave)!
    return { valor: cent(-row.perItem[k]), base: cent(row.basePerItem[k]) }
}
/** A soma dos itens do snapshot de uma família, por tributo. */
function doSnapshot(familia: string, tipo: string) {
    const its = rep.itens.filter((i) => i.familia.codigo === familia)
    const linhas = its.flatMap((i) => [...(i.tributosPorDentro ?? []), ...(i.tributosPorFora ?? [])]).filter((t) => t.type === tipo)
    return { valor: linhas.reduce((s, t) => s + cent(t.amount), 0), base: linhas.reduce((s, t) => s + cent(t.base ?? 0), 0) }
}

describe('a decupagem da tela de Orçamentos = os itens do snapshot = a nota, por tributo, base e valor, ao centavo', () => {
    it('ICMS e IBS, CBS, IPI: cada família (alumínio e PVC) soma nos itens exatamente o que a decupagem mostra para o agrupamento', () => {
        for (const [k, fam] of [[0, 'IA-7'], [1, 'IA-8']] as const) {
            expect(doSnapshot(fam, 'ICMS')).toEqual(daTela('icms', k))
            for (const t of ['ibs', 'cbs', 'ipi'] as const) expect([t, doSnapshot(fam, t.toUpperCase())]).toEqual([t, daTela(`por_fora_${t}`, k)])
        }
    })

    it('PIS + COFINS dos itens = a linha PIS/COFINS da decupagem (valor), com a mesma base (P − ICMS)', () => {
        for (const [k, fam] of [[0, 'IA-7'], [1, 'IA-8']] as const) {
            const pis = doSnapshot(fam, 'PIS'), cofins = doSnapshot(fam, 'COFINS')
            expect(pis.valor + cofins.valor).toBe(daTela('pis_cofins', k).valor)
            expect([pis.base, cofins.base]).toEqual([daTela('pis_cofins', k).base, daTela('pis_cofins', k).base])
        }
    })

    it('a nota com todos os itens leva os mesmos totais (vICMS, vIPI, vPIS + vCOFINS, vIBS, vCBS) que a decupagem soma nas duas colunas', () => {
        const itens = rep.itens.map((i) => itemDaNota(i, linhasDaVenda.find((l) => l.saleItemId === i.saleItemId)!, { saleId: 'v1', codigo: 'VD-1', nItemPed: i.nItemPed }))
        const t = montarRascunho({ ...dados({ venda: { itens, valorFinal: null, parcelas: [] } }), origem: 'SELECAO' }, { indPres: 9, formaPagamento: 'PIX' }, '2026-12-30').rascunho.total
        const soma = (chave: string) => daTela(chave, 0).valor + daTela(chave, 1).valor
        expect([cent(t.vICMS), cent(t.vIPI), cent(t.vPIS) + cent(t.vCOFINS), cent(t.vIBS ?? 0), cent(t.vCBS ?? 0)])
            .toEqual([soma('icms'), soma('por_fora_ipi'), soma('pis_cofins'), soma('por_fora_ibs'), soma('por_fora_cbs')])
        // e o valor dos produtos é a operação por dentro (P) da decupagem: receita pós-desconto menos o por fora
        expect(cent(t.vProd)).toBe(cent(decupagemDaTela.rows.find((x) => x.key === 'operacao_por_dentro')!.perItem.reduce((s, v) => s + v, 0)))
    })

    it('a base do ICMS de cada item é a receita PÓS-DESCONTO do item (a regra da decupagem: o total geral do item), não a base de antes do desconto', () => {
        for (const i of rep.itens) {
            const icms = i.tributosPorDentro!.find((t) => t.type === 'ICMS')!
            expect(Math.abs(cent(icms.base) - cent(i.valorTotalComPorFora))).toBeLessThanOrEqual(1)
            expect(icms.base).toBeLessThanOrEqual(i.valorTotalComPorFora + 0.01)
        }
        // antes (rodada 1): a base vinha da linha gravada, de ANTES do desconto (9.000 para a família de 8.490,57)
        expect(doSnapshot('IA-7', 'ICMS').base).toBeLessThan(900000)
    })
})

describe('sem a decupagem congelada (a venda anterior ao congelamento)', () => {
    it('os tributos ficam os gravados na linha (sem recalcular), e o aviso diz isso', () => {
        const semDecupagem = reprecificarVenda({ saleId: 'v1', valorFinal: 13000, linhas: linhasDaVenda, precificacoes: new Map([[7, P7], [8, P8]]) })
        expect(semDecupagem.avisos).toContain('a venda não tem a decupagem congelada (anterior ao congelamento da decomposição): os tributos dos itens são os gravados na linha, repartidos, sem o recálculo pós-desconto')
        expect(doSnapshot('IA-7', 'ICMS')).not.toEqual({ valor: semDecupagem.itens.filter((i) => i.familia.codigo === 'IA-7').reduce((s, i) => s + cent(i.tributosPorDentro!.find((t) => t.type === 'ICMS')!.amount), 0), base: 0 })
    })
})
