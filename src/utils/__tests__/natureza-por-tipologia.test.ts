/**
 * @jest-environment node
 */
/**
 * 0096, parte 2 — a NATUREZA POR TIPOLOGIA: a linha da tipologia vence a da família; as siglas que o motor VEZA reparte (AP, R, CC, RL0O) e as 4 POLITICA sem padrão
 * (M, TM, MA, MAIR) resolvem pelas linhas que a migração 20261201000081 grava — lidas DO PRÓPRIO ARQUIVO, a mesma fonte do banco.
 */
const respostas: Record<string, { data: unknown; error: { code: string; message: string } | null }> = {}
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (tabela: string) => {
            const q: Record<string, unknown> = {}
            q.select = () => q
            q.eq = () => q
            q.maybeSingle = () => q
            q.then = (ok: (r: unknown) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve(respostas[tabela] ?? { data: null, error: null }).then(ok, erro)
            return q
        },
    },
}))
import fs from 'fs'
import path from 'path'
import { naturezaPara, naturezasPara, type LinhaDaNatureza } from '@/lib/atendimentos-ia/natureza-da-variavel'
import { naturezaNaPolitica, traduzirPolitica, type PoliticaDaEmpresa } from '@/lib/atendimentos-ia/politica-da-empresa'
import { lerPoliticaDaEmpresa } from '@/lib/atendimentos-ia/politica-da-empresa-servidor'
import { lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

const L = (variavel: string, natureza: LinhaDaNatureza['natureza'], opcao: string | null, tipologia: string | null = null): LinhaDaNatureza =>
    ({ familia: 'ALUMINIO', linha: null, formato: null, tipologia, variavel, natureza, opcao_padrao: opcao })

describe('naturezaPara com tipologia', () => {
    const linhas = [L('AP', 'POLITICA', 'SEM ACABAMENTO'), L('AP', 'ITEM', null, 'T1')]
    it('a linha da tipologia vence a da família; outra tipologia (ou nenhuma) fica com a da família', () => {
        expect(naturezaPara(linhas, 'AP', { familia: 'ALUMINIO', linha: null, formato: null, tipologia: 'T1' })).toEqual({ natureza: 'ITEM', opcao: null })
        expect(naturezaPara(linhas, 'AP', { familia: 'ALUMINIO', linha: null, formato: null, tipologia: 'T2' })).toEqual({ natureza: 'POLITICA', opcao: 'SEM ACABAMENTO' })
        expect(naturezaPara(linhas, 'AP', { familia: 'ALUMINIO', linha: null, formato: null })).toEqual({ natureza: 'POLITICA', opcao: 'SEM ACABAMENTO' })
    })
    it('a linha de uma tipologia NÃO vale quando não se sabe a tipologia (nem vira a da família)', () => {
        expect(naturezaPara([L('AP', 'ITEM', null, 'T1')], 'AP', { familia: 'ALUMINIO', linha: null, formato: null })).toBeNull()
        expect(naturezasPara([L('AP', 'ITEM', null, 'T1')], { familia: 'ALUMINIO', linha: null, formato: null })).toEqual({})
    })
    it('linhas sem a chave tipologia (as de antes) continuam valendo como sempre', () => {
        const antiga: LinhaDaNatureza = { familia: 'PVC', linha: null, formato: null, variavel: 'ARI', natureza: 'POLITICA', opcao_padrao: 'BZ1770' }
        expect(naturezaPara([antiga], 'ARI', { familia: 'PVC', linha: null, formato: null, tipologia: 'X' })).toEqual({ natureza: 'POLITICA', opcao: 'BZ1770' })
    })
})

describe('a leitura da política carrega a natureza por tipologia', () => {
    beforeEach(() => { for (const k of Object.keys(respostas)) delete respostas[k] })
    it('com linhas de tipologia: porVariavel é a da família e porTipologia a resolução completa de cada tipologia que tem linha', async () => {
        respostas.orcamentista_natureza_da_variavel = { data: [L('AP', 'POLITICA', 'SEM ACABAMENTO'), L('AP', 'ITEM', null, 'T1'), L('R', 'POLITICA', 'ROLDANA')], error: null }
        const p = await lerPoliticaDaEmpresa('t1', 'ALUMINIO')
        expect(p.porVariavel).toEqual({ AP: { natureza: 'POLITICA', opcao: 'SEM ACABAMENTO' }, R: { natureza: 'POLITICA', opcao: 'ROLDANA' } })
        expect(p.porTipologia).toEqual({ T1: { AP: { natureza: 'ITEM', opcao: null }, R: { natureza: 'POLITICA', opcao: 'ROLDANA' } } })
        expect(naturezaNaPolitica(p, 'AP', 'T1')).toEqual({ natureza: 'ITEM', opcao: null })
        expect(naturezaNaPolitica(p, 'AP', 'T2')).toEqual({ natureza: 'POLITICA', opcao: 'SEM ACABAMENTO' })
        expect(naturezaNaPolitica(p, 'AP')).toEqual({ natureza: 'POLITICA', opcao: 'SEM ACABAMENTO' })
    })
    it('sem linha de tipologia, a política é a de antes, sem a chave nova', async () => {
        respostas.orcamentista_natureza_da_variavel = { data: [L('AP', 'POLITICA', 'SEM ACABAMENTO')], error: null }
        expect(await lerPoliticaDaEmpresa('t1', 'ALUMINIO')).toEqual({ porVariavel: { AP: { natureza: 'POLITICA', opcao: 'SEM ACABAMENTO' } } })
    })
})

/** As linhas que a migração de dados grava, lidas do arquivo. */
function linhasDaMigracao(): LinhaDaNatureza[] {
    const sql = fs.readFileSync(path.join(__dirname, '../../../supabase/migrations/20261201000081_natureza_aluminio_siglas_0096.sql'), 'utf8')
    const out: LinhaDaNatureza[] = []
    const re = /^\s*\('([A-Z0-9]+)',\s+(NULL(?:::text)?|'[^']*'),\s+'(POLITICA|ITEM)',\s+(NULL(?:::text)?|'[^']*'|'N' \|\| chr\(195\) \|\| 'O'),/gm
    for (const m of sql.matchAll(re)) {
        const sai = (x: string) => (x.startsWith('NULL') ? null : x.includes('chr(195)') ? 'NÃO' : x.slice(1, -1))
        out.push({ familia: 'ALUMINIO', linha: null, formato: null, variavel: m[1], tipologia: sai(m[2]), natureza: m[3] as LinhaDaNatureza['natureza'], opcao_padrao: sai(m[4]) })
    }
    return out
}

describe('as siglas do ALUMINIO resolvem pelas linhas da migração, no motor VEZA de verdade', () => {
    const payload = lerPayloadDaMigracao()
    const linhas = linhasDaMigracao()
    const politicaDe = (): PoliticaDaEmpresa => {
        const porVariavel = naturezasPara(linhas, { familia: 'ALUMINIO', linha: null, formato: null })
        const tips = [...new Set(linhas.map((l) => l.tipologia).filter((t): t is string => t !== null))]
        return { porVariavel, porTipologia: Object.fromEntries(tips.map((t) => [t, naturezasPara(linhas, { familia: 'ALUMINIO', linha: null, formato: null, tipologia: t })])) }
    }
    const politica = politicaDe()
    const traduz = (cod: string, variavel: string) => {
        const v = tipologiaDoPayload(payload, cod).variaveis.find((x) => x.variavel === variavel)
        if (!v) throw new Error(`${cod} não tem ${variavel}`)
        return traduzirPolitica(cod, v, politica)
    }

    it('a migração grava 28 linhas: 4 sem padrão + R da família + 23 por tipologia', () => {
        expect(linhas).toHaveLength(28)
        expect(linhas.filter((l) => l.tipologia !== null)).toHaveLength(23)
        expect(linhas.filter((l) => l.natureza === 'POLITICA' && l.opcao_padrao === null).map((l) => l.variavel).sort()).toEqual(['M', 'MA', 'MAIR', 'TM'])
    })
    it('AP: altura do peitoril e altura da porta são ITEM (o motor não escolhe); acabamento da porta é POLITICA = SEM ACABAMENTO — na MESMA linha e formato', () => {
        for (const t of ['BELMAX-100', 'BL65-JC230', 'MAXL-30-100', 'RO60-JC230', 'RO80-JCP310', 'L30-PG202BCT']) expect({ t, r: traduz(t, 'AP') }).toEqual({ t, r: null })
        for (const t of ['L30-PG103CL', 'L30-PG104CL', 'L30-PG203CL', 'L30-PPILB-020', 'L42-PPVLB-020', 'L42-PPVLB-030']) expect({ t, r: traduz(t, 'AP') }).toEqual({ t, r: expect.objectContaining({ valor: 1 }) })
    })
    it('R: roldana vale a ROLDANA DUPLA COM REGULAGEM (ou o padrão da tipologia, quando ela não oferece esse rótulo); revestimento, ripado e acople são ITEM', () => {
        expect(traduz('RO60-JC230', 'R')).toEqual(expect.objectContaining({ valor: 1 }))
        expect(traduz('RO60-PC201', 'R')).toEqual(expect.objectContaining({ valor: 1, pelaTipologia: expect.any(String) }))
        for (const t of ['ACOPLE. PVNRIP04', 'ACOPLE. PVNRIP04  AM', 'REVESTIMENTO', 'REVESTIMENTO (V)', 'RIPADO 1 /VEZA', 'RIPADO 2 /VEZA']) expect({ t, r: traduz(t, 'R') }).toEqual({ t, r: null })
    })
    it('CC: CT-209 no revestimento; NÃO no ripado 2', () => {
        expect(traduz('REVESTIMENTO', 'CC')).toEqual(expect.objectContaining({ valor: 1 }))
        expect(traduz('REVESTIMENTO (V)', 'CC')).toEqual(expect.objectContaining({ valor: 1 }))
        expect(traduz('RIPADO 2 /VEZA', 'CC')).toEqual(expect.objectContaining({ valor: 1 }))
    })
    it('RL0O: ITEM nas duas tipologias pivotantes da linha 30 (mesma linha, mesmo formato)', () => {
        expect(traduz('L30-PPILB-075EI', 'RL0O')).toBeNull()
        expect(traduz('L30-PPILB-008VIE', 'RL0O')).toBeNull()
    })
    it('as 4 POLITICA sem padrão valem o PADRÃO da tipologia em TODA tipologia que as tem, sem recusa', () => {
        for (const variavel of ['M', 'TM', 'MA', 'MAIR']) {
            const tipologias = payload.variaveis_da_tipologia.filter((v) => v.variavel === variavel).map((v) => v.tipologia as string)
            expect(tipologias.length).toBeGreaterThan(0)
            for (const t of tipologias) {
                const r = traduz(t, variavel)
                expect({ t, variavel, recusa: r !== null && 'recusa' in r }).toEqual({ t, variavel, recusa: false })
                expect(r).toEqual(expect.objectContaining({ valor: expect.any(Number) }))
            }
        }
    })
})
