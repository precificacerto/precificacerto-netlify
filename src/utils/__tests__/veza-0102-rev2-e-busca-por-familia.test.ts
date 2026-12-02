/**
 * @jest-environment node
 *
 * 0102 (02/12/2026) — (1) as tabelas rev2 de FERRAGENS e ACESSORIOS_VEDACAO da VEZA (preço por UNIDADE DE CONSUMO), lidas DA MIGRAÇÃO; (2) a busca do insumo
 * do ALUMINIO: a conta com duas matérias-primas (PVC Wolf e Alumínio VEZA) tinha "dois principais" em toda categoria, e todo insumo dava "nenhum fornecedor
 * das categorias do insumo tem tabela com itens". ACEITE: o 36-ALU (RO60-JC200 1500x1200, L30-PG100ST 900x2100, MAXL-30-001 600x400, PINTURA PRETO FOSCO), com a
 * configuração REAL da conta (lida do banco em 02/12), a descida de produção e a tabela rev2, deixa sem valor SÓ DOB-751, FRA-323, FEC-170 e BRA-202.
 */
import fs from 'fs'
import path from 'path'
import config from './fixtures/de-paula/materias-primas-02-12-2026.json'
const banco = { db: {} as Record<string, Array<Record<string, unknown>>> }
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (tabela: string) => {
            const filtros: Array<[string, unknown]> = []
            const q: Record<string, unknown> = {}
            q.select = () => q
            q.eq = (c: string, v: unknown) => { filtros.push([c, v]); return q }
            q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: (banco.db[tabela] ?? []).filter((l) => filtros.every(([c, v]) => l[c] === v)), error: null }).then(ok)
            return q
        },
    },
}))
/* eslint-disable @typescript-eslint/no-require-imports */
const S = () => require('@/lib/atendimentos-ia/custo-do-orcamento-servidor') as typeof import('@/lib/atendimentos-ia/custo-do-orcamento-servidor')
const TC = () => require('@/lib/atendimentos-ia/tabelas-da-conta') as typeof import('@/lib/atendimentos-ia/tabelas-da-conta')
const R = () => require('@/lib/atendimentos-ia/resolucao-de-referencia') as typeof import('@/lib/atendimentos-ia/resolucao-de-referencia')
const A = () => require('@/lib/atendimentos-ia/avaliador-de-formulas') as typeof import('@/lib/atendimentos-ia/avaliador-de-formulas')
const P = () => require('./fixtures/motor-veza/payload-da-migracao') as typeof import('./fixtures/motor-veza/payload-da-migracao')
/* eslint-enable @typescript-eslint/no-require-imports */

const DIR = path.join(__dirname, '../../../supabase/migrations')
const VEZA = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
const sql = fs.readFileSync(path.join(DIR, '20261202000140_veza_ferragens_acessorios_rev2.sql'), 'utf8')
type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const lista = (nome: string): Linha[] => {
    const parte = sql.slice(sql.indexOf(`-- @@LISTA ${nome} `))
    return JSON.parse(parte.slice(parte.indexOf('$veza$') + 6, parte.indexOf('$veza$::jsonb')))
}
const FERRAGENS = lista('FERRAGENS')
const ACESSORIOS = lista('ACESSORIOS_VEDACAO')
const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100

beforeEach(() => { banco.db = JSON.parse(JSON.stringify(config)) })

