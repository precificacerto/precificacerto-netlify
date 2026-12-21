/**
 * A SEÇÃO DO ITEM (dono do produto, 21/12/2026): na foto e no PDF, a linha fixa que a leitura escreve por item é a seção; o código a lê coluna
 * por coluna e traduz a coluna marcada pelo dicionário. Nada de padrão: ausente fica ausente.
 */
import { DICIONARIO_GERAL, secaoDaLinha, secoesComFuncionamento, secoesDaFicha, traduzirColuna } from '@/lib/atendimentos-ia/secao-do-item'

const LINHAS = ['LINHA 25 (BELÍSSIMA)', 'BELÍSSIMA', 'LINHA 30']

describe('a seção da linha fixa da ficha', () => {
    it('a persiana com vidros de correr: correr com persiana, a medida em mm, a linha escrita, o vidro dos adicionais', () => {
        expect(secaoDaLinha('1) 2 | 150 x 135 (1500 x 1350 mm) | Quarto | Persiana + vidros de correr | Linha 25 | 6T (vidro temperado 6 mm)', LINHAS)).toEqual({
            ordem: 1, quantidade: 2, largura_mm: 1500, altura_mm: 1350, ambiente: 'Quarto', coluna: 'Persiana + vidros de correr', familia: null,
            funcionamento: 'correr', abertura: null, linha: 'Linha 25', serie: null, extras: ['persiana'], variaveis: [], vidro: '6T', resto: 'Linha 25',
        })
    })
    it('a linha escrita pelo nome dá a linha e a série ("Belíssima 65")', () => {
        expect(secaoDaLinha('5) 1 | 200 x 275 (2000 x 2750 mm) | Estar | Vidros correr | Belíssima 65 | 6T', LINHAS)).toMatchObject({ funcionamento: 'correr', linha: 'BELÍSSIMA', serie: '65', extras: [] })
    })
    it('a porta externa giro: giro, porta, e o puxador escrito vira variável; sem vidro nos adicionais, sem vidro', () => {
        expect(secaoDaLinha('11) 1 | 100 x 230 (1000 x 2300 mm) | Hall | Porta externa giro | Cerejeira Real, "+ puxador 1000 mm" | sem vidro', LINHAS)).toMatchObject({
            funcionamento: 'giro', abertura: 'porta', variaveis: [{ nome: 'puxador', valor: '1000 mm' }], vidro: null, linha: null,
        })
    })
    it('o maxim-ar com a seta para "FE" é o peitoril; o fixo; a pivotante é porta', () => {
        expect(secaoDaLinha('4) 2 | 75 x 235 (750 x 2350 mm) | Estar | Maxim ar | seta para "FE" | 6T')).toMatchObject({ funcionamento: 'maxim-ar', extras: ['peitoril'] })
        expect(secaoDaLinha('12) 1 | 75 x 150 (750 x 1500 mm) | Telhado fundos | Fixo | Cerejeira Real | 6T')).toMatchObject({ funcionamento: 'fixo', extras: [], abertura: null })
        expect(secaoDaLinha('3) 1 | 100 x 230 (1000 x 2300 mm) | Hall | Pivotante | — | —')).toMatchObject({ funcionamento: 'pivotante', abertura: 'porta', resto: null, vidro: null })
    })
    it('a palavra escrita vence a do dicionário; "porta janela" é porta; o lambri, a travessa e a família', () => {
        expect(secaoDaLinha('2) 1 | 1500 x 2100 mm | Sala | Vidros correr | porta janela | 8T')).toMatchObject({ funcionamento: 'correr', abertura: 'porta' })
        expect(secaoDaLinha('2) 1 | 1500 x 1200 mm | Sala | Vidros correr (Alumínio) | janela | 8T')).toMatchObject({ abertura: 'janela', familia: 'Alumínio' })
        expect(secaoDaLinha('7) 1 | 900 x 2100 mm | Hall | Porta de abrir | lambri 155, com travessa | —')).toMatchObject({
            funcionamento: 'giro', variaveis: [{ nome: 'lambri', valor: '155' }, { nome: 'travessa', valor: 'com' }],
        })
    })
    it('a bandeira escrita; o lambri sem tamanho; a quantidade que não é número fica ausente', () => {
        expect(secaoDaLinha('6) 1 | 1000 x 2400 mm | Sala | Porta de abrir | com bandeira, lambri | —')).toMatchObject({ extras: ['bandeira'], variaveis: [{ nome: 'lambri', valor: 'sim' }] })
        expect(secaoDaLinha('6) duas | 1000 x 2400 mm | Sala | Porta de abrir | — | —')?.quantidade).toBeNull()
    })
    it('sem coluna marcada, sem funcionamento; a linha que não é de item não é seção', () => {
        expect(secaoDaLinha('9) 1 | 75 x 85 (750 x 850 mm) | WC | nenhuma coluna marcada | — | MIV')).toMatchObject({ coluna: null, funcionamento: null, vidro: 'MIV' })
        expect(secaoDaLinha('ALUMÍNIO BRANCO LINHA 25')).toBeNull()
    })
    it('as linhas coladas viram uma seção cada; a contagem das que têm funcionamento', () => {
        const ss = secoesDaFicha('1) 1 | 1000 x 1000 mm | Sala | Maxim ar | — | 6T 2) 1 | 1000 x 1000 mm | Sala | nenhuma coluna marcada | — | 6T\nrodapé', LINHAS)
        expect(ss.map((s) => s.ordem)).toEqual([1, 2])
        expect(secoesComFuncionamento(ss)).toBe(1)
        expect(secoesDaFicha(null)).toEqual([])
    })
    it('o dicionário: a mais específica antes (a persiana antes do correr; a porta de correr é porta)', () => {
        expect(traduzirColuna('Persiana + vidros de correr')?.extras).toEqual(['persiana'])
        expect(traduzirColuna('Porta interna correr')).toMatchObject({ funcionamento: 'correr', abertura: 'porta' })
        expect(traduzirColuna('Portinhola')).toBeNull()
        expect(DICIONARIO_GERAL.findIndex((e) => e.extras?.includes('persiana'))).toBeLessThan(DICIONARIO_GERAL.findIndex((e) => e.funcionamento === 'correr' && !e.extras && !e.abertura))
    })
})
