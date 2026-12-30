/**
 * O VALOR DE CADA ITEM NA NOTA (dono do produto, 29/12/2026): "na Precificação, na parte inferior, tem o VALOR UNITÁRIO [...] cada item carrega o
 * seu valor de venda efetivado, e ESSE valor é o que vai para a nota"; e o complemento: "depois do desconto em Orçamentos — alumínio, PVC, porta
 * interna, ACM, várias famílias — cada família tem o seu valor proporcional, e esse proporcional é dividido pelos itens na mesma proporção. É
 * uma CASCATA de proporções."
 *
 * O que estes casos provam (dados fictícios, com as MESMAS funções do sistema):
 *  - Um orçamento I.A. de três esquadrias com o total repartido como a faixa da Precificação reparte (`ratearOperacaoInterna`, `ratearPrecoFinal`)
 *    e gravado como o salvar grava (`snapshotDosItens`). A venda leva a precificação como UMA linha `IA-7`; sem desconto, a nota a desdobra e o
 *    valor unitário de cada item é o da Precificação, e a nota com todos os itens soma a venda ao centavo.
 *  - A CASCATA, medida: o 1º degrau (o total com desconto repartido entre as linhas = as famílias) EXISTE e é GRAVADO na venda
 *    (`distributeDiscountToItems`, em `vendas/index.tsx` e `orcamentos/index.tsx`: o `unit_price` de cada linha vezes o fator, 4 casas, o
 *    resíduo na ÚLTIMA linha). O 2º degrau (a linha da família repartida entre os itens dela) NÃO existe: o valor por item gravado na
 *    Precificação é o de ANTES do desconto. Com desconto, a nota NÃO o inventa: a linha vai inteira, com o aviso nomeado.
 *  - A nota parcial é valor unitário × quantidade da nota.
 */
import { ratearOperacaoInterna, ratearPrecoFinal } from '@/lib/atendimentos-ia/rateio-do-orcamento'
import { snapshotDosItens } from '@/lib/atendimentos-ia/snapshot-por-item'
import { distributeDiscountToItems } from '@/utils/distribute-discount'
import { montarRascunho, type ItemLido } from '@/utils/nfe/rascunho-da-nfe'
import { gerarXmlDoRascunho } from '@/utils/nfe/xml-da-nfe'
import { desdobrarPrecificacao, numeroDaPrecificacao, repartirCentavos, type ItemDaPrecificacao } from '@/utils/nfe/itens-do-orcamento-ia'
import { prepararItem, SEM_OUTRAS_NOTAS } from '@/utils/nfe/faturamento-da-nota'
import { dados, ESCOLHAS_COMPLETAS, ITEM_ESQUADRIA } from './fixtures/nfe-rascunho-ficticio'

type Esquadria = { ordem: number; quantidade: number; peso: number; tipologia: string; largura_mm: number; altura_mm: number }
/** Uma precificação fictícia: o rateio da faixa da Precificação e o que o salvar grava por item. */
function precificar(esquadrias: Esquadria[], interna: number, venda: number, porFora: { ibs: number; cbs: number }) {
    const dentro = ratearOperacaoInterna(interna, esquadrias)
    if (!dentro.ok) throw new Error('rateio da interna')
    const final = ratearPrecoFinal(venda, dentro.itens)
    if (!final.ok) throw new Error('rateio final')
    const snap = snapshotDosItens(final.itens, { ...porFora, is: 0, ipi: 0 }, { comissao: 5, reserva_tecnica: 0, lucro: 10 })
    const gravados: ItemDaPrecificacao[] = esquadrias.map((p) => {
        const s = snap.find((x) => x.ordem === p.ordem)!
        return { ordem: p.ordem, quantidade: p.quantidade, tipologia: p.tipologia, largura_mm: p.largura_mm, altura_mm: p.altura_mm, valor_por_dentro: s.valor_por_dentro, valor_por_fora: s.valor_por_fora }
    })
    return { faixa: final.itens, gravados }
}
/** A linha da venda com o produto da precificação (`IA-<n>`): 1 unidade, os tributos da formação na linha. */
const linhaIa = (n: number, saleItemId: string, valor: number, interna: number): ItemLido => ({
    ...ITEM_ESQUADRIA, saleItemId, productId: `p-ia-${n}`,
    produto: { ...ITEM_ESQUADRIA.produto!, codigo: `IA-${n}`, nome: `Orçamento IA-${n} — Cliente Ficticio`, cstIpi: '53', ipiEnquadramento: '999' },
    quantidade: 1, valorUnitario: valor, desconto: 0, frete: 0, outras: 0,
    tributos: [
        { type: 'ICMS', base: interna, rate_pct: 0.17, amount: Math.round(interna * 17) / 100 },
        { type: 'PIS', base: interna, rate_pct: 0.0165, amount: Math.round(interna * 1.65) / 100 },
        { type: 'COFINS', base: interna, rate_pct: 0.076, amount: Math.round(interna * 7.6) / 100 },
        { type: 'IBS', base: interna, rate_pct: 0.001, amount: Math.round(interna * 0.1) / 100 },
        { type: 'CBS', base: interna, rate_pct: 0.009, amount: Math.round(interna * 0.9) / 100 },
    ],
})

