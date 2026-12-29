/**
 * @jest-environment node
 *
 * O "RESUMO DA PARCELA" DO REGISTRAR PAGAMENTO (dono do produto, 29/12/2026): a operação por dentro (o valor dos produtos, com ICMS, PIS e
 * COFINS contidos) e por fora (IPI, CBS, IBS), rateadas PROPORCIONALMENTE ao valor de cada parcela pela mesma regra do livro (`fatiasPorParcela`:
 * a última parcela leva o resíduo), os créditos que o regime credita, o custo líquido, a multa e o total pago. A conta fecha em cada parcela e,
 * somadas as parcelas, em cada imposto. Notas, valores e ids fictícios.
 */
import { fatiasPorParcela } from '@/utils/creditos/credito-da-despesa'
import {
    MARCA_PROPORCIONAL, ROTULO_CBS_IBS_A_APROPRIAR, avisoDoValorAlterado, fatiaDaParcela, resumoDaParcela, rotuloCbsIbsApropriado, type CreditoDoResumo, type EntradaDoResumo,
    type NotaDoResumo, type ParcelaDoResumo, type ResumoDaParcela,
} from '@/utils/resumo-da-parcela'

const valor = (r: ResumoDaParcela | null, chave: string) => r?.linhas.find((l) => l.chave === chave)?.valor
const chaves = (r: ResumoDaParcela | null) => r?.linhas.map((l) => l.chave)
const c2 = (n: number) => Math.round(n * 100) / 100
const P = (i: number) => `p000000${i}-0000-4000-8000-000000000000`

/** A nota de R$ 900,00 por dentro (ICMS 108,00, PIS 14,85, COFINS 68,40 contidos) + IPI 45,00, CBS 79,01 e IBS 11,30 por fora = R$ 1.035,31. */
const NOTA_900: NotaDoResumo = { valorDosProdutos: 900, contidos: { icms: 108, pis: 14.85, cofins: 68.4 }, porFora: { ipi: 45, cbs: 79.01, ibs: 11.3 } }
const DUAS: ParcelaDoResumo[] = [{ id: P(1), valor: 517.65, numero: 1, vencimento: '2027-02-10' }, { id: P(2), valor: 517.66, numero: 2, vencimento: '2027-03-10' }]
/** O livro dessa nota no Lucro Real: ICMS, PIS, COFINS e IPI na entrada (da nota inteira); CBS e IBS na liquidação, uma fatia por parcela. */
function livro(parcelas: ParcelaDoResumo[], nota: NotaDoResumo, status = 'A_APROPRIAR'): CreditoDoResumo[] {
    const entrada = (['icms', 'pis', 'cofins'] as const).map((t) => ({ tributo: t.toUpperCase(), valor: nota.contidos[t] ?? 0, momento: 'ENTRADA', status: 'APROPRIADO',
        anoTeste: false, lancamento: null as string | null, competencia: '2027-01-05' as string | null }))
    const ipi: CreditoDoResumo = { tributo: 'IPI', valor: nota.porFora.ipi ?? 0, momento: 'ENTRADA', status: 'APROPRIADO', anoTeste: false, lancamento: null, competencia: '2027-01-05' }
    const liq = (['cbs', 'ibs'] as const).flatMap((t) => fatiasPorParcela(nota.porFora[t] ?? 0, parcelas.map((p) => p.valor)).map((v, i) => ({
        tributo: t.toUpperCase(), valor: v, momento: 'LIQUIDACAO', status, anoTeste: false, lancamento: parcelas[i].id, competencia: status === 'APROPRIADO' ? '2027-02-12' : null })))
    return [...entrada, ipi, ...liq]
}
const base = (parcelaId: string, x: Partial<EntradaDoResumo> = {}): EntradaDoResumo => ({
    parcelaId, parcelas: DUAS, regime: 'LUCRO_REAL', comDocumento: true, nota: NOTA_900, creditos: livro(DUAS, NOTA_900), multa: null, ...x })

