/**
 * @jest-environment node
 */
/**
 * 0094 — os tratamentos do arquivo do Motor Alumínio VEZA: o mapa de cores (11 tratamentos da família) e a variável com acento.
 */
import fs from 'node:fs'
import path from 'node:path'
import { mapearCoresDoMotorVeza, mapearOpcoesDeCor, renomearVariavelComAcento, tratamentoDaCor } from '@/lib/atendimentos-ia/motor-veza-aluminio'
import { avaliarTexto } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { avaliarMigracao } from '../../../scripts/migracoes/portao'

describe('0094 — cores do motor VEZA para os tratamentos da família', () => {
    it.each([
        ['PINTURA PRETO FO', 'PINTURA PRETO FOSCO'],
        ['PINTURA PRETO', 'PINTURA PRETO FOSCO'],
        ['PRETO', 'PINTURA PRETO FOSCO'],
        ['PINTURA BRANCO', 'BRANCO'],
        ['PINTURA BRANCO BRILHANTE', 'BRANCO'],
        ['PINTURA MADEIRA', 'PINTURA MADEIRA CEREJEIRA REAL'],
        ['GRAFITE PEROLIZA', 'GRAFITE PEROLIZADO'],
        ['PINTURA GRAFITE PEROLIZADO CINZA', 'GRAFITE PEROLIZADO'],
        ['ANODIZADO BRON', 'ANODIZADO BRONZE'],
        ['pintura  branco   brilhante', 'BRANCO'],
    ])('%s → %s', (de, para) => expect(tratamentoDaCor(de)).toBe(para))

    it.each(['NATURAL', 'ANODIZADO FOSCO', 'PINTURA BRONZE', 'MARROM RAL8014', 'TQ-017 (TUBO 50,8) NATURAL', 'SOMENTE REVESTIMENTO SEM MOLDURA'])(
        '%s fica como está',
        (nome) => expect(tratamentoDaCor(nome)).toBeNull(),
    )

    it('o nome completo não é reescrito duas vezes (PINTURA MADEIRA CEREJEIRA REAL continua igual)', () => {
        expect(tratamentoDaCor('PINTURA MADEIRA CEREJEIRA REAL')).toBe('PINTURA MADEIRA CEREJEIRA REAL')
        expect(tratamentoDaCor('PINTURA PRETO FOSCO')).toBe('PINTURA PRETO FOSCO')
    })

    it('nas opções, troca só o nome: a chave e o [n] seguem intactos', () => {
        expect(mapearOpcoesDeCor('1 = PINTURA MADEIRA CEREJEIRA REAL [1]; 2 = PINTURA GRAFITE PEROLIZADO CINZA [2]; 3 = PINTURA PRETO FOSCO [3]; 4 = PINTURA BRANCO BRILHANTE [4]'))
            .toBe('1 = PINTURA MADEIRA CEREJEIRA REAL [1]; 2 = GRAFITE PEROLIZADO [2]; 3 = PINTURA PRETO FOSCO [3]; 4 = BRANCO [4]')
        expect(mapearOpcoesDeCor('1 = SOMENTE REVESTIMENTO SEM MOLDURA [1]; 2 = TQ-017 (TUBO 50,8) NATURAL [2]')).toBe('1 = SOMENTE REVESTIMENTO SEM MOLDURA [1]; 2 = TQ-017 (TUBO 50,8) NATURAL [2]')
    })

    it('mapeia a lista de variáveis sem mexer nas que não têm cor nem opções', () => {
        const r = mapearCoresDoMotorVeza([{ variavel: 'A', opcoes: '1 = PINTURA BRANCO [1]' }, { variavel: 'B', opcoes: null }, { variavel: 'C' }])
        expect(r[0].opcoes).toBe('1 = BRANCO [1]')
        expect(r[1].opcoes).toBeNull()
        expect(r[2]).toEqual({ variavel: 'C' })
    })
})

describe('0094 — a variável com acento', () => {
    it('o avaliador de fórmulas NÃO aceita ESPAÇOENTRERIPADO (por isso a troca) e aceita a sigla EER', () => {
        const comAcento = avaliarTexto('TRUNC((H+22)/(42+ESPAÇOENTRERIPADO))', { H: 1000, ESPAÇOENTRERIPADO: 1 })
        expect('recusa' in comAcento).toBe(true)
        const r = avaliarTexto('TRUNC((H+22)/(42+EER))', { H: 1000, EER: 1 })
        expect(r).toEqual({ ok: true, valor: Math.trunc(1022 / 43) })
    })
    it('troca em todo campo de texto e deixa as outras linhas como estão', () => {
        const linhas = [
            { qtd: 'TRUNC((L+62)/(43+ESPAÇOENTRERIPADO))', medida: '(H-FAEE)+0' },
            { qtd: '1', medida: 'H' },
        ]
        const r = renomearVariavelComAcento(linhas)
        expect(r[0].qtd).toBe('TRUNC((L+62)/(43+EER))')
        expect(r[0].medida).toBe('(H-FAEE)+0')
        expect(r[1]).toBe(linhas[1])
    })
})

describe('0094 — as migrações geradas', () => {
    const dir = path.join(__dirname, '../../../supabase/migrations')
    const carga = '20261201000001_motor_veza_aluminio.sql'
    const liga = '20261201000002_liga_motor_veza_a_familia_aluminio.sql'
    it.each([carga, liga])('%s passa no portão da migração e é ASCII puro', (f) => {
        const sql = fs.readFileSync(path.join(dir, f), 'utf8')
        expect(avaliarMigracao(f, sql)).toEqual([])
        expect(/[^\x00-\x7f]/.test(sql)).toBe(false)
    })
    it('a carga não traz a variável com acento nem nome de cor fora dos tratamentos; liga só dois UPDATEs de etapa', () => {
        const sql = fs.readFileSync(path.join(dir, carga), 'utf8')
        expect(sql).not.toContain('ESPA\\u00c7OENTRERIPADO')
        expect(sql).not.toMatch(/PINTURA BRANCO BRILHANTE|PINTURA GRAFITE PEROLIZADO CINZA/)
        expect(sql).toMatch(/superadmin_criar_motor/)
        const ligacao = fs.readFileSync(path.join(dir, liga), 'utf8')
        expect((ligacao.match(/^UPDATE /gm) ?? []).length).toBe(1)
        expect(ligacao).toContain("e.numero IN (1, 2)")
    })
})
