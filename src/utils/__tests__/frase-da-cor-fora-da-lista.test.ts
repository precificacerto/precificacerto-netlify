import { fraseDaCorForaDaLista } from '@/lib/atendimentos-ia/pre-definicao'

describe('fraseDaCorForaDaLista', () => {
    it('cor que a lista não tem: diz que a empresa não trabalha com ela e lista as cores', () => {
        expect(fraseDaCorForaDaLista('Roxo', ['BRANCO', 'Preto'])).toBe('A empresa não trabalha com Roxo no perfil; as cores são BRANCO, Preto. Qual delas?')
    })
    it('cor que a lista tem escrita de dois jeitos (só a caixa): não diz que a empresa não trabalha com ela', () => {
        const f = fraseDaCorForaDaLista('Preto', ['BRANCO', 'PRETO LISO', 'Preto', 'PRETO'])
        expect(f).not.toContain('não trabalha')
        expect(f).toContain('Preto, PRETO')
        expect(f).toContain('PRETO LISO')
    })
})

import { resolverCorDaPorta } from '@/lib/atendimentos-ia/cor-canonica'
describe('resolverCorDaPorta', () => {
    const MJ = ['BRANCO', 'PRETO', 'FREIJÓ']
    it('"preto liso" na lista da porta é PRETO; "preto" e "branca" também', () => {
        expect(resolverCorDaPorta('preto liso', MJ)).toEqual({ ok: true, cor: 'PRETO' })
        expect(resolverCorDaPorta('Preto', MJ)).toEqual({ ok: true, cor: 'PRETO' })
        expect(resolverCorDaPorta('branca', MJ)).toEqual({ ok: true, cor: 'BRANCO' })
    })
    it('cor que a porta não tem continua sem resolver (preto texturado, roxo)', () => {
        expect(resolverCorDaPorta('preto texturado', MJ).ok).toBe(false)
        expect(resolverCorDaPorta('roxo liso', MJ).ok).toBe(false)
    })
})