describe('a nota de R$ 900 por dentro + IPI, CBS e IBS por fora, em 2 parcelas', () => {
    it('cada parcela fecha: por dentro + por fora = parcela; parcela − créditos = custo líquido; + multa = total pago', () => {
        for (const p of DUAS) {
            const r = resumoDaParcela(base(p.id, { multa: 10 }))
            const fora = c2((valor(r, 'fora_ipi') ?? 0) + (valor(r, 'fora_cbs') ?? 0) + (valor(r, 'fora_ibs') ?? 0))
            expect(c2((valor(r, 'por_dentro') ?? 0) + fora)).toBe(p.valor)
            expect(valor(r, 'outros')).toBeUndefined()
            expect(valor(r, 'parcela')).toBe(p.valor)
            expect(c2(p.valor - (valor(r, 'creditos_dentro') ?? 0) - (valor(r, 'creditos_fora') ?? 0))).toBe(valor(r, 'custo_liquido'))
            expect(valor(r, 'total_pago')).toBe(c2(p.valor + 10))
            expect(valor(r, 'multa')).toBe(10)
        }
        // a ordem das linhas é a da estrutura pedida
        expect(chaves(resumoDaParcela(base(P(1), { multa: 10 })))).toEqual(['por_dentro', 'contido_icms', 'contido_pis', 'contido_cofins', 'fora_ipi', 'fora_cbs', 'fora_ibs',
            'parcela', 'creditos_dentro', 'credito_icms', 'credito_pis', 'credito_cofins', 'creditos_fora', 'credito_ipi', 'credito_cbs', 'credito_ibs', 'custo_liquido', 'multa', 'total_pago'])
    })

    it('os números da 1ª parcela (517,65 de 1.035,31): proporcionais, e a 2ª leva o resíduo', () => {
        const r1 = resumoDaParcela(base(P(1)))
        expect([valor(r1, 'por_dentro'), valor(r1, 'contido_icms'), valor(r1, 'fora_ipi'), valor(r1, 'fora_cbs'), valor(r1, 'fora_ibs')]).toEqual([450, 54, 22.5, 39.5, 5.65])
        // créditos: por dentro 54 + 7,42 + 34,20; por fora 22,50 + 39,50 + 5,65; custo líquido 517,65 − 163,27
        expect([valor(r1, 'creditos_dentro'), valor(r1, 'creditos_fora'), valor(r1, 'custo_liquido')]).toEqual([95.62, 67.65, 354.38])
        const r2 = resumoDaParcela(base(P(2)))
        expect([valor(r2, 'por_dentro'), valor(r2, 'fora_ipi'), valor(r2, 'fora_cbs'), valor(r2, 'fora_ibs')]).toEqual([450, 22.5, 39.51, 5.65])
        expect(r1?.linhas.filter((l) => l.proporcional).length).toBeGreaterThan(0)
        expect(MARCA_PROPORCIONAL).toBe('proporcional à parcela, só leitura')
    })

    it('sem multa: nenhuma linha de multa, e o total pago é a parcela', () => {
        const r = resumoDaParcela(base(P(1)))
        expect(valor(r, 'multa')).toBeUndefined()
        expect(valor(r, 'total_pago')).toBe(517.65)
    })
})

