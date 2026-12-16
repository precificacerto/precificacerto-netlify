/**
 * @jest-environment node
 */
/** A ETAPA 1: a ficha volta como o ARQUIVO do levantamento e "Confere?" (dono do produto, 16/12/2026). */
import { CONFERE_O_LEVANTAMENTO, fraseDoLevantamentoEmArquivo, linhasDeItemDaFicha } from '@/lib/atendimentos-ia/leitura-da-ficha'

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
