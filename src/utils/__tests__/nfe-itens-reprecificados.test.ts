/**
 * OS ITENS REPRECIFICADOS — o 2º DEGRAU DA CASCATA DO DESCONTO (dono do produto, 30/12/2026): "depois do desconto em Orçamentos — alumínio, PVC,
 * porta interna… — cada família tem o seu valor proporcional, e esse proporcional é dividido pelos itens na mesma proporção."
 *
 * Os casos (dados fictícios, com as MESMAS funções do sistema: a faixa da Precificação, o snapshot por item e o `distributeDiscountToItems`):
 *  - uma venda com duas famílias (alumínio IA-7 e PVC IA-8) e desconto global: Σ itens = família e Σ famílias = venda, ao centavo; o fator e o
 *    unitário de antes; o por dentro e o por fora de cada item; os tributos por dentro repartidos;
 *  - o IPI NÃO DOBRA: a linha que também gravou IPI por fora não soma de novo;
 *  - a linha comum vira um item; a precificação sem valor por item (ou não achada) vai como linha inteira, com o aviso; o por fora sem o detalhe;
 *  - o item como a nota o lê: o vProd é o por dentro, e o XML com duas famílias valida no XSD (em `nfe-xsd.test.ts`).
 */
import { ratearOperacaoInterna, ratearPrecoFinal } from '@/lib/atendimentos-ia/rateio-do-orcamento'
import { snapshotDosItens } from '@/lib/atendimentos-ia/snapshot-por-item'
import { distributeDiscountToItems } from '@/utils/distribute-discount'
import { familiasDaVenda, itemDaNota, reprecificarVenda, type ItemDaPrecificacaoGravado } from '@/utils/nfe/itens-reprecificados'
import { montarRascunho, type ItemLido } from '@/utils/nfe/rascunho-da-nfe'
import { dados, ESCOLHAS_COMPLETAS, ITEM_ESQUADRIA } from './fixtures/nfe-rascunho-ficticio'

type Esquadria = { ordem: number; quantidade: number; peso: number; tipologia: string; largura_mm: number; altura_mm: number }
/** Uma precificação fictícia: o rateio da faixa e o que o salvar grava por item (com o detalhe do por fora). */
export function precificar(esquadrias: Esquadria[], interna: number, venda: number, porFora: { ibs: number; cbs: number; ipi?: number }): ItemDaPrecificacaoGravado[] {
    const dentro = ratearOperacaoInterna(interna, esquadrias)
    if (!dentro.ok) throw new Error('rateio da interna')
    const final = ratearPrecoFinal(venda, dentro.itens)
    if (!final.ok) throw new Error('rateio final')
    const snap = snapshotDosItens(final.itens, { ibs: porFora.ibs, cbs: porFora.cbs, is: 0, ipi: porFora.ipi ?? 0 }, { comissao: 5, reserva_tecnica: 0, lucro: 10 })
    return esquadrias.map((p) => {
        const s = snap.find((x) => x.ordem === p.ordem)!
        return { ordem: p.ordem, quantidade: p.quantidade, tipologia: p.tipologia, largura_mm: p.largura_mm, altura_mm: p.altura_mm, valor_por_dentro: s.valor_por_dentro, valor_por_fora: s.valor_por_fora,
            porFora: (s.componentes.por_fora as ItemDaPrecificacaoGravado['porFora']) ?? null }
    })
}
export const linhaIa = (n: number, saleItemId: string, valor: number, interna: number, ipiPorCima = 0): ItemLido => ({
    ...ITEM_ESQUADRIA, saleItemId, productId: `p-ia-${n}`,
    produto: { ...ITEM_ESQUADRIA.produto!, codigo: `IA-${n}`, nome: `Orçamento IA-${n}`, cstIpi: '50', ipiEnquadramento: '999' },
    quantidade: 1, valorUnitario: valor, desconto: 0, frete: 0, outras: 0,
    tributos: [
        { type: 'ICMS', base: interna, rate_pct: 0.17, amount: Math.round(interna * 17) / 100 },
        { type: 'PIS', base: interna, rate_pct: 0.0165, amount: Math.round(interna * 1.65) / 100 },
        { type: 'COFINS', base: interna, rate_pct: 0.076, amount: Math.round(interna * 7.6) / 100 },
        { type: 'IBS', base: interna, rate_pct: 0.001, amount: Math.round(interna * 0.1) / 100 },
        { type: 'CBS', base: interna, rate_pct: 0.009, amount: Math.round(interna * 0.9) / 100 },
        ...(ipiPorCima ? [{ type: 'IPI', base: interna, rate_pct: 0.05, amount: ipiPorCima }] : []),
    ],
})

