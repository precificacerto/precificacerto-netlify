/**
 * @jest-environment node
 */
/** A ETAPA 1 É SÓ ENTENDER (dono do produto, 16/12/2026): a tabela lida da ficha, antes de qualquer critério. */
import { corrigirPelaOrdem, fraseDaLeitura, linhasDeItemDaFicha } from '@/lib/atendimentos-ia/leitura-da-ficha'

const FICHA = 'Cliente: Anderson\n1) 2 | 150 x 135 (1500 x 1350 mm) | Quarto | Persiana + vidros de correr | Linha 25 | 6T (vidro temperado 6 mm)\n'
    + '2) 1 | 75 x 85 (750 x 850 mm) | WC Social | Maxim ar | — | MIV\nRodapé: ALUMÍNIO LINHA 25'

describe('linhasDeItemDaFicha', () => {
    it('conta as linhas "N)", também coladas numa só', () => {
        expect(linhasDeItemDaFicha(FICHA)).toBe(2)
        expect(linhasDeItemDaFicha('1) a 2) b 3) c')).toBe(3)
        expect(linhasDeItemDaFicha('janela 1500 x 1200')).toBe(0)
        expect(linhasDeItemDaFicha(null)).toBe(0)
    })
})

describe('fraseDaLeitura', () => {
    const itens = [{ quantidade: 2, largura_mm: 1500, altura_mm: 1350 }, { quantidade: 1, largura_mm: 750, altura_mm: 850 }]
    const f = fraseDaLeitura('Anderson', itens, FICHA)
    it('uma linha por item: quantidade, medida em mm e o que a ficha diz, sem a quantidade e a medida da linha', () => {
        expect(f).toContain('1. 2 un · 1.500 x 1.350 mm · Quarto · Persiana + vidros de correr · Linha 25 · 6T (vidro temperado 6 mm)')
        expect(f).toContain('2. 1 un · 750 x 850 mm · WC Social · Maxim ar · MIV')
        expect(f).not.toContain('150 x 135')
    })
    it('as notas fora das linhas vêm depois, e a pergunta é "Confere?"', () => {
        expect(f).toContain('Também está escrito:\n- Cliente: Anderson\n- Rodapé: ALUMÍNIO LINHA 25')
        expect(f.endsWith('Confere? Responda sim, ou o número do item e o que corrigir.')).toBe(true)
        expect(f.startsWith('Li a ficha de “Anderson”: 2 itens.')).toBe(true)
    })
    it('a medida corrigida do item vence a da ficha', () => {
        expect(fraseDaLeitura('A', [itens[0], { ...itens[1], largura_mm: 1150 }], FICHA)).toContain('2. 1 un · 1.150 x 850 mm · WC Social')
    })
    it('o item sem linha na ficha mostra a cor e o vidro dele', () => {
        expect(fraseDaLeitura('A', [{ largura_mm: 900, altura_mm: 600, cor_perfil: 'PRETO', vidro: '4 mm' }], null)).toContain('1. 1 un · 900 x 600 mm · PRETO · 4 mm')
    })
})

describe('corrigirPelaOrdem', () => {
    const lidos = [{ largura_mm: 1500, altura_mm: 1350 }, { largura_mm: 750, altura_mm: 850, vidro: 'MIV' }]
    it('muda só o que a correção diz, no item do número', () => {
        expect(corrigirPelaOrdem(lidos, [{ ordem: 2, largura_mm: 1150, altura_mm: null }])).toEqual([lidos[0], { largura_mm: 1150, altura_mm: 850, vidro: 'MIV' }])
        expect(lidos[1].largura_mm).toBe(750)
    })
    it('sem número válido entra no fim; vazia ou não lista não muda nada', () => {
        expect(corrigirPelaOrdem(lidos, [{ ordem: 9, largura_mm: 600 }])).toHaveLength(3)
        expect(corrigirPelaOrdem(lidos, [{ largura_mm: 600 }])[2]).toEqual({ largura_mm: 600 })
        expect(corrigirPelaOrdem(lidos, [{ ordem: 1 }])).toEqual(lidos)
        expect(corrigirPelaOrdem(lidos, 'x')).toEqual(lidos)
    })
})
