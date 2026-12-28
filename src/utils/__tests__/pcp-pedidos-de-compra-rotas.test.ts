/**
 * AS ROTAS DOS PEDIDOS DE COMPRA (dono do produto, 24/12/2026): GET e PUT /api/compras/pedidos e GET /api/compras/pedidos/materiais. Login, o
 * módulo `orders`, o tenant em toda leitura e gravação, a obra conferida antes de gravar, a validação, e a DEGRADAÇÃO sem a migração
 * 20261224000002 (os pedidos em aberto com o aviso; a ação é 409, nunca 500). O banco fingido devolve só as linhas que casam com os filtros.
 */
import type { NextApiRequest, NextApiResponse } from 'next'

type Linha = Record<string, unknown>
const T = 'tenant-da-conta'
const OUTRO = 'tenant-de-outra-conta'
const V1 = '11111111-1111-4111-8111-111111111111'
const V9 = '99999999-9999-4999-8999-999999999999'
const estado = {
    db: {} as Record<string, Linha[]>,
    erros: {} as Record<string, { code: string; message: string }>,
    consultas: [] as Array<{ tabela: string; filtros: Array<[string, string, unknown]> }>,
    upserts: [] as Array<{ tabela: string; linhas: Linha; opcoes: unknown }>,
    chamador: { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false } as Linha | null,
}

function cliente() {
    return {
        // o estoque (20261228000001): sem as funções, a finalização segue como antes (o banco fingido não as tem — PGRST202)
        rpc: () => Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }),
        from: (tabela: string) => {
            const filtros: Array<[string, string, unknown]> = []
            const q: Record<string, unknown> = {}
            const rodar = () => {
                estado.consultas.push({ tabela, filtros: [...filtros] })
                if (estado.erros[tabela]) return Promise.resolve({ data: null, error: estado.erros[tabela] })
                const casa = (l: Linha) => filtros.every(([tipo, c, v]) =>
                    tipo === 'in' ? (v as unknown[]).includes(l[c]) : tipo === 'is' ? l[c] == v : tipo === 'not-is' ? l[c] != null : l[c] === v)
                return Promise.resolve({ data: (estado.db[tabela] ?? []).filter(casa), error: null })
            }
            q.select = () => q
            q.order = () => q
            q.range = () => q
            q.eq = (c: string, v: unknown) => { filtros.push(['eq', c, v]); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push(['in', c, v]); return q }
            q.is = (c: string, v: unknown) => { filtros.push(['is', c, v]); return q }
            q.not = (c: string) => { filtros.push(['not-is', c, null]); return q }
            q.single = () => rodar().then((r) => ({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error }))
            q.maybeSingle = q.single
            q.upsert = (linhas: Linha, opcoes: { onConflict?: string }) => {
                estado.upserts.push({ tabela, linhas, opcoes })
                const erro = estado.erros[`upsert:${tabela}`] ?? null
                // o banco fingido GRAVA de verdade (pela chave do onConflict): o leitor seguinte vê o que a ação gravou
                if (!erro && opcoes?.onConflict) {
                    const chaves = opcoes.onConflict.split(',')
                    const tab = (estado.db[tabela] ??= [])
                    const i = tab.findIndex((l) => chaves.every((k) => l[k] === linhas[k]))
                    if (i >= 0) tab[i] = { ...tab[i], ...linhas }; else tab.push({ ...(tabela === 'pcp_pedido_de_compra' ? { status: 'ABERTO' } : {}), ...linhas }) // o DEFAULT 'ABERTO' da coluna
                }
                return Promise.resolve({ error: erro })
            }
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
const relatorio = jest.fn()
jest.mock('@/lib/atendimentos-ia/relatorio-de-materiais-servidor', () => ({ lerRelatorioDeMateriais: (...a: unknown[]) => relatorio(...a),
    coletarMateriais: async (): Promise<unknown> => ({ itens: [], itensSemCalculo: [], materiais: [], linhas: [] }) }))
jest.mock('@/lib/atendimentos-ia/barras-do-pedido-servidor', () => ({ coletarBarras: async (): Promise<unknown> => ({ calculados: [], itensSemCalculo: [], itensSemPecas: [], pecas: [] }) }))
jest.mock('@/utils/pcp/datas-do-pcp', () => ({ ...jest.requireActual('@/utils/pcp/datas-do-pcp'), hojeEmSaoPaulo: () => '2026-12-24' }))

/* eslint-disable @typescript-eslint/no-require-imports */
const rota = require('@/pages/api/compras/pedidos').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const rotaDosMateriais = require('@/pages/api/compras/pedidos/materiais').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const rotaDoPcp = require('@/pages/api/producao/pcp').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const rotaDoFim = require('@/pages/api/producao/pcp/fim-da-producao').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const rotaDoAdicional = require('@/pages/api/compras/pedidos/adicional').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const rotaDeFinalizar = require('@/pages/api/producao/pcp/finalizar-producao').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
/* eslint-enable @typescript-eslint/no-require-imports */

function chamar(r0: typeof rota, method: string, body?: unknown, query: Linha = {}) {
    const r = { status: 0, corpo: undefined as unknown as Record<string, unknown> }
    const res = { status(c: number) { r.status = c; return res }, json(b: Record<string, unknown>) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    return r0({ method, query, headers: {}, body } as unknown as NextApiRequest, res).then(() => r)
}

const venda = (id: string, tenant: string, entrega: string | null, extra: Linha = {}) => ({
    id, tenant_id: tenant, sale_code: `VD-${id.slice(0, 2)}`, description: null as string | null, status: 'COMPLETED', is_active: true, budget_id: `b-${id}`,
    customer: { name: `Cliente ${id.slice(0, 2)}` }, budget: { id: `b-${id}`, tenant_id: tenant, delivery_forecast: entrega },
    sale_id: id,
    sale_items: [{ quantity: 1, description: null as string | null, products: { code: 'IA-24', name: '43-ALU — Cliente' } }], ...extra,
})

beforeEach(() => {
    estado.erros = {}
    estado.consultas = []
    estado.upserts = []
    relatorio.mockReset()
    estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
    estado.db = {
        orcamentista_categoria_catalogo: [{ chave: 'PERFIL', rotulo: 'Perfil', ordem: 1 }, { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6 }],
        orcamentista_mp_categoria: [{ tenant_id: T, categoria_chave: 'VIDRO' }, { tenant_id: T, categoria_chave: 'PERFIL' }],
        pcp_prazo_categoria: [{ tenant_id: T, categoria_chave: 'VIDRO', dias_compra_antes: 25, dias_recebimento_antes: 10, dias_preparo_antes: 5 }],
        sales: [venda(V1, T, '2027-01-25'), venda(V9, OUTRO, '2027-01-25')],
        pcp_pedido_de_compra: [
            { tenant_id: T, sale_id: V1, categoria_chave: 'VIDRO', status: 'COMPRADO', comprado_em: '2026-12-20', recebido_em: null },
            { tenant_id: OUTRO, sale_id: V9, categoria_chave: 'VIDRO', status: 'RECEBIDO', comprado_em: '2026-12-01', recebido_em: '2026-12-02' },
        ],
        sale_items: [
            { sale_id: V1, description: null, products: { code: 'IA-24', name: '43-ALU' } },
            { sale_id: V1, description: 'Instalação', products: null },
        ],
        orcamentista_orcamento: [{ id: 'o24', tenant_id: T, numero: 24, familia: 'ALUMINIO', nome: 'Ana — fachada', levantamento_id: null, deleted_at: null }, { id: 'oX', tenant_id: OUTRO, numero: 24, familia: 'X', deleted_at: null }],
        orcamentista_familia_catalogo: [{ chave: 'ALUMINIO', rotulo: 'Alumínio VEZA' }, { chave: 'PVC', rotulo: 'PVC Wolff' }],
    }
})

describe('GET /api/compras/pedidos', () => {
    // 26/12/2026: a agenda se chama PCP, e o módulo que a abre é o `pcp`
    it('sem login 401; outro método 405; o funcionário sem o módulo pcp 403; com ver, podeEditar falso', async () => {
        estado.chamador = null
        expect((await chamar(rota, 'GET')).status).toBe(401)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        expect((await chamar(rota, 'POST')).status).toBe(405)
        expect((await chamar(rota, 'GET')).status).toBe(403)
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: true }]
        expect((await chamar(rota, 'GET')).status).toBe(403)
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: false }]
        const r = await chamar(rota, 'GET')
        expect(r.status).toBe(200)
        expect(r.corpo.podeEditar).toBe(false)
    })
    it('um pedido por obra × categoria, da empresa; os limites do PCP; o registro da empresa dá o status (o de outra não)', async () => {
        const r = await chamar(rota, 'GET')
        expect(r.status).toBe(200)
        const pedidos = r.corpo.pedidos as Array<Record<string, unknown>>
        expect(pedidos.map((p) => p.chave)).toEqual([`${V1}/PERFIL`, `${V1}/VIDRO`])
        expect(pedidos[1]).toMatchObject({
            cliente: 'Cliente 11', entrega: '2027-01-25', fimProducao: '2027-01-18', status: 'COMPRADO', compradoEm: '2026-12-20', recebidoEm: null,
            limiteCompra: { estado: 'DATA', data: '2026-12-24', situacao: 'HOJE' }, limiteRecebimento: { estado: 'DATA', data: '2027-01-08', situacao: 'FUTURO' },
        })
        expect(pedidos[0]).toMatchObject({ status: 'ABERTO', limiteCompra: { estado: 'SEM_PRAZO' } })
        expect(r.corpo.estrutura).toEqual({ previsao: true, prazos: true, cotacao: true, pedidos: true, instalacao: true, fimManual: true, finalizacao: true })
        expect(r.corpo.avisos).toEqual([])
        expect(estado.consultas.filter((c) => c.tabela === 'pcp_pedido_de_compra').every((c) => c.filtros.some(([t, k, v]) => t === 'eq' && k === 'tenant_id' && v === T))).toBe(true)
    })
    it('SEM A MIGRAÇÃO: os pedidos em aberto, estrutura.pedidos falso e o aviso nomeado — 200, nunca 500; outra falha 502', async () => {
        estado.erros.pcp_pedido_de_compra = { code: 'PGRST205', message: "Could not find the table 'public.pcp_pedido_de_compra'" }
        let r = await chamar(rota, 'GET')
        expect(r.status).toBe(200)
        expect((r.corpo.pedidos as Array<{ status: string }>).map((p) => p.status)).toEqual(['ABERTO', 'ABERTO'])
        expect(r.corpo.estrutura).toEqual({ previsao: true, prazos: true, cotacao: true, pedidos: false, instalacao: true, fimManual: true, finalizacao: true })
        expect((r.corpo.avisos as string[])[0]).toContain('20261224000002')
        estado.erros.pcp_pedido_de_compra = { code: '57014', message: 'timeout' }
        r = await chamar(rota, 'GET')
        expect(r.status).toBe(502)
        expect(r.corpo.error).toBe('Falha ao ler pcp_pedido_de_compra')
    })
})

