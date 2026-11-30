/**
 * 0074 — a tipologia sem vidro (o caso do levantamento 34: DP-153 lambri recebeu o vidro padrão da empresa). VERMELHO antes da correção:
 * o padrão de vidro era aplicado sem olhar o `n_vidros` da Detalhe do motor.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: jest.fn() } }))
import { nVidrosDaDetalhe, textoSemVidro, tipologiaSemVidro } from '@/lib/atendimentos-ia/tipologia-sem-vidro'
import { vidroPadraoDaEsquadria, vidroCodigoDaEsquadria, vidroNoConsiderado } from '@/lib/atendimentos-ia/vidro-padrao'

const DP153 = { tipologia: 'DP-153', familia: 'PVC', descricao: 'PORTA DE GIRO 01 FOLHA | LAMBRI | EUROPA 60', tipo: 'PORTA', linha: 'EUROPA 60', n_vidros: 0 }
const DP155 = { tipologia: 'DP-155', familia: 'PVC', descricao: 'PORTA DE GIRO 01 FOLHA | LAMBRI INFERIOR + VIDRO SUPERIOR | EUROPA 60', tipo: 'PORTA', linha: 'EUROPA 60', n_vidros: 1 }
const SEM_N = { tipologia: 'DP-99', familia: 'PVC', descricao: 'PORTA X', tipo: 'PORTA', linha: null }
const CANDIDATAS = [DP153, DP155, SEM_N]

describe('0074 — n_vidros da Detalhe', () => {
    it('só o número vale; o que não é número é AUSENTE (nunca zero)', () => {
        expect(nVidrosDaDetalhe(0)).toBe(0)
        expect(nVidrosDaDetalhe('0')).toBe(0)
        expect(nVidrosDaDetalhe(2)).toBe(2)
        for (const v of [null, undefined, '', '  ', 'x', -1, NaN]) expect(nVidrosDaDetalhe(v)).toBeNull()
    })
})

describe('0074 — tipologia sem vidro', () => {
    it('DP-153 (n_vidros 0) é sem vidro; DP-155 (n_vidros 1) tem vidro; n_vidros ausente NÃO é sem vidro', () => {
        expect(tipologiaSemVidro({ tipologia: 'DP-153', familia: null }, CANDIDATAS)).toBe(true)
        expect(tipologiaSemVidro({ tipologia: 'DP-155', familia: 'PVC' }, CANDIDATAS)).toBe(false)
        expect(tipologiaSemVidro({ tipologia: 'DP-99', familia: null }, CANDIDATAS)).toBe(false)
        expect(tipologiaSemVidro({ tipologia: null, familia: null }, CANDIDATAS)).toBe(false)
        expect(tipologiaSemVidro({ tipologia: 'DP-777', familia: null }, CANDIDATAS)).toBe(false)
    })
    it('o mesmo código em duas famílias, uma com vidro: não é sem vidro enquanto a família não resolve; resolvida a sem vidro, é', () => {
        const duas = [{ ...DP153, familia: 'PVC' }, { ...DP153, familia: 'AL', n_vidros: 1 }]
        expect(tipologiaSemVidro({ tipologia: 'DP-153', familia: null }, duas)).toBe(false)
        expect(tipologiaSemVidro({ tipologia: 'DP-153', familia: 'PVC' }, duas)).toBe(true)
        expect(tipologiaSemVidro({ tipologia: 'DP-153', familia: 'AL' }, duas)).toBe(false)
    })
    it('o texto: "sem vidro (lambri)" quando a descrição diz lambri, "sem vidro" senão', () => {
        expect(textoSemVidro(DP153.descricao)).toBe('sem vidro (lambri)')
        expect(textoSemVidro('JANELA FIXA')).toBe('sem vidro')
        expect(textoSemVidro(null)).toBe('sem vidro')
    })
})

describe('0074 — o padrão de vidro da empresa só se aplica a tipologia que TEM vidro', () => {
    // o padrão da empresa para porta de giro (DP-153 e DP-155 o recebem pela exceção da tipologia — o mesmo efeito do grupo)
    const CONTA = {
        ok: true as const,
        porFamilia: new Map([['PVC', [
            { materia_prima_id: '', abertura: null, tipo: null, tipologia: 'DP-153', item_codigo: 'VTIN08' },
            { materia_prima_id: '', abertura: null, tipo: null, tipologia: 'DP-155', item_codigo: 'VTIN08' },
            { materia_prima_id: '', abertura: null, tipo: null, tipologia: 'DP-99', item_codigo: 'VTIN08' },
        ]]]),
        descricaoDo: new Map([['VTIN08', 'VIDRO TEMPERADO INCOLOR 08MM']]),
    }
    it('DP-155 (tem vidro) RECEBE o vidro padrão — o controle: o padrão está ativo e funciona', () => {
        const item = { tipologia: 'DP-155', familia: 'PVC', vidro: 'VIDRO TEMPERADO INCOLOR 08MM' }
        expect(vidroPadraoDaEsquadria(CONTA, item, CANDIDATAS)).toMatchObject({ codigo: 'VTIN08', texto: 'VIDRO TEMPERADO INCOLOR 08MM' })
        expect(vidroCodigoDaEsquadria(CONTA, item, CANDIDATAS)).toBe('VTIN08')
    })
    it('o n_vidros ausente (DP-99) segue como antes: recebe o padrão (ausente não é zero)', () => {
        expect(vidroPadraoDaEsquadria(CONTA, { tipologia: 'DP-99', familia: 'PVC' }, CANDIDATAS)).toMatchObject({ codigo: 'VTIN08' })
    })
    it('DP-153 (n_vidros = 0) com o padrão ATIVO: nulo — sem vidro, sem código, sem "considerado"', () => {
        const item = { tipologia: 'DP-153', familia: 'PVC', vidro: 'VIDRO TEMPERADO INCOLOR 08MM' }
        expect(vidroPadraoDaEsquadria(CONTA, item, CANDIDATAS)).toBeNull()
        expect(vidroCodigoDaEsquadria(CONTA, item, CANDIDATAS)).toBeNull()
        expect(vidroNoConsiderado(CONTA, item, CANDIDATAS)).toBeNull()
    })
})
