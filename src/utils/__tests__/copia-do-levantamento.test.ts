import { pedidoDeCopia, resolverCorDaCopia, fraseDaCorSemResolver } from '@/lib/atendimentos-ia/copia-do-levantamento'

const CORES = ['BRANCO', 'PRETO LISO', 'PRETO TEXTURADO', 'AMADEIRADO GOLDEN OAK', 'AMADEIRADO NOGUEIRA', 'CINZA', 'PRATA']

describe('0083 — o pedido de cópia', () => {
    it.each([
        ['copia o orçamento 34 e faz na cor preto', { numero: 34, cor: 'preto' }],
        ['copia o 34 na cor do professor', { numero: 34, cor: 'professor' }],
        ['copia o 34', { numero: 34, cor: null }],
        ['duplica o levantamento 34 em preto', { numero: 34, cor: 'preto' }],
        ['faz igual o levantamento 34', { numero: 34, cor: null }],
        ['mesmo orçamento 34 em preto', { numero: 34, cor: 'preto' }],
        ['o 34 em preto', { numero: 34, cor: 'preto' }],
        ['copia o levamento 34 na cor branca', { numero: 34, cor: 'branca' }],
    ])('"%s"', (t, esperado) => {
        expect(pedidoDeCopia(t)).toEqual(expect.objectContaining(esperado))
    })
    it('só o item: "copia o 34 em preto só o item 2"', () => {
        expect(pedidoDeCopia('copia o 34 em preto só o item 2')).toEqual({ numero: 34, cor: 'preto', soItens: [2] })
    })
    it('não é cópia: "atualizar 34", "orçamento 34", "janela 34 em preto" (sem o número no começo)', () => {
        for (const t of ['atualizar 34', 'orçamento 34', 'quero uma janela 34 em preto', '34']) expect(pedidoDeCopia(t)).toBeNull()
    })
})

describe('0083 — a cor desconhecida nunca vira cor: dicionário, canônica, aproximação, ou pergunta', () => {
    it('"preto"/"preta" = PRETO LISO; "branca" = BRANCO', () => {
        expect(resolverCorDaCopia('preto', CORES)).toEqual({ ok: true, cor: 'PRETO LISO', como: 'preto_liso' })
        expect(resolverCorDaCopia('preta', CORES)).toEqual({ ok: true, cor: 'PRETO LISO', como: 'preto_liso' })
        expect(resolverCorDaCopia('branca', CORES)).toEqual({ ok: true, cor: 'BRANCO', como: 'canonica' })
    })
    it('"professor" (o áudio do caso real) é a aproximação de PRETO → PRETO LISO, e diz como', () => {
        const r = resolverCorDaCopia('professor', CORES)
        expect(r).toEqual({ ok: true, cor: 'PRETO LISO', como: 'aproximada' })
    })
    it('o Dicionário vence: a referência dele é a cor', () => {
        expect(resolverCorDaCopia('carvalho', CORES, 'AMADEIRADO GOLDEN OAK')).toEqual({ ok: true, cor: 'AMADEIRADO GOLDEN OAK', como: 'dicionario' })
    })
    it('palavra sem parecida clara: pergunta com as mais próximas, nunca escolhe nem pergunta por item', () => {
        const r = resolverCorDaCopia('xablau', CORES)
        expect(r.ok).toBe(false)
        const f = fraseDaCorSemResolver('xablau', 'cor' in r ? [] : r.candidatas)
        expect(f).not.toMatch(/qual item/i)
        expect(f).toContain('xablau')
    })
    it('"golden" sem "oak" cai em AMADEIRADO GOLDEN OAK; "nogueira" em AMADEIRADO NOGUEIRA (as canônicas de antes)', () => {
        expect(resolverCorDaCopia('golden oak', CORES)).toEqual({ ok: true, cor: 'AMADEIRADO GOLDEN OAK', como: 'canonica' })
        expect(resolverCorDaCopia('nogueira', CORES)).toEqual({ ok: true, cor: 'AMADEIRADO NOGUEIRA', como: 'canonica' })
    })
})

import { palhetaNaTrocaDeCor, FRASE_DA_PALHETA_DE_PVC_SO_EM_BRANCO } from '@/lib/atendimentos-ia/fronteira-das-escolhas'
import { fraseDaPalhetaNaCopia } from '@/lib/atendimentos-ia/copia-do-levantamento'
import { resolverPelaReferencia } from '@/lib/atendimentos-ia/resolucao-de-referencia'

describe('0085 — a cor da esquadria vence a palheta herdada', () => {
    it('cor não branca: PP 37/57 vira 45; as outras escolhas ficam', () => {
        expect(palhetaNaTrocaDeCor({ AE: 6, PP: 57, TB: 2 }, 'PRETO LISO')).toEqual({ escolhas: { AE: 6, PP: 45, TB: 2 }, mudou: 'aluminio' })
        expect(palhetaNaTrocaDeCor({ PP: 37 }, 'AMADEIRADO GOLDEN OAK')).toEqual({ escolhas: { PP: 45 }, mudou: 'aluminio' })
    })
    it('BRANCO: PP 45 sai (volta ao padrão PVC da política); PVC em branco fica como está', () => {
        expect(palhetaNaTrocaDeCor({ AE: 6, PP: 45 }, 'BRANCO')).toEqual({ escolhas: { AE: 6 }, mudou: 'padrao' })
        expect(palhetaNaTrocaDeCor({ PP: 57 }, 'BRANCO')).toEqual({ escolhas: { PP: 57 }, mudou: null })
    })
    it('sem PP, sem escolhas ou sem cor: nada muda', () => {
        expect(palhetaNaTrocaDeCor({ AE: 6 }, 'PRETO LISO').mudou).toBeNull()
        expect(palhetaNaTrocaDeCor(null, 'PRETO LISO').mudou).toBeNull()
        expect(palhetaNaTrocaDeCor({ PP: 57 }, null).mudou).toBeNull()
    })
    it('as frases: a do resumo da cópia e a do aviso ao vendedor', () => {
        expect(fraseDaPalhetaNaCopia('aluminio')).toBe('Persiana: alumínio 45 mm (PVC só existe em branco).')
        expect(fraseDaPalhetaNaCopia(null)).toBe('')
        expect(FRASE_DA_PALHETA_DE_PVC_SO_EM_BRANCO).toContain('alumínio 45 mm')
    })
    it('o motor: a falta da palheta PVC (1317) em cor não branca diz "palheta PVC só existe em branco — use PP=45"', () => {
        const itens = [{ codigo: '13171', descricao: 'PALHETA PVC 57', referencia_perfil: '1317', cor: 'BRANCO' }]
        const r = resolverPelaReferencia({ codigoDoMotor: '1317/WOLFF', descricaoDoMotor: 'PALHETA', corPedida: 'PRETO LISO' }, itens as never)
        expect(r && 'frase' in r ? r.frase : '').toContain('palheta PVC só existe em branco — use PP=45 alumínio na cor')
        const outra = resolverPelaReferencia({ codigoDoMotor: 'ZZ99/WOLFF', descricaoDoMotor: 'X', corPedida: 'PRETO LISO' }, [{ codigo: 'a', descricao: 'x', referencia_perfil: 'ZZ99', cor: 'BRANCO' }] as never)
        expect(outra && 'frase' in outra ? outra.frase : '').not.toContain('palheta PVC')
    })
})
