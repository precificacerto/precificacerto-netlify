import { lerCorpoDoCnpjDaConta } from '@/lib/cnpjs-da-conta'

const SIMPLES = { cnpj: '53.854.800/0001-36', regime: 'SIMPLES_NACIONAL' }

describe('o corpo do CNPJ da conta', () => {
    it('a máscara sai, o regime é normalizado, o Anexo vira I-V e o faturamento aceita vírgula', () => {
        expect(lerCorpoDoCnpjDaConta({ cnpj: '53.854.800/0001-36', nome: ' Comércio ', regime: 'simples_nacional', anexo: 'ANEXO_I', receita_12m: '1.500,50'.replace('.', '') }))
            .toEqual({ cnpj: '53854800000136', nome: 'Comércio', regime: 'SIMPLES_NACIONAL', anexo: 'I', receita12m: 1500.5, erros: [] })
    })
    it('Anexo e faturamento vazios, nulos ou ausentes são NÃO INFORMADOS (nulo), nunca zero', () => {
        for (const v of ['', '  ', null, undefined]) {
            expect(lerCorpoDoCnpjDaConta({ ...SIMPLES, anexo: v, receita_12m: v })).toMatchObject({ anexo: null, receita12m: null, erros: [] })
        }
    })
    it('faturamento zero, negativo, texto e NaN são recusa nomeada', () => {
        for (const r of [0, '0', -1, 'abc', NaN, 'R$ 10']) expect(lerCorpoDoCnpjDaConta({ ...SIMPLES, receita_12m: r }).erros.map((e) => e.campo)).toEqual(['receita_12m'])
    })
    it('Anexo fora de I a V é recusa nomeada', () => {
        for (const a of ['VI', 'X', 7, 'ANEXO_VI']) expect(lerCorpoDoCnpjDaConta({ ...SIMPLES, anexo: a }).erros.map((e) => e.campo)).toEqual(['anexo'])
    })
    it('Anexo e faturamento no Lucro Real são recusa (são só do Simples)', () => {
        expect(lerCorpoDoCnpjDaConta({ cnpj: '94328960000129', regime: 'LUCRO_REAL', anexo: 'I', receita_12m: 100 }).erros.map((e) => e.campo).sort()).toEqual(['anexo', 'receita_12m'])
    })
    it('Lucro Real sem Anexo nem faturamento é válido', () => {
        expect(lerCorpoDoCnpjDaConta({ cnpj: '94328960000129', regime: 'LUCRO_REAL' })).toMatchObject({ regime: 'LUCRO_REAL', anexo: null, receita12m: null, erros: [] })
    })
    it('CNPJ curto, regime inválido, `por`, `tenant_id`, `das` e campo desconhecido são recusados', () => {
        const campos = lerCorpoDoCnpjDaConta({ cnpj: '123', regime: 'PRESUMIDO', por: 'x', tenant_id: 'y', das: 6, foo: 1 }).erros.map((e) => e.campo).sort()
        expect(campos).toEqual(['cnpj', 'das', 'foo', 'por', 'regime', 'tenant_id'])
        expect(lerCorpoDoCnpjDaConta(null).erros).toHaveLength(1)
    })
    it('nome com mais de 120 caracteres é recusado', () => {
        expect(lerCorpoDoCnpjDaConta({ cnpj: '53854800000136', regime: 'LUCRO_REAL', nome: 'x'.repeat(121) }).erros.map((e) => e.campo)).toEqual(['nome'])
    })
})
