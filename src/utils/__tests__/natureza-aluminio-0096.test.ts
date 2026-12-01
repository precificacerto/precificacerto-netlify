/**
 * @jest-environment node
 */
/**
 * PORTÃO — pedido 0096 (01/12/2026): o leitor da natureza aprende (1) POLITICA sem padrão = o padrão da tipologia, (2) o valor `COR DO PERFIL` e
 * (3) o rótulo exato antes do "começa com"; e a migração 20261201000073 grava as 11 linhas que dependem disso. O payload é o da carga do motor.
 * Cada asserção falha sem a correção que ela guarda.
 */
import fs from 'fs'
import path from 'path'
import { traduzirPolitica, OPCAO_COR_DO_PERFIL } from '@/lib/atendimentos-ia/politica-da-empresa'
import { DIR_DAS_MIGRACOES, lerPayloadDaMigracao } from './fixtures/motor-veza/payload-da-migracao'

const payload = lerPayloadDaMigracao()
const MIGRACAO = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261201000073_natureza_aluminio_0096.sql'), 'utf8')
const pol = (variavel: string, opcao: string | null) => ({ porVariavel: { [variavel]: { natureza: 'POLITICA' as const, opcao } } })
const daTipologia = (variavel: string) => payload.variaveis_da_tipologia.filter((x) => x.variavel === variavel)
const traduzir = (v: Record<string, unknown> & { variavel: string; opcoes?: string | null; padrao?: string | null }, politica: ReturnType<typeof pol>, cor: string | null = null) =>
    traduzirPolitica(String(v.tipologia), { variavel: v.variavel, opcoes: v.opcoes ?? null, padrao: v.padrao ?? null }, politica, cor)

const VAR = (opcoes: string, padrao: string | null) => ({ variavel: 'X', opcoes, padrao })

describe('POLITICA sem padrão = o padrão da tipologia (0096, item 1)', () => {
    it('entra o padrão da tipologia, sem perguntar, e o rastro diz que veio da tipologia', () => {
        const r = traduzirPolitica('T1', VAR('1 = SEM MARCO [1]; 2 = COM MARCO [2]', '2'), pol('X', null))
        expect(r).toEqual(expect.objectContaining({ valor: 2, campo: 'X', pelaTipologia: expect.stringContaining('padrão da tipologia') }))
    })
    it('sem padrão válido na lista da tipologia: recusa nomeada (nunca a primeira opção)', () => {
        for (const padrao of [null, '', '9', 'abc']) {
            const r = traduzirPolitica('T1', VAR('1 = SEM MARCO [1]; 2 = COM MARCO [2]', padrao), pol('X', null))
            expect(r).toEqual(expect.objectContaining({ campo: 'X', recusa: expect.stringContaining('não tem padrão válido') }))
        }
    })
    it('ITEM e CALCULO com opção nula continuam não sendo política', () => {
        expect(traduzirPolitica('T1', VAR('1 = A [1]', '1'), { porVariavel: { X: { natureza: 'ITEM', opcao: null } } })).toBeNull()
        expect(traduzirPolitica('T1', VAR('1 = A [1]', '1'), { porVariavel: { X: { natureza: 'CALCULO', opcao: null } } })).toBeNull()
    })
})

describe('COR DO PERFIL (0096, item 1)', () => {
    const cores = VAR('1 = PINTURA BRANCO BRILHANTE [1]; 2 = PINTURA PRETO FOSCO [2]; 3 = PINTURA MADEIRA CEREJEIRA REAL [3]; 4 = PINTURA GRAFITE PEROLIZADO CINZA [4]', '3')
    const p = pol('X', OPCAO_COR_DO_PERFIL)
    it('a opção é a que tem a cor do perfil da esquadria', () => {
        expect(traduzirPolitica('T1', cores, p, 'BRANCO')).toEqual({ valor: 1, campo: 'X' })
        expect(traduzirPolitica('T1', cores, p, 'Preto Fosco')).toEqual({ valor: 2, campo: 'X' })
        expect(traduzirPolitica('T1', cores, p, 'MADEIRA CEREJEIRA REAL')).toEqual({ valor: 3, campo: 'X' })
        expect(traduzirPolitica('T1', cores, p, 'PINTURA GRAFITE PEROLIZADO')).toEqual({ valor: 4, campo: 'X' })
    })
    it('sem cor dita, ou cor que a tipologia não tem: vale o padrão do motor e a falta vai ao rastro', () => {
        for (const cor of [null, '', 'NATURAL', 'BRONZE']) {
            const r = traduzirPolitica('T1', cores, p, cor)
            expect(r).toEqual(expect.objectContaining({ valor: 3, pelaTipologia: expect.stringContaining('falta a cor do perfil') }))
        }
    })
    it('sem cor e sem padrão válido: recusa nomeada', () => {
        expect(traduzirPolitica('T1', { ...cores, padrao: null }, p, 'NATURAL')).toEqual(expect.objectContaining({ recusa: expect.stringContaining('COR DO PERFIL') }))
    })
    it('mais de uma opção com a cor: não escolhe a mais parecida', () => {
        const r = traduzirPolitica('T1', VAR('1 = PINTURA PRETO FOSCO [1]; 2 = PINTURA PRETO BRILHANTE [2]', '1'), p, 'PRETO')
        expect(r).toEqual(expect.objectContaining({ valor: 1, pelaTipologia: expect.stringContaining('mais de uma opção') }))
    })
    it('nas 8 variáveis de cor do motor VEZA: com a cor das opções do motor, cada tipologia acha UMA opção', () => {
        const siglas = ['CRL0', 'CRL02', 'CRL03', 'CRL04', 'CRJ0', 'CRJ02', 'CLEJ', 'CLIJ']
        for (const s of siglas) {
            const vs = daTipologia(s)
            expect(vs.length).toBeGreaterThan(0)
            for (const v of vs) {
                const rotulos = String(v.opcoes).split(';').map((o) => o.replace(/^\s*\d+\s*=\s*/, '').replace(/\s*\[\d+\]\s*$/, '').trim())
                const cor = rotulos[0].replace(/^PINTURA\s+/i, '')
                const r = traduzir(v, pol(s, OPCAO_COR_DO_PERFIL), cor)
                expect(r).toEqual({ valor: expect.any(Number), campo: s })
            }
        }
    })
})

