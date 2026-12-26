/**
 * OS RELATÓRIOS I.A. ABERTOS PELOS PEDIDOS (dono do produto, 26/12/2026): "Esses relatórios estão dentro do menu, não precisa do agente
 * orçamentista [...] São exatamente esses relatórios, gerados antes da precificação, que serão usados nos relatórios do pedido. É o mesmo."
 *
 * As quatro rotas de leitura (materiais, corte, barras do pedido e o agrupado) aceitam quem vê os Pedidos (`orders`) ou o PCP (`pcp`) sem o
 * orçamentista — mas só para orçamento do tenant numa obra efetivada dele. Sem nenhum dos módulos, a recusa de antes. O banco fingido devolve só as
 * linhas que casam com os filtros, e a leitura do relatório é fingida (o que se prova aqui é quem entra).
 */
import type { NextApiRequest, NextApiResponse } from 'next'

type Linha = Record<string, unknown>
const T = 'tenant-da-conta'
const OUTRO = 'tenant-de-outra-conta'
const O24 = '24242424-2424-4424-8424-242424242424'
const O25 = '25252525-2525-4525-8525-252525252525'
const OX = '99999999-9999-4999-8999-999999999999'
const estado = {
    db: {} as Record<string, Linha[]>,
    erros: {} as Record<string, { code: string; message: string }>,
    chamador: null as Linha | null,
}
function cliente() {
    return {
        from: (tabela: string) => {
            const filtros: Array<[string, string, unknown]> = []
            const q: Record<string, unknown> = {}
            const rodar = () => {
                if (estado.erros[tabela]) return Promise.resolve({ data: null, error: estado.erros[tabela] })
                const casa = (l: Linha) => filtros.every(([tipo, c, v]) =>
                    tipo === 'in' ? (v as unknown[]).includes(l[c]) : tipo === 'is' ? l[c] == v : tipo === 'not-is' ? l[c] != null : l[c] === v)
                return Promise.resolve({ data: (estado.db[tabela] ?? []).filter(casa), error: null })
            }
            q.select = () => q
            q.eq = (c: string, v: unknown) => { filtros.push(['eq', c, v]); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push(['in', c, v]); return q }
            q.is = (c: string, v: unknown) => { filtros.push(['is', c, v]); return q }
            q.not = (c: string) => { filtros.push(['not-is', c, null]); return q }
            q.maybeSingle = () => rodar().then((r) => ({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error }))
            q.single = q.maybeSingle
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => rodar().then(ok, erro)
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
const lidos: Array<[string, unknown]> = []
jest.mock('@/lib/atendimentos-ia/relatorio-de-materiais-servidor', () => ({ lerRelatorioDeMateriais: async (t: string, id: string): Promise<unknown> => { lidos.push(['materiais', [t, id]]); return { categorias: [] } } }))
jest.mock('@/lib/atendimentos-ia/relatorio-de-corte-servidor', () => ({ lerRelatorioDeCorte: async (t: string, id: string): Promise<unknown> => { lidos.push(['corte', [t, id]]); return { categorias: [] } } }))
jest.mock('@/lib/atendimentos-ia/barras-do-pedido-servidor', () => ({ lerBarrasDoPedido: async (t: string, id: string): Promise<unknown> => { lidos.push(['barras', [t, id]]); return { perfis: [] } } }))
jest.mock('@/lib/atendimentos-ia/relatorios-agrupados-servidor', () => ({
    ...jest.requireActual('@/lib/atendimentos-ia/relatorios-agrupados-servidor'),
    cabecalhoDoAgrupado: async (t: string, ids: string[]) => { lidos.push(['agrupado', [t, ids]]); return { familia: 'PVC', familia_rotulo: 'PVC Wolff', orcamentos: [] as unknown[] } },
    lerRelatorioAgrupado: async (): Promise<unknown> => ({ categorias: [] as unknown[] }),
}))

/* eslint-disable @typescript-eslint/no-require-imports */
type Rota = (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const rotaDosMateriais = require('@/pages/api/atendimentos-ia/orcamentos/[id]/relatorio-de-materiais').default as Rota
const rotaDoCorte = require('@/pages/api/atendimentos-ia/orcamentos/[id]/relatorio-de-corte').default as Rota
const rotaDasBarras = require('@/pages/api/atendimentos-ia/orcamentos/[id]/barras-do-pedido').default as Rota
const rotaDoAgrupado = require('@/pages/api/atendimentos-ia/relatorios-agrupados').default as Rota
const { orcamentosEmObrasDoTenant, FRASE_DO_ORCAMENTO_FORA_DAS_OBRAS } = require('@/lib/atendimentos-ia/acesso-pelos-pedidos') as typeof import('@/lib/atendimentos-ia/acesso-pelos-pedidos')
/* eslint-enable @typescript-eslint/no-require-imports */

function chamar(rota: Rota, query: Linha) {
    const r = { status: 0, corpo: undefined as unknown as Record<string, unknown> }
    const res = { status(c: number) { r.status = c; return res }, json(b: Record<string, unknown>) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    return rota({ method: 'GET', query, headers: {} } as unknown as NextApiRequest, res).then(() => r)
}
const so = (modulo: string) => { estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: modulo, can_view: true, can_edit: false }] }

beforeEach(() => {
    lidos.length = 0
    estado.erros = {}
    estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
    estado.db = {
        user_module_permissions: [],
        // a seção do orçamentista DESLIGADA: quem entra pelos Pedidos não depende dela
        orcamentista_config: [{ tenant_id: T, ativo: false }],
        orcamentista_orcamento: [
            { id: O24, tenant_id: T, numero: 24, deleted_at: null }, { id: O25, tenant_id: T, numero: 25, deleted_at: null },
            { id: OX, tenant_id: OUTRO, numero: 24, deleted_at: null },
        ],
        products: [{ id: 'p24', tenant_id: T, code: 'IA-24' }, { id: 'p25', tenant_id: T, code: 'IA-25' }, { id: 'pX', tenant_id: OUTRO, code: 'IA-24' }],
        sale_items: [{ sale_id: 'v1', product_id: 'p24' }, { sale_id: 'v2', product_id: 'p25' }, { sale_id: 'vX', product_id: 'pX' }],
        sales: [
            { id: 'v1', tenant_id: T, status: 'COMPLETED', is_active: true, budget_id: 'b1' },
            // a venda do 25 ainda não foi efetivada: o 25 não está numa obra
            { id: 'v2', tenant_id: T, status: 'PENDING', is_active: true, budget_id: 'b2' },
            { id: 'vX', tenant_id: OUTRO, status: 'COMPLETED', is_active: true, budget_id: 'bX' },
        ],
    }
})

describe('quem vê os Pedidos (orders) ou o PCP abre o PDF do orçamento numa obra do tenant, sem o orçamentista', () => {
    it('só com orders: as três rotas do orçamento leem o relatório do tenant dele; só com pcp, também', async () => {
        so('orders')
        for (const [rota, nome] of [[rotaDosMateriais, 'materiais'], [rotaDoCorte, 'corte'], [rotaDasBarras, 'barras']] as const) {
            const r = await chamar(rota, { id: O24 })
            expect(r.status).toBe(200)
            expect(lidos.at(-1)).toEqual([nome, [T, O24]])
        }
        so('pcp')
        expect((await chamar(rotaDasBarras, { id: O24 })).status).toBe(200)
    })
    it('o orçamento de OUTRO tenant: 404 sem ler nada, com a frase que não diz de quem é', async () => {
        so('orders')
        const r = await chamar(rotaDosMateriais, { id: OX })
        expect([r.status, r.corpo.error]).toEqual([404, FRASE_DO_ORCAMENTO_FORA_DAS_OBRAS])
        expect(lidos).toEqual([])
    })
    it('o orçamento do tenant que não está numa obra efetivada: 404 sem ler', async () => {
        so('orders')
        expect((await chamar(rotaDoCorte, { id: O25 })).status).toBe(404)
        expect(lidos).toEqual([])
    })
    it('sem orders, pcp nem orçamentista: a recusa de antes (a seção desligada é 404; ligada, 403), sem ler', async () => {
        so('stock')
        expect((await chamar(rotaDosMateriais, { id: O24 })).status).toBe(404)
        estado.db.orcamentista_config = [{ tenant_id: T, ativo: true }]
        const r = await chamar(rotaDosMateriais, { id: O24 })
        expect([r.status, r.corpo.error]).toEqual([403, 'Sem permissão para esta ação no Orçamentista.'])
        expect(lidos).toEqual([])
    })
    it('quem vê o orçamentista (seção ligada) segue lendo como antes, sem a conferência da obra', async () => {
        so('orcamentista')
        estado.db.orcamentista_config = [{ tenant_id: T, ativo: true }]
        expect((await chamar(rotaDosMateriais, { id: O25 })).status).toBe(200)
    })
    it('com orders e o orçamentista, mas a seção desligada: vale a conferência da obra', async () => {
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'orders', can_view: true }, { user_id: 'u', tenant_id: T, module: 'orcamentista', can_view: true }]
        expect((await chamar(rotaDosMateriais, { id: O24 })).status).toBe(200)
        expect((await chamar(rotaDosMateriais, { id: O25 })).status).toBe(404)
    })
    it('o agrupado: todos os ids em obras do tenant; um só de fora recusa o conjunto', async () => {
        so('orders')
        estado.db.sales[1].status = 'COMPLETED'
        let r = await chamar(rotaDoAgrupado, { aba: 'barras', ids: `${O24},${O25}` })
        expect(r.status).toBe(200)
        expect(lidos.at(-1)).toEqual(['agrupado', [T, [O24, O25]]])
        lidos.length = 0
        r = await chamar(rotaDoAgrupado, { aba: 'barras', ids: `${O24},${OX}` })
        expect(r.status).toBe(404)
        expect(lidos).toEqual([])
    })
    it('a leitura do elo que falha: 502 nomeado, nunca 200', async () => {
        so('orders')
        estado.erros.sale_items = { code: '08006', message: 'conexão' }
        const r = await chamar(rotaDosMateriais, { id: O24 })
        expect(r.status).toBe(502)
        expect(lidos).toEqual([])
    })
})

describe('orcamentosEmObrasDoTenant', () => {
    it('lista vazia, id inválido, apagado, sem produto, sem item ou venda de outro tenant: falso', async () => {
        expect(await orcamentosEmObrasDoTenant(T, [])).toBe(false)
        expect(await orcamentosEmObrasDoTenant(T, ['x'])).toBe(false)
        expect(await orcamentosEmObrasDoTenant(T, [O24])).toBe(true)
        estado.db.orcamentista_orcamento[0].deleted_at = '2026-12-01'
        expect(await orcamentosEmObrasDoTenant(T, [O24])).toBe(false)
        estado.db.orcamentista_orcamento[0].deleted_at = null
        estado.db.products[0].tenant_id = OUTRO
        expect(await orcamentosEmObrasDoTenant(T, [O24])).toBe(false)
        estado.db.products[0].tenant_id = T
        estado.db.sale_items = []
        expect(await orcamentosEmObrasDoTenant(T, [O24])).toBe(false)
        estado.db.sale_items = [{ sale_id: 'vX', product_id: 'p24' }]
        expect(await orcamentosEmObrasDoTenant(T, [O24])).toBe(false)
    })
    it('a venda inativa ou sem orçamento não é obra; o id repetido conta uma vez', async () => {
        expect(await orcamentosEmObrasDoTenant(T, [O24, O24])).toBe(true)
        // os dois do tenant, um em obra e o outro não (a venda do 25 não foi efetivada): o conjunto é recusado
        expect(await orcamentosEmObrasDoTenant(T, [O24, O25])).toBe(false)
        estado.db.sales[0].is_active = false
        expect(await orcamentosEmObrasDoTenant(T, [O24])).toBe(false)
        estado.db.sales[0].is_active = true
        estado.db.sales[0].budget_id = null
        expect(await orcamentosEmObrasDoTenant(T, [O24])).toBe(false)
    })
})