const ALUMINIO: Esquadria[] = [
    { ordem: 1, quantidade: 2, peso: 1234.567, tipologia: 'JANELA DE CORRER 2 FOLHAS', largura_mm: 1200, altura_mm: 1000 },
    { ordem: 2, quantidade: 1, peso: 2789.1, tipologia: 'PORTA DE GIRO', largura_mm: 800, altura_mm: 2100 },
    { ordem: 3, quantidade: 3, peso: 456.78, tipologia: 'MAXIM-AR', largura_mm: 600, altura_mm: 400 },
]
const INTERNA = 9876.54
const VENDA = 9886.42 // a interna + o IBS (0,1%) e a CBS (0,9%) por fora... o que a precificação gravou como venda
const P7 = precificar(ALUMINIO, INTERNA, VENDA, { ibs: 0.99, cbs: 8.89 })
const LINHA = linhaIa(7, 'si-ia', VENDA, INTERNA)
const desdobrado = desdobrarPrecificacao(LINHA, 7, P7.gravados)
const nota = montarRascunho(dados({ venda: { itens: 'itens' in desdobrado ? desdobrado.itens : [LINHA], valorFinal: VENDA, parcelas: [{ vencimento: '2027-01-20', valor: VENDA }] } }), ESCOLHAS_COMPLETAS, '2026-12-29')

describe('sem desconto: a linha IA-7 da venda vira os itens da Precificação na nota', () => {
    it('o valor unitário de cada item da nota é o que a faixa da Precificação mostra (unitário × quantidade = total)', () => {
        // a faixa "cada item precificado" imprime `reais(r.unitario)` × r.quantidade, com r do rateio final (centavos)
        expect(P7.faixa.some((i) => i.ajuste)).toBe(false)
        expect(nota.rascunho.itens.map((i) => [i.qCom, Math.round(i.vUnCom * 100), Math.round(i.vProd * 100)])).toEqual(P7.faixa.map((r) => [r.quantidade, r.unitario, r.total]))
    })

    it('a nota com todos os itens soma o valor da venda ao centavo, e o total da nota é o da venda (sem pendência)', () => {
        expect(Math.round(nota.rascunho.itens.reduce((s, i) => s + i.vProd * 100, 0))).toBe(Math.round(VENDA * 100))
        expect([nota.rascunho.total.vNF, nota.pendencias]).toEqual([VENDA, []])
    })

    it('os tributos da linha se repartem pelos itens na proporção dos totais gravados, e cada soma fecha com a linha; o XML sai', () => {
        const icms = nota.rascunho.itens.map((i) => (i.icms?.grupo === 'ICMS00' ? i.icms.vICMS : NaN))
        expect(Math.round(icms.reduce((s, v) => s + v * 100, 0))).toBe(Math.round(LINHA.tributos![0].amount * 100))
        expect([nota.rascunho.total.vIBS, nota.rascunho.total.vCBS]).toEqual([LINHA.tributos![3].amount, LINHA.tributos![4].amount])
        expect(gerarXmlDoRascunho(nota.rascunho, nota.pendencias, '22222222-2222-4222-8222-222222222222', '2026-12-29T10:00:00-03:00').ok).toBe(true)
    })

    it('o desconto e o frete da linha se repartem pelos itens na proporção dos totais gravados, e a soma fecha com a linha', () => {
        const d = desdobrarPrecificacao({ ...LINHA, desconto: 100, frete: 33.33 }, 7, P7.gravados)
        if (!('itens' in d)) throw new Error(d.aviso)
        const totais = P7.faixa.map((r) => r.total)
        expect(d.itens.map((i) => i.desconto)).toEqual(repartirCentavos(10000, totais).map((c) => c / 100))
        expect([Math.round(d.itens.reduce((s, i) => s + (i.desconto ?? 0) * 100, 0)), Math.round(d.itens.reduce((s, i) => s + (i.frete ?? 0) * 100, 0))]).toEqual([10000, 3333])
    })

    it('o código e a descrição dizem de que item da Precificação veio cada linha', () => {
        expect(nota.rascunho.itens.map((i) => [i.cProd, i.xProd])).toEqual([
            ['IA-7-1', 'Item 1 — JANELA DE CORRER 2 FOLHAS 1200 x 1000 mm'], ['IA-7-2', 'Item 2 — PORTA DE GIRO 800 x 2100 mm'], ['IA-7-3', 'Item 3 — MAXIM-AR 600 x 400 mm'],
        ])
    })
})