describe('5 parcelas desiguais (333,33 / 333,33 / 333,34 / 500,00 / 100,00): o rateio é o do livro e fecha ao centavo', () => {
    const CINCO: ParcelaDoResumo[] = [333.33, 333.33, 333.34, 500, 100].map((v, i) => ({ id: P(i + 1), valor: v, numero: i + 1, vencimento: `2027-0${i + 1}-10` }))
    const NOTA: NotaDoResumo = { valorDosProdutos: 1400, contidos: { icms: 168, pis: 23.1, cofins: 106.4 }, porFora: { ipi: 70, cbs: 117, ibs: 13 } }
    const resumos = CINCO.map((p) => resumoDaParcela({ parcelaId: p.id, parcelas: CINCO, regime: 'LUCRO_REAL', comDocumento: true, nota: NOTA,
        creditos: livro(CINCO, NOTA), multa: null }))

    it('por imposto, a soma das 5 fatias é o valor da nota; cada fatia é proporcional ao valor da parcela (a última leva o resíduo)', () => {
        const total = 1600
        for (const [chave, daNota] of [['por_dentro', 1400], ['contido_icms', 168], ['contido_pis', 23.1], ['contido_cofins', 106.4], ['fora_ipi', 70], ['fora_cbs', 117],
            ['fora_ibs', 13], ['credito_icms', 168], ['credito_ipi', 70], ['credito_cbs', 117], ['credito_ibs', 13]] as const) {
            const fatias = resumos.map((r) => valor(r, chave) ?? 0)
            expect(c2(fatias.reduce((s, v) => s + v, 0))).toBe(daNota)
            // o valor por dentro absorve o centavo do arredondamento das outras fatias da parcela (até 3 centavos); as demais, meio centavo
            const tolerancia = chave === 'por_dentro' ? 0.035 : 0.005
            fatias.slice(0, 4).forEach((f, i) => expect(Math.abs(f - daNota * CINCO[i].valor / total)).toBeLessThanOrEqual(tolerancia))
        }
        // os números que o harness confere no livro (caso 13): CBS 24,37 / 24,37 / 24,38 / 36,56 / 7,32 e IBS 2,71 / 2,71 / 2,71 / 4,06 / 0,81
        expect(resumos.map((r) => valor(r, 'fora_cbs'))).toEqual([24.37, 24.37, 24.38, 36.56, 7.32])
        expect(resumos.map((r) => valor(r, 'fora_ibs'))).toEqual([2.71, 2.71, 2.71, 4.06, 0.81])
        // e cada parcela fecha
        resumos.forEach((r, i) => expect(c2((valor(r, 'por_dentro') ?? 0) + (valor(r, 'fora_ipi') ?? 0) + (valor(r, 'fora_cbs') ?? 0) + (valor(r, 'fora_ibs') ?? 0))).toBe(CINCO[i].valor))
    })

    it('a ordem do rateio é a do livro (número → vencimento → id), não a ordem em que as parcelas chegam', () => {
        const embaralhadas = [CINCO[4], CINCO[2], CINCO[0], CINCO[3], CINCO[1]]
        expect(CINCO.map((p) => fatiaDaParcela(117, embaralhadas, p.id))).toEqual([24.37, 24.37, 24.38, 36.56, 7.32])
    })

    it('a fatia de CBS/IBS exibida antes da baixa é a que o livro apropria na baixa daquela parcela; muda só o rótulo', () => {
        const antes = resumos[3]
        const depois = resumoDaParcela({ parcelaId: P(4), parcelas: CINCO, regime: 'LUCRO_REAL', comDocumento: true, nota: NOTA, creditos: livro(CINCO, NOTA, 'APROPRIADO'), multa: null })
        const linha = (r: ResumoDaParcela | null, t: string) => r?.linhas.find((l) => l.chave === `credito_${t}`)
        expect([linha(antes, 'cbs')?.valor, linha(depois, 'cbs')?.valor, valor(antes, 'fora_cbs')]).toEqual([36.56, 36.56, 36.56])
        expect(linha(antes, 'cbs')?.rotulo).toBe(`CBS: ${ROTULO_CBS_IBS_A_APROPRIAR}`)
        expect(linha(depois, 'ibs')?.rotulo).toBe(`IBS: ${rotuloCbsIbsApropriado('2027-02-12')}`)
        expect(rotuloCbsIbsApropriado('2027-02-12')).toBe('crédito apropriado em 12/02')
        expect(ROTULO_CBS_IBS_A_APROPRIAR).toBe('vira crédito ao registrar o pagamento')
        // a fatia da liquidação de OUTRA parcela não entra nesta
        expect(linha(antes, 'ibs')?.valor).toBe(4.06)
    })
})