describe('PUT /api/compras/pedidos', () => {
    it('sem editar o pcp NEM os pedidos: 403, nada gravado; editar só os Pedidos (o pop-up do quadro, 26/12/2026) basta', async () => {
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        estado.db.user_module_permissions = [
            { user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: false }, { user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: false },
        ]
        const r403 = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'COMPRAR', data: '2026-12-24' })
        expect(r403.status).toBe(403)
        expect(r403.corpo.error).toBe('Sem permissão para marcar o material (editar o PCP ou os Pedidos).')
        expect(estado.upserts).toHaveLength(0)
        // 26/12/2026: "As ações Comprado/Recebido ficam dentro do pop-up" do quadro dos Pedidos (módulo orders)
        estado.db.user_module_permissions = [
            { user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: false }, { user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: true },
        ]
        expect((await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'COMPRAR', data: '2026-12-24' })).status).toBe(200)
        estado.db.user_module_permissions = [
            { user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: true }, { user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: false },
        ]
        expect((await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'REABRIR' })).status).toBe(200)
        expect(estado.upserts).toHaveLength(2)
    })
    it('COMPRAR grava no tenant do chamador, por (empresa, venda, categoria), com o autor', async () => {
        const r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'COMPRAR', data: '2026-12-23' })
        expect(r.status).toBe(200)
        expect(r.corpo.estado).toEqual({ status: 'COMPRADO', compradoEm: '2026-12-23', recebidoEm: null })
        expect(estado.upserts).toHaveLength(1)
        expect(estado.upserts[0].linhas).toMatchObject({ tenant_id: T, sale_id: V1, categoria_chave: 'PERFIL', status: 'COMPRADO', comprado_em: '2026-12-23', recebido_em: null, atualizado_por: 'u' })
        expect(estado.upserts[0].opcoes).toEqual({ onConflict: 'tenant_id,sale_id,categoria_chave' })
    })
    it('RECEBER parte do registro gravado (a compra de 20/12); antes da compra é recusa', async () => {
        let r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'VIDRO', acao: 'RECEBER', data: '2026-12-22' })
        expect(r.status).toBe(200)
        expect(estado.upserts[0].linhas).toMatchObject({ status: 'RECEBIDO', comprado_em: '2026-12-20', recebido_em: '2026-12-22' })
        r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'VIDRO', acao: 'RECEBER', data: '2026-12-19' })
        expect(r.status).toBe(400)
        expect(r.corpo.error).toBe('O recebimento não pode ser antes da compra.')
        r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'RECEBER', data: '2026-12-22' })
        expect(r.corpo.error).toBe('Registre a compra antes do recebimento.')
        expect(estado.upserts).toHaveLength(1)
    })
    it('a venda de OUTRA empresa é recusada sem gravar; o corpo com tenant é recusado; a data futura também', async () => {
        let r = await chamar(rota, 'PUT', { vendaId: V9, categoria: 'VIDRO', acao: 'REABRIR' })
        expect(r.status).toBe(400)
        expect(r.corpo.error).toBe('A venda não é uma obra efetivada desta empresa.')
        r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'VIDRO', acao: 'REABRIR', tenant_id: OUTRO })
        expect(r.corpo.error).toBe('Campo desconhecido "tenant_id".')
        r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR', data: '2026-12-25' })
        expect(r.corpo.error).toBe('A data em que foi comprado não pode ser depois de hoje.')
        expect(estado.upserts).toHaveLength(0)
    })
    it('SEM A MIGRAÇÃO: 409 com o aviso; a CHECK do banco: 400; outra falha: 502', async () => {
        estado.erros.pcp_pedido_de_compra = { code: '42P01', message: 'relation "pcp_pedido_de_compra" does not exist' }
        let r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'COMPRAR', data: '2026-12-23' })
        expect(r.status).toBe(409)
        expect(r.corpo.error).toContain('20261224000002')
        delete estado.erros.pcp_pedido_de_compra
        estado.erros['upsert:pcp_pedido_de_compra'] = { code: '23514', message: 'check' }
        r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'COMPRAR', data: '2026-12-23' })
        expect(r.status).toBe(400)
        estado.erros['upsert:pcp_pedido_de_compra'] = { code: '08006', message: 'conexão' }
        r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'COMPRAR', data: '2026-12-23' })
        expect(r.status).toBe(502)
    })
})