describe('a cascata com desconto, em duas famílias (alumínio IA-7 e PVC IA-8): o que existe e o que não existe', () => {
    const PVC: Esquadria[] = [
        { ordem: 1, quantidade: 4, peso: 812.34, tipologia: 'JANELA PVC', largura_mm: 1000, altura_mm: 1200 },
        { ordem: 2, quantidade: 1, peso: 1999.99, tipologia: 'PORTA PVC', largura_mm: 900, altura_mm: 2100 },
    ]
    const P8 = precificar(PVC, 4321.09, 4325.41, { ibs: 0.43, cbs: 3.89 })
    // o orçamento comercial com as duas linhas e o desconto global: o total cai de 14.211,83 para 13.333,33
    const brutas = [{ quantity: 1, unit_price: VENDA, id: 'a7' }, { quantity: 1, unit_price: 4325.41, id: 'p8' }]
    const comDesconto = distributeDiscountToItems(brutas, 13333.33)

    it('o 1º degrau EXISTE e é gravado: o total com desconto se reparte entre as famílias na proporção, e a soma fecha ao centavo (resíduo na última linha)', () => {
        expect(comDesconto.map((x) => x.unit_price)).toEqual([9275.2939, 4058.0361])
        expect(Math.round(comDesconto.reduce((s, x) => s + Number(x.unit_price) * 100, 0))).toBe(1333333)
    })

    it('o 2º degrau NÃO existe: o valor por item gravado é o de antes do desconto, e a nota não inventa a repartição — cada linha vai inteira, com o aviso', () => {
        const d7 = desdobrarPrecificacao({ ...LINHA, valorUnitario: comDesconto[0].unit_price as number }, 7, P7.gravados)
        const d8 = desdobrarPrecificacao(linhaIa(8, 'si-p8', comDesconto[1].unit_price as number, 4321.09), 8, P8.gravados)
        expect([d7, d8].map((d) => ('aviso' in d ? d.aviso.slice(0, 70) : 'desdobrou'))).toEqual([
            'a venda leva a precificação IA-7 por R$\u00a09.275,29 a unidade, e os itens', 'a venda leva a precificação IA-8 por R$\u00a04.058,04 a unidade, e os itens',
        ])
    })
})

describe('quando não dá para desdobrar sem inventar: a linha vai inteira, com o aviso', () => {
    it('a venda mudou o preço da linha', () => {
        expect(desdobrarPrecificacao({ ...LINHA, valorUnitario: 9800 }, 7, P7.gravados)).toEqual({ aviso: 'a venda leva a precificação IA-7 por R$\u00a09.800,00 a unidade, e os itens gravados na Precificação somam R$\u00a09.886,42: os itens não se desdobram (seria inventar a repartição) — a linha vai inteira, editável à mão' })
    })

    it('a precificação sem o valor por item gravado, ou não achada', () => {
        expect(desdobrarPrecificacao(LINHA, 7, P7.gravados.map((g, k) => (k === 1 ? { ...g, valor_por_dentro: null } : g)))).toEqual({ aviso: 'a precificação IA-7 não tem o valor por item gravado (item 2; precificação anterior a 30/11/2026 — salve a precificação de novo): a linha vai inteira' })
        expect(desdobrarPrecificacao(LINHA, 7, null)).toEqual({ aviso: 'a precificação IA-7 não foi achada (ou não tem itens): a linha vai inteira' })
    })

    it('o código: IA-<número>, e nada mais; a repartição em centavos fecha e segue os pesos', () => {
        expect([numeroDaPrecificacao('IA-7'), numeroDaPrecificacao('IA-7-1'), numeroDaPrecificacao('JAN-120'), numeroDaPrecificacao(null)]).toEqual([7, null, null, null])
        expect([repartirCentavos(100, [1, 1, 1]), repartirCentavos(1000, [3, 1])]).toEqual([[34, 33, 33], [750, 250]])
    })
})

describe('a nota parcial: valor unitário × quantidade da nota', () => {
    it('1 de 2 a R$ 1,2345: vProd = 1,23 (o unitário × 1), não a metade do total da venda arredondado (1,24)', () => {
        const item: ItemLido = { ...ITEM_ESQUADRIA, quantidade: 2, valorUnitario: 1.2345, desconto: 0, tributos: [] }
        const p = prepararItem(item, { quantidade: 1 }, SEM_OUTRAS_NOTAS)
        expect([p.vProd, p.daVenda.vProd]).toEqual([1.23, 1.23])
    })
})