describe('0102 parte 1 — a migração da rev2', () => {
    it('só INSERT e troca de vigente; nada apagado; guarda, conferência antes de ligar, verificação', () => {
        const semComentario = sql.replace(/--.*$/gm, '')
        expect(semComentario).not.toMatch(/\b(DELETE|DROP|TRUNCATE)\b/i)
        expect([...semComentario.matchAll(/UPDATE public\.(\w+) SET (\w+) = (\w+)/g)].map((m) => `${m[1]}.${m[2]}=${m[3]}`)).toEqual(['orcamentista_tabela.vigente=false', 'orcamentista_tabela.vigente=true'])
        expect(sql).toMatch(/\$guarda\$/); expect(sql).toMatch(/\$conf\$/); expect(sql).toMatch(/\$verifica\$/)
        expect(sql.indexOf('$conf$')).toBeLessThan(sql.indexOf('SET vigente = false'))
        expect(sql.length).toBeLessThan(600 * 1024)
    })
    it('FERRAGENS 30 e ACESSORIOS_VEDACAO 47 (+ as 20 peças de 1 m copiadas da tabela atual)', () => {
        expect([FERRAGENS.length, ACESSORIOS.length]).toEqual([30, 47])
        expect(sql).toMatch(/secao LIKE 'PE%A DE 1 M VEZA%'\s+ON CONFLICT/)
        expect(sql).toMatch(/<> 67 THEN RAISE EXCEPTION 'conferencia/)
    })
    it('preço por UNIDADE DE CONSUMO: NYL-190 = 0,242 (não os 121,00 do pacote); as fitas e guarnições em metro; o braço em par', () => {
        const de = (ref: string) => [...FERRAGENS, ...ACESSORIOS].filter((i) => i.referencia_perfil === ref)
        expect(de('NYL-190').map((i) => [i.custo, i.unidade])).toEqual([[0.242, 'UN']])
        for (const ref of ['FIT-401', 'FIT-410', 'FIT-424', 'FIT-515', 'GUA-007']) expect(de(ref).map((i) => i.unidade)).toEqual(['MT'])
        expect(de('BRA-705').map((i) => i.unidade)).toEqual(['PAR'])
    })
    it('toda linha: referência, custo > 0, ICMS 12 e PIS/COFINS 9,25 em cascata (inclusive as de ST); ROL-413 19,30 → 15,41', () => {
        for (const i of [...FERRAGENS, ...ACESSORIOS]) {
            expect(typeof i.referencia_perfil).toBe('string'); expect(i.custo).toBeGreaterThan(0)
            expect([i.cred_icms_pct, i.cred_pis_cofins_pct, i.cred_ipi_pct]).toEqual([12, 9.25, 0])
            const credito = i.custo * 0.12 + (i.custo - i.custo * 0.12) * 0.0925
            expect(Math.abs(i.custo_liquido - (i.custo - credito))).toBeLessThan(0.000002)
            expect(i.cor === undefined || ['PRETO', 'BRANCO'].includes(i.cor)).toBe(true)
        }
        const rol = FERRAGENS.find((i) => i.referencia_perfil === 'ROL-413')!
        expect([rol.custo, r2(rol.custo_liquido)]).toEqual([19.3, 15.41])
    })
    it('código único e (referência, cor) única por tabela; codigo_wvetro só onde a referência não se repete', () => {
        for (const t of [FERRAGENS, ACESSORIOS]) {
            expect(new Set(t.map((i) => i.codigo)).size).toBe(t.length)
            expect(new Set(t.map((i) => `${i.referencia_perfil}|${i.cor ?? ''}`)).size).toBe(t.length)
            const w = t.filter((i) => i.codigo_wvetro !== undefined).map((i) => i.codigo_wvetro)
            expect(new Set(w).size).toBe(w.length)
        }
    })
    it('a unidade de consumo da tabela é a que a fórmula do motor v2 produz (UN, MT, PR), em todo insumo que o motor usa', () => {
        const p = P().lerPayloadDaMigracao('v2')
        const doMotor = new Map<string, Set<string>>()
        for (const i of p.insumos) { const k = String(i.insumo).replace('/VEZA', ''); doMotor.set(k, (doMotor.get(k) ?? new Set()).add(String(i.obs ?? '').split(';')[0].trim().replace('PR', 'PAR'))) }
        const divergencias = [...FERRAGENS, ...ACESSORIOS].filter((i) => doMotor.has(i.referencia_perfil) && [...doMotor.get(i.referencia_perfil)!].join() !== i.unidade).map((i) => `${i.referencia_perfil}: tabela ${i.unidade}, motor ${[...doMotor.get(i.referencia_perfil)!].join('/')}`)
        expect(divergencias).toEqual([])
    })
})

describe('0102 parte 2 — o insumo do ALUMINIO acha a tabela da VEZA (configuração real da De Paula)', () => {
    it('a conta inteira tem dois principais em toda categoria de insumo (o defeito); pela FAMÍLIA, um só: VEZA no ALUMINIO, Wolf/Celsus no PVC', async () => {
        const todas = await TC().principaisDaConta(config.tenant, null)
        expect(todas.ambiguas).toEqual(expect.arrayContaining(['ACESSORIOS_VEDACAO', 'FERRAGENS', 'INSTALACAO', 'VEDACAO']))
        const alu = await TC().principaisDaConta(config.tenant, 'ALUMINIO')
        expect(alu.ambiguas).toEqual([])
        for (const c of ['FERRAGENS', 'ACESSORIOS_VEDACAO', 'INSTALACAO', 'VEDACAO', 'PERFIL']) expect(alu.principais.get(c)).toBe(VEZA)
        const pvc = await TC().principaisDaConta(config.tenant, 'PVC')
        expect(pvc.ambiguas).toEqual([])
        expect(pvc.principais.get('ACESSORIOS_VEDACAO')).toBe('44c5c0fe-a0d3-4aab-802d-20a6eff3f654')
        expect(pvc.principais.get('FERRAGENS')).toBe('a4acc4f2-d6fd-4bfb-a7d9-4368fe5676da')
    })

    it('ACEITE — o 36-ALU: sobram sem valor SÓ DOB-751, FRA-323, FEC-170 e BRA-202', async () => {
        const p = P().lerPayloadDaMigracao('v2')
        const COR = 'PINTURA PRETO FOSCO'
        const N = null as number | null
        const daTabela = (itens: Linha[], categoria: string) => itens.map((i) => ({
            codigo: i.codigo as string, descricao: (i.descricao ?? null) as string | null, cor: (i.cor ?? null) as string | null, referencia_perfil: (i.referencia_perfil ?? null) as string | null,
            custo: i.custo as number, unidade: i.unidade as string, medida_barra_m: N, valor_barra_interno: N, valor_metro_interno: N,
            tabela_id: `rev2-${categoria}`, fornecedor_id: VEZA, categoria,
        }))
        const todos = [...daTabela(FERRAGENS, 'FERRAGENS'), ...daTabela(ACESSORIOS, 'ACESSORIOS_VEDACAO')]
        const resolver = (ref: Parameters<ReturnType<typeof R>['resolverReferencia']>[0], itens: readonly (typeof todos)[number][], ctx: Parameters<ReturnType<typeof R>['resolverReferencia']>[2]) =>
            R().resolverAcessorioDoAluminio(ref, itens) ?? R().resolverReferencia(ref, itens, ctx)
        const semValor = new Set<string>()
        const comValor = new Set<string>()
        for (const principais of [await TC().principaisDaConta(config.tenant, 'ALUMINIO')]) {
            const niveis = S().niveisDoInsumo(todos, principais)
            expect(niveis[0].length).toBe(todos.length)
            for (const it of [{ t: 'RO60-JC200', L: 1500, H: 1200 }, { t: 'L30-PG100ST', L: 900, H: 2100 }, { t: 'MAXL-30-001', L: 600, H: 400 }]) {
                const r = A().avaliarTipologia({ tipologia: P().tipologiaDoPayload(p, it.t), L_mm: it.L, H_mm: it.H, espessura_vidro_mm: 6, escolhas: {} })
                if (!('insumos' in r)) throw new Error(`${it.t} não calculou`)
                for (const i of r.insumos) {
                    const x = S().resolverDescendo({ codigoDoMotor: i.codigo, codigoDaPonte: null, ponteDoCodigo: [], descricaoDoMotor: i.descricao ?? null, corPedida: COR }, niveis as never, { cores: [], grupoDeCor: 'ACESSORIOS' }, resolver as never)
                    const ref = i.codigo.replace('/VEZA', '')
                    if ('item' in x && Number.isFinite((x.item as unknown as { custo: number }).custo)) comValor.add(ref); else semValor.add(ref)
                }
            }
        }
        expect([...semValor].sort()).toEqual(['BRA-202', 'DOB-751', 'FEC-170', 'FRA-323'])
        expect(comValor.size).toBeGreaterThan(20)
        // e com a conta inteira (como era): nenhum insumo acha tabela — o defeito, reproduzido
        const antes = S().niveisDoInsumo(todos, await TC().principaisDaConta(config.tenant, null))
        expect(antes.every((n) => n.length === 0)).toBe(true)
    })
})

export {}
