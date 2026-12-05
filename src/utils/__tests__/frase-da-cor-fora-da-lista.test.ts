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
