/** O painel lateral ocupa a tela toda menos o menu; no celular, a tela inteira (dono do produto, 03/12/2026). */
import { larguraDoPainel } from '@/utils/largura-do-painel'

describe('larguraDoPainel', () => {
    const largura = (w: number) => Object.defineProperty(window, 'innerWidth', { value: w, configurable: true })
    it('no computador: a tela menos o menu da esquerda', () => {
        largura(1536)
        expect(larguraDoPainel()).toBe('calc(100vw - var(--sidebar-width, 230px))')
    })
    it('no celular: a tela inteira', () => {
        largura(390)
        expect(larguraDoPainel()).toBe('100vw')
    })
})
