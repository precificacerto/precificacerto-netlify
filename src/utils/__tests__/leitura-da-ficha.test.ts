/**
 * @jest-environment node
 */
/** A ETAPA 1: a ficha volta como o ARQUIVO do levantamento e "Confere?" (dono do produto, 16/12/2026). */
import { CONFERE_O_LEVANTAMENTO, fraseDoLevantamentoEmArquivo, linhaDoPedido, linhasDeItemDaFicha, pedidoDaLinha } from '@/lib/atendimentos-ia/leitura-da-ficha'

describe('linhasDeItemDaFicha', () => {
    it('conta as linhas "N)", também coladas numa só', () => {
        expect(linhasDeItemDaFicha('Cliente: A\n1) 2 | 150 x 135\n2) 1 | 75 x 85\nRodapé')).toBe(2)
        expect(linhasDeItemDaFicha('1) a 2) b 3) c')).toBe(3)
        expect(linhasDeItemDaFicha('janela 1500 x 1200')).toBe(0)
        expect(linhasDeItemDaFicha(null)).toBe(0)
    })
})

describe('fraseDoLevantamentoEmArquivo', () => {
    it('o número, o cliente e "Confere?" — nunca a lista', () => {
        expect(fraseDoLevantamentoEmArquivo(45, 'Anderson')).toBe(`Levantamento 45 “Anderson”: o arquivo está acima.\n\n${CONFERE_O_LEVANTAMENTO}`)
    })
})

describe('pedidoDaLinha e linhaDoPedido (20261216000600)', () => {
    const FICHA = 'Cliente: Anderson\n1) 2 | 150 x 135 (1500 x 1350 mm) | Dormi | Persiana + vidros de correr | Linha 25 | 6T\n'
        + '12) 1 | 75 x 150 | Telhado fundos | Fixo | — | 6T\n14) 1 | 75 x 150 | Lavanderia | Maxim ar | MIV'
    it('a linha do item pela medida (mm ou ×10), sem o número, a quantidade e a medida; "—" sai', () => {
        expect(pedidoDaLinha(FICHA, { ordem: 1, largura_mm: 1500, altura_mm: 1350 })).toBe('Dormi | Persiana + vidros de correr | Linha 25 | 6T')
        expect(pedidoDaLinha(FICHA, { ordem: 12, largura_mm: 750, altura_mm: 1500 })).toBe('Telhado fundos | Fixo | 6T')
    })
    it('entre as de mesma medida, a de mesmo número; sem número que case, a primeira', () => {
        expect(pedidoDaLinha(FICHA, { ordem: 14, largura_mm: 750, altura_mm: 1500 })).toBe('Lavanderia | Maxim ar | MIV')
        expect(pedidoDaLinha(FICHA, { ordem: 3, largura_mm: 750, altura_mm: 1500 })).toBe('Telhado fundos | Fixo | 6T')
    })
    it('sem linha que case, sem medida ou sem texto: nulo — nada se inventa', () => {
        expect(pedidoDaLinha(FICHA, { ordem: 1, largura_mm: 900, altura_mm: 600 })).toBeNull()
        expect(pedidoDaLinha(FICHA, { ordem: 1, largura_mm: null, altura_mm: 1350 })).toBeNull()
        expect(pedidoDaLinha(null, { ordem: 1, largura_mm: 1500, altura_mm: 1350 })).toBeNull()
        expect(pedidoDaLinha('1) 2 | 150 x 135', { ordem: 1, largura_mm: 1500, altura_mm: 1350 })).toBeNull()
    })
    it('nunca passa de 500 caracteres (a CHECK)', () => {
        expect(pedidoDaLinha(`1) 1 | 100 x 100 | ${'x'.repeat(600)}`, { ordem: 1, largura_mm: 1000, altura_mm: 1000 })?.length).toBe(500)
    })
    it('linhaDoPedido: o formato da ficha, em mm', () => {
        expect(linhaDoPedido({ ordem: 3, quantidade: 1, largura_mm: 1500, altura_mm: 2350 }, 'Suíte | Persiana + vidros de correr')).toBe('3) 1 | 1500 x 2350 mm | Suíte | Persiana + vidros de correr')
    })
})