describe('o rótulo exato vale antes do "começa com" (0096, item 3)', () => {
    it('"FECHO OCULTO + MAÇANETA" é o rótulo inteiro de uma opção e o começo de outra: igualdade decide', () => {
        const r = traduzirPolitica('T1', VAR('1 = FECHO OCULTO + MAÇANETA [1]; 2 = FECHO OCULTO + MAÇANETA ROLDANA DUPLA COM REGULAGEM [2]', '1'), pol('X', 'FECHO OCULTO + MAÇANETA'))
        expect(r).toEqual({ valor: 1, campo: 'X' })
    })
    it('sem rótulo igual, duas opções com o mesmo começo continuam recusa (a ambiguidade não some)', () => {
        const r = traduzirPolitica('T1', VAR('1 = FECHO OCULTO + MAÇANETA A [1]; 2 = FECHO OCULTO + MAÇANETA B [2]', '1'), pol('X', 'FECHO OCULTO + MAÇANETA'))
        expect(r).toEqual(expect.objectContaining({ recusa: expect.stringContaining('mais de uma opção') }))
    })
    it('FCOC e TC no motor VEZA: o texto gravado casa UMA opção em toda tipologia que tem a variável (nenhuma recusa)', () => {
        const alvos: Array<[string, string]> = [['FCOC', 'FECHO OCULTO + MAÇANETA'], ['TC', 'CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)']]
        for (const [sigla, opcao] of alvos) {
            const vs = daTipologia(sigla)
            expect(vs.length).toBeGreaterThan(0)
            const recusas = vs.flatMap((v) => { const r = traduzir(v, pol(sigla, opcao)); return r !== null && 'recusa' in r ? [`${v.tipologia}/${sigla}: ${r.recusa}`] : [] })
            expect(recusas).toEqual([])
        }
    })
})

describe('a migração 20261201000073', () => {
    const linhas = [...MIGRACAO.matchAll(/^\s+\('([A-Z0-9]+)',\s+'(POLITICA|ITEM)',\s+(NULL|'[^\n]*?'(?: \|\| chr\(\d+\) \|\| '[^']*')?),/gm)]
    it('grava as 11 linhas: 8 COR DO PERFIL, FCOC, TC (POLITICA) e KMCP (ITEM)', () => {
        expect(linhas.map((l) => `${l[1]}:${l[2]}`).sort()).toEqual(['CLEJ:POLITICA', 'CLIJ:POLITICA', 'CRJ0:POLITICA', 'CRJ02:POLITICA', 'CRL0:POLITICA', 'CRL02:POLITICA', 'CRL03:POLITICA', 'CRL04:POLITICA', 'FCOC:POLITICA', 'KMCP:ITEM', 'TC:POLITICA'].sort())
    })
    it('cada sigla gravada existe no motor (nada de sigla inventada)', () => {
        for (const l of linhas) expect(daTipologia(l[1]).length).toBeGreaterThan(0)
    })
    it('só INSERT: sem DROP, DELETE, TRUNCATE, ALTER nem a linha de autorização do PO', () => {
        const sql = MIGRACAO.split('\n').filter((x) => !x.trim().startsWith('--')).join('\n')
        expect(sql).not.toMatch(/\b(DROP|DELETE|TRUNCATE|ALTER|UPDATE)\b/i)
        expect(MIGRACAO).not.toMatch(/^--\s*AUTORIZADO-PO/m)
        expect(sql).toContain('ON CONFLICT ON CONSTRAINT orcamentista_natureza_uma_por_chave DO NOTHING')
        expect(sql).toContain('$guarda$')
        expect(sql).toContain('$verifica$')
    })
})
