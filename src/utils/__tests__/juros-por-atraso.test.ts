/**
 * @jest-environment node
 *
 * OS JUROS E A MULTA POR ATRASO NA BAIXA DE UMA CONTA A PAGAR (dono do produto, 29/12/2026): o caminho do "Registrar pagamento" (sem
 * acréscimo, o UPDATE de sempre; com juros e/ou multa, a rota), a rota sobre um banco fingido, o mesmo grupo e as mesmas categorias na migração,
 * no catálogo e nas listas por regime, e os acréscimos na DRE, na Análise Financeira e no Hub. O que a FUNÇÃO do banco faz (a parcela segue
 * R$ 1.000, o CBS/IBS sobre R$ 1.000, o ICMS na entrada, o cancelar e o estorno de tudo) é provado no harness da migração
 * (scripts/harness/juros-por-atraso). Contas, notas e fornecedores fictícios.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import type { NextApiRequest, NextApiResponse } from 'next'
import { montarPayloadDaBaixa } from '@/utils/baixa-de-parcela'
import {
    AVISO_ACRESCIMOS_SEM_ESTRUTURA, CATEGORIA_DA_MULTA, CATEGORIA_DOS_JUROS, GRUPO_DOS_ACRESCIMOS, ORIGEM_DA_MULTA, ORIGEM_DOS_JUROS, PREFIXO_DA_MULTA,
    PREFIXO_DOS_JUROS, RECUSA_ACRESCIMO_NA_SECAO_CREDITOS, aceitaAcrescimos, diasDeAtraso, planoDoPagamento, textoDoAtraso, validarPedidoDosAcrescimos,
    valorInformado,
} from '@/utils/juros-por-atraso'
import { CASHIER_CATEGORY, getExpenseCategoryOptionsForRegime as opcoesDoCaixa } from '@/constants/cashier-category'
import { CATEGORY_GROUP_MAP, SN_CATEGORY_GROUP_MAP, getExpenseCategoryOptionsForRegime, getGroupForCategoryByRegime } from '@/constants/expense-categories-by-regime'
import { BLOCK_DESPESAS_FINANCEIRAS, BLOCK_DESPESAS_FINANCEIRAS_SN } from '@/constants/expense-setup-blocks'
import { CATEGORIES_BASE_CALCULO } from '@/shared/constants/categories-calc-base'
import { CATEGORIES_SUBCATEGORIES } from '@/shared/constants/categories-subcategories'
import { naturezaDaDespesa } from '@/utils/natureza-da-despesa'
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
    it('R$ 25 de juros e R$ 10 de multa na parcela de R$ 1.000 vencida: a rota, com a parcela em R$ 1.000 e os dois à parte, na data e na forma da baixa', () => {
        expect(planoDoPagamento(parcela, BAIXA, { juros: 25, multa: 10 })).toEqual({ caminho: 'COM_ACRESCIMOS', corpo: {
            contaId: PARCELA, pagoEm: '2026-03-20', forma: 'PIX', valor: 1000, vencimento: null, juros: 25, multa: 10 } })
        // só um dos dois: o outro vai nulo, nunca zero
        expect(planoDoPagamento(parcela, BAIXA, { juros: 25 })).toMatchObject({ corpo: { juros: 25, multa: null } })
        expect(planoDoPagamento(parcela, BAIXA, { multa: 10, juros: '' })).toMatchObject({ corpo: { juros: null, multa: 10 } })
        // o vencimento só vai quando a tela reagenda; nunca recebe a data do pagamento
        expect(planoDoPagamento(parcela, { ...BAIXA, reagendar: { para: '2026-03-12' } }, { juros: 25 })).toMatchObject({ corpo: { vencimento: '2026-03-12' } })
    })

    it('juros e multa vazios ou zero: nenhum lançamento — o UPDATE de sempre, igual ao de antes', () => {
        for (const vazio of [null, undefined, '', 0, -1, Number.NaN]) {
            expect(planoDoPagamento(parcela, BAIXA, { juros: vazio, multa: vazio })).toEqual({ caminho: 'DIRETO', payload: montarPayloadDaBaixa(BAIXA) })
        }
        expect(planoDoPagamento(parcela, BAIXA, {})).toEqual({ caminho: 'DIRETO', payload: montarPayloadDaBaixa(BAIXA) })
        expect(valorInformado(0)).toBeNull()
        expect(valorInformado('')).toBeNull()
        expect(valorInformado(25)).toBe(25)
        expect(valorInformado(12.345)).toBe(12.35)
    })

    it('a receita, a conta que já é juros ou multa, o espelho de estorno, a inativa e a estornada não recebem acréscimos', () => {
        expect(aceitaAcrescimos(parcela)).toBe(true)
        for (const c of [{ ...parcela, type: 'INCOME' }, { ...parcela, origin_type: ORIGEM_DOS_JUROS }, { ...parcela, origin_type: ORIGEM_DA_MULTA },
            { ...parcela, origin_type: 'ESTORNO' }, { ...parcela, is_active: false }, { ...parcela, reversed_at: '2026-03-25' }]) {
            expect(aceitaAcrescimos(c)).toBe(false)
            expect(planoDoPagamento(c, BAIXA, { juros: 25, multa: 10 }).caminho).toBe('DIRETO')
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
    const ok = { contaId: PARCELA, pagoEm: '2026-03-20', forma: 'PIX', valor: 1000, vencimento: null as string | null, juros: 25 as number | null, multa: 10 as number | null }
    it('aceita o corpo da tela; centavos como 1,10 passam; um dos dois pode faltar', () => {
        expect(validarPedidoDosAcrescimos(ok, '2026-12-29')).toEqual({ valor: ok })
        expect(validarPedidoDosAcrescimos({ ...ok, juros: 1.1 }, '2026-12-29')).toEqual({ valor: { ...ok, juros: 1.1 } })
        expect(validarPedidoDosAcrescimos({ ...ok, juros: null }, '2026-12-29')).toEqual({ valor: { ...ok, juros: null } })
    })
    it('campo a mais (o tenant), os dois vazios, zero, meio centavo, data no futuro e forma fora do banco são recusados', () => {
        expect(validarPedidoDosAcrescimos({ ...ok, tenant_id: T }, '2026-12-29')).toEqual({ erro: 'Campo não aceito: tenant_id.' })
        expect(validarPedidoDosAcrescimos({ ...ok, juros: null, multa: null }, '2026-12-29')).toEqual({ erro: 'Informe os juros, a multa ou os dois. Sem nenhum, o pagamento não passa por aqui.' })
        for (const v of [0, -5, 1.005, '25']) {
            expect(validarPedidoDosAcrescimos({ ...ok, juros: v }, '2026-12-29')).toHaveProperty('erro')
            expect(validarPedidoDosAcrescimos({ ...ok, multa: v }, '2026-12-29')).toHaveProperty('erro')
        }
        expect(validarPedidoDosAcrescimos({ ...ok, pagoEm: '2026-12-30' }, '2026-12-29')).toEqual({
            erro: 'A data do pagamento (2026-12-30) está no futuro: juros e multa por atraso se lançam no pagamento que já aconteceu.' })
        expect(validarPedidoDosAcrescimos({ ...ok, forma: 'CRIPTO' }, '2026-12-29')).toEqual({ erro: 'Forma de pagamento inválida.' })
    })
})

describe('as categorias: Juros (a que já existia) e Multa por atraso (nova), na despesa financeira, em todas as listas', () => {
    it('o catálogo, a migração e as descrições dizem o mesmo', () => {
        expect(CASHIER_CATEGORY.EXPENSE.JUROS).toMatchObject({ value: CATEGORIA_DOS_JUROS, group: GRUPO_DOS_ACRESCIMOS })
        expect(CASHIER_CATEGORY.EXPENSE.MULTA_POR_ATRASO).toMatchObject({ key: 'MULTA_POR_ATRASO', value: 'Multa por atraso', group: GRUPO_DOS_ACRESCIMOS })
        expect(MIGRACAO).toContain(`'${ORIGEM_DOS_JUROS}', p_conta, v_conta.contact_id, '${GRUPO_DOS_ACRESCIMOS}', '${CATEGORIA_DOS_JUROS}', 'ONCE'`)
        expect(MIGRACAO).toContain(`'${ORIGEM_DA_MULTA}', p_conta, v_conta.contact_id, '${GRUPO_DOS_ACRESCIMOS}', '${CATEGORIA_DA_MULTA}', 'ONCE'`)
        expect(MIGRACAO).toContain(`'${PREFIXO_DOS_JUROS}' || v_origem`)
        expect(MIGRACAO).toContain(`'${PREFIXO_DA_MULTA}' || v_origem`)
    })

    it('a multa nas listas por regime, nos blocos de configuração, nas chaves de cálculo e na natureza (sem crédito), ao lado dos juros', () => {
        for (const lista of [CATEGORY_GROUP_MAP, SN_CATEGORY_GROUP_MAP]) {
            expect(lista).toContainEqual({ category: CATEGORIA_DA_MULTA, group: GRUPO_DOS_ACRESCIMOS })
        }
        for (const bloco of [BLOCK_DESPESAS_FINANCEIRAS, BLOCK_DESPESAS_FINANCEIRAS_SN]) {
            expect(bloco).toContainEqual({ key: 'MULTA_POR_ATRASO', label: CATEGORIA_DA_MULTA, expense_group: GRUPO_DOS_ACRESCIMOS })
        }
        expect(CATEGORIES_BASE_CALCULO.DESPESAS_FINANCEIRAS).toHaveProperty('MULTA_POR_ATRASO', 'MULTA_POR_ATRASO')
        expect(CATEGORIES_SUBCATEGORIES.DESPESAS_FINANCEIRAS).toHaveProperty('MULTA_POR_ATRASO', 'MULTA_POR_ATRASO')
        const financeiras = (g: Array<{ label: string; options: Array<{ label: string; value: string }> }>) =>
            g.find((x) => x.label.includes('Despesas Financeiras'))?.options.map((o) => o.label) ?? []
        for (const regime of ['LUCRO_REAL', 'SIMPLES_HIBRIDO', 'LUCRO_PRESUMIDO', 'LUCRO_PRESUMIDO_RET', 'SIMPLES_NACIONAL', 'MEI', null]) {
            expect(getGroupForCategoryByRegime(regime, CATEGORIA_DA_MULTA)).toBe(GRUPO_DOS_ACRESCIMOS)
            expect(financeiras(getExpenseCategoryOptionsForRegime(regime))).toContain(CATEGORIA_DA_MULTA)
            expect(financeiras(opcoesDoCaixa(regime) as never)).toContain(CATEGORIA_DA_MULTA)
        }
        expect(naturezaDaDespesa(CATEGORIA_DA_MULTA, GRUPO_DOS_ACRESCIMOS)).toEqual(naturezaDaDespesa(CATEGORIA_DOS_JUROS, GRUPO_DOS_ACRESCIMOS))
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
            return Promise.resolve({ data: { conta_id: args.p_conta, juros_id: 'j', juros: args.p_juros, multa_id: 'm', multa: args.p_multa, pago_em: args.p_pago_em } as Linha | null, error: null as Linha | null })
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
const pagamentoComAcrescimos = require('@/pages/api/cash-entries/pagamento-com-acrescimos').default as Rota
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

describe('POST /api/cash-entries/pagamento-com-acrescimos', () => {
    const corpo = { contaId: PARCELA, pagoEm: '2026-03-20', forma: 'PIX', valor: 1000, vencimento: null as string | null, juros: 25, multa: 10 }

    it('vai à função com o tenant e o autor da sessão, a parcela em R$ 1.000, os juros em R$ 25 e a multa em R$ 10', async () => {
        const r = await chamar(pagamentoComAcrescimos, 'POST', corpo)
        expect(r.status).toBe(200)
        expect(estado.rpcs).toEqual([{ nome: 'registrar_pagamento_com_acrescimos', args: {
            p_tenant: T, p_por: 'u', p_conta: PARCELA, p_pago_em: '2026-03-20', p_forma: 'PIX', p_valor: 1000, p_vencimento: null, p_juros: 25, p_multa: 10 } }])
    })

    it('a recusa nomeada da função volta 409; sem a migração, 409 com o aviso; corpo inválido, 400 sem ir ao banco', async () => {
        estado.rpcErro = { code: '23505', message: 'acrescimos por atraso: a conta x ja tem juros lancados (R$ 25 pagos em 2026-03-20).' }
        expect(await chamar(pagamentoComAcrescimos, 'POST', corpo)).toEqual({ status: 409, corpo: { error: 'acrescimos por atraso: a conta x ja tem juros lancados (R$ 25 pagos em 2026-03-20).' } })
        estado.rpcErro = { code: 'PGRST202', message: 'Could not find the function' }
        expect(await chamar(pagamentoComAcrescimos, 'POST', corpo)).toEqual({ status: 409, corpo: { error: AVISO_ACRESCIMOS_SEM_ESTRUTURA } })
        estado.rpcs = []; estado.rpcErro = null
        expect((await chamar(pagamentoComAcrescimos, 'POST', { ...corpo, juros: null, multa: null })).status).toBe(400)
        expect(estado.rpcs).toEqual([])
    })

    it('sem permissão de editar o Fluxo de Caixa: 403; sem login: 401; GET: 405 — e nada vai à função', async () => {
        estado.podeEditar = false
        expect((await chamar(pagamentoComAcrescimos, 'POST', corpo)).status).toBe(403)
        estado.chamador = null
        expect((await chamar(pagamentoComAcrescimos, 'POST', corpo)).status).toBe(401)
        expect((await chamar(pagamentoComAcrescimos, 'GET')).status).toBe(405)
        expect(estado.rpcs).toEqual([])
    })
})

describe('juros e multa não geram crédito: a conta deles não recebe documento na seção Créditos', () => {
    it.each([ORIGEM_DOS_JUROS, ORIGEM_DA_MULTA])('a NFS-e vinculada à conta de %s é recusada com o nome, antes da função', async (origem) => {
        estado.db.cash_entries = [{ id: PARCELA, tenant_id: T, type: 'EXPENSE', origin_type: origem }]
        const r = await chamar(documento, 'POST', { contaId: PARCELA, documento: { origem: 'MANUAL', tipo: 'NFSE', numero: '9', serie: null, emitenteCnpj: '66666666000191',
            emitenteNome: 'Banco Ficticio', emitidaEm: '2026-03-20', dataEntrada: '2026-03-20', destinacao: 'USO_CONSUMO', creditos: { CBS: 1 } } })
        expect(r).toEqual({ status: 409, corpo: { error: RECUSA_ACRESCIMO_NA_SECAO_CREDITOS } })
        expect(estado.rpcs).toEqual([])
    })
})

// ── os acréscimos na DRE, na Análise Financeira e no Hub ─────────────────────────────────────────────────────────────────────────────────────

const N = null as number | null
const linhaDeCaixa = (x: Linha): Linha => ({ type: 'EXPENSE', is_active: true, description: null, category: null, payment_method: 'PIX', anticipated_amount: N,
    valor_icms: N, valor_pis: N, valor_cofins: N, valor_ipi: N, valor_cbs: N, valor_ibs: N, ...x })
const acrescimo = (origem: string, categoria: string, prefixo: string, valor: number) => linhaDeCaixa({ amount: valor, due_date: '2026-03-20', paid_date: '2026-03-20',
    expense_group: GRUPO_DOS_ACRESCIMOS, expense_category: categoria, origin_type: origem, origin_id: PARCELA,
    description: `${prefixo}NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda`, valor_icms: 0, valor_pis: 0, valor_cofins: 0, valor_ipi: 0, valor_cbs: 0, valor_ibs: 0 })
/** A parcela baixada e os acréscimos COMO A FUNÇÃO OS GRAVA (o harness, caso 1: a parcela segue R$ 1.000; Juros R$ 25 e Multa por atraso R$ 10 em 20/03). */
const CAIXA = [
    linhaDeCaixa({ type: 'INCOME', amount: 10000, due_date: '2026-03-01', paid_date: '2026-03-01', expense_group: null, expense_category: 'RECEITA_VENDAS' }),
    linhaDeCaixa({ id: PARCELA, amount: 1000, due_date: '2026-03-10', paid_date: '2026-03-20', expense_group: 'CUSTO_PRODUTOS', expense_category: 'Matéria Prima - Base dos produtos',
        origin_type: 'ESTOQUE_NOTA', description: 'NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda' }),
    acrescimo(ORIGEM_DOS_JUROS, CATEGORIA_DOS_JUROS, PREFIXO_DOS_JUROS, 25),
    acrescimo(ORIGEM_DA_MULTA, CATEGORIA_DA_MULTA, PREFIXO_DA_MULTA, 10),
]
const SEM_ACRESCIMOS = CAIXA.filter((e) => e.origin_type !== ORIGEM_DOS_JUROS && e.origin_type !== ORIGEM_DA_MULTA)