describe('GET /api/compras/pedidos/materiais', () => {
    const mat = (codigo: string) => ({ referencia: null as string | null, codigo, descricao: `peça ${codigo}`, unidade: 'm', quantidade: 2, custo_bruto: 1, custo_liquido: 1 })
    it('os materiais da obra na categoria, do orçamento I.A. da empresa; o item que não é precificação I.A. e o código sem categoria são nomeados', async () => {
        relatorio.mockResolvedValue({
            categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', materiais: [mat('SF92')], total: {} }, { chave: 'VIDRO', rotulo: 'Vidro', materiais: [mat('V4')], total: {} }],
            semCategoria: [{ ...mat('X1'), motivo: 'm' }], ambiguos: [],
        })
        const r = await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PERFIL' })
        expect(r.status).toBe(200)
        expect(relatorio).toHaveBeenCalledWith(T, 'o24')
        expect(relatorio).toHaveBeenCalledTimes(1)
        // 26/12/2026: cada material leva a FAMÍLIA do orçamento de onde veio, e o rótulo dela vem do catálogo de famílias
        expect(r.corpo).toEqual({
            materiais: [{ ...mat('SF92'), origem: 'IA-24', familia: 'ALUMINIO', produto: '43-ALU', parte: null }], itensSemCalculo: ['Instalação'], semCategoria: ['X1'],
            familias: [{ chave: 'ALUMINIO', rotulo: 'Alumínio VEZA' }],
            // 26/12/2026: a precificação com material na coluna, com o id (o PDF dos Relatórios I.A. abre por ele), o número e o nome do cabeçalho dele
            precificacoes: [{ orcamentoId: 'o24', origem: 'IA-24', numero: '24', cliente: 'Ana — fachada', familia: 'ALUMINIO' }],
        })
    })
    it('o número da precificação é o NÚMERO EXIBIDO dos Relatórios I.A. (levantamento-SIGLA); a leitura dele que falha cai no número próprio', async () => {
        relatorio.mockResolvedValue({ categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', materiais: [mat('SF92')], total: {} }], semCategoria: [], ambiguos: [] })
        estado.db.orcamentista_orcamento[0].levantamento_id = 'L7'
        estado.db.orcamentista_levantamento = [{ id: 'L7', tenant_id: T, numero: 43 }]
        estado.db.orcamentista_familia_catalogo = [{ chave: 'ALUMINIO', rotulo: 'Alumínio VEZA', sigla: 'ALU' }]
        let r = await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PERFIL' })
        expect((r.corpo.precificacoes as Array<{ numero: string }>).map((p) => p.numero)).toEqual(['43-ALU'])
        estado.erros.orcamentista_levantamento = { code: '08006', message: 'conexão' }
        r = await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PERFIL' })
        expect(r.status).toBe(200)
        expect((r.corpo.precificacoes as Array<{ numero: string }>).map((p) => p.numero)).toEqual(['24'])
    })
    it('o relatório abre das duas telas: ver o módulo pcp (a agenda) OU o orders (o quadro) basta; nenhum dos dois, 403', async () => {
        relatorio.mockResolvedValue({ categorias: [], semCategoria: [], ambiguos: [] })
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        for (const modulo of ['orders', 'pcp']) {
            estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: modulo, can_view: true, can_edit: false }]
            expect((await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PERFIL' })).status).toBe(200)
        }
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'stock', can_view: true, can_edit: true }]
        expect((await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PERFIL' })).status).toBe(403)
    })
    it('a venda de outra empresa: 404 sem ler relatório; venda ou categoria inválidas: 400; sem o módulo: 403', async () => {
        expect((await chamar(rotaDosMateriais, 'GET', undefined, { venda: V9, categoria: 'PERFIL' })).status).toBe(404)
        expect(relatorio).not.toHaveBeenCalled()
        expect((await chamar(rotaDosMateriais, 'GET', undefined, { venda: 'x', categoria: 'PERFIL' })).status).toBe(400)
        expect((await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'MADEIRA' })).status).toBe(400)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        expect((await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PERFIL' })).status).toBe(403)
    })
})

// 24/12/2026 (dono do produto): "o pedido vai ser efetivado, comprado, vai ter a confirmação de compra, e automaticamente o PCP já fica verde"
describe('o PCP e os Pedidos leem o MESMO estado', () => {
    type Celula = { chave: string; status: string; compradoEm: string | null; recebidoEm: string | null }
    const celulaNoPcp = async (chave: string) => ((await chamar(rotaDoPcp, 'GET')).corpo.pedidos as Celula[]).find((c) => c.chave === chave)
    it('Comprado e Recebido gravados em Pedidos aparecem na célula do PCP na leitura seguinte, sem ação no PCP; Reabrir volta', async () => {
        expect(await celulaNoPcp(`${V1}/PERFIL`)).toMatchObject({ status: 'ABERTO', compradoEm: null })
        expect((await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'COMPRAR', data: '2026-12-23' })).status).toBe(200)
        expect(await celulaNoPcp(`${V1}/PERFIL`)).toMatchObject({ status: 'COMPRADO', compradoEm: '2026-12-23', recebidoEm: null })
        expect((await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'RECEBER', data: '2026-12-24' })).status).toBe(200)
        expect(await celulaNoPcp(`${V1}/PERFIL`)).toMatchObject({ status: 'RECEBIDO', recebidoEm: '2026-12-24' })
        // e as duas rotas devolvem a mesma célula
        const doPedidos = ((await chamar(rota, 'GET')).corpo.pedidos as Celula[]).find((c) => c.chave === `${V1}/PERFIL`)
        expect(doPedidos).toEqual(await celulaNoPcp(`${V1}/PERFIL`))
        expect((await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PERFIL', acao: 'REABRIR' })).status).toBe(200)
        expect(await celulaNoPcp(`${V1}/PERFIL`)).toMatchObject({ status: 'ABERTO', compradoEm: null, recebidoEm: null })
    })
    // 26/12/2026: "Todas as categorias [...] devem estar presentes nessas colunas"; a que a obra não usa é "—" (dado medido, não suposição)
    it('a obra só com precificação I.A.: as categorias SEM material no relatório não se aplicam; com item que não é I.A., todas valem', async () => {
        relatorio.mockResolvedValue({ categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', materiais: [{ codigo: 'SF92' }], total: {} }, { chave: 'VIDRO', rotulo: 'Vidro', materiais: [], total: {} }], semCategoria: [], ambiguos: [] })
        estado.db.pcp_pedido_de_compra = []
        let r = await chamar(rotaDoPcp, 'GET')
        // com o item "Instalação" (sem lista de materiais), não se sabe: as duas se aplicam
        expect((r.corpo.obras as Array<{ categoriasComMaterial: unknown }>)[0].categoriasComMaterial).toBeNull()
        expect((r.corpo.pedidos as Array<{ chave: string; seAplica: boolean }>).map((c) => [c.chave, c.seAplica])).toEqual([[`${V1}/PERFIL`, true], [`${V1}/VIDRO`, true]])
        estado.db.sale_items = estado.db.sale_items.filter((i) => i.products)
        r = await chamar(rotaDoPcp, 'GET')
        expect((r.corpo.obras as Array<{ categoriasComMaterial: unknown }>)[0].categoriasComMaterial).toEqual(['PERFIL'])
        expect((r.corpo.pedidos as Array<{ chave: string; seAplica: boolean }>).map((c) => [c.chave, c.seAplica])).toEqual([[`${V1}/PERFIL`, true], [`${V1}/VIDRO`, false]])
        // o relatório que falha não inventa a lista: volta o "não se sabe"
        relatorio.mockRejectedValue(new Error('falhou'))
        r = await chamar(rotaDoPcp, 'GET')
        expect((r.corpo.obras as Array<{ categoriasComMaterial: unknown }>)[0].categoriasComMaterial).toBeNull()
    })
    it('o quadro (Pedidos) sem o módulo da agenda (PCP) lê o estado do mesmo jeito (a permissão só diz se a outra tela abre)', async () => {
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: false }]
        const r = await chamar(rotaDoPcp, 'GET')
        expect(r.status).toBe(200)
        expect(r.corpo.podeVerPcp).toBe(false)
        expect((r.corpo.pedidos as Celula[]).find((c) => c.chave === `${V1}/VIDRO`)).toMatchObject({ status: 'COMPRADO', compradoEm: '2026-12-20' })
    })
})

