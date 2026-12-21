/**
 * O APLICADOR (dono do produto, 21/12/2026): o agente entrega a correção em campos; o código acha a irmã no motor com o que foi pedido e conserva o
 * resto. O caso 07: "Série 40, exceto item 5 e 10 que serão 65. Itens 1 a 3 com persiana integrada simples. Item 10 é janela."
 */
import { assinatura, funcionamentoDe, irmaPedida, itensCitados, pedidosDaCorrecao } from '@/lib/atendimentos-ia/aplicador'
import type { CandidatoDeTipologia } from '@/lib/atendimentos-ia/levantamento-da-conversa'

const c = (tipologia: string, descricao: string, tipo: string, serie: string, l: [number | null, number | null] = [null, null], a: [number | null, number | null] = [null, null]): CandidatoDeTipologia => ({
    tipologia, descricao, tipo, familia: 'ALUMINIO', rotulo: 'Alumínio VEZA', fornecedor: 'Veza', linha: null,
    larg_min_mm: l[0], larg_max_mm: l[1], alt_min_mm: a[0], alt_max_mm: a[1], caminho: serie === 'L30' ? 'LINHA 30 › 100' : `LINHA 25 (BELÍSSIMA) › ${serie}`,
})
// as descrições como estão no motor da Veza (lidas em 21/12/2026)
const MOTOR = [
    c('BL40-JC200', 'JANELA 02 FOLHAS DE CORRER - BELÍSSIMA 40', 'Janela de correr', '40', [760, 2720], [380, 1800]),
    c('BL40-JC230', 'JANELA 02 FOLHAS DE CORRER COM PEITORIL FIXO - BELÍSSIMA 40', 'Janela de correr', '40'),
    c('BL40-JCI200', 'JANELA INTEGRADA SIMPLES 02 FOLHAS DE CORRER - BELÍSSIMA 40', 'Janela de correr', '40', [960, 1830], [1000, 1600]),
    c('BL40-JCI201', 'JANELA INTEGRADA DUPLA 02 FOLHAS DE CORRER - BELÍSSIMA 40', 'Janela de correr', '40'),
    c('BL40-JCT202', 'JANELA 02 FOLHAS DE CORRER + 01 DE CORRER PARA TELA - BELÍSSIMA 40', 'Janela de correr', '40'),
    c('BL40-PC201', 'PORTA 02 FOLHAS DE CORRER SEM TRAVESSA - BELÍSSIMA 40', 'Porta de correr', '40'),
    c('BL40-PC300', 'PORTA 03 FOLHAS DE CORRER COM TRAVESSA - BELÍSSIMA 40', 'Porta de correr', '40'),
    c('BL40-PCI200', 'PORTA INTEGRADA SIMPLES 02 FOLHAS DE CORRER - BELÍSSIMA 40', 'Porta', '40', [null, 1200], [null, 2320]),
    c('BL65-JC200', 'JANELA 02 FOLHAS DE CORRER -BELÍSSIMA 65', 'Janela de correr', '65', [1000, 2420], [400, 1800]),
    c('BL65-JC230', 'JANELA 02 FOLHAS DE CORRER COM PEITORIL FIXO - BELÍSSIMA 65', 'Janela de correr', '65'),
    c('BL65-JCI200', 'JANELA INTEGRADA SIMPLES 02 FOLHAS DE CORRER - BELÍSSIMA 65', 'Janela de correr', '65'),
    c('BL65-PC200', 'PORTA 02 FOLHAS DE CORRER COM TRAVESSA - BELÍSSIMA 65', 'Porta de correr', '65'),
    c('BL65-PC201', 'PORTA 02 FOLHAS DE CORRER - BELÍSSIMA 65', 'Porta', '65', [1250, 3000], [1900, 2840]),
    c('L30-PG102CL', 'PORTA DE GIRO COM LAMBRI LB-010 - L-30', 'Giro / Abrir', 'L30'),
]
const m = (largura_mm: number | null, altura_mm: number | null) => ({ largura_mm, altura_mm })

