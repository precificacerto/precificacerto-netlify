/**
 * @jest-environment node
 */
/** A LISTA PELA LINHA DITA (dono do produto, 16/12/2026). */
import { arvoreDasLinhas, linhaDoCaminho, linhasDitas, pelaLinhaDita } from '@/lib/atendimentos-ia/linha-dita'

const CAMINHOS = ['LINHA 25 (BELÍSSIMA) › 65', 'LINHA 25 (BELÍSSIMA) › 40', 'LINHA 32 (ROMANA) › 60', 'LINHA 30 › 100', 'LINHA 42 (EUROPA)', 'LINHA DESIGN', 'INDEPENDENTES › ACOPLE']

describe('linhasDitas', () => {
    it('pelo nome entre parênteses, sem acento e sem caixa', () => {
        expect([...linhasDitas(CAMINHOS, ['em aluminio belissima 65 preto'])]).toEqual(['LINHA 25 (BELÍSSIMA)'])
        expect([...linhasDitas(CAMINHOS, ['ROMANA'])]).toEqual(['LINHA 32 (ROMANA)'])
    })
    it('pelo número: "linha 25", "L25", "L-25"; "25" solto não', () => {
        for (const t of ['Alumínio preto Linha 25', 'l25', 'serie L-25']) expect([...linhasDitas(CAMINHOS, [t])]).toEqual(['LINHA 25 (BELÍSSIMA)'])
        expect([...linhasDitas(CAMINHOS, ['janela 25 x 30'])]).toEqual([])
        expect([...linhasDitas(CAMINHOS, ['linha 30'])]).toEqual(['LINHA 30'])
    })
    it('a linha sem número pelo nome ("design"); a palavra curta não casa sozinha', () => {
        expect([...linhasDitas(CAMINHOS, ['pvc linha design'])]).toEqual(['LINHA DESIGN'])
        expect([...linhasDitas(CAMINHOS, ['qualquer coisa'])]).toEqual([])
    })
    it('linhaDoCaminho: o trecho antes de "›"; vazio é nulo', () => {
        expect(linhaDoCaminho('LINHA 25 (BELÍSSIMA) › 65')).toBe('LINHA 25 (BELÍSSIMA)')
        expect(linhaDoCaminho('LINHA DESIGN')).toBe('LINHA DESIGN')
        expect(linhaDoCaminho(null)).toBeNull()
    })
})

describe('pelaLinhaDita', () => {
    const c = (t: string, caminho: string | null) => ({ tipologia: t, caminho })
    const TODAS = [c('BL65', 'LINHA 25 (BELÍSSIMA) › 65'), c('BL40', 'LINHA 25 (BELÍSSIMA) › 40'), c('RO60', 'LINHA 32 (ROMANA) › 60'), c('PI', null)]
    it('com a linha dita: só as dela e as sem caminho', () => {
        expect(pelaLinhaDita(TODAS, TODAS, ['belíssima']).candidatos.map((x) => x.tipologia)).toEqual(['BL65', 'BL40', 'PI'])
    })
    it('sem linha dita: a lista como veio', () => {
        expect(pelaLinhaDita(TODAS, TODAS, ['janela']).candidatos).toEqual(TODAS)
    })
    it('a lista filtrada pelo texto sem nenhuma da linha dita: as da linha dita na lista inteira', () => {
        expect(pelaLinhaDita([TODAS[2]], TODAS, ['belíssima']).candidatos.map((x) => x.tipologia)).toEqual(['BL65', 'BL40', 'PI'])
    })
    it('a linha dita sem tipologia nenhuma: a lista como veio (nunca vazia)', () => {
        expect(pelaLinhaDita([TODAS[3]], [TODAS[3]], ['belíssima']).candidatos.map((x) => x.tipologia)).toEqual(['PI'])
    })
})

describe('arvoreDasLinhas', () => {
    it('uma linha por linha do organograma, com as séries em ordem; a linha sem série sozinha; sem caminho, nada', () => {
        expect(arvoreDasLinhas([...CAMINHOS, 'LINHA 25 (BELÍSSIMA) › 65', null])).toEqual([
            'INDEPENDENTES: séries ACOPLE', 'LINHA 25 (BELÍSSIMA): séries 40, 65', 'LINHA 30: séries 100', 'LINHA 32 (ROMANA): séries 60', 'LINHA 42 (EUROPA)', 'LINHA DESIGN',
        ])
        expect(arvoreDasLinhas([null, ''])).toEqual([])
    })
})
