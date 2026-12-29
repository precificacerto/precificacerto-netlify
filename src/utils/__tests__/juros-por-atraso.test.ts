/**
 * @jest-environment node
 *
 * OS JUROS POR ATRASO NA BAIXA DE UMA CONTA A PAGAR (dono do produto, 29/12/2026): o caminho do "Registrar pagamento" (sem juros, o UPDATE de
 * sempre; com juros, a rota), a rota sobre um banco fingido, o mesmo grupo e a mesma categoria na migração e no código, e os juros na DRE, na
 * Análise Financeira e no Hub. O que a FUNÇÃO do banco faz (a parcela segue R$ 1.000, o CBS/IBS sobre R$ 1.000, o ICMS na entrada, o cancelar e o
 * estorno) é provado no harness da migração (scripts/harness/juros-por-atraso). Contas, notas e fornecedores fictícios.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import type { NextApiRequest, NextApiResponse } from 'next'
import { montarPayloadDaBaixa } from '@/utils/baixa-de-parcela'
import {
    AVISO_JUROS_SEM_ESTRUTURA, CATEGORIA_DOS_JUROS, GRUPO_DOS_JUROS, ORIGEM_DOS_JUROS, PREFIXO_DOS_JUROS, RECUSA_JUROS_NA_SECAO_CREDITOS, aceitaJuros,
    diasDeAtraso, jurosInformados, planoDoPagamento, textoDoAtraso, validarPedidoDosJuros,
} from '@/utils/juros-por-atraso'
import { CASHIER_CATEGORY } from '@/constants/cashier-category'
import { processYearEntries } from '@/utils/dre-ano-entradas'
import { calculateHubData, extractStructurePercents, type ClienteDoHub } from '@/utils/hub-engine'
import { aggregateEntries, buildDre } from '@/pages/dfc'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-000000000001'
const PARCELA = '30000000-0000-4000-8000-000000000001'
const MIGRACAO = readFileSync(join(process.cwd(), 'supabase/migrations/20261229000001_juros_por_atraso.sql'), 'utf8')

// a parcela de nota: R$ 1.000 vencida em 10/03/2026 e paga em 20/03/2026
const parcela = { id: PARCELA, type: 'EXPENSE', origin_type: 'ESTOQUE_NOTA', is_active: true, reversed_at: null as string | null, amount: 1000, due_date: '2026-03-10' }
const BAIXA = { pagoEm: '2026-03-20', forma: 'PIX', corrigirValor: { para: 1000 } }

describe('o caminho do "Registrar pagamento"', () => {
    it('R$ 25 de juros na parcela de R$ 1.000 vencida: a rota, com a parcela em R$ 1.000 e os juros à parte, na data e na forma da baixa', () => {
        expect(planoDoPagamento(parcela, BAIXA, 25)).toEqual({ caminho: 'COM_JUROS', corpo: {
            contaId: PARCELA, pagoEm: '2026-03-20', forma: 'PIX', valor: 1000, vencimento: null, juros: 25 } })
        // o vencimento só vai quando a tela reagenda; nunca recebe a data do pagamento
        expect(planoDoPagamento(parcela, { ...BAIXA, reagendar: { para: '2026-03-12' } }, 25)).toMatchObject({ corpo: { vencimento: '2026-03-12' } })
    })

    it('juros vazio ou zero: nenhum lançamento — o UPDATE de sempre, igual ao de antes, sem nenhuma coluna de juros', () => {
        for (const vazio of [null, undefined, '', 0, -1, Number.NaN]) {
            expect(planoDoPagamento(parcela, BAIXA, vazio)).toEqual({ caminho: 'DIRETO', payload: montarPayloadDaBaixa(BAIXA) })
        }
        expect(jurosInformados(0)).toBeNull()
        expect(jurosInformados('')).toBeNull()
        expect(jurosInformados(25)).toBe(25)
        expect(jurosInformados(12.345)).toBe(12.35)
    })

    it('a receita, a conta que já é juros, o espelho de estorno, a inativa e a estornada não recebem juros', () => {
        expect(aceitaJuros(parcela)).toBe(true)
        for (const c of [{ ...parcela, type: 'INCOME' }, { ...parcela, origin_type: ORIGEM_DOS_JUROS }, { ...parcela, origin_type: 'ESTORNO' },
            { ...parcela, is_active: false }, { ...parcela, reversed_at: '2026-03-25' }]) {
            expect(aceitaJuros(c)).toBe(false)
            expect(planoDoPagamento(c, BAIXA, 25).caminho).toBe('DIRETO')
        }
    })

    it('o atraso em dias (pago em − vencimento) é só a frase', () => {
        expect(diasDeAtraso('2026-03-10', '2026-03-20')).toBe(10)
        expect(diasDeAtraso('2026-03-10', '2026-03-10')).toBe(0)
        expect(diasDeAtraso('2026-03-10', '2026-03-09')).toBe(-1)
        expect(diasDeAtraso(null, '2026-03-09')).toBeNull()
        expect(textoDoAtraso(10)).toBe('Pago 10 dias depois do vencimento.')
        expect(textoDoAtraso(1)).toBe('Pago 1 dia depois do vencimento.')
        expect(textoDoAtraso(0)).toBe('Pago no dia do vencimento.')
        expect(textoDoAtraso(-2)).toBe('Pago 2 dias antes do vencimento.')
        expect(textoDoAtraso(null)).toBeNull()
    })
})

describe('a validação do corpo da rota', () => {
    const ok = { contaId: PARCELA, pagoEm: '2026-03-20', forma: 'PIX', valor: 1000, vencimento: null as string | null, juros: 25 }
    it('aceita o corpo da tela; centavos como 1,10 passam', () => {
        expect(validarPedidoDosJuros(ok, '2026-12-29')).toEqual({ valor: ok })
        expect(validarPedidoDosJuros({ ...ok, juros: 1.1 }, '2026-12-29')).toEqual({ valor: { ...ok, juros: 1.1 } })
    })
    it('campo a mais (o tenant), juros vazio, zero, meio centavo, data no futuro e forma fora do banco são recusados', () => {
        expect(validarPedidoDosJuros({ ...ok, tenant_id: T }, '2026-12-29')).toEqual({ erro: 'Campo não aceito: tenant_id.' })
        for (const juros of [null, 0, -5, 1.005, '25']) expect(validarPedidoDosJuros({ ...ok, juros }, '2026-12-29')).toHaveProperty('erro')
        expect(validarPedidoDosJuros({ ...ok, pagoEm: '2026-12-30' }, '2026-12-29')).toEqual({
            erro: 'A data do pagamento (2026-12-30) está no futuro: juros por atraso se lançam no pagamento que já aconteceu.' })
        expect(validarPedidoDosJuros({ ...ok, forma: 'CRIPTO' }, '2026-12-29')).toEqual({ erro: 'Forma de pagamento inválida.' })
    })
})

describe('a migração grava os juros no grupo e na categoria que já existem', () => {
    it('Despesa Financeira › Juros: a mesma chave do catálogo, a dos juros de compromisso e a da migração', () => {
        expect(CASHIER_CATEGORY.EXPENSE.JUROS).toMatchObject({ value: CATEGORIA_DOS_JUROS, group: GRUPO_DOS_JUROS })
        expect(MIGRACAO).toContain(`'${ORIGEM_DOS_JUROS}', p_conta, v_conta.contact_id, '${GRUPO_DOS_JUROS}', '${CATEGORIA_DOS_JUROS}', 'ONCE'`)
        expect(MIGRACAO).toContain(`'${PREFIXO_DOS_JUROS}' || coalesce(nullif(btrim(v_conta.description), '')`)
    })
})

// ── a rota, sobre um banco fingido ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const estado = {
    rpcs: [] as Array<{ nome: string; args: Linha }>,
    rpcErro: null as Linha | null,
    db: {} as Record<string, Linha[]>,
    chamador: null as Linha | null,
    podeEditar: true,
}
function cliente() {
    return {
        rpc: (nome: string, args: Linha) => {
            estado.rpcs.push({ nome, args })
            if (estado.rpcErro) return Promise.resolve({ data: null, error: estado.rpcErro })
            return Promise.resolve({ data: { conta_id: args.p_conta, juros_id: 'j', juros: args.p_juros, pago_em: args.p_pago_em } as Linha | null, error: null as Linha | null })
        },
        from: (tabela: string) => {
            const filtros: Array<(l: Linha) => boolean> = []
            const q: Record<string, unknown> = {}
            const rodar = () => Promise.resolve({ data: (estado.db[tabela] ?? []).filter((l) => filtros.every((f) => f(l))), error: null as Linha | null })
            q.select = () => q
            q.eq = (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q }
            q.maybeSingle = () => rodar().then((r) => ({ data: (r.data as Linha[])[0] ?? null, error: null as Linha | null }))
            return q
        },
    }
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async (_req: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }) => {
        if (!estado.chamador) { res.status(401).json({ error: 'Unauthorized' }); return null }
        return estado.chamador
    },
}))
jest.mock('@/lib/permissao-do-modulo', () => {
    const real = jest.requireActual('@/lib/permissao-do-modulo')
    return { ...real, podeVerModulo: async () => true, podeEditarModulo: async () => estado.podeEditar,
        exigirPermissaoDeEdicao: async (_q: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }, _m: string, msg: string) => {
            if (!estado.chamador) { res.status(401).json({ error: 'Unauthorized' }); return null }
            if (!estado.podeEditar) { res.status(403).json({ error: msg }); return null }
            return estado.chamador
        } }
})
jest.mock('@/utils/dia-de-hoje', () => ({ hojeNoFusoDoNegocio: () => '2026-12-29' }))

/* eslint-disable @typescript-eslint/no-require-imports */
type Rota = (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const pagamentoComJuros = require('@/pages/api/cash-entries/pagamento-com-juros').default as Rota
const documento = require('@/pages/api/creditos/documento').default as Rota
/* eslint-enable @typescript-eslint/no-require-imports */

async function chamar(r0: Rota, method: string, body?: unknown) {
    const r = { status: 0, corpo: undefined as unknown as Linha }
    const res = { status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    await r0({ method, body, query: {}, cookies: {} } as unknown as NextApiRequest, res)
    return r
}

beforeEach(() => {
    estado.rpcs = []; estado.rpcErro = null; estado.podeEditar = true
    estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
    estado.db = { tenant_settings: [{ tenant_id: T, tax_regime: 'LUCRO_REAL', calc_type: 'REVENDA' }], tenants: [{ id: T, cnpj_cpf: '99.999.999/0001-91' }], cash_entries: [] }
})

describe('POST /api/cash-entries/pagamento-com-juros', () => {
    const corpo = { contaId: PARCELA, pagoEm: '2026-03-20', forma: 'PIX', valor: 1000, vencimento: null as string | null, juros: 25 }

    it('vai à função com o tenant e o autor da sessão, a parcela em R$ 1.000 e os juros em R$ 25', async () => {
        const r = await chamar(pagamentoComJuros, 'POST', corpo)
        expect(r.status).toBe(200)
        expect(estado.rpcs).toEqual([{ nome: 'registrar_pagamento_com_juros', args: {
            p_tenant: T, p_por: 'u', p_conta: PARCELA, p_pago_em: '2026-03-20', p_forma: 'PIX', p_valor: 1000, p_vencimento: null, p_juros: 25 } }])
    })

    it('a recusa nomeada da função volta 409; sem a migração, 409 com o aviso; corpo inválido, 400 sem ir ao banco', async () => {
        estado.rpcErro = { code: '23505', message: 'juros por atraso: a conta x ja tem juros lancados (R$ 25 pagos em 2026-03-20).' }
        expect(await chamar(pagamentoComJuros, 'POST', corpo)).toEqual({ status: 409, corpo: { error: 'juros por atraso: a conta x ja tem juros lancados (R$ 25 pagos em 2026-03-20).' } })
        estado.rpcErro = { code: 'PGRST202', message: 'Could not find the function' }
        expect(await chamar(pagamentoComJuros, 'POST', corpo)).toEqual({ status: 409, corpo: { error: AVISO_JUROS_SEM_ESTRUTURA } })
        estado.rpcs = []; estado.rpcErro = null
        expect((await chamar(pagamentoComJuros, 'POST', { ...corpo, juros: null })).status).toBe(400)
        expect(estado.rpcs).toEqual([])
    })

    it('sem permissão de editar o Fluxo de Caixa: 403; sem login: 401; GET: 405 — e nada vai à função', async () => {
        estado.podeEditar = false
        expect((await chamar(pagamentoComJuros, 'POST', corpo)).status).toBe(403)
        estado.chamador = null
        expect((await chamar(pagamentoComJuros, 'POST', corpo)).status).toBe(401)
        expect((await chamar(pagamentoComJuros, 'GET')).status).toBe(405)
        expect(estado.rpcs).toEqual([])
    })
})

describe('juros não geram crédito: a conta de juros não recebe documento na seção Créditos', () => {
    it('a NFS-e vinculada à conta de juros é recusada com o nome, antes da função', async () => {
        estado.db.cash_entries = [{ id: PARCELA, tenant_id: T, type: 'EXPENSE', origin_type: ORIGEM_DOS_JUROS }]
        const r = await chamar(documento, 'POST', { contaId: PARCELA, documento: { origem: 'MANUAL', tipo: 'NFSE', numero: '9', serie: null, emitenteCnpj: '66666666000191',
            emitenteNome: 'Banco Ficticio', emitidaEm: '2026-03-20', dataEntrada: '2026-03-20', destinacao: 'USO_CONSUMO', creditos: { CBS: 1 } } })
        expect(r).toEqual({ status: 409, corpo: { error: RECUSA_JUROS_NA_SECAO_CREDITOS } })
        expect(estado.rpcs).toEqual([])
    })
})

// ── os juros na DRE, na Análise Financeira e no Hub ──────────────────────────────────────────────────────────────────────────────────────────

const N = null as number | null
const linhaDeCaixa = (x: Linha): Linha => ({ type: 'EXPENSE', is_active: true, description: null, category: null, payment_method: 'PIX', anticipated_amount: N,
    valor_icms: N, valor_pis: N, valor_cofins: N, valor_ipi: N, valor_cbs: N, valor_ibs: N, ...x })
/** A parcela baixada e os juros COMO A FUNÇÃO OS GRAVA (o harness, caso 1: a parcela segue R$ 1.000; os juros R$ 25 em 20/03, Despesa Financeira › Juros). */
const CAIXA = [
    { ...linhaDeCaixa({ type: 'INCOME', amount: 10000, due_date: '2026-03-01', paid_date: '2026-03-01', expense_group: null, expense_category: 'RECEITA_VENDAS' }) },
    linhaDeCaixa({ id: PARCELA, amount: 1000, due_date: '2026-03-10', paid_date: '2026-03-20', expense_group: 'CUSTO_PRODUTOS', expense_category: 'Matéria Prima - Base dos produtos',
        origin_type: 'ESTOQUE_NOTA', description: 'NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda' }),
    linhaDeCaixa({ amount: 25, due_date: '2026-03-20', paid_date: '2026-03-20', expense_group: GRUPO_DOS_JUROS, expense_category: CATEGORIA_DOS_JUROS,
        origin_type: ORIGEM_DOS_JUROS, origin_id: PARCELA, description: `${PREFIXO_DOS_JUROS}NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda`,
        valor_icms: 0, valor_pis: 0, valor_cofins: 0, valor_ipi: 0, valor_cbs: 0, valor_ibs: 0 }),
]
const SEM_JUROS = CAIXA.filter((e) => e.origin_type !== ORIGEM_DOS_JUROS)

describe('os juros na despesa financeira', () => {
    it('a DRE do ano: R$ 25 na linha Juros da despesa financeira, em março; a parcela segue R$ 1.000 na categoria dela', () => {
        const dre = processYearEntries(CAIXA, 2026, 'LUCRO_REAL')
        const juros = dre.expenseData.find((l) => l.category === CATEGORIA_DOS_JUROS) as unknown as Record<string, unknown> | undefined
        expect([juros?.expenseGroup, juros?.mar]).toEqual([GRUPO_DOS_JUROS, 25])
        const materia = dre.expenseData.find((l) => l.category === 'Matéria Prima - Base dos produtos') as unknown as Record<string, number> | undefined
        expect(materia?.mar).toBe(1000)
        expect(processYearEntries(SEM_JUROS, 2026, 'LUCRO_REAL').expenseData.find((l) => l.category === CATEGORIA_DOS_JUROS)).toBeUndefined()
    })

    it('a Análise Financeira: Despesas Financeiras de março R$ 25', () => {
        const valor = (rows: ReturnType<typeof buildDre>, k: string) => rows.find((r) => r.key === k)?.values
        const com = buildDre(aggregateEntries(CAIXA as unknown as Parameters<typeof aggregateEntries>[0]), 'LUCRO_REAL', 'INDUSTRIALIZACAO')
        const sem = buildDre(aggregateEntries(SEM_JUROS as unknown as Parameters<typeof aggregateEntries>[0]), 'LUCRO_REAL', 'INDUSTRIALIZACAO')
        expect(valor(com, 'desp_financeira')?.mar).toBe(25)
        expect(valor(sem, 'desp_financeira')?.mar ?? 0).toBe(0)
    })

    it('o Hub: os juros entram no grupo Despesas Financeiras, e é a regra que já existe que os leva ao percentual de despesa financeira do preço', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-05-15T12:00:00'))
        try {
            const cliente = (caixa: unknown[]): ClienteDoHub => {
                const tabelas: Record<string, unknown[]> = { tenant_settings: [{ tax_regime: 'LUCRO_REAL', calc_type: 'INDUSTRIALIZACAO' }], cash_entries: caixa, tenant_expense_config: [] }
                return { from: (t: string) => {
                    const linhas = tabelas[t] ?? []
                    const e: Record<string, unknown> = {}
                    for (const m of ['select', 'eq', 'lte', 'gte', 'lt', 'order']) e[m] = () => e
                    e.maybeSingle = async () => ({ data: linhas[0] ?? null, error: null as unknown })
                    e.then = (ok: (v: unknown) => unknown, erro?: (x: unknown) => unknown) => Promise.resolve({ data: linhas, error: null as unknown }).then(ok, erro)
                    return e
                } } as unknown as ClienteDoHub
            }
            const com = await calculateHubData('t', cliente(CAIXA))
            const sem = await calculateHubData('t', cliente(SEM_JUROS))
            const fin = (h: typeof com) => h.rows.find((r) => r.group === GRUPO_DOS_JUROS)
            expect(fin(com)?.values['2026-03']).toBe(25)
            expect(fin(sem)?.values['2026-03'] ?? 0).toBe(0)
            expect(extractStructurePercents(com).financial_expense_percent).toBeGreaterThan(extractStructurePercents(sem).financial_expense_percent)
        } finally { jest.useRealTimers() }
    })
})
