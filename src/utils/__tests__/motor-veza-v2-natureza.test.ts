/**
 * @jest-environment node
 */
/**
 * 0099, parte 1 — a NATUREZA do motor VEZA v2: as linhas que a migração 20261202000060 grava (lidas DO PRÓPRIO ARQUIVO, a mesma fonte do banco), somadas às 75 de antes,
 * resolvem cada variável da v2 como a v1 resolvia a mesma descrição, e nenhuma política grava uma opção que a variável da v2 não ofereça.
 */
import fs from 'fs'
import path from 'path'
import { naturezaPara, type LinhaDaNatureza } from '@/lib/atendimentos-ia/natureza-da-variavel'
import { traduzirPolitica } from '@/lib/atendimentos-ia/politica-da-empresa'
import { DIR_DAS_MIGRACOES, lerPayloadDaMigracao } from './fixtures/motor-veza/payload-da-migracao'

type Nat = LinhaDaNatureza['natureza']
const L = (variavel: string, tipologia: string | null, natureza: Nat, opcao: string | null): LinhaDaNatureza =>
    ({ familia: 'ALUMINIO', linha: null, formato: null, tipologia, variavel, natureza, opcao_padrao: opcao })

/** As 75 linhas ALUMINIO de antes (0095, 0096): variável, tipologia (null = a família), natureza, opção. */
const DE_ANTES: Array<[string, string | null, Nat, string | null]> = [
    ['A', null, 'POLITICA', 'RO-014'],
    ['ABF', null, 'ITEM', null],
    ['AFJ', null, 'ITEM', null],
    ['AMAF', null, 'ITEM', null],
    ['AP', 'BELMAX-100', 'ITEM', null],
    ['AP', 'BL65-JC230', 'ITEM', null],
    ['AP', 'L30-PG103CL', 'POLITICA', 'SEM ACABAMENTO'],
    ['AP', 'L30-PG104CL', 'POLITICA', 'SEM ACABAMENTO'],
    ['AP', 'L30-PG202BCT', 'ITEM', null],
    ['AP', 'L30-PG203CL', 'POLITICA', 'SEM ACABAMENTO'],
    ['AP', 'L30-PPILB-020', 'POLITICA', 'SEM ACABAMENTO'],
    ['AP', 'L42-PPVLB-020', 'POLITICA', 'SEM ACABAMENTO'],
    ['AP', 'L42-PPVLB-030', 'POLITICA', 'SEM ACABAMENTO'],
    ['AP', 'MAXL-30-100', 'ITEM', null],
    ['AP', 'RO60-JC230', 'ITEM', null],
    ['AP', 'RO80-JCP310', 'ITEM', null],
    ['AT', null, 'ITEM', null],
    ['B', null, 'CALCULO', null],
    ['BP', null, 'POLITICA', 'SEM BATENTE'],
    ['CC', 'REVESTIMENTO', 'POLITICA', 'CT-209 (32 X 16,2 MM)'],
    ['CC', 'REVESTIMENTO (V)', 'POLITICA', 'CT-209 (32 X 16,2 MM)'],
    ['CC', 'RIPADO 2 /VEZA', 'POLITICA', 'NÃO'],
    ['CC0', null, 'POLITICA', 'SEM CV-007'],
    ['CLEJ', null, 'POLITICA', 'COR DO PERFIL'],
    ['CLIJ', null, 'POLITICA', 'COR DO PERFIL'],
    ['CRJ0', null, 'POLITICA', 'COR DO PERFIL'],
    ['CRJ02', null, 'POLITICA', 'COR DO PERFIL'],
    ['CRL0', null, 'POLITICA', 'COR DO PERFIL'],
    ['CRL02', null, 'POLITICA', 'COR DO PERFIL'],
    ['CRL03', null, 'POLITICA', 'COR DO PERFIL'],
    ['CRL04', null, 'POLITICA', 'COR DO PERFIL'],
    ['EER', null, 'ITEM', null],
    ['FAEE', null, 'CALCULO', null],
    ['FCOC', null, 'POLITICA', 'FECHO OCULTO + MAÇANETA'],
    ['FLEE', null, 'CALCULO', null],
    ['FTOS', null, 'POLITICA', 'SEM TRAVESSA'],
    ['K', null, 'ITEM', null],
    ['KMCP', null, 'ITEM', null],
    ['KSMC', null, 'ITEM', null],
    ['L2', null, 'ITEM', null],
    ['LP', null, 'ITEM', null],
    ['LPB', null, 'POLITICA', 'BATENTE EXTERNO'],
    ['LRJ0', null, 'ITEM', null],
    ['LRL0', null, 'ITEM', null],
    ['LROV', null, 'ITEM', null],
    ['M', null, 'POLITICA', null],
    ['M7M', null, 'POLITICA', 'COM'],
    ['MA', null, 'POLITICA', null],
    ['MAIR', null, 'POLITICA', null],
    ['P', null, 'POLITICA', 'PERFIL DE 100 MM'],
    ['PLF', null, 'POLITICA', 'LG-007 + LG-007'],
    ['Q', null, 'ITEM', null],
    ['QM', null, 'ITEM', null],
    ['QMDH', null, 'ITEM', null],
    ['QMDV', null, 'ITEM', null],
    ['QR', null, 'ITEM', null],
    ['QTH', null, 'ITEM', null],
    ['R', null, 'POLITICA', 'ROLDANA DUPLA COM REGULAGEM'],
    ['R', 'ACOPLE. PVNRIP04', 'ITEM', null],
    ['R', 'ACOPLE. PVNRIP04  AM', 'ITEM', null],
    ['R', 'REVESTIMENTO', 'ITEM', null],
    ['R', 'REVESTIMENTO (V)', 'ITEM', null],
    ['R', 'RIPADO 1 /VEZA', 'ITEM', null],
    ['R', 'RIPADO 2 /VEZA', 'ITEM', null],
    ['RL0O', 'L30-PPILB-008VIE', 'ITEM', null],
    ['RL0O', 'L30-PPILB-075EI', 'ITEM', null],
    ['T', null, 'POLITICA', 'SEM TRAVESSA'],
    ['TB', null, 'CALCULO', null],
    ['TC', null, 'POLITICA', 'CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)'],
    ['TIRO', null, 'POLITICA', 'TAMPA REDONDA'],
    ['TM', null, 'POLITICA', null],
    ['TV', null, 'ITEM', null],
    ['UT', null, 'POLITICA', 'SEM TRAVESSA'],
    ['V', null, 'ITEM', null],
    ['VOR', null, 'ITEM', null],
]