export const ALUMINIO: Esquadria[] = [
    { ordem: 1, quantidade: 2, peso: 1234.567, tipologia: 'JANELA DE CORRER 2 FOLHAS', largura_mm: 1200, altura_mm: 1000 },
    { ordem: 2, quantidade: 1, peso: 2789.1, tipologia: 'PORTA DE GIRO', largura_mm: 800, altura_mm: 2100 },
    { ordem: 3, quantidade: 3, peso: 456.78, tipologia: 'MAXIM-AR', largura_mm: 600, altura_mm: 400 },
]
export const PVC: Esquadria[] = [
    { ordem: 1, quantidade: 4, peso: 812.34, tipologia: 'JANELA PVC', largura_mm: 1000, altura_mm: 1200 },
    { ordem: 2, quantidade: 1, peso: 1999.99, tipologia: 'PORTA PVC', largura_mm: 900, altura_mm: 2100 },
]
const P7 = precificar(ALUMINIO, 9876.54, 9886.42, { ibs: 0.99, cbs: 8.89 })
const P8 = precificar(PVC, 4321.09, 4325.41, { ibs: 0.43, cbs: 3.89 })
// o orçamento comercial com as duas linhas e o desconto global: o total cai de 14.211,83 para 13.333,33 (o 1º degrau, gravado na venda)
const comDesconto = distributeDiscountToItems([{ quantity: 1, unit_price: 9886.42 }, { quantity: 1, unit_price: 4325.41 }], 13333.33)
export const LINHAS_DA_VENDA = [linhaIa(7, 'si-a7', comDesconto[0].unit_price as number, 9876.54), linhaIa(8, 'si-p8', comDesconto[1].unit_price as number, 4321.09)]
const cent = (v: number) => Math.round(v * 100)
const somaC = (xs: number[]) => xs.reduce((s, x) => s + cent(x), 0)

describe('a venda com duas famílias (alumínio IA-7 e PVC IA-8) e desconto global: a cascata inteira, ao centavo', () => {
    const r = reprecificarVenda({ saleId: 'v1', valorFinal: 13333.33, linhas: LINHAS_DA_VENDA, precificacoes: new Map([[7, P7], [8, P8]]) })
    const fam = familiasDaVenda(r.itens)

    it('o 1º degrau é o gravado na venda (9.275,2939 + 4.058,0361), e Σ famílias = o total da venda ao centavo', () => {
        expect(comDesconto.map((x) => x.unit_price)).toEqual([9275.2939, 4058.0361])
        expect(fam.map((f) => [f.familia.codigo, f.valor])).toEqual([['IA-7', 9275.29], ['IA-8', 4058.04]])
        expect(somaC(fam.map((f) => f.valor))).toBe(1333333)
    })

    it('o 2º degrau: Σ itens = a família, item por item ao centavo, e o total com o por fora de cada item = por dentro + por fora', () => {
        expect(r.itens.map((i) => i.chave)).toEqual(['si-a7-i1', 'si-a7-i2', 'si-a7-i3', 'si-p8-i1', 'si-p8-i2'])
        for (const f of fam) expect(somaC(f.itens.map((i) => i.valorTotalComPorFora))).toBe(cent(f.valor))
        for (const i of r.itens) expect(cent(i.valorTotal) + cent(i.valorPorFora as number)).toBe(cent(i.valorTotalComPorFora))
        // o fator da família e o unitário de antes (o da Precificação): 9.275,29 ÷ 9.886,42 e 4.058,04 ÷ 4.325,41
        const f7 = Math.round((9275.29 / 9886.42) * 1e8) / 1e8, f8 = Math.round((4058.04 / 4325.41) * 1e8) / 1e8
        expect([f7, f8]).toEqual([0.9381849, 0.93818621])
        expect(r.itens.map((i) => i.fator)).toEqual([f7, f7, f7, f8, f8])
        expect(r.itens.map((i) => i.valorUnitarioAntes)).toEqual(P7.map((g) => Math.round(((cent(g.valor_por_dentro!) + cent(g.valor_por_fora!)) / 100 / g.quantidade) * 1e10) / 1e10)
            .concat(P8.map((g) => Math.round(((cent(g.valor_por_dentro!) + cent(g.valor_por_fora!)) / 100 / g.quantidade) * 1e10) / 1e10)))
        // cada item fica abaixo do de antes, na proporção (o desconto chegou ao item)
        for (const i of r.itens) expect(i.valorTotalComPorFora / i.quantidade).toBeLessThan(i.valorUnitarioAntes as number)
    })

    it('o por fora de cada item se reparte entre IBS e CBS como a Precificação gravou, e os por dentro (ICMS, PIS, COFINS) somam o da linha', () => {
        const a7 = r.itens.filter((i) => i.familia.codigo === 'IA-7')
        for (const i of a7) expect(somaC((i.tributosPorFora ?? []).map((t) => t.amount))).toBe(cent(i.valorPorFora as number))
        expect(a7.flatMap((i) => (i.tributosPorFora ?? []).map((t) => t.type))).toEqual(['IBS', 'CBS', 'IBS', 'CBS', 'IBS', 'CBS'])
        expect(somaC(a7.map((i) => i.tributosPorDentro!.find((t) => t.type === 'ICMS')!.amount))).toBe(cent(Math.round(9876.54 * 17) / 100))
        expect(a7.map((i) => i.tributosPorDentro!.find((t) => t.type === 'ICMS')!.rate_pct)).toEqual([0.17, 0.17, 0.17])
    })

    it('sem a diferença de arredondamento do 1º degrau escondida: a soma das linhas difere do total em mais que um centavo por linha → aviso, e nada é repartido', () => {
        const x = reprecificarVenda({ saleId: 'v1', valorFinal: 13400, linhas: LINHAS_DA_VENDA, precificacoes: new Map([[7, P7], [8, P8]]) })
        expect(x.avisos[0]).toBe('a soma das linhas da venda (R$\u00a013.333,33) difere do total da venda (R$\u00a013.400,00) em R$\u00a066,67: os itens somam as linhas, e a diferença não é repartida')
        expect(somaC(familiasDaVenda(x.itens).map((f) => f.valor))).toBe(1333333)
    })

    it('a diferença de 1 centavo do 1º degrau (4 casas) fecha no total da venda pelo maior resto', () => {
        const x = reprecificarVenda({ saleId: 'v1', valorFinal: 13333.34, linhas: LINHAS_DA_VENDA, precificacoes: new Map([[7, P7], [8, P8]]) })
        expect(x.avisos).toEqual([])
        expect(somaC(familiasDaVenda(x.itens).map((f) => f.valor))).toBe(1333334)
    })
})