// 26/12/2026 (dono do produto): "a última linha vai informar a data de entrega da produção. E essa data pode ser alterada manualmente."
describe('o FIM DA PRODUÇÃO MANUAL: PUT /api/producao/pcp/fim-da-producao e a leitura', () => {
    const vidro = (corpo: Record<string, unknown>) => (corpo.pedidos as Array<Record<string, unknown>>).find((p) => p.chave === `${V1}/VIDRO`) as Record<string, unknown>
    it('a data manual substitui a calculada e os limites das compras da obra contam dela; nulo volta à calculada', async () => {
        // calculada: a obra seg 25/01 sem dias de instalação → o padrão de 5 dias úteis (19 a 25/01) → fim seg 18/01; Vidro compra 25 dias antes = 24/12, recebimento 10 = 08/01
        let g = await chamar(rotaDoPcp, 'GET')
        expect(vidro(g.corpo)).toMatchObject({ fimProducao: '2027-01-18', fimProducaoCalculado: '2027-01-18', fimProducaoManual: false, limiteCompra: { data: '2026-12-24' } })
        let r = await chamar(rotaDoFim, 'PUT', { vendaId: V1, data: '2027-01-10' })
        expect(r.status).toBe(200)
        expect(estado.upserts.at(-1)).toMatchObject({ tabela: 'pcp_obra', linhas: { tenant_id: T, sale_id: V1, fim_producao_manual: '2027-01-10', atualizado_por: 'u' }, opcoes: { onConflict: 'tenant_id,sale_id' } })
        g = await chamar(rotaDoPcp, 'GET')
        expect(vidro(g.corpo)).toMatchObject({
            fimProducao: '2027-01-10', fimProducaoCalculado: '2027-01-18', fimProducaoManual: true,
            limiteCompra: { data: '2026-12-16', situacao: 'VENCIDO' }, limiteRecebimento: { data: '2026-12-31' },
        })
        // a mesma obra na agenda do PCP (a outra rota, o mesmo leitor)
        const a = await chamar(rota, 'GET')
        expect(vidro(a.corpo)).toMatchObject({ fimProducao: '2027-01-10', limiteCompra: { data: '2026-12-16' } })
        r = await chamar(rotaDoFim, 'PUT', { vendaId: V1, data: null })
        expect(r.status).toBe(200)
        expect(estado.upserts.at(-1)?.linhas).toMatchObject({ fim_producao_manual: null })
        g = await chamar(rotaDoPcp, 'GET')
        expect(vidro(g.corpo)).toMatchObject({ fimProducao: '2027-01-18', fimProducaoManual: false, limiteCompra: { data: '2026-12-24' } })
        expect(estado.consultas.filter((c) => c.tabela === 'pcp_obra').every((c) => c.filtros.some(([t, k, v]) => t === 'eq' && k === 'tenant_id' && v === T))).toBe(true)
    })
    it('a data depois do término da instalação (a entrega) é recusada com a mensagem nomeada; no próprio dia vale', async () => {
        let r = await chamar(rotaDoFim, 'PUT', { vendaId: V1, data: '2027-01-26' })
        expect(r.status).toBe(400)
        expect(r.corpo.error).toBe('O fim da produção (26/01/2027) não pode cair depois da finalização da obra (25/01/2027).')
        expect(estado.upserts).toHaveLength(0)
        r = await chamar(rotaDoFim, 'PUT', { vendaId: V1, data: '2027-01-25' })
        expect(r.status).toBe(200)
    })
    it('login, método e o módulo orders (editar); a venda de outra empresa, o tenant no corpo e a data inválida recusados sem gravar', async () => {
        expect((await chamar(rotaDoFim, 'GET')).status).toBe(405)
        estado.chamador = null
        expect((await chamar(rotaDoFim, 'PUT', { vendaId: V1, data: '2027-01-10' })).status).toBe(401)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        estado.db.user_module_permissions = [
            { user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: true }, { user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: false },
        ]
        expect((await chamar(rotaDoFim, 'PUT', { vendaId: V1, data: '2027-01-10' })).status).toBe(403)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
        let r = await chamar(rotaDoFim, 'PUT', { vendaId: V9, data: '2027-01-10' })
        expect([r.status, r.corpo.error]).toEqual([400, 'A venda não é uma obra efetivada desta empresa.'])
        r = await chamar(rotaDoFim, 'PUT', { vendaId: V1, data: '2027-01-10', tenant_id: OUTRO })
        expect([r.status, r.corpo.error]).toEqual([400, 'Campo não aceito: tenant_id.'])
        for (const data of ['2027-02-30', '10/01/2027', '', 20270110]) {
            r = await chamar(rotaDoFim, 'PUT', { vendaId: V1, data })
            expect([r.status, r.corpo.error]).toEqual([400, 'A data do fim da produção é inválida (AAAA-MM-DD, ou nula para voltar à calculada).'])
        }
        expect(estado.upserts).toHaveLength(0)
    })
    it('SEM A MIGRAÇÃO (sem a pcp_obra): a leitura vale com o calculado, estrutura.fimManual falso e o aviso; a gravação é 409 — nunca 500', async () => {
        estado.erros.pcp_obra = { code: 'PGRST205', message: "Could not find the table 'public.pcp_obra'" }
        const g = await chamar(rotaDoPcp, 'GET')
        expect(g.status).toBe(200)
        expect((g.corpo.estrutura as Record<string, boolean>).fimManual).toBe(false)
        expect(g.corpo.avisos).toContain('O fim da produção manual e a produção finalizada ainda não são lidos nem gravados: a tabela nova (pcp_obra) ainda não foi aplicada no banco (migração 20261224000002, aplicada depois do merge). Até lá vale o fim calculado, e nenhum pedido sai do quadro.')
        expect(g.corpo.estrutura).toMatchObject({ fimManual: false, finalizacao: false })
        expect(vidro(g.corpo)).toMatchObject({ fimProducao: '2027-01-18', fimProducaoManual: false })
        estado.erros['upsert:pcp_obra'] = { code: '42P01', message: 'relation "pcp_obra" does not exist' }
        const r = await chamar(rotaDoFim, 'PUT', { vendaId: V1, data: '2027-01-10' })
        expect(r.status).toBe(409)
        expect(r.corpo.error).toContain('pcp_obra')
        estado.erros['upsert:pcp_obra'] = { code: '08006', message: 'conexão' }
        expect((await chamar(rotaDoFim, 'PUT', { vendaId: V1, data: '2027-01-10' })).status).toBe(502)
    })
})

