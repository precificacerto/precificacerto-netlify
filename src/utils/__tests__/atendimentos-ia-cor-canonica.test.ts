/**
 * 0076 — a cor do item é SEMPRE gravada com o nome CANÔNICO da lista do fornecedor (`orcamentista_fornecedor_cor`, grupo PERFIS DE PVC), nunca o texto
 * do vendedor. O caso: o item 1 do levantamento 34 saiu com "Golden OAK" e o orçamento ficou PARCIAL (7 faltas: "não existe na aba Golden OAK").
 */
import { resolverCorCanonica } from '@/lib/atendimentos-ia/cor-canonica'

const CANONICAS = ['AMADEIRADO GOLDEN OAK', 'AMADEIRADO NOGUEIRA', 'BRANCO', 'BRONZE', 'EXTERNO BRONZE', 'EXTERNO GOLDEN OAK', 'EXTERNO GRAFITE', 'EXTERNO NOGUEIRA',
    'EXTERNO PIRITA', 'EXTERNO PRETO LISO', 'EXTERNO PRETO TEXTURADO', 'GRAFITE', 'PIRITA', 'PRETO LISO', 'PRETO TEXTURADO']

describe('0076 — a cor dita vira o nome canônico', () => {
    it.each([
        ['Golden OAK', 'AMADEIRADO GOLDEN OAK'], ['golden oak', 'AMADEIRADO GOLDEN OAK'], ['GOLDEN', 'AMADEIRADO GOLDEN OAK'], ['golden-oak', 'AMADEIRADO GOLDEN OAK'],
        ['nogueira', 'AMADEIRADO NOGUEIRA'], ['Branco', 'BRANCO'], ['branca', 'BRANCO'], ['bronze', 'BRONZE'], ['grafite', 'GRAFITE'], ['preto liso', 'PRETO LISO'], ['Preto Texturado', 'PRETO TEXTURADO'],
        ['amadeirado golden oak', 'AMADEIRADO GOLDEN OAK'],
    ])('"%s" → %s (a cor TOTAL: sem "externo", nunca a bicolor)', (dito, canonica) => {
        expect(resolverCorCanonica(dito, CANONICAS)).toEqual({ ok: true, cor: canonica })
    })
    it('com "externo" dito, vale a EXTERNO', () => {
        expect(resolverCorCanonica('golden oak externo', CANONICAS)).toEqual({ ok: true, cor: 'EXTERNO GOLDEN OAK' })
        expect(resolverCorCanonica('externo preto liso', CANONICAS)).toEqual({ ok: true, cor: 'EXTERNO PRETO LISO' })
    })
    it('"preto" sozinho é AMBÍGUO (liso ou texturado): nunca escolhe — devolve as candidatas para a pergunta', () => {
        expect(resolverCorCanonica('preto', CANONICAS)).toEqual({ ok: false, motivo: 'AMBIGUA', candidatas: ['PRETO LISO', 'PRETO TEXTURADO'] })
    })
    it('o que a lista não tem: NENHUMA (a conversa pergunta; nunca grava texto livre)', () => {
        expect(resolverCorCanonica('azul', CANONICAS)).toEqual({ ok: false, motivo: 'NENHUMA', candidatas: [] })
        expect(resolverCorCanonica('', CANONICAS)).toEqual({ ok: false, motivo: 'NENHUMA', candidatas: [] })
        expect(resolverCorCanonica('golden oak', [])).toEqual({ ok: false, motivo: 'NENHUMA', candidatas: [] })
    })
})