const ARQUIVO = path.join(DIR_DAS_MIGRACOES, '20261202000060_natureza_aluminio_v2_0099.sql')
const sql = fs.readFileSync(ARQUIVO, 'utf8')

/** Lê o VALUES da migração: ('SIGLA', 'TIPOLOGIA'|NULL::text|NULL, 'NATUREZA', 'opcao'|NULL), com chr(N) no lugar do acento. */
function linhasDaMigracao(): LinhaDaNatureza[] {
    const bloco = sql.slice(sql.indexOf('SELECT * FROM (VALUES') + 'SELECT * FROM (VALUES'.length, sql.indexOf(') AS t(variavel'))
    const texto = (s: string): string | null => {
        const t = s.trim()
        if (/^NULL(::text)?$/.test(t)) return null
        return t.split(/\s*\|\|\s*/).map((p) => (p.startsWith('chr(') ? String.fromCharCode(Number(/chr\((\d+)\)/.exec(p)![1])) : p.replace(/^'|'$/g, '').replace(/''/g, "'"))).join('')
    }
    const out: LinhaDaNatureza[] = []
    for (const l of bloco.split('\n').map((x) => x.trim()).filter((x) => x.startsWith("('"))) {
        const m = /^\((.*)\),?$/.exec(l)!
        // separa por vírgula fora de aspas
        const campos: string[] = []
        let atual = ''
        let dentro = false
        for (const c of m[1]) { if (c === "'") dentro = !dentro; if (c === ',' && !dentro) { campos.push(atual); atual = '' } else atual += c }
        campos.push(atual)
        expect(campos).toHaveLength(4)
        out.push(L(texto(campos[0])!, texto(campos[1]), texto(campos[2]) as Nat, texto(campos[3])))
    }
    return out
}

const NOVAS = linhasDaMigracao()
const ANTES = DE_ANTES.map(([v, t, n, o]) => L(v, t, n, o))
const TODAS = [...ANTES, ...NOVAS]
const onde = (tipologia: string): { familia: string; linha: string | null; formato: string | null; tipologia: string } => ({ familia: 'ALUMINIO', linha: null, formato: null, tipologia })

