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
