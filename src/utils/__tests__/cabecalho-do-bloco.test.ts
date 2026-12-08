/**
 * @jest-environment node
 *
 * O CABEÇALHO DO BLOCO (dono do produto, 08/12/2026, levantamento 42 "Candice"): a linha sem medida antes das linhas de item é o cabeçalho delas,
 * e o vidro que ela diz vale para cada linha abaixo, até o próximo cabeçalho.
 */
import { blocosDaMensagem, duploSemComposicao, medidaDaLinha, vidroDitoNaLinhaDaMedida, vidroDoBlocoDaMedida, vidroDoCabecalho } from '@/lib/atendimentos-ia/cabecalho-do-bloco'
import { traduzirVidro } from '@/lib/atendimentos-ia/vidro-da-tabela'
import { resolverVidroDito } from '@/lib/atendimentos-ia/vidro-do-catalogo'

/** A mensagem do levantamento 42, como chegou. */
export const MENSAGEM_DA_CANDICE = [
    'Janelas PVC Amadeirado Vidro DUPLO',
    '1 2.00x1.40',
    '1 1.40x1.40',
    '2 1.60x1.40',
    '1 2.90x1.80',
    '1 2.00x1.00',
    '',
    'Vidro fixo PVC Amadeirado Vidro DUPLO',
    '1 2.00x1.80',
    '',
    'Janelas PVC Amadeirado Vidro SIMPLES',
    '2 0.60x0.80',
    '1 0.80x1.20',
    '',
    'Cliente: Candice',
    'Local: São josé do hortêncio',
].join('\n')

describe('medidaDaLinha', () => {
    it.each([
        ['1 2.00x1.40', 2000, 1400], ['2 0.60x0.80', 600, 800], ['2,00 x 1,40', 2000, 1400], ['2000x1400', 2000, 1400], ['200x140', 2000, 1400],
    ])('"%s" → %i × %i', (linha, l, a) => expect(medidaDaLinha(linha)).toEqual({ largura_mm: l, altura_mm: a }))
    it('linha sem medida: null', () => expect(medidaDaLinha('Janelas PVC Amadeirado Vidro DUPLO')).toBeNull())
})

describe('blocosDaMensagem — cada cabeçalho com as suas linhas', () => {
    it('a mensagem da Candice: três blocos, e "Cliente:"/"Local:" não são cabeçalho', () => {
        const b = blocosDaMensagem(MENSAGEM_DA_CANDICE)
        expect(b.map((x) => [x.cabecalho, x.medidas.length])).toEqual([
            ['Janelas PVC Amadeirado Vidro DUPLO', 5], ['Vidro fixo PVC Amadeirado Vidro DUPLO', 1], ['Janelas PVC Amadeirado Vidro SIMPLES', 2],
        ])
    })
    it('as linhas de item antes de qualquer cabeçalho ficam num bloco sem cabeçalho', () => {
        expect(blocosDaMensagem('1 2.00x1.40\nJanela vidro 6mm\n1 1.00x1.00')).toEqual([
            { cabecalho: null, medidas: [{ largura_mm: 2000, altura_mm: 1400, linha: '1 2.00x1.40' }] },
            { cabecalho: 'Janela vidro 6mm', medidas: [{ largura_mm: 1000, altura_mm: 1000, linha: '1 1.00x1.00' }] },
        ])
    })
})

describe('vidroDoCabecalho', () => {
    it('"Vidro DUPLO" sem composição: DUPLO_SEM_COMPOSICAO', () => expect(vidroDoCabecalho('Janelas PVC Amadeirado Vidro DUPLO')).toEqual({ texto: 'Vidro DUPLO', tipo: 'DUPLO_SEM_COMPOSICAO' }))
    it('a composição dita: DITO', () => expect(vidroDoCabecalho('Janelas vidro 6/9/6 temperado')).toEqual({ texto: 'vidro 6/9/6 temperado', tipo: 'DITO' }))
    it('só "simples": SIMPLES', () => expect(vidroDoCabecalho('Janelas PVC Amadeirado Vidro SIMPLES')).toEqual({ texto: 'Vidro SIMPLES', tipo: 'SIMPLES' }))
    it('espessura dita: DITO', () => expect(vidroDoCabecalho('Janelas vidro temperado 8mm:')).toEqual({ texto: 'vidro temperado 8mm', tipo: 'DITO' }))
    it('sem vidro no cabeçalho: null', () => expect(vidroDoCabecalho('Janelas PVC Amadeirado')).toBeNull())
})