describe('os juros e a multa na despesa financeira', () => {
    it('a DRE do ano: R$ 25 em Juros e R$ 10 em Multa por atraso, na despesa financeira, em março; a parcela segue R$ 1.000 na categoria dela', () => {
        const dre = processYearEntries(CAIXA, 2026, 'LUCRO_REAL')
        const da = (c: string) => dre.expenseData.find((l) => l.category === c) as unknown as Record<string, unknown> | undefined
        expect([da(CATEGORIA_DOS_JUROS)?.expenseGroup, da(CATEGORIA_DOS_JUROS)?.mar]).toEqual([GRUPO_DOS_ACRESCIMOS, 25])
        expect([da(CATEGORIA_DA_MULTA)?.expenseGroup, da(CATEGORIA_DA_MULTA)?.mar]).toEqual([GRUPO_DOS_ACRESCIMOS, 10])
        expect(da('Matéria Prima - Base dos produtos')?.mar).toBe(1000)
        const sem = processYearEntries(SEM_ACRESCIMOS, 2026, 'LUCRO_REAL').expenseData
        expect(sem.find((l) => l.category === CATEGORIA_DOS_JUROS || l.category === CATEGORIA_DA_MULTA)).toBeUndefined()
    })

    it('a Análise Financeira: Despesas Financeiras de março R$ 35', () => {
        const valor = (rows: ReturnType<typeof buildDre>, k: string) => rows.find((r) => r.key === k)?.values
        const com = buildDre(aggregateEntries(CAIXA as unknown as Parameters<typeof aggregateEntries>[0]), 'LUCRO_REAL', 'INDUSTRIALIZACAO')
        const sem = buildDre(aggregateEntries(SEM_ACRESCIMOS as unknown as Parameters<typeof aggregateEntries>[0]), 'LUCRO_REAL', 'INDUSTRIALIZACAO')
        expect(valor(com, 'desp_financeira')?.mar).toBe(35)
        expect(valor(sem, 'desp_financeira')?.mar ?? 0).toBe(0)
    })

    it('o Hub: R$ 35 no grupo Despesas Financeiras (Juros 25 + Multa por atraso 10), e é a regra que já existe que os leva ao percentual do preço', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-05-15T12:00:00'))
        try {
            const cliente = (caixa: unknown[]): ClienteDoHub => {
                const tabelas: Record<string, unknown[]> = { tenant_settings: [{ tax_regime: 'LUCRO_REAL', calc_type: 'INDUSTRIALIZACAO' }], cash_entries: caixa, tenant_expense_config: [] }
                return { from: (tab: string) => {
                    const linhas = tabelas[tab] ?? []
                    const e: Record<string, unknown> = {}
                    for (const m of ['select', 'eq', 'lte', 'gte', 'lt', 'order']) e[m] = () => e
                    e.maybeSingle = async () => ({ data: linhas[0] ?? null, error: null as unknown })
                    e.then = (ok: (v: unknown) => unknown, erro?: (x: unknown) => unknown) => Promise.resolve({ data: linhas, error: null as unknown }).then(ok, erro)
                    return e
                } } as unknown as ClienteDoHub
            }
            const com = await calculateHubData('t', cliente(CAIXA))
            const sem = await calculateHubData('t', cliente(SEM_ACRESCIMOS))
            const fin = (h: typeof com) => h.rows.find((r) => r.group === GRUPO_DOS_ACRESCIMOS)
            expect(fin(com)?.values['2026-03']).toBe(35)
            expect(fin(sem)?.values['2026-03'] ?? 0).toBe(0)
            expect(extractStructurePercents(com).financial_expense_percent).toBeGreaterThan(extractStructurePercents(sem).financial_expense_percent)
        } finally { jest.useRealTimers() }
    })
})
