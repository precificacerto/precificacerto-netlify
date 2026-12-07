import { aliquotaEfetivaDoSimples, anexoDasFaixas, type FaixaDoSimples } from '@/lib/simples-das'

const FAIXAS: FaixaDoSimples[] = [
    { anexo: 'I', revenue_min: 0, revenue_max: 180000, nominal_rate: 0.04, deduction: 0 },
    { anexo: 'I', revenue_min: 180000.01, revenue_max: 360000, nominal_rate: 0.073, deduction: 5940 },
    { anexo: 'I', revenue_min: 720000.01, revenue_max: 1800000, nominal_rate: 0.107, deduction: 22500 },
    { anexo: 'II', revenue_min: 0, revenue_max: 180000, nominal_rate: 0.045, deduction: 0 },
]

describe('aliquotaEfetivaDoSimples', () => {
    it('faixa 1 sem dedução: a nominal', () => expect(aliquotaEfetivaDoSimples('I', 100000, FAIXAS)).toBe(4))
    it('(RBT12 × nominal − dedução) ÷ RBT12: 1.000.000 no Anexo I = 8,45%', () => expect(aliquotaEfetivaDoSimples('I', 1000000, FAIXAS)).toBe(8.45))
    it('aceita o Anexo no formato da conta (ANEXO_I) e o faturamento em texto', () => expect(aliquotaEfetivaDoSimples('ANEXO_I', '1000000', FAIXAS)).toBe(8.45))
    it('escolhe o Anexo certo', () => expect(aliquotaEfetivaDoSimples('II', 100000, FAIXAS)).toBe(4.5))
    it.each([[null], [''], ['VI'], [undefined]])('Anexo %p: nulo, nunca zero', (a) => expect(aliquotaEfetivaDoSimples(a, 100000, FAIXAS)).toBeNull())
    it.each([[null], [''], [0], [-5], ['abc'], [undefined]])('faturamento %p: nulo, nunca zero', (r) => expect(aliquotaEfetivaDoSimples('I', r, FAIXAS)).toBeNull())
    it('faturamento fora de toda faixa: nulo', () => expect(aliquotaEfetivaDoSimples('I', 5000000, FAIXAS)).toBeNull())
    it('sem faixas: nulo', () => expect(aliquotaEfetivaDoSimples('I', 100000, [])).toBeNull())
    it('anexoDasFaixas normaliza', () => { expect(anexoDasFaixas(' anexo_iii ')).toBe('III'); expect(anexoDasFaixas('X')).toBeNull(); expect(anexoDasFaixas(3)).toBeNull() })
})
