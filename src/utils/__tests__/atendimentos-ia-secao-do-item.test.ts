/**
 * A SEÇÃO DO ITEM (dono do produto, 21/12/2026): o agente entrega, de cada item, o que foi marcado ou dito, em campos; o código confere cada
 * campo contra a fonte (a mensagem e o texto lido da foto ou do PDF) e nunca completa com padrão.
 */
import { camposDaSecao, ditoNaFonte, notasGerais, secaoDoItem, secoesDaProposta } from '@/lib/atendimentos-ia/secao-do-item'

// a linha do item 11 da ficha do caso 07, como a leitura a copia
const FONTE = [
    '11) 1 | 100 x 230 (1000 x 2300 mm) | Hall | Porta externa giro | Cerejeira Real, + puxador 1000 mm',
    '1) 2 | 150 x 135 (1500 x 1350 mm) | Quarto | Persiana + vidros de correr | Linha 25 | 6T',
    '5) 1 | 200 x 275 (2000 x 2750 mm) | Estar | Vidros correr | Belíssima 65 | 6T',
    'ALUMÍNIO BRANCO LINHA 25',
].join('\n')

describe('a seção do item: o que está na fonte vale; o que não está, não', () => {
    it('o funcionamento marcado, a linha, a série, os extras e as variáveis ditas', () => {
        expect(secaoDoItem({ ordem: 11, funcionamento: 'giro', variaveis_ditas: [{ nome: 'puxador', valor: '1000 mm' }] }, FONTE))
            .toEqual({ ordem: 11, funcionamento: 'giro', abertura: null, linha: null, serie: null, extras: [], variaveis: [{ nome: 'puxador', valor: '1000 mm' }] })
        expect(secaoDoItem({ ordem: 1, funcionamento: 'correr', linha: 'Linha 25', extras: ['persiana'] }, FONTE))
            .toMatchObject({ funcionamento: 'correr', linha: 'Linha 25', extras: ['persiana'] })
        expect(secaoDoItem({ ordem: 5, linha: 'Belíssima', serie: '65' }, FONTE)).toMatchObject({ linha: 'Belíssima', serie: '65' })
    })
    it('o funcionamento sem a palavra na fonte não vale (a IA não marca o que não está escrito)', () => {
        expect(secaoDoItem({ funcionamento: 'pivotante' }, FONTE).funcionamento).toBeNull()
        expect(secaoDoItem({ funcionamento: 'qualquer' }, FONTE).funcionamento).toBeNull()
        expect(secaoDoItem({ funcionamento: 'giro' }, 'porta de abrir 80 x 210').funcionamento).toBe('giro')
    })
    it('a linha, a série e o valor da variável que não estão na fonte caem; o extra sem sinal cai', () => {
        expect(secaoDoItem({ linha: 'Linha 30', serie: '40', extras: ['bandeira'], variaveis_ditas: [{ nome: 'lambri', valor: '155' }] }, FONTE))
            .toMatchObject({ linha: null, serie: null, extras: [], variaveis: [] })
        // a variável sem nome não é variável
        expect(secaoDoItem({ variaveis_ditas: [{ nome: ' ', valor: '1000 mm' }] }, FONTE).variaveis).toEqual([])
    })
    it('a palavra da abertura só vale inteira: "portão" não é "porta"', () => {
        expect(secaoDoItem({ abertura: 'porta' }, 'portão 3000 x 2000').abertura).toBeNull()
        expect(secaoDoItem({ abertura: 'porta' }, 'porta de correr 2000 x 2100').abertura).toBe('porta')
        expect(secaoDoItem({ abertura: 'janela' }, 'porta de correr').abertura).toBeNull()
    })
    it('a ordem só vale inteira e positiva; a entrada que não é objeto vira a seção vazia', () => {
        expect(secaoDoItem({ ordem: 0 }, FONTE).ordem).toBeNull()
        expect(secaoDoItem({ ordem: 2.5 }, FONTE).ordem).toBeNull()
        expect(secaoDoItem(null, FONTE)).toEqual({ ordem: null, funcionamento: null, abertura: null, linha: null, serie: null, extras: [], variaveis: [] })
        expect(secoesDaProposta('x', FONTE)).toEqual([])
        expect(secoesDaProposta([{ ordem: 1 }, { ordem: 2 }], FONTE).map((s) => s.ordem)).toEqual([1, 2])
    })
    it('a palavra confere sem acento e sem caixa; a ordem das palavras não importa; o vazio não vale', () => {
        expect(ditoNaFonte('belissima', 'BELÍSSIMA 65')).toBe(true)
        expect(ditoNaFonte('25 linha', 'Linha 25')).toBe(true)
        expect(ditoNaFonte('Linha 255', 'Linha 25')).toBe(false)
        expect(ditoNaFonte('  ', 'Linha 25')).toBe(false)
    })
    it('as notas gerais conferidas; e a contagem dos campos entregues', () => {
        expect(notasGerais({ familia: 'alumínio', cor: 'branco', linha: 'linha 25', vidro: '8T' }, FONTE)).toEqual({ familia: 'alumínio', linha: 'linha 25', serie: null, cor: 'branco', vidro: null })
        expect(camposDaSecao(secaoDoItem({ funcionamento: 'correr', linha: 'Linha 25', extras: ['persiana'], variaveis_ditas: [{ nome: 'vidro', valor: '6T' }] }, FONTE))).toBe(4)
    })
})