describe('a irmã pedida', () => {
    it('o caso 07: a série 40 para todos, a persiana nos itens 1 a 3, e a janela no item 10', () => {
        // itens 6, 7, 8: só a série
        expect(irmaPedida('BL65-JC200', MOTOR, { serie: '40' }, m(1500, 1450))).toEqual({ para: 'BL40-JC200' })
        // itens 1 e 2: a série e a persiana integrada simples
        expect(irmaPedida('BL65-JC200', MOTOR, { serie: '40', persiana: true }, m(1500, 1350))).toEqual({ para: 'BL40-JCI200' })
        // item 3: a porta de correr vira a porta integrada (a "sem travessa" de uma série é a sem palavra da outra)
        expect(irmaPedida('BL65-PC201', MOTOR, { serie: '40', persiana: true }, m(1500, 2350))).toEqual({ para: 'BL40-PCI200' })
        // item 10: fica na 65 e vira janela
        expect(irmaPedida('BL65-PC201', MOTOR, { serie: '65', abertura: 'janela' }, m(1250, 2050))).toEqual({ para: 'BL65-JC200' })
    })
    it('o resto da assinatura se conserva: o peitoril, a tela, a travessa e as folhas', () => {
        expect(irmaPedida('BL65-JC230', MOTOR, { serie: '40' }, m(null, null))).toEqual({ para: 'BL40-JC230' })
        expect(irmaPedida('BL40-JCT202', MOTOR, { serie: '65' }, m(null, null))).toMatchObject({ semIrma: true })
        expect(irmaPedida('BL40-PC300', MOTOR, { serie: '65' }, m(null, null))).toMatchObject({ semIrma: true })
        // a persiana negada tira a integrada
        expect(irmaPedida('BL40-JCI200', MOTOR, { persiana: false }, m(null, null))).toEqual({ para: 'BL40-JC200' })
        // a dupla continua dupla
        expect(irmaPedida('BL40-JCI201', MOTOR, { persiana: true }, m(null, null))).toEqual({ para: 'BL40-JCI201' })
    })
    it('o funcionamento nunca muda: a porta de giro pedida como janela não tem irmã; a tipologia fora do motor também não', () => {
        expect(irmaPedida('L30-PG102CL', MOTOR, { abertura: 'janela' }, m(null, null))).toMatchObject({ semIrma: true })
        expect(irmaPedida('XX-1', MOTOR, { serie: '40' }, m(null, null))).toMatchObject({ semIrma: true })
    })
    it('só a irmã da MESMA linha, com o mesmo funcionamento e as mesmas folhas; "sem travessa" não é "com travessa"', () => {
        const armadilhas = [
            c('X40-JC200', 'JANELA 02 FOLHAS DE CORRER - OUTRA', 'Janela de correr', '40'),
            c('BL40-JM200', 'JANELA 02 FOLHAS MAXIM-AR - BELÍSSIMA 40', 'Maxim-ar', '40'),
            c('BL40-JC300', 'JANELA 03 FOLHAS DE CORRER - BELÍSSIMA 40', 'Janela de correr', '40'),
            ...MOTOR,
        ].map((x) => (x.tipologia === 'X40-JC200' ? { ...x, caminho: 'LINHA 99 › 40' } : x))
        expect(irmaPedida('BL65-JC200', armadilhas, { serie: '40' }, m(null, null))).toEqual({ para: 'BL40-JC200' })
        expect(irmaPedida('BL40-PC201', MOTOR, { serie: '65' }, m(null, null))).toEqual({ para: 'BL65-PC201' })
    })
    it('entre duas irmãs, a que cabe na medida', () => {
        const duas = [...MOTOR, c('BL40-JC200B', 'JANELA 02 FOLHAS DE CORRER - BELÍSSIMA 40', 'Janela de correr', '40', [3000, 4000], [380, 1800])]
        expect(irmaPedida('BL65-JC200', duas, { serie: '40' }, m(3500, 1200))).toEqual({ para: 'BL40-JC200B' })
        expect(irmaPedida('BL65-JC200', duas, { serie: '40' }, m(1500, 1200))).toEqual({ para: 'BL40-JC200' })
    })
})

describe('a assinatura e o funcionamento', () => {
    it('a abertura, as folhas sem zero, a integrada e o resto ordenado', () => {
        expect(assinatura('JANELA INTEGRADA DUPLA 02 FOLHAS DE CORRER - BELÍSSIMA 40')).toEqual({ abertura: 'JANELA', folhas: '2', integrada: 'DUPLA', resto: '' })
        expect(assinatura('PORTA 03 FOLHAS DE CORRER COM TRAVESSA E VENEZIANA US-280')).toEqual({ abertura: 'PORTA', folhas: '3', integrada: null, resto: 'TRAVESSA+VENEZIANA' })
        expect(assinatura(null)).toEqual({ abertura: null, folhas: null, integrada: null, resto: '' })
    })
    it('o funcionamento pela descrição primeiro; o tipo só quando ela não diz', () => {
        expect(funcionamentoDe({ descricao: 'PORTA 02 FOLHAS DE CORRER', tipo: 'Porta' })).toBe('CORRER')
        expect(funcionamentoDe({ descricao: 'PORTA DE GIRO COM LAMBRI', tipo: 'Porta' })).toBe('GIRO')
        expect(funcionamentoDe({ descricao: 'X', tipo: 'Maxim-ar' })).toBe('MAXIM-AR')
        expect(funcionamentoDe({ descricao: 'JANELA 04 FOLHAS 02 FIXAS E 02 DE CORRER', tipo: null })).toBe('CORRER')
    })
})