describe('migração 20261202000060 — natureza do motor VEZA v2 (0099)', () => {
    it('só INSERT: sem apagar nem mudar linha; guarda e verificação; contagens do cabeçalho batem com as linhas', () => {
        expect(sql).toMatch(/\$guarda\$/)
        expect(sql).toMatch(/\$verifica\$/)
        expect(sql).not.toMatch(/\b(DELETE|DROP|TRUNCATE|UPDATE)\b/i)
        expect(sql).toMatch(/ON CONFLICT ON CONSTRAINT orcamentista_natureza_uma_por_chave DO NOTHING/)
        expect(ANTES).toHaveLength(75)
        const conta = (n: Nat) => TODAS.filter((l) => l.natureza === n).length
        expect(TODAS).toHaveLength(Number(/IF n <> (\d+) THEN RAISE EXCEPTION 'verificacao: % linhas ALUMINIO/.exec(sql)![1]))
        expect(conta('POLITICA')).toBe(Number(/IF n <> (\d+) THEN RAISE EXCEPTION 'verificacao: % POLITICA/.exec(sql)![1]))
        expect(conta('ITEM')).toBe(Number(/IF n <> (\d+) THEN RAISE EXCEPTION 'verificacao: % ITEM/.exec(sql)![1]))
        expect(conta('CALCULO')).toBe(Number(/IF n <> (\d+) THEN RAISE EXCEPTION 'verificacao: % CALCULO/.exec(sql)![1]))
        expect(TODAS.filter((l) => l.tipologia !== null)).toHaveLength(Number(/IF n <> (\d+) THEN RAISE EXCEPTION 'verificacao: % linhas por tipologia/.exec(sql)![1]))
    })
    it('nenhuma chave (sigla, tipologia) repete, e nenhuma linha nova repete uma de antes', () => {
        const chaves = TODAS.map((l) => `${l.variavel}|${l.tipologia ?? '*'}`)
        expect(new Set(chaves).size).toBe(chaves.length)
        for (const l of NOVAS) if (l.tipologia !== null) expect(motorV2Tipologias.has(l.tipologia)).toBe(true)
    })
    it('as siglas novas da v2 resolvem pela descrição: FEL/FEH/Y = CALCULO, N = ITEM, TI = POLITICA TAMPA REDONDA, U = SEM BATENTE', () => {
        const qualquer = [...motorV2Tipologias][0]
        for (const v of ['FEL', 'FEH', 'Y']) expect(naturezaPara(TODAS, v, onde(qualquer))).toEqual({ natureza: 'CALCULO', opcao: null })
        expect(naturezaPara(TODAS, 'N', onde(qualquer))).toEqual({ natureza: 'ITEM', opcao: null })
        expect(naturezaPara(TODAS, 'TI', onde(qualquer))).toEqual({ natureza: 'POLITICA', opcao: 'TAMPA REDONDA' })
        expect(naturezaPara(TODAS, 'U', onde(qualquer))).toEqual({ natureza: 'POLITICA', opcao: 'SEM BATENTE' })
    })
    it('toda POLITICA que a migração grava casa exatamente UMA opção da variável da v2 (nenhuma recusa nova)', () => {
        const p = lerPayloadDaMigracao('v2')
        const novas = new Set(NOVAS.map((l) => `${l.variavel}|${l.tipologia ?? '*'}`))
        let conferidas = 0
        for (const v of p.variaveis_da_tipologia) {
            const nat = naturezaPara(TODAS, v.variavel, onde(v.tipologia))
            if (!nat || nat.natureza !== 'POLITICA') continue
            const veioDaNova = novas.has(`${v.variavel}|${v.tipologia}`) || novas.has(`${v.variavel}|*`)
            if (!veioDaNova) continue
            const r = traduzirPolitica(v.tipologia, { variavel: v.variavel, opcoes: v.opcoes ?? null, padrao: v.padrao ?? null }, { porVariavel: {}, porTipologia: { [v.tipologia]: { [v.variavel]: nat } } })
            expect({ v: v.variavel, t: v.tipologia, recusa: r && 'recusa' in r ? r.recusa ?? null : null }).toEqual({ v: v.variavel, t: v.tipologia, recusa: null })
            conferidas++
        }
        expect(conferidas).toBeGreaterThan(50)
    })
})

const motorV2Tipologias = new Set<string>(lerPayloadDaMigracao('v2').detalhes.map((d) => d.tipologia as string))