describe('o regime e a falta de dado', () => {
    it('Simples Nacional: nenhum crédito, custo líquido = parcela (o livro com linhas não muda isso)', () => {
        const r = resumoDaParcela(base(P(1), { regime: 'SIMPLES_NACIONAL', multa: 10 }))
        expect([valor(r, 'creditos_dentro'), valor(r, 'creditos_fora')]).toEqual([undefined, undefined])
        expect(valor(r, 'custo_liquido')).toBe(517.65)
        expect(valor(r, 'total_pago')).toBe(527.65)
        // o Híbrido credita só CBS e IBS
        const h = resumoDaParcela(base(P(1), { regime: 'SIMPLES_HIBRIDO' }))
        expect([valor(h, 'creditos_dentro'), valor(h, 'creditos_fora')]).toEqual([undefined, 45.15])
    })

    it('sem documento: só valor da parcela, multa e total pago, com o aviso de sem crédito', () => {
        const r = resumoDaParcela(base(P(1), { comDocumento: false, nota: null, creditos: [], multa: 10 }))
        expect(chaves(r)).toEqual(['parcela', 'multa', 'total_pago'])
        expect([valor(r, 'parcela'), valor(r, 'multa'), valor(r, 'total_pago')]).toEqual([517.65, 10, 527.65])
        expect(r?.semDocumento).toBe(true)
    })

    it('a nota sem o valor dos produtos nem o ICMS/PIS/COFINS/IPI destacados (o que a entrada grava hoje): a linha por dentro é a parcela menos o por fora, e as que faltam somem', () => {
        const hoje: NotaDoResumo = { valorDosProdutos: null, contidos: {}, porFora: { ipi: null, cbs: 79.01, ibs: 11.3 } }
        const r = resumoDaParcela(base(P(1), { nota: hoje }))
        expect(chaves(r)?.filter((c) => c.startsWith('contido_') || c === 'fora_ipi')).toEqual([])
        expect([valor(r, 'por_dentro'), valor(r, 'fora_cbs'), valor(r, 'fora_ibs')]).toEqual([472.5, 39.5, 5.65])
        // nada da nota gravado (o documento fiscal): só a parcela e os créditos
        const doc = resumoDaParcela(base(P(1), { nota: null }))
        expect(valor(doc, 'por_dentro')).toBeUndefined()
        expect(valor(doc, 'custo_liquido')).toBe(354.38)
    })

    it('estornado não abate; o CBS/IBS do ano de teste fica à parte, sem abater o custo', () => {
        const creditos = livro(DUAS, NOTA_900).map((c) => (c.tributo === 'ICMS' ? { ...c, status: 'ESTORNADO' } : c.tributo === 'CBS' ? { ...c, anoTeste: true } : c))
        const r = resumoDaParcela(base(P(1), { creditos }))
        expect(valor(r, 'credito_icms')).toBeUndefined()
        expect(valor(r, 'credito_cbs')).toBeUndefined()
        expect(r?.anoDeTeste).toBe(39.5)
        expect(valor(r, 'custo_liquido')).toBe(c2(517.65 - (7.42 + 34.2) - (22.5 + 5.65)))
    })
})

describe('o valor da parcela alterado à mão (dono do produto, 29/12/2026: o crédito acompanha a nota)', () => {
    const brl = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`

    it('pagou a mais ou a menos numa parcela de nota: o aviso nomeia a parcela original e o caminho; igual ou sem documento, nenhum aviso', () => {
        expect(avisoDoValorAlterado({ comDocumento: true, valorDaParcela: 517.65, valorDigitado: 540, formatar: brl })).toBe(
            'O valor difere da parcela da nota (R$ 517,65). Os créditos continuam os da nota. Se pagou a mais por atraso, use o campo Multa por atraso.')
        expect(avisoDoValorAlterado({ comDocumento: true, valorDaParcela: 517.65, valorDigitado: 500, formatar: brl })).toBe(
            'O valor difere da parcela da nota (R$ 517,65). Os créditos continuam os da nota. Se houve desconto, ele não gera crédito a menos.')
        expect(avisoDoValorAlterado({ comDocumento: true, valorDaParcela: 517.65, valorDigitado: 517.65, formatar: brl })).toBeNull()
        expect(avisoDoValorAlterado({ comDocumento: true, valorDaParcela: 517.65, valorDigitado: 517.650000001, formatar: brl })).toBeNull()
        expect(avisoDoValorAlterado({ comDocumento: false, valorDaParcela: 517.65, valorDigitado: 540, formatar: brl })).toBeNull()
        expect(avisoDoValorAlterado({ comDocumento: true, valorDaParcela: 517.65, valorDigitado: null, formatar: brl })).toBeNull()
    })

    it('o resumo usa a parcela original para por dentro, por fora e créditos; só o total pago usa o digitado (+ multa)', () => {
        const original = resumoDaParcela(base(P(1)))
        const alterado = resumoDaParcela(base(P(1), { valorPago: 540, multa: 10 }))
        for (const chave of ['por_dentro', 'fora_ipi', 'fora_cbs', 'fora_ibs', 'parcela', 'creditos_dentro', 'creditos_fora', 'credito_cbs', 'custo_liquido']) {
            expect([chave, valor(alterado, chave)]).toEqual([chave, valor(original, chave)])
        }
        expect(valor(alterado, 'valor_pago')).toBe(540)
        expect(valor(alterado, 'total_pago')).toBe(550)
        // valor igual ao da parcela: sem a linha do digitado
        expect(valor(resumoDaParcela(base(P(1), { valorPago: 517.65 })), 'valor_pago')).toBeUndefined()
        // sem documento também: o total pago é o digitado
        expect(valor(resumoDaParcela(base(P(1), { comDocumento: false, nota: null, creditos: [], valorPago: 520 })), 'total_pago')).toBe(520)
    })
})