describe('os itens que a mensagem cita', () => {
    it('o caso 07: os intervalos, as listas e o "exceto"', () => {
        expect([...itensCitados('Série 40, exceto item 5 e 10 que serão 65. Itens 1 a 3 com persiana integrada simples. Item 10 é janela.')].sort((a, b) => a - b)).toEqual([1, 2, 3, 5, 10])
        expect([...itensCitados('do 6 ao 8 é 40; itens 2, 4 e 9 com tela')].sort((a, b) => a - b)).toEqual([2, 4, 6, 7, 8, 9])
        expect([...itensCitados('série 40 para todos')]).toEqual([])
        // o intervalo ao contrário ou largo demais não é intervalo
        expect([...itensCitados('de 10 a 3 e de 1 a 99')]).toEqual([])
    })
})

describe('os pedidos da correção, conferidos contra o texto', () => {
    const TEXTO = 'Série 40, exceto item 5 e 10 que serão 65. Itens 1 a 3 com persiana integrada simples. Item 10 é janela.'
    const ORDENS = [1, 2, 3, 4, 5, 6, 10, 11]
    it('o caso 07: a série de todos, as exceções, a persiana e a janela', () => {
        const proposta = { serie_de_todos: '40', itens: [
            { ordem: 1, extras: ['persiana'] }, { ordem: 2, extras: ['persiana'] }, { ordem: 3, extras: ['persiana'] },
            { ordem: 5, serie: '65' }, { ordem: 10, serie: '65', abertura: 'janela' },
        ] }
        expect(Object.fromEntries(pedidosDaCorrecao(proposta, TEXTO, ['40', '65'], ORDENS))).toEqual({
            1: { serie: '40', persiana: true }, 2: { serie: '40', persiana: true }, 3: { serie: '40', persiana: true }, 4: { serie: '40' },
            5: { serie: '65' }, 6: { serie: '40' }, 10: { serie: '65', abertura: 'janela' }, 11: { serie: '40' },
        })
    })
    it('o que não está no texto não vale: o item não citado, a série não escrita ou fora do motor, a palavra e a persiana não ditas', () => {
        const proposta = { serie_de_todos: '30', itens: [
            { ordem: 6, extras: ['persiana'] }, { ordem: 5, serie: '50' }, { ordem: 10, abertura: 'porta' }, { ordem: 3, serie: '65', extras: ['persiana'] },
        ] }
        expect(Object.fromEntries(pedidosDaCorrecao(proposta, 'item 5 e 10 que serão 65, item 3 também', ['40', '65'], ORDENS))).toEqual({ 3: { serie: '65' } })
        // o item não citado não leva a persiana, mesmo com "persiana" escrita; a série fora do motor e a série não escrita não valem
        expect(Object.fromEntries(pedidosDaCorrecao({ itens: [{ ordem: 6, extras: ['persiana'] }, { ordem: 1, extras: ['persiana'] }] }, 'item 1 com persiana', ['40'], ORDENS))).toEqual({ 1: { persiana: true } })
        expect(pedidosDaCorrecao({ itens: [{ ordem: 5, serie: '50' }] }, 'item 5 é 50', ['40', '65'], ORDENS).size).toBe(0)
        expect(pedidosDaCorrecao({ serie_de_todos: '40', itens: [{ ordem: 5, serie: '65' }] }, 'item 5 na outra série', ['40', '65'], ORDENS).size).toBe(0)
        expect(pedidosDaCorrecao(null, TEXTO, ['40'], ORDENS).size).toBe(0)
        expect(pedidosDaCorrecao({ serie_de_todos: '40' }, TEXTO, ['40'], []).size).toBe(0)
    })
})

describe('as frases da resposta que são do item (21/12/2026, o item 11 do caso 07)', () => {
    const { frasesDoItem } = jest.requireActual('@/lib/atendimentos-ia/aplicador') as typeof import('@/lib/atendimentos-ia/aplicador')
    const R = 'Série 40, exceto item 5 e 10 que serão 65. Itens 1 a 3 com persiana integrada simples. Item 3 pode passar do limite, autorizo. Item 4 é maxim-ar com fixo inferior. Item 10 é janela. Item 11 é pivotante com puxador de 1000 mm.'
    it('só a frase que cita o item entra na linha dele', () => {
        expect(frasesDoItem(R, 11)).toBe('Item 11 é pivotante com puxador de 1000 mm')
        expect(frasesDoItem(R, 4)).toBe('Item 4 é maxim-ar com fixo inferior')
        expect(frasesDoItem(R, 2)).toBe('Itens 1 a 3 com persiana integrada simples')
    })
    it('a resposta que não cita item nenhum é toda do item perguntado', () => {
        expect(frasesDoItem('Giro', 11)).toBe('Giro')
    })
    it('a resposta que cita outros itens e não este não entra', () => {
        expect(frasesDoItem('Item 10 é janela.', 11)).toBe('')
    })
})