describe('vidroDoBlocoDaMedida — o vidro do cabeçalho vale para a linha abaixo dele', () => {
    it('as cinco janelas e o fixo do bloco DUPLO', () => {
        for (const [l, a] of [[2000, 1400], [1400, 1400], [1600, 1400], [2900, 1800], [2000, 1000], [2000, 1800]]) {
            expect(vidroDoBlocoDaMedida(MENSAGEM_DA_CANDICE, l, a)).toEqual({ texto: 'Vidro DUPLO', tipo: 'DUPLO_SEM_COMPOSICAO' })
        }
    })
    it('as janelas do bloco SIMPLES', () => {
        expect(vidroDoBlocoDaMedida(MENSAGEM_DA_CANDICE, 600, 800)).toEqual({ texto: 'Vidro SIMPLES', tipo: 'SIMPLES' })
        expect(vidroDoBlocoDaMedida(MENSAGEM_DA_CANDICE, 800, 1200)).toEqual({ texto: 'Vidro SIMPLES', tipo: 'SIMPLES' })
    })
    it('a mesma medida em blocos de vidros diferentes: AMBIGUO', () => {
        expect(vidroDoBlocoDaMedida('Janela vidro 6mm\n1 1.00x1.00\nJanela vidro 8mm\n1 1.00x1.00', 1000, 1000)).toBe('AMBIGUO')
    })
    it('medida que não está em bloco com vidro: null', () => expect(vidroDoBlocoDaMedida(MENSAGEM_DA_CANDICE, 999, 999)).toBeNull())
})

describe('o duplo sem composição nunca cai no vidro simples', () => {
    const itens = [
        { codigo: 'F5', descricao: 'VIDRO FLOAT (COMUM) INCOLOR 05MM', cor: 'INCOLOR', codigo_wvetro: 'F5' },
        { codigo: 'D696', descricao: 'FLOAT INCOLOR 06/9/TEMPERADO INCOLOR 06 DP', cor: 'INCOLOR', codigo_wvetro: 'D696' },
    ]
    it('duploSemComposicao', () => {
        expect(duploSemComposicao('Vidro DUPLO')).toBe(true)
        expect(duploSemComposicao('vidro duplo 6/9/6')).toBe(false)
        expect(duploSemComposicao('vidro 6mm')).toBe(false)
    })
    it('traduzirVidro("Vidro DUPLO"): VIDRO_DUPLO_SEM_COMPOSICAO, sem item', () => {
        const t = traduzirVidro('Vidro DUPLO', null, itens)
        expect('motivo' in t && t.motivo).toBe('VIDRO_DUPLO_SEM_COMPOSICAO')
    })
    it('resolverVidroDito pergunta a composição ao vendedor', () => {
        const r = resolverVidroDito('Vidro DUPLO', itens)
        expect(r.ok).toBe(false)
        expect('deObra' in r ? r.deObra : null).toBe('“Vidro DUPLO” não diz a composição do duplo (por exemplo 6/9/6)')
    })
})

describe('vidroDitoNaLinhaDaMedida — o vidro escrito na própria linha do item', () => {
    it('"vidro DUPLO" na linha: dito (o padrão não entra)', () => {
        expect(vidroDitoNaLinhaDaMedida('DP-02 1200 x 1000, branco, vidro DUPLO', 1200, 1000)).toBe(true)
    })
    it('linha sem vidro, ou só "vidro simples": não dito', () => {
        expect(vidroDitoNaLinhaDaMedida('DP-02 1200 x 1000, branco', 1200, 1000)).toBe(false)
        expect(vidroDitoNaLinhaDaMedida('DP-02 1200 x 1000 vidro simples', 1200, 1000)).toBe(false)
    })
    it('outra medida: não dito', () => expect(vidroDitoNaLinhaDaMedida('DP-02 1200 x 1000, vidro DUPLO', 1000, 1000)).toBe(false))
})

describe('a linha de dado não interrompe o bloco', () => {
    it('"Cliente: Candice" entre o cabeçalho e a medida: a medida continua no bloco do cabeçalho', () => {
        expect(vidroDoBlocoDaMedida('Janelas vidro 6mm\nCliente: Candice\n1 1.00x1.00', 1000, 1000)).toEqual({ texto: 'vidro 6mm', tipo: 'DITO' })
    })
})