describe('o IPI não dobra', () => {
    const P7ipi = precificar(ALUMINIO, 9000, 9500, { ibs: 9, cbs: 81, ipi: 410 })
    it('a linha que gravou IPI por cima do preço (que já o contém): os itens levam o IPI da Precificação × fator, e o da linha não é somado de novo', () => {
        const r = reprecificarVenda({ saleId: 'v2', valorFinal: 9500, linhas: [linhaIa(7, 'si', 9500, 9000, 450)], precificacoes: new Map([[7, P7ipi]]) })
        const ipi = r.itens.flatMap((i) => (i.tributosPorFora ?? []).filter((t) => t.type === 'IPI').map((t) => t.amount))
        expect(somaC(ipi)).toBe(41000)
        expect(somaC(r.itens.map((i) => i.valorTotalComPorFora))).toBe(950000)
        expect(r.avisos[0]).toMatch(/^a linha IA-7 gravou R\$\u00a0450,00 de tributos por fora \(IPI\) por cima do preço; .* \(o IPI não dobra\)$/)
        // na nota: vProd (o por dentro) + o IPI do item = o total do item; o vNF não leva o IPI duas vezes
        const itens = r.itens.map((i) => itemDaNota(i, linhaIa(7, 'si', 9500, 9000, 450), { saleId: 'v2', codigo: 'VD-0002', nItemPed: i.nItemPed }))
        const nota = montarRascunho(dados({ venda: { itens, valorFinal: 9500 } }), ESCOLHAS_COMPLETAS, '2026-12-30')
        expect(nota.rascunho.total.vIPI).toBe(410)
        expect(cent(nota.rascunho.total.vProd + nota.rascunho.total.vIPI + (nota.rascunho.total.vIBS ?? 0) + (nota.rascunho.total.vCBS ?? 0))).toBe(950000)
    })
})