// 26/12/2026 (dono do produto): "preciso saber se aquele pedido tem portas internas, se é portas em ACM, se é portão de garagem"
describe('as colunas de PORTAS: a Porta do catálogo em três colunas, pela família da precificação', () => {
    const doc = (chave: string, materiais: unknown[]) => ({ chave, rotulo: chave, materiais, total: {} })
    beforeEach(() => {
        estado.db.orcamentista_categoria_catalogo = [{ chave: 'PERFIL', rotulo: 'Perfil', ordem: 1 }, { chave: 'PORTA', rotulo: 'Porta', ordem: 9 }, { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6 }]
        estado.db.pcp_pedido_de_compra = []
        estado.db.sale_items = [{ sale_id: V1, description: null, products: { code: 'IA-24', name: '43-ALU' } }, { sale_id: V1, description: null, products: { code: 'IA-25', name: '45-PORTA' } }]
        estado.db.orcamentista_orcamento = [
            { id: 'o24', tenant_id: T, numero: 24, familia: 'ALUMINIO', deleted_at: null }, { id: 'o25', tenant_id: T, numero: 25, familia: 'PORTA_INTERNA_MJ', deleted_at: null },
            // o orçamento de OUTRA empresa com o mesmo número não entra (a família dele seria uma porta sem tipo)
            { id: 'oY', tenant_id: OUTRO, numero: 25, familia: 'PORTA_DE_OUTRA_EMPRESA', deleted_at: null },
        ]
        relatorio.mockImplementation(async (_t: string, id: string) => ({
            categorias: id === 'o25' ? [doc('PORTA', [{ codigo: 'PI-80/MJ', quantidade: 3, unidade: 'un' }])] : [doc('PERFIL', [{ codigo: 'SF92', quantidade: 2, unidade: 'm' }]), doc('PORTA', [])],
            semCategoria: [], ambiguos: [],
        }))
    })
    it('as colunas: a Porta trocada pelas três, na posição dela; a obra com porta interna MJ: "Portas internas" se aplica; ACM e portão, "—"', async () => {
        const r = await chamar(rotaDoPcp, 'GET')
        expect(r.corpo.colunas).toEqual(['PERFIL', 'VIDRO', 'PORTA_INTERNA', 'PORTA_ACM', 'PORTAO_GARAGEM'])
        expect((r.corpo.categorias as Array<{ chave: string; rotulo: string }>).map((c) => c.rotulo)).toEqual(['Perfil', 'Vidro', 'Portas internas', 'Portas em ACM', 'Portão de garagem'])
        expect((r.corpo.obras as Array<{ categoriasComMaterial: unknown; portasSemTipo: unknown }>)[0]).toMatchObject({ categoriasComMaterial: ['PERFIL', 'PORTA_INTERNA'], portasSemTipo: [] })
        expect((r.corpo.pedidos as Array<{ categoria: string; seAplica: boolean; recusa: unknown }>).map((c) => [c.categoria, c.seAplica, c.recusa])).toEqual([
            ['PERFIL', true, null], ['VIDRO', false, null], ['PORTA_INTERNA', true, null], ['PORTA_ACM', false, null], ['PORTAO_GARAGEM', false, null],
        ])
    })
    it('a porta de família sem coluna: nomeada na obra e nas colunas de porta ("Porta sem tipo: FAMÍLIA"), sem chutar a coluna', async () => {
        estado.db.orcamentista_orcamento[1].familia = 'PORTA_ACM_X'
        const r = await chamar(rotaDoPcp, 'GET')
        expect((r.corpo.obras as Array<{ categoriasComMaterial: unknown; portasSemTipo: unknown }>)[0]).toMatchObject({ categoriasComMaterial: ['PERFIL'], portasSemTipo: ['PORTA_ACM_X'] })
        expect((r.corpo.pedidos as Array<{ categoria: string; recusa: unknown }>).filter((c) => c.recusa).map((c) => [c.categoria, c.recusa])).toEqual([
            ['PORTA_INTERNA', 'Porta sem tipo: PORTA_ACM_X'], ['PORTA_ACM', 'Porta sem tipo: PORTA_ACM_X'], ['PORTAO_GARAGEM', 'Porta sem tipo: PORTA_ACM_X'],
        ])
    })
    it('o relatório da coluna "Portas internas" lê a Porta só das precificações de porta interna; a chave PORTA crua não é coluna (400)', async () => {
        let r = await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PORTA_INTERNA' })
        expect(r.status).toBe(200)
        expect((r.corpo.materiais as Array<{ codigo: string; origem: string }>).map((m) => [m.codigo, m.origem])).toEqual([['PI-80/MJ', 'IA-25']])
        // 26/12/2026: os botões do PDF são das precificações COM material na coluna — o IA-24 (só perfil) não entra; sem nome, o cliente é nulo
        expect(r.corpo.precificacoes).toEqual([{ orcamentoId: 'o25', origem: 'IA-25', numero: '25', cliente: null, familia: 'PORTA_INTERNA_MJ' }])
        r = await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PERFIL' })
        expect((r.corpo.precificacoes as Array<{ orcamentoId: string }>).map((p) => p.orcamentoId)).toEqual(['o24'])
        r = await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PORTA_ACM' })
        expect(r.corpo.materiais).toEqual([])
        expect(r.corpo.precificacoes).toEqual([])
        r = await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PORTA' })
        expect([r.status, r.corpo.error]).toEqual([400, 'A categoria "PORTA" não está no catálogo.'])
    })
    it('a ação grava na coluna de porta (a chave cabe na forma da tabela)', async () => {
        const r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'PORTA_INTERNA', acao: 'COMPRAR', data: '2026-12-23' })
        expect(r.status).toBe(200)
        expect(estado.upserts.at(-1)?.linhas).toMatchObject({ categoria_chave: 'PORTA_INTERNA', status: 'COMPRADO' })
    })
})

