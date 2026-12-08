/**
 * @jest-environment node
 *
 * O PLACAR DA AVALIAÇÃO DO AGENTE (`src/lib/atendimentos-ia/avaliacao/placar.ts`): cada asserção falha se a regra correspondente cair.
 */
import { pontuar, type EsquadriaDoGabarito, type EsquadriaGravada } from '@/lib/atendimentos-ia/avaliacao/placar'

const g = (x: Partial<EsquadriaDoGabarito> & Pick<EsquadriaDoGabarito, 'largura_mm' | 'altura_mm'>): EsquadriaDoGabarito =>
    ({ quantidade: 1, tipologia: null, cor_perfil: null, vidro_codigo: null, ...x })
const v = (x: Partial<EsquadriaGravada>): EsquadriaGravada =>
    ({ largura_mm: null, altura_mm: null, quantidade: null, tipologia: null, cor_perfil: null, vidro_codigo: null, ...x })

describe('pontuar', () => {
    it('tudo certo dá 100, com cada campo afirmado conferido', () => {
        const p = pontuar({ cliente: 'Ana Teste', esquadrias: [g({ largura_mm: 2000, altura_mm: 1400, tipologia: 'DP-02', cor_perfil: 'BRANCO', vidro_codigo: 'VTIN06' })] },
            [v({ largura_mm: 2000, altura_mm: 1400, quantidade: 1, tipologia: 'DP-02', cor_perfil: 'branco', vidro_codigo: 'VTIN06' })], 'ana teste')
        expect(p.nota).toBe(100)
        // presença + tipologia + quantidade + cor + vidro + cliente
        expect(p.checagens).toBe(6)
        expect(p.cliente?.certo).toBe(true)
    })

    it('campo nulo no gabarito não é conferido (ausente não é falso)', () => {
        const p = pontuar({ cliente: null, esquadrias: [g({ largura_mm: 800, altura_mm: 2100 })] }, [v({ largura_mm: 800, altura_mm: 2100, quantidade: 1, tipologia: 'QUALQUER' })], null)
        expect(p.checagens).toBe(2)
        expect(p.conferencias[0].campos.tipologia).toBeUndefined()
        expect(p.nota).toBe(100)
    })

    it('medida trocada não casa: a esperada falta e a gravada é inventada', () => {
        const p = pontuar({ cliente: null, esquadrias: [g({ largura_mm: 1500, altura_mm: 1200 })] }, [v({ largura_mm: 1200, altura_mm: 1500, quantidade: 1 })], null)
        expect(p.achadas).toBe(0)
        expect(p.inventadas).toHaveLength(1)
        // presença + quantidade (falhas) + a inventada
        expect(p.checagens).toBe(3)
        expect(p.acertos).toBe(0)
    })

    it('com duas gravadas da mesma medida, casa a de mesma tipologia', () => {
        const p = pontuar({ cliente: null, esquadrias: [g({ largura_mm: 1000, altura_mm: 1000, tipologia: 'DP-12' })] },
            [v({ largura_mm: 1000, altura_mm: 1000, quantidade: 1, tipologia: 'DP-02' }), v({ largura_mm: 1000, altura_mm: 1000, quantidade: 1, tipologia: 'DP-12' })], null)
        expect(p.conferencias[0].campos.tipologia?.certo).toBe(true)
        expect(p.inventadas.map((x) => x.tipologia)).toEqual(['DP-02'])
    })

    it('quantidade, cor e vidro errados contam como erro, cada um', () => {
        const p = pontuar({ cliente: null, esquadrias: [g({ largura_mm: 600, altura_mm: 800, quantidade: 2, cor_perfil: 'PRETO', vidro_codigo: 'VFIN05' })] },
            [v({ largura_mm: 600, altura_mm: 800, quantidade: 1, cor_perfil: 'BRANCO', vidro_codigo: 'VTIN06' })], null)
        expect(p.conferencias[0].campos.quantidade?.certo).toBe(false)
        expect(p.conferencias[0].campos.cor_perfil?.certo).toBe(false)
        expect(p.conferencias[0].campos.vidro_codigo?.certo).toBe(false)
        expect(p.acertos).toBe(1)
        expect(p.nota).toBe(25)
    })

    it('o cliente errado ou ausente é erro', () => {
        expect(pontuar({ cliente: 'Ana Teste', esquadrias: [] }, [], 'Outra Pessoa').cliente?.certo).toBe(false)
        expect(pontuar({ cliente: 'Ana Teste', esquadrias: [] }, [], null).nota).toBe(0)
    })
})