describe('as linhas que não se reprecificam por item', () => {
    it('a linha comum vira um item com o próprio unitário efetivado, o desconto e os tributos gravados', () => {
        const r = reprecificarVenda({ saleId: 'v3', valorFinal: 3000, linhas: [{ ...ITEM_ESQUADRIA, quantidade: 2, valorUnitario: 1500, desconto: 0 }], precificacoes: new Map() })
        expect(r.itens.map((i) => [i.chave, i.origem, i.valorUnitario, i.valorTotal, i.fator, i.valorUnitarioAntes, i.nItemPed])).toEqual([[ITEM_ESQUADRIA.saleItemId, 'LINHA', 1500, 3000, null, null, 1]])
    })

    it('a precificação sem o valor por item (anterior a 30/11/2026): a família vai como LINHA INTEIRA, com o aviso nomeado', () => {
        const sem = P7.map((g, k) => (k === 1 ? { ...g, valor_por_dentro: null } : g))
        const r = reprecificarVenda({ saleId: 'v4', valorFinal: 9886.42, linhas: [linhaIa(7, 'si', 9886.42, 9876.54)], precificacoes: new Map([[7, sem]]) })
        expect(r.itens.map((i) => [i.chave, i.origem, i.valorTotal])).toEqual([['si', 'LINHA_INTEIRA', 9886.42]])
        expect(r.avisos).toEqual(['a precificação IA-7 não tem o valor por item gravado (item 2; precificação anterior a 30/11/2026 — salve a precificação de novo): a família vai como linha inteira, editável na nota'])
        // a linha inteira que leva IPI por cima: o aviso de conferir (o IPI não pode contar duas vezes)
        const comIpi = reprecificarVenda({ saleId: 'v4', valorFinal: 9886.42, linhas: [linhaIa(7, 'si', 9886.42, 9876.54, 100)], precificacoes: new Map([[7, sem]]) })
        expect(comIpi.avisos[1]).toBe('a linha inteira IA-7 leva os tributos por fora que a venda gravou (IPI); confira na nota se o preço da linha já os contém (o IPI não pode contar duas vezes)')
    })

    it('a precificação não achada nesta empresa: linha inteira, com o aviso', () => {
        const r = reprecificarVenda({ saleId: 'v5', valorFinal: 9886.42, linhas: [linhaIa(7, 'si', 9886.42, 9876.54)], precificacoes: new Map([[7, null]]) })
        expect(r.itens.map((i) => i.origem)).toEqual(['LINHA_INTEIRA'])
        expect(r.avisos[0]).toMatch(/^a precificação IA-7 não foi achada nesta empresa/)
    })

    it('o por fora sem o detalhe por tributo: o item fica sem os tributos por fora (ausente, nunca zero), com o aviso', () => {
        const sem = P7.map((g) => ({ ...g, porFora: null }))
        const r = reprecificarVenda({ saleId: 'v6', valorFinal: 9886.42, linhas: [linhaIa(7, 'si', 9886.42, 9876.54)], precificacoes: new Map([[7, sem]]) })
        expect(r.itens.map((i) => i.tributosPorFora)).toEqual([null, null, null])
        expect(r.itens.map((i) => i.valorPorFora! > 0)).toEqual([true, true, true])
        expect(r.avisos).toContain('3 item(ns) de IA-7 sem o detalhe do por fora: informe os tributos por fora à mão na nota')
    })
})

describe('o item como a nota o lê', () => {
    it('o vProd é o por dentro reprecificado; os tributos por fora sem base/alíquota não entram no item (a nota os pede à mão); o pedido vai por item', () => {
        const r = reprecificarVenda({ saleId: 'v1', valorFinal: 13333.33, linhas: LINHAS_DA_VENDA, precificacoes: new Map([[7, P7], [8, P8]]) })
        const i = itemDaNota(r.itens[0], LINHAS_DA_VENDA[0], { saleId: 'v1', codigo: 'VD-0001', nItemPed: r.itens[0].nItemPed })
        expect([i.saleItemId, i.quantidade, i.pedido]).toEqual(['si-a7-i1', 2, { saleId: 'v1', codigo: 'VD-0001', nItemPed: 1 }])
        expect(Math.round(i.valorUnitario * i.quantidade * 100)).toBe(cent(r.itens[0].valorTotal))
        expect(i.tributos!.map((t) => t.type)).toEqual(['ICMS', 'PIS', 'COFINS', 'IBS', 'CBS'])
        const semBase = itemDaNota({ ...r.itens[0], tributosPorFora: [{ type: 'IPI', base: null, rate_pct: null, amount: 10 }] }, LINHAS_DA_VENDA[0], { saleId: 'v1', codigo: null, nItemPed: 1 })
        expect(semBase.tributos!.map((t) => t.type)).toEqual(['ICMS', 'PIS', 'COFINS'])
        const nota = montarRascunho(dados({ venda: { itens: [i] } }), ESCOLHAS_COMPLETAS, '2026-12-30')
        expect([nota.rascunho.itens[0].xPed, nota.rascunho.itens[0].nItemPed]).toEqual(['VD-0001', '1'])
    })
})