// 26/12/2026 (dono do produto): "na última coluna ali é adicional [...] para que eu consiga escrever alguma coisa importante que eu sei que aquele
// pedido tem. E aí a gente consegue mensurar com a data. E aí ele ativa, no mesmo formato dos outros"
describe('o ITEM ADICIONAL: PUT /api/compras/pedidos/adicional, a leitura e as ações', () => {
    const item = { vendaId: V1, descricao: 'Fechadura eletrônica da porta da sala', limiteCompra: '2027-01-10', limiteRecebimento: null as string | null }
    const adicional = (corpo: Record<string, unknown>) => (corpo.pedidos as Array<Record<string, unknown>>).find((p) => p.chave === `${V1}/ADICIONAL`)
    beforeEach(() => {
        estado.db.orcamentista_categoria_catalogo = [{ chave: 'PERFIL', rotulo: 'Perfil', ordem: 1 }, { chave: 'ADICIONAL', rotulo: 'Adicional', ordem: 11 }]
        estado.db.pcp_pedido_de_compra = []
    })
    it('grava a descrição e as datas na linha ADICIONAL do pedido, no tenant do chamador, com o autor; a leitura devolve o item e a célula ativa', async () => {
        let g = await chamar(rotaDoPcp, 'GET')
        expect(adicional(g.corpo)).toMatchObject({ seAplica: false, descricao: null })
        const r = await chamar(rotaDoAdicional, 'PUT', item)
        expect(r.status).toBe(200)
        expect(estado.upserts.at(-1)).toMatchObject({
            tabela: 'pcp_pedido_de_compra', opcoes: { onConflict: 'tenant_id,sale_id,categoria_chave' },
            linhas: { tenant_id: T, sale_id: V1, categoria_chave: 'ADICIONAL', descricao: item.descricao, limite_compra: '2027-01-10', limite_recebimento: null, atualizado_por: 'u' },
        })
        // a gravação do item não toca no status nem nas datas de compra e recebimento
        expect(Object.keys(estado.upserts.at(-1)!.linhas)).not.toContain('status')
        g = await chamar(rotaDoPcp, 'GET')
        expect((g.corpo.obras as Array<{ adicional: unknown }>)[0].adicional).toEqual({ descricao: item.descricao, limiteCompra: '2027-01-10', limiteRecebimento: null })
        expect(adicional(g.corpo)).toMatchObject({ seAplica: true, descricao: item.descricao, status: 'ABERTO', limiteCompra: { data: '2027-01-10' }, limiteRecebimento: { data: '2027-01-10' } })
        // comprado: a ação de sempre; o item continua lá
        expect((await chamar(rota, 'PUT', { vendaId: V1, categoria: 'ADICIONAL', acao: 'COMPRAR', data: '2026-12-23' })).status).toBe(200)
        expect(Object.keys(estado.upserts.at(-1)!.linhas)).not.toContain('descricao')
        g = await chamar(rotaDoPcp, 'GET')
        expect(adicional(g.corpo)).toMatchObject({ seAplica: true, descricao: item.descricao, status: 'COMPRADO', compradoEm: '2026-12-23' })
        // corrigir o item depois de comprado não volta o status
        await chamar(rotaDoAdicional, 'PUT', { ...item, descricao: 'Fechadura eletrônica com biometria', limiteRecebimento: '2027-01-15' })
        g = await chamar(rotaDoPcp, 'GET')
        expect(adicional(g.corpo)).toMatchObject({ descricao: 'Fechadura eletrônica com biometria', status: 'COMPRADO', limiteRecebimento: { data: '2027-01-15' } })
    })
    it('a ação no ADICIONAL sem item escrito é recusada, sem gravar (não há o que comprar)', async () => {
        const r = await chamar(rota, 'PUT', { vendaId: V1, categoria: 'ADICIONAL', acao: 'COMPRAR', data: '2026-12-23' })
        expect([r.status, r.corpo.error]).toEqual([400, 'Escreva o item adicional (o que comprar e a data limite) antes de marcar a compra.'])
        expect(estado.upserts).toHaveLength(0)
    })
    it('login, método, o módulo (editar o PCP ou os Pedidos), a validação, a venda de outra empresa; sem a tabela, 409; a CHECK do banco, 400', async () => {
        expect((await chamar(rotaDoAdicional, 'GET')).status).toBe(405)
        estado.chamador = null
        expect((await chamar(rotaDoAdicional, 'PUT', item)).status).toBe(401)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        estado.db.user_module_permissions = [
            { user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: false }, { user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: false },
        ]
        let r = await chamar(rotaDoAdicional, 'PUT', item)
        expect([r.status, r.corpo.error]).toEqual([403, 'Sem permissão para escrever o item adicional (editar o PCP ou os Pedidos).'])
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: true }]
        expect((await chamar(rotaDoAdicional, 'PUT', item)).status).toBe(200)
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: true }]
        expect((await chamar(rotaDoAdicional, 'PUT', item)).status).toBe(200)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
        const n = estado.upserts.length
        r = await chamar(rotaDoAdicional, 'PUT', { ...item, descricao: '  ' })
        expect([r.status, r.corpo.error]).toEqual([400, 'Escreva o item adicional: o que precisa ser comprado para este pedido.'])
        r = await chamar(rotaDoAdicional, 'PUT', { ...item, tenant_id: OUTRO })
        expect(r.corpo.error).toBe('Campo não aceito: tenant_id.')
        r = await chamar(rotaDoAdicional, 'PUT', { ...item, vendaId: V9 })
        expect([r.status, r.corpo.error]).toEqual([400, 'A venda não é uma obra efetivada desta empresa.'])
        expect(estado.upserts).toHaveLength(n)
        estado.erros['upsert:pcp_pedido_de_compra'] = { code: '23514', message: 'check' }
        expect((await chamar(rotaDoAdicional, 'PUT', item)).status).toBe(400)
        estado.erros['upsert:pcp_pedido_de_compra'] = { code: 'PGRST205', message: "Could not find the table 'public.pcp_pedido_de_compra'" }
        r = await chamar(rotaDoAdicional, 'PUT', item)
        expect(r.status).toBe(409)
        expect(r.corpo.error).toContain('20261224000002')
    })
})

