/**
 * @jest-environment node
 *
 * 0103 (02/12/2026) — as ferragens do ALUMINIO fechadas: a ALUMICONTE entra como fornecedor NÃO principal da FERRAGENS (ordem 3) com DOB-751 e FEC-170 por cor, e a
 * VEZA ganha BRA-202 e FRA-323 (valor do PO). O cálculo DESCE a ordem dos fornecedores quando o principal não tem a referência, com a mesma regra de referência + cor.
 * ACEITE: o 36-ALU, com a configuração real da conta + a linha desta migração, a descida de produção e as tabelas das migrações, fica com ZERO faltas de insumo.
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
const ALUMICONTE = '7b4a777a-239c-4229-b8b3-d9a79f613c6f'
const CATEGORIA = 'd2bc7948-cb44-42d1-9f67-14b029fe8198'
type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const ler = (arquivo: string) => fs.readFileSync(path.join(DIR, arquivo), 'utf8')
const lista = (sql: string, nome: string): Linha[] => {
    const parte = sql.slice(sql.indexOf(`-- @@LISTA ${nome} `))
    return JSON.parse(parte.slice(parte.indexOf('$veza$') + 6, parte.indexOf('$veza$::jsonb')))
}
const rev2 = ler('20261202000140_veza_ferragens_acessorios_rev2.sql')
const sql = ler('20261202000160_ferragens_do_aluminio_0103.sql')
const DA_ALUMICONTE = lista(sql, 'ALUMICONTE')
const NOVAS_DA_VEZA = lista(sql, 'VEZA')
const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100

beforeEach(() => {
    banco.db = JSON.parse(JSON.stringify(config))
    // a linha que a migração grava: ALUMICONTE, não principal, ordem 3, na FERRAGENS do ALUMINIO
    banco.db.orcamentista_mp_categoria_fornecedor.push({ tenant_id: config.tenant, mp_categoria_id: CATEGORIA, fornecedor_id: ALUMICONTE, principal: false, ordem: 3 })
})

describe('migração 20261202000160', () => {
    it('só INSERT; guarda e verificação; a ALUMICONTE entra não principal, na ordem 3, na categoria FERRAGENS do ALUMINIO', () => {
        expect(sql.replace(/--.*$/gm, '')).not.toMatch(/\b(UPDATE|DELETE|DROP|TRUNCATE)\b/i)
        expect(sql).toMatch(/\$guarda\$/); expect(sql).toMatch(/\$verifica\$/)
        expect(sql).toMatch(new RegExp(`VALUES \\('${config.tenant}', '${CATEGORIA}', '${ALUMICONTE}', false, 3\\)`))
        expect(config.orcamentista_mp_categoria.find((c) => c.id === CATEGORIA)).toMatchObject({ categoria_chave: 'FERRAGENS', materia_prima_id: '55a159b3-c021-4dfe-b93b-b213eb106164' })
    })
    it('as 6 linhas: referência, preço bruto do PO, cor, unidade e créditos em cascata (12 / 9,25 / 0)', () => {
        expect(DA_ALUMICONTE.map((i) => [i.referencia_perfil, i.codigo, i.cor, i.custo, i.unidade])).toEqual([
            ['DOB-751', 'DOB751C', 'PRETO', 15.9559, 'UN'], ['DOB-751', 'DOB751EBC', 'BRANCO', 17.1654, 'UN'],
            ['FEC-170', 'FEC170C', 'PRETO', 10.0137, 'UN'], ['FEC-170', 'FEC170EBC', 'BRANCO', 11.3388, 'UN'],
        ])
        expect(NOVAS_DA_VEZA.map((i) => [i.referencia_perfil, i.codigo, i.cor ?? null, i.custo, i.unidade])).toEqual([['BRA-202', 'BRA-202', null, 30, 'PAR'], ['FRA-323', 'FRA-323', null, 80, 'UN']])
        for (const i of [...DA_ALUMICONTE, ...NOVAS_DA_VEZA]) {
            expect([i.cred_icms_pct, i.cred_pis_cofins_pct, i.cred_ipi_pct]).toEqual([12, 9.25, 0])
            expect(Math.abs(i.custo_liquido - i.custo * 0.88 * 0.9075)).toBeLessThan(0.000002)
        }
        expect(r2(NOVAS_DA_VEZA[1].custo_liquido)).toBe(63.89)
    })
})

describe('o cálculo desce a ordem dos fornecedores, por referência + cor', () => {
    const N = null as number | null
    const daTabela = (itens: Linha[], categoria: string, fornecedor_id: string) => itens.map((i) => ({
        codigo: i.codigo as string, descricao: (i.descricao ?? null) as string | null, cor: (i.cor ?? null) as string | null, referencia_perfil: (i.referencia_perfil ?? null) as string | null,
        custo: i.custo as number, custo_liquido: i.custo_liquido as number, unidade: i.unidade as string, medida_barra_m: N, valor_barra_interno: N, valor_metro_interno: N,
        tabela_id: `${fornecedor_id}-${categoria}`, fornecedor_id, categoria,
    }))
    const todos = [...daTabela([...lista(rev2, 'FERRAGENS'), ...NOVAS_DA_VEZA], 'FERRAGENS', VEZA), ...daTabela(lista(rev2, 'ACESSORIOS_VEDACAO'), 'ACESSORIOS_VEDACAO', VEZA), ...daTabela(DA_ALUMICONTE, 'FERRAGENS', ALUMICONTE)]
    type Item = (typeof todos)[number]
    const resolver = (ref: Parameters<ReturnType<typeof R>['resolverReferencia']>[0], itens: readonly Item[], ctx: Parameters<ReturnType<typeof R>['resolverReferencia']>[2]) =>
        R().resolverAcessorioDoAluminio(ref, itens) ?? R().resolverReferencia(ref, itens, ctx)
    const achar = async (codigo: string, cor: string) => {
        const niveis = S().niveisDoInsumo(todos, await TC().principaisDaConta(config.tenant, 'ALUMINIO'))
        return S().resolverDescendo({ codigoDoMotor: codigo, codigoDaPonte: null, ponteDoCodigo: [], descricaoDoMotor: null, corPedida: cor }, niveis as never, { cores: [], grupoDeCor: 'ACESSORIOS' }, resolver as never) as unknown as { item?: Item; frase?: string }
    }

    it('a VEZA é o 1º degrau; a ALUMICONTE vem depois (o Diversos, ordem 2, não tem tabela do ALUMINIO)', async () => {
        const p = await TC().principaisDaConta(config.tenant, 'ALUMINIO')
        expect(p.principais.get('FERRAGENS')).toBe(VEZA)
        expect(p.seguintes.get('FERRAGENS')).toEqual([['a054fa8c-4b45-4012-8837-a495e83bfe51'], [ALUMICONTE]])
        const niveis = S().niveisDoInsumo(todos, p)
        expect(niveis.map((n) => [...new Set(n.map((i) => i.fornecedor_id))])).toEqual([[VEZA], [], [ALUMICONTE]])
    })
    it('DOB-751 e FEC-170 (a VEZA não tem): saem da ALUMICONTE, na cor do acessório — PINTURA PRETO FOSCO → PRETO, BRANCO → BRANCO — e o item diz o fornecedor', async () => {
        for (const [ref, cor, codigo, custo] of [['DOB-751', 'PINTURA PRETO FOSCO', 'DOB751C', 15.9559], ['DOB-751', 'BRANCO', 'DOB751EBC', 17.1654], ['FEC-170', 'PINTURA PRETO FOSCO', 'FEC170C', 10.0137], ['FEC-170', 'BRANCO', 'FEC170EBC', 11.3388]] as const) {
            const x = await achar(`${ref}/VEZA`, cor)
            expect([x.item?.codigo, x.item?.custo, x.item?.fornecedor_id]).toEqual([codigo, custo, ALUMICONTE])
        }
        // a cor de perfil sem acessório próprio continua falta nomeada (nunca o preto no lugar)
        expect((await achar('DOB-751/VEZA', 'NATURAL')).item).toBeUndefined()
    })
    it('o que a VEZA tem continua saindo da VEZA (o principal vence): BRA-202 e FRA-323, em qualquer cor', async () => {
        for (const ref of ['BRA-202', 'FRA-323', 'ROL-413']) expect((await achar(`${ref}/VEZA`, 'PINTURA PRETO FOSCO')).item?.fornecedor_id).toBe(VEZA)
    })

    it('ACEITE — o 36-ALU (PINTURA PRETO FOSCO): ZERO faltas de insumo; DOB-751 e FEC-170 da ALUMICONTE', async () => {
        const p = P().lerPayloadDaMigracao('v2')
        const faltas: string[] = []
        const porFornecedor = new Map<string, number>()
        let bruto = 0
        let liquido = 0
        const linhas: string[] = []
        for (const it of [{ t: 'RO60-JC200', L: 1500, H: 1200 }, { t: 'L30-PG100ST', L: 900, H: 2100 }, { t: 'MAXL-30-001', L: 600, H: 400 }]) {
            const r = A().avaliarTipologia({ tipologia: P().tipologiaDoPayload(p, it.t), L_mm: it.L, H_mm: it.H, espessura_vidro_mm: 6, escolhas: {} })
            if (!('insumos' in r)) throw new Error(`${it.t} não calculou`)
            for (const i of r.insumos) {
                const x = await achar(i.codigo, 'PINTURA PRETO FOSCO')
                if (!x.item) { faltas.push(`${it.t}: ${i.codigo}`); continue }
                porFornecedor.set(x.item.fornecedor_id, (porFornecedor.get(x.item.fornecedor_id) ?? 0) + 1)
                bruto += i.quantidade * x.item.custo
                liquido += i.quantidade * x.item.custo_liquido
                linhas.push(`${it.t};${i.codigo};${x.item.codigo};${x.item.fornecedor_id === VEZA ? 'VEZA' : 'ALUMICONTE'};${i.quantidade};${x.item.custo}`)
            }
        }
        expect(faltas).toEqual([])
        expect(porFornecedor.get(ALUMICONTE)).toBeGreaterThanOrEqual(2)
        expect(bruto).toBeGreaterThan(0)
        if (process.env.VEZA_MOSTRAR) fs.writeFileSync('/tmp/t3/aceite-0103.txt', `insumos bruto ${r2(bruto)} liquido ${r2(liquido)}\n${linhas.join('\n')}`)
    })
})

export {}
