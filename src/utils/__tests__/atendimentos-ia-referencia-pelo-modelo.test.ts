/**
 * 0073 — a 3ª camada: o modelo PROPÕE a referência, o código CONFERE (existe na lista e é única). E a regra da composição de tipologia no prompt.
 */
import { validarReferenciaProposta, pedidoDaReferencia } from '@/lib/atendimentos-ia/referencia-pelo-modelo'
import { PROMPT_BASE, INSTRUCAO_DA_REFERENCIA } from '@/utils/__tests__/fixtures/agentes-do-catalogo'

const LISTA = [{ referencia: 'VTIN06', descricao: 'VIDRO TEMPERADO INCOLOR 06MM' }, { referencia: 'VFIN06', descricao: 'VIDRO FLOAT INCOLOR 06MM' }]

describe('0073 — o código confere o que o modelo propõe', () => {
    it('uma referência da lista, em JSON ou objeto, vale', () => {
        expect(validarReferenciaProposta('{"referencia": "VTIN06"}', LISTA)).toBe('VTIN06')
        expect(validarReferenciaProposta('claro: {"referencia":"VFIN06"}', LISTA)).toBe('VFIN06')
        expect(validarReferenciaProposta({ referencia: 'VTIN06' }, LISTA)).toBe('VTIN06')
    })
    it('o que não está na lista, null, texto solto e JSON quebrado NÃO valem (o modelo não inventa)', () => {
        for (const v of ['{"referencia": "VTIN07"}', '{"referencia": null}', 'VTIN06', '{"referencia": ', '', null, undefined, 3, { referencia: ['VTIN06'] }, { referencia: ' ' }]) expect(validarReferenciaProposta(v, LISTA)).toBeNull()
    })
    it('a referência não é aproximada: caixa diferente é outra coisa', () => {
        expect(validarReferenciaProposta('{"referencia": "vtin06"}', LISTA)).toBeNull()
    })
    it('o pedido leva a palavra e a lista (referência | descrição); a instrução manda não inventar e dá os padrões do PO', () => {
        const p = pedidoDaReferencia('temperado 6', LISTA)
        expect(p).toContain('PALAVRA DO VENDEDOR: temperado 6')
        expect(p).toContain('VTIN06 | VIDRO TEMPERADO INCOLOR 06MM')
        expect(INSTRUCAO_DA_REFERENCIA).toMatch(/nunca invente/)
        expect(INSTRUCAO_DA_REFERENCIA).toMatch(/INCOLOR/)
        expect(INSTRUCAO_DA_REFERENCIA).toMatch(/FLOAT/)
    })
})

describe('0073 — a esquadria descrita por partes (o prompt base)', () => {
    it('"peitoril fixo, bandeira fixa e maxim-ar": peitoril = fixo de baixo, bandeira = fixo de cima, maxim-ar ao centro; escolhe a composta da lista e diz qual', () => {
        expect(PROMPT_BASE).toMatch(/peitoril é o fixo de BAIXO/)
        expect(PROMPT_BASE).toMatch(/bandeira é o fixo de CIMA/)
        expect(PROMPT_BASE).toMatch(/maxim-ar fica ao CENTRO/)
        expect(PROMPT_BASE).toMatch(/fixo \+ maxim-ar \+ fixo/)
        expect(PROMPT_BASE).toMatch(/Diga qual tipologia escolheu/)
    })
    it('vidro e tipologia: dicionário e leitor primeiro, o modelo só da lista; sem cor é incolor, sem tipo é float, a ordem não importa', () => {
        expect(PROMPT_BASE).toMatch(/dicionário e o leitor de atributos do sistema resolvem primeiro/)
        expect(PROMPT_BASE).toMatch(/incolor; sem tipo dito é float/)
    })
})