// 26/12/2026 (dono do produto): "Marco entra na mesma categoria das portas internas"
describe('o MARCO dentro de Portas internas', () => {
    const doc = (chave: string, materiais: unknown[]) => ({ chave, rotulo: chave, materiais, total: {} })
    beforeEach(() => {
        estado.db.orcamentista_categoria_catalogo = [{ chave: 'PERFIL', rotulo: 'Perfil', ordem: 1 }, { chave: 'PORTA', rotulo: 'Porta', ordem: 9 }, { chave: 'MARCO', rotulo: 'Marco', ordem: 10 }]
        estado.db.pcp_pedido_de_compra = []
        estado.db.sale_items = [{ sale_id: V1, description: null, products: { code: 'IA-25', name: '45-PORTA' } }]
        estado.db.orcamentista_orcamento = [{ id: 'o25', tenant_id: T, numero: 25, familia: 'PORTA_INTERNA_NV', deleted_at: null }]
        relatorio.mockResolvedValue({
            categorias: [doc('PORTA', [{ codigo: 'PI-90/NV', quantidade: 2, unidade: 'un' }]), doc('MARCO', [{ codigo: 'MC-90/NV', quantidade: 2, unidade: 'un' }])], semCategoria: [], ambiguos: [],
        })
    })
    it('o Marco não é coluna; a obra que só tem marco usa Portas internas; o relatório da coluna traz a porta e o marco, cada um com a parte', async () => {
        const g = await chamar(rotaDoPcp, 'GET')
        expect(g.corpo.colunas).toEqual(['PERFIL', 'PORTA_INTERNA', 'PORTA_ACM', 'PORTAO_GARAGEM'])
        expect((g.corpo.obras as Array<{ categoriasComMaterial: unknown }>)[0].categoriasComMaterial).toEqual(['PORTA_INTERNA'])
        const r = await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'PORTA_INTERNA' })
        expect((r.corpo.materiais as Array<{ codigo: string; parte: string }>).map((m) => [m.codigo, m.parte])).toEqual([['PI-90/NV', 'Porta'], ['MC-90/NV', 'Marco']])
        // o Marco cru não é mais coluna
        expect((await chamar(rotaDosMateriais, 'GET', undefined, { venda: V1, categoria: 'MARCO' })).status).toBe(400)
        // a obra só com marco (sem porta): Portas internas se aplica do mesmo jeito
        relatorio.mockResolvedValue({ categorias: [doc('PORTA', []), doc('MARCO', [{ codigo: 'MC-90/NV', quantidade: 2, unidade: 'un' }])], semCategoria: [], ambiguos: [] })
        estado.db.orcamentista_orcamento[0].familia = 'PVC'
        const g2 = await chamar(rotaDoPcp, 'GET')
        expect((g2.corpo.obras as Array<{ categoriasComMaterial: unknown; portasSemTipo: unknown }>)[0]).toMatchObject({ categoriasComMaterial: ['PORTA_INTERNA'], portasSemTipo: [] })
    })
})

