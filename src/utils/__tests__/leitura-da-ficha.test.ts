/**
 * @jest-environment node
 */
/** A ETAPA 1: a ficha volta como o levantamento gravado e "Confere?" (dono do produto, 16/12/2026). */
import { fraseDoLevantamentoLido, linhasDeItemDaFicha } from '@/lib/atendimentos-ia/leitura-da-ficha'
import { itemVazio } from '@/lib/atendimentos-ia/levantamento-em-montagem'

const FICHA = 'Cliente: Anderson\n1) 2 | 150 x 135 | Quarto | Persiana + vidros de correr | 6T\n2) 1 | 75 x 85 | WC Social | Maxim ar | MIV\nRodapé: ALUMÍNIO LINHA 25'

describe('linhasDeItemDaFicha', () => {
    it('conta as linhas "N)", também coladas numa só', () => {
        expect(linhasDeItemDaFicha(FICHA)).toBe(2)
        expect(linhasDeItemDaFicha('1) a 2) b 3) c')).toBe(3)
        expect(linhasDeItemDaFicha('janela 1500 x 1200')).toBe(0)
        expect(linhasDeItemDaFicha(null)).toBe(0)
    })
})

describe('fraseDoLevantamentoLido', () => {
    const itens = [
        { ...itemVazio(1), quantidade: 2, largura_mm: 1500, altura_mm: 1350, tipologia: 'BL65-JCI200', cor_perfil: 'PRETO', vidro: 'VIDRO TEMPERADO INCOLOR 06MM', ambientes: [{ ambiente: 'Quarto', quantidade: 2 }] },
        { ...itemVazio(2), largura_mm: 750, altura_mm: 850, vidro: 'MIV' },
    ]
    const descricao = (c: string | null) => (c === 'BL65-JCI200' ? 'JANELA INTEGRADA 2 FOLHAS' : null)
    const f = fraseDoLevantamentoLido('Anderson', itens, FICHA, descricao)
    it('uma linha por item: quantidade, medida em mm, o tipo entendido, ambiente, cor e vidro', () => {
        expect(f).toContain('1. 2 un · 1.500 x 1.350 mm · JANELA INTEGRADA 2 FOLHAS · Quarto · PRETO · VIDRO TEMPERADO INCOLOR 06MM')
    })
    it('sem tipo entendido: "tipo a confirmar"; quantidade não dita é 1; o ausente não aparece', () => {
        expect(f).toContain('2. 1 un · 750 x 850 mm · tipo a confirmar · MIV')
    })
    it('as notas da ficha fora das linhas vêm depois, e a pergunta é "Confere?"', () => {
        expect(f.startsWith('Levantamento “Anderson”: 2 itens.')).toBe(true)
        expect(f).toContain('Também está escrito na ficha:\n- Cliente: Anderson\n- Rodapé: ALUMÍNIO LINHA 25')
        expect(f.endsWith('Confere? Responda sim, ou o número do item e o que corrigir.')).toBe(true)
        expect(fraseDoLevantamentoLido('A', itens, null, descricao)).not.toContain('Também está escrito')
    })
})
