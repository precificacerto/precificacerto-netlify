/**
 * Estoque › Materiais e Produtos — a ligação entre o código que a tipologia pede e o material da conta.
 * Cada asserção cai se a regra mudar: o sufixo do fornecedor sai, a referência do perfil vence a do WVetro,
 * e texto vazio é ausente (nulo), nunca uma referência vazia.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: {} }))
import { referenciaDoItem, numeroOuNulo } from '@/lib/atendimentos-ia/estoque-da-conta'
import { chaveDaReferencia } from '@/page-parts/estoque/catalogo-da-conta.component'

describe('referenciaDoItem', () => {
    it('tira o sufixo do fornecedor', () => {
        expect(referenciaDoItem({ referencia_perfil: '30-054/VEZA' })).toBe('30-054')
        expect(referenciaDoItem({ referencia_perfil: '1318/WOLFF' })).toBe('1318')
    })
    it('usa a do perfil antes da do WVetro', () => {
        expect(referenciaDoItem({ referencia_perfil: 'NYL-190', codigo_wvetro: 'OUTRO/VEZA' })).toBe('NYL-190')
    })
    it('cai no código WVetro quando não há referência do perfil (vidro)', () => {
        expect(referenciaDoItem({ referencia_perfil: '  ', codigo_wvetro: 'INCOLOR 06MM - TEMPERADO' })).toBe('INCOLOR 06MM - TEMPERADO')
    })
    it('sem nenhuma, é nulo (ausente, não vazio)', () => {
        expect(referenciaDoItem({ referencia_perfil: null, codigo_wvetro: '' })).toBeNull()
    })
})

describe('chaveDaReferencia', () => {
    it('liga o código do motor ao material: sem sufixo, sem espaço, caixa alta', () => {
        expect(chaveDaReferencia('30-054/VEZA')).toBe('30-054')
        expect(chaveDaReferencia('kit pc/VEZA')).toBe('KITPC')
        expect(chaveDaReferencia('DOB 692')).toBe('DOB692')
    })
})

describe('numeroOuNulo', () => {
    it('zero é zero; vazio e lixo são nulos', () => {
        expect(numeroOuNulo(0)).toBe(0)
        expect(numeroOuNulo('12.5')).toBe(12.5)
        expect(numeroOuNulo('')).toBeNull()
        expect(numeroOuNulo(null)).toBeNull()
        expect(numeroOuNulo('abc')).toBeNull()
    })
})