// 27/12/2026 (dono do produto): "um botão de finalizar produção [...] quando finaliza aqui no quadro [...] ele vai lá para os finalizados"
describe('a PRODUÇÃO FINALIZADA: PUT /api/producao/pcp/finalizar-producao e a leitura', () => {
    const vendaIds = (corpo: Record<string, unknown>) => [...new Set((corpo.pedidos as Array<{ vendaId: string }>).map((p) => p.vendaId))]
    beforeEach(() => { estado.db.users = [{ id: 'u', tenant_id: T, name: 'Ana Compradora' }, { id: 'x', tenant_id: OUTRO, name: 'Outro' }] })
    it('finalizar grava o instante e quem, no tenant; o pedido SAI do quadro, do PCP e da agenda e entra em Finalizados; reabrir grava nulo e ele volta', async () => {
        let r = await chamar(rotaDeFinalizar, 'PUT', { vendaId: V1, finalizada: true })
        expect(r.status).toBe(200)
        const linha = estado.upserts.at(-1)!
        expect(linha.tabela).toBe('pcp_obra')
        expect(linha.opcoes).toEqual({ onConflict: 'tenant_id,sale_id' })
        expect(linha.linhas).toMatchObject({ tenant_id: T, sale_id: V1, producao_finalizada_por: 'u', atualizado_por: 'u' })
        expect(typeof linha.linhas.producao_finalizada_em).toBe('string')
        expect(r.corpo.producaoFinalizadaEm).toBe(linha.linhas.producao_finalizada_em)
        // o fim manual não é tocado pela finalização (o upsert não leva a coluna)
        expect('fim_producao_manual' in linha.linhas).toBe(false)
        let g = await chamar(rotaDoPcp, 'GET')
        expect(vendaIds(g.corpo)).toEqual([])
        expect((g.corpo.obras as unknown[]).length).toBe(0)
        expect(g.corpo.finalizadas).toEqual([{ vendaId: V1, codigoDaVenda: 'VD-11', cliente: 'Cliente 11', entrega: '2027-01-25', fimProducao: '2027-01-18', fimProducaoManual: false,
            finalizada: { em: linha.linhas.producao_finalizada_em, por: 'Ana Compradora' } }])
        const p = await chamar(rota, 'GET')
        expect(vendaIds(p.corpo)).toEqual([])
        r = await chamar(rotaDeFinalizar, 'PUT', { vendaId: V1, finalizada: false })
        expect(r.status).toBe(200)
        expect(estado.upserts.at(-1)!.linhas).toMatchObject({ producao_finalizada_em: null, producao_finalizada_por: null })
        g = await chamar(rotaDoPcp, 'GET')
        expect(vendaIds(g.corpo)).toEqual([V1])
        expect(g.corpo.finalizadas).toEqual([])
    })
    it('o nome de quem finalizou só da empresa; sem o nome, "não se sabe" (nulo), nunca inventado', async () => {
        estado.db.pcp_obra = [{ tenant_id: T, sale_id: V1, fim_producao_manual: null, producao_finalizada_em: '2026-12-27T15:00:00Z', producao_finalizada_por: 'x' }]
        const g = await chamar(rotaDoPcp, 'GET')
        expect((g.corpo.finalizadas as Array<{ finalizada: unknown }>)[0].finalizada).toEqual({ em: '2026-12-27T15:00:00Z', por: null })
        expect(estado.consultas.filter((c) => c.tabela === 'users').every((c) => c.filtros.some(([t, k, v]) => t === 'eq' && k === 'tenant_id' && v === T))).toBe(true)
    })
    it('login, método, o módulo orders (editar); a venda de outra empresa, o campo a mais e o corpo inválido recusados sem gravar; sem a migração, 409', async () => {
        expect((await chamar(rotaDeFinalizar, 'GET')).status).toBe(405)
        estado.chamador = null
        expect((await chamar(rotaDeFinalizar, 'PUT', { vendaId: V1, finalizada: true })).status).toBe(401)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: true }, { user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: false }]
        expect((await chamar(rotaDeFinalizar, 'PUT', { vendaId: V1, finalizada: true })).status).toBe(403)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
        let r = await chamar(rotaDeFinalizar, 'PUT', { vendaId: V9, finalizada: true })
        expect([r.status, r.corpo.error]).toEqual([400, 'A venda não é uma obra efetivada desta empresa.'])
        r = await chamar(rotaDeFinalizar, 'PUT', { vendaId: V1, finalizada: true, tenant_id: OUTRO })
        expect([r.status, r.corpo.error]).toEqual([400, 'Campo não aceito: tenant_id.'])
        r = await chamar(rotaDeFinalizar, 'PUT', { vendaId: 'x', finalizada: true })
        expect([r.status, r.corpo.error]).toEqual([400, 'A venda do pedido é inválida.'])
        r = await chamar(rotaDeFinalizar, 'PUT', { vendaId: V1, finalizada: 'sim' })
        expect([r.status, r.corpo.error]).toEqual([400, 'Diga se a produção fica finalizada (true) ou reaberta (false).'])
        expect(estado.upserts).toHaveLength(0)
        estado.erros['upsert:pcp_obra'] = { code: 'PGRST205', message: "Could not find the table 'public.pcp_obra'" }
        r = await chamar(rotaDeFinalizar, 'PUT', { vendaId: V1, finalizada: true })
        expect(r.status).toBe(409)
        estado.erros['upsert:pcp_obra'] = { code: '08006', message: 'conexão' }
        expect((await chamar(rotaDeFinalizar, 'PUT', { vendaId: V1, finalizada: true })).status).toBe(502)
    })
})
