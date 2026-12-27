/**
 * AS ROTAS DO PCP (dono do produto, 24/12/2026): GET /api/producao/pcp e PUT /api/producao/pcp/prazos. Login, o módulo `pcp`, o tenant em toda
 * leitura e gravação, a validação, e a DEGRADAÇÃO sem a migração 20261224000001 (aviso nomeado, nunca 500). O banco fingido devolve só as
 * linhas que casam com os filtros, e registra o tenant de cada consulta.
 */
import type { NextApiRequest, NextApiResponse } from 'next'

type Linha = Record<string, unknown>
const T = 'tenant-da-conta'
const OUTRO = 'tenant-de-outra-conta'
const estado = {
    db: {} as Record<string, Linha[]>,
    erros: {} as Record<string, { code: string; message: string }>,
    /** 24/12/2026: a coluna da cotação ainda não existe (a 20261224000002 pendente): select ou upsert que a citam falham com 42703/PGRST204. */
    semCotacao: false,
    /** 25/12/2026: a coluna dos dias de instalação ainda não existe (a 20261224000002 pendente): o select de sales que a cita falha com 42703. */
    semInstalacao: false,
    consultas: [] as Array<{ tabela: string; filtros: Array<[string, string, unknown]> }>,
    upserts: [] as Array<{ tabela: string; linhas: Linha[]; opcoes: unknown }>,
    chamador: { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false } as Linha | null,
}

function cliente() {
    return {
        from: (tabela: string) => {
            const filtros: Array<[string, string, unknown]> = []
            const q: Record<string, unknown> = {}
            let colunas = ''
            const rodar = () => {
                estado.consultas.push({ tabela, filtros: [...filtros] })
                if (estado.semCotacao && tabela === 'pcp_prazo_categoria' && colunas.includes('dias_cotacao')) {
                    return Promise.resolve({ data: null, error: { code: '42703', message: 'column pcp_prazo_categoria.dias_cotacao does not exist' } })
                }
                if (estado.semInstalacao && tabela === 'sales' && colunas.includes('dias_instalacao')) {
                    return Promise.resolve({ data: null, error: { code: '42703', message: 'column budgets_1.dias_instalacao does not exist' } })
                }
                if (estado.erros[tabela]) return Promise.resolve({ data: null, error: estado.erros[tabela] })
                const casa = (l: Linha) => filtros.every(([tipo, c, v]) =>
                    tipo === 'in' ? (v as unknown[]).includes(l[c]) : tipo === 'is' ? l[c] == v : tipo === 'not-is' ? l[c] != null : l[c] === v)
                let linhas = (estado.db[tabela] ?? []).filter(casa)
                // o select que não pede a coluna da instalação não a recebe (o banco real projeta; o fingido tem de projetar também)
                if (tabela === 'sales' && !colunas.includes('dias_instalacao')) {
                    linhas = linhas.map((l) => (l.budget ? { ...l, budget: Object.fromEntries(Object.entries(l.budget as Linha).filter(([k]) => k !== 'dias_instalacao')) } : l))
                }
                return Promise.resolve({ data: linhas, error: null })
            }
            q.select = (c?: string) => { colunas = c ?? ''; return q }
            q.order = () => q
            q.eq = (c: string, v: unknown) => { filtros.push(['eq', c, v]); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push(['in', c, v]); return q }
            q.is = (c: string, v: unknown) => { filtros.push(['is', c, v]); return q }
            q.not = (c: string) => { filtros.push(['not-is', c, null]); return q }
            q.single = () => rodar().then((r) => ({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error }))
            q.upsert = (linhas: Linha[], opcoes: unknown) => {
                if (estado.semCotacao && tabela === 'pcp_prazo_categoria' && linhas.some((l) => 'dias_cotacao' in l)) {
                    return Promise.resolve({ error: { code: 'PGRST204', message: "Could not find the 'dias_cotacao' column of 'pcp_prazo_categoria' in the schema cache" } })
                }
                estado.upserts.push({ tabela, linhas, opcoes })
                return Promise.resolve({ error: estado.erros[`upsert:${tabela}`] ?? null })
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
// a permissão do módulo é a REAL (`permissao-do-modulo.ts`), lendo `user_module_permissions` do banco fingido

/* eslint-disable @typescript-eslint/no-require-imports */
const rotaDoPcp = require('@/pages/api/producao/pcp').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const rotaDosPrazos = require('@/pages/api/producao/pcp/prazos').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
/* eslint-enable @typescript-eslint/no-require-imports */

function chamar(rota: typeof rotaDoPcp, method: string, body?: unknown) {
    const r = { status: 0, corpo: undefined as unknown as Record<string, unknown> }
    const res = { status(c: number) { r.status = c; return res }, json(b: Record<string, unknown>) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    return rota({ method, query: {}, headers: {}, body } as unknown as NextApiRequest, res).then(() => r)
}

const venda = (id: string, tenant: string, entrega: string | null, extra: Linha = {}) => ({
    id, tenant_id: tenant, sale_code: `VD-${id}`, description: null as string | null, status: 'COMPLETED', is_active: true, budget_id: `b-${id}`,
    customer: { name: `Cliente ${id}` }, budget: { id: `b-${id}`, tenant_id: tenant, delivery_forecast: entrega },
    sale_items: [{ quantity: 1, description: null as string | null, products: { code: 'IA-24', name: '43-ALU — Cliente' } }], ...extra,
})

beforeEach(() => {
    estado.erros = {}
    estado.semCotacao = false
    estado.semInstalacao = false
    estado.consultas = []
    estado.upserts = []
    estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
    estado.db = {
        orcamentista_categoria_catalogo: [{ chave: 'PERFIL', rotulo: 'Perfil', ordem: 1 }, { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6 }, { chave: 'FERRAGENS', rotulo: 'Ferragens', ordem: 4 }],
        orcamentista_mp_categoria: [{ tenant_id: T, categoria_chave: 'VIDRO' }, { tenant_id: OUTRO, categoria_chave: 'FERRAGENS' }],
        pcp_prazo_categoria: [
            { tenant_id: T, categoria_chave: 'VIDRO', dias_compra_antes: 25, dias_recebimento_antes: 10, dias_preparo_antes: 5 },
            { tenant_id: T, categoria_chave: 'SAIU_DO_CATALOGO', dias_compra_antes: 9, dias_recebimento_antes: null, dias_preparo_antes: null },
            { tenant_id: OUTRO, categoria_chave: 'PERFIL', dias_compra_antes: 99, dias_recebimento_antes: 1, dias_preparo_antes: null },
        ],
        sales: [
            venda('1', T, '2027-02-10'),
            venda('2', T, null),
            venda('3', T, '2027-01-05', { status: 'CANCELLED' }),
            venda('4', T, '2027-01-06', { is_active: false }),
            venda('5', T, '2027-01-07', { budget_id: null }),
            venda('9', OUTRO, '2027-01-08'),
            // a venda do tenant com o orçamento de OUTRO tenant (não existe em produção: defesa) não entra
            venda('8', T, '2027-01-09', { budget: { id: 'b-8', tenant_id: OUTRO, delivery_forecast: '2027-01-09' } }),
        ],
        orcamentista_orcamento: [{ tenant_id: T, numero: 24, familia: 'ALUMINIO', deleted_at: null }, { tenant_id: OUTRO, numero: 24, familia: 'SEGREDO', deleted_at: null }],
    }
})

describe('GET /api/producao/pcp', () => {
    it('sem login: 401; outro método: 405', async () => {
        estado.chamador = null
        expect((await chamar(rotaDoPcp, 'GET')).status).toBe(401)
        expect((await chamar(rotaDoPcp, 'POST')).status).toBe(405)
    })
    // 26/12/2026: o quadro se chama Pedidos, e o módulo que o abre é o `orders` (o rótulo, o endereço e o módulo andam juntos)
    it('o funcionário sem o módulo orders: 403; com ver: 200 e podeEditar falso; com editar: podeEditar verdadeiro', async () => {
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        expect((await chamar(rotaDoPcp, 'GET')).status).toBe(403)
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: false }]
        let r = await chamar(rotaDoPcp, 'GET')
        expect(r.status).toBe(200)
        expect(r.corpo.podeEditar).toBe(false)
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: true }]
        r = await chamar(rotaDoPcp, 'GET')
        expect(r.corpo.podeEditar).toBe(true)
        // a permissão de OUTRO módulo (o pcp, inclusive) não abre o quadro
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: true }]
        expect((await chamar(rotaDoPcp, 'GET')).status).toBe(403)
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'stock', can_view: true, can_edit: true }]
        expect((await chamar(rotaDoPcp, 'GET')).status).toBe(403)
    })
    it('só as vendas EFETIVADAS da empresa, com a previsão do orçamento; as sem previsão contadas no aviso; a família da precificação I.A. da empresa', async () => {
        const r = await chamar(rotaDoPcp, 'GET')
        expect(r.status).toBe(200)
        const obras = r.corpo.obras as Array<Record<string, unknown>>
        expect(obras.map((o) => o.vendaId)).toEqual(['1'])
        expect(obras[0]).toEqual({ vendaId: '1', codigoDaVenda: 'VD-1', cliente: 'Cliente 1', entrega: '2027-02-10', diasInstalacao: null, itens: [{ descricao: '43-ALU — Cliente', quantidade: 1, familia: 'ALUMINIO' }], categoriasComMaterial: null, portasSemTipo: [], fimProducaoManual: null, adicional: null, producaoFinalizada: null })
        expect(r.corpo.avisos).toEqual([expect.stringContaining('1 venda(s) efetivada(s) sem previsão de entrega')])
        // os filtros: o tenant, o efetivado, o ativo e a ligação ao orçamento
        const s = estado.consultas.find((c) => c.tabela === 'sales')!
        expect(s.filtros).toEqual(expect.arrayContaining([['eq', 'tenant_id', T], ['eq', 'status', 'COMPLETED'], ['eq', 'is_active', true], ['not-is', 'budget_id', null]]))
    })
    // 26/12/2026 (dono do produto): "Todas as categorias que foram previamente inseridas [...] devem estar presentes nessas colunas"
    it('as colunas: TODAS as categorias do catálogo, na ordem dele; o prazo da categoria que saiu do catálogo e o de outra empresa não aparecem', async () => {
        const r = await chamar(rotaDoPcp, 'GET')
        expect(r.corpo.colunas).toEqual(['PERFIL', 'FERRAGENS', 'VIDRO'])
        expect(r.corpo.prazos).toEqual([{ categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: null }])
        expect((r.corpo.categorias as Array<{ chave: string; usada: boolean }>).map((c) => [c.chave, c.usada])).toEqual([['PERFIL', false], ['FERRAGENS', false], ['VIDRO', true]])
        // toda consulta de dado de conta leva o tenant do chamador
        for (const c of estado.consultas.filter((x) => ['pcp_prazo_categoria', 'orcamentista_mp_categoria', 'sales', 'orcamentista_orcamento'].includes(x.tabela))) {
            expect(c.filtros).toContainEqual(['eq', 'tenant_id', T])
        }
    })
    it('a categoria que a empresa não usa e sem prazo também é coluna (todas, sempre)', async () => {
        estado.db.orcamentista_mp_categoria = []
        expect((await chamar(rotaDoPcp, 'GET')).corpo.colunas).toEqual(['PERFIL', 'FERRAGENS', 'VIDRO'])
    })
    it('sem categoria usada nem prazo, as colunas são o catálogo inteiro', async () => {
        estado.db.orcamentista_mp_categoria = []
        estado.db.pcp_prazo_categoria = []
        expect((await chamar(rotaDoPcp, 'GET')).corpo.colunas).toEqual(['PERFIL', 'FERRAGENS', 'VIDRO'])
    })
    it('SEM A MIGRAÇÃO: a coluna e a tabela ausentes dão 200 com estrutura falsa e o aviso nomeado, nunca 500', async () => {
        estado.erros.sales = { code: '42703', message: 'column budgets_1.delivery_forecast does not exist' }
        estado.erros.pcp_prazo_categoria = { code: 'PGRST205', message: "Could not find the table 'public.pcp_prazo_categoria' in the schema cache" }
        const r = await chamar(rotaDoPcp, 'GET')
        expect(r.status).toBe(200)
        expect(r.corpo.estrutura).toEqual({ previsao: false, prazos: false, cotacao: false, pedidos: true, instalacao: false, fimManual: true, finalizacao: true })
        expect(r.corpo.obras).toEqual([])
        expect(r.corpo.avisos).toEqual([expect.stringContaining('A estrutura do PCP ainda não foi aplicada no banco (migração 20261224000001')])
    })
    it('os DIAS DE INSTALAÇÃO do orçamento chegam na obra; sem a coluna (a 20261224000002 pendente), as obras vêm sem eles, com o aviso — nunca 500', async () => {
        estado.db.sales[0] = venda('1', T, '2027-02-10', { budget: { id: 'b-1', tenant_id: T, delivery_forecast: '2027-02-10', dias_instalacao: 7 } })
        let r = await chamar(rotaDoPcp, 'GET')
        expect((r.corpo.obras as Array<Record<string, unknown>>)[0].diasInstalacao).toBe(7)
        expect((r.corpo.estrutura as Record<string, boolean>).instalacao).toBe(true)
        expect(estado.consultas.find((c) => c.tabela === 'sales')).toBeDefined()
        estado.semInstalacao = true
        r = await chamar(rotaDoPcp, 'GET')
        expect(r.status).toBe(200)
        expect((r.corpo.obras as Array<Record<string, unknown>>).map((o) => [o.vendaId, o.diasInstalacao])).toEqual([['1', null]])
        expect(r.corpo.estrutura).toEqual({ previsao: true, prazos: true, cotacao: true, pedidos: true, instalacao: false, fimManual: true, finalizacao: true })
        expect(r.corpo.avisos).toEqual(expect.arrayContaining([expect.stringContaining('Os dias de instalação ainda não são lidos')]))
    })
    it('outra falha do banco é 502 nomeando a tabela, e não um aviso de estrutura', async () => {
        estado.erros.sales = { code: '57014', message: 'canceling statement due to statement timeout' }
        const r = await chamar(rotaDoPcp, 'GET')
        expect(r.status).toBe(502)
        expect(r.corpo.error).toBe('Falha ao ler sales')
    })
})

describe('PUT /api/producao/pcp/prazos', () => {
    const corpo = { prazos: [{ categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null as number | null }] }
    it('sem login 401; outro método 405; sem editar o pcp 403 (ver não basta) — nada gravado', async () => {
        estado.chamador = null
        expect((await chamar(rotaDosPrazos, 'PUT', corpo)).status).toBe(401)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        expect((await chamar(rotaDosPrazos, 'POST', corpo)).status).toBe(405)
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'orders', can_view: true, can_edit: false }]
        expect((await chamar(rotaDosPrazos, 'PUT', corpo)).status).toBe(403)
        // 26/12/2026: os prazos moram nos Pedidos — editar o OUTRO módulo (pcp, a agenda) não grava prazo
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'pcp', can_view: true, can_edit: true }]
        expect((await chamar(rotaDosPrazos, 'PUT', corpo)).status).toBe(403)
        expect(estado.upserts).toEqual([])
    })
    it('grava no tenant do chamador, por (empresa, categoria), com o autor — e devolve o que o banco tem', async () => {
        const r = await chamar(rotaDosPrazos, 'PUT', { prazos: [...corpo.prazos, { categoria: 'VIDRO', diasCompra: null, diasRecebimento: null, diasPreparo: null }] })
        expect(r.status).toBe(200)
        expect(estado.upserts).toHaveLength(1)
        const u = estado.upserts[0]
        expect(u.tabela).toBe('pcp_prazo_categoria')
        expect(u.opcoes).toEqual({ onConflict: 'tenant_id,categoria_chave' })
        expect(u.linhas).toEqual([
            expect.objectContaining({ tenant_id: T, categoria_chave: 'PERFIL', dias_compra_antes: 50, dias_recebimento_antes: 30, dias_preparo_antes: null, atualizado_por: 'u' }),
            expect.objectContaining({ tenant_id: T, categoria_chave: 'VIDRO', dias_compra_antes: null, dias_recebimento_antes: null, dias_preparo_antes: null }),
        ])
        expect(r.corpo.prazos).toEqual(expect.arrayContaining([{ categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: null }]))
    })
    // 26/12/2026: a Porta do catálogo vira três linhas nos prazos (portas internas, em ACM, portão de garagem); a chave PORTA crua sai
    it('os prazos das colunas de porta: PORTA_INTERNA, PORTA_ACM e PORTAO_GARAGEM gravam; a PORTA crua é recusada', async () => {
        estado.db.orcamentista_categoria_catalogo = [...(estado.db.orcamentista_categoria_catalogo ?? []), { chave: 'PORTA', rotulo: 'Porta', ordem: 9 }]
        const ok = await chamar(rotaDosPrazos, 'PUT', { prazos: ['PORTA_INTERNA', 'PORTA_ACM', 'PORTAO_GARAGEM'].map((categoria) => ({ categoria, diasCompra: 20, diasRecebimento: 10, diasPreparo: null as number | null, diasCotacao: null as number | null })) })
        expect(ok.status).toBe(200)
        expect((estado.upserts[0].linhas as Array<{ categoria_chave: string }>).map((l) => l.categoria_chave)).toEqual(['PORTA_INTERNA', 'PORTA_ACM', 'PORTAO_GARAGEM'])
        const nao = await chamar(rotaDosPrazos, 'PUT', { prazos: [{ categoria: 'PORTA', diasCompra: 20, diasRecebimento: 10, diasPreparo: null, diasCotacao: null }] })
        expect(nao.status).toBe(400)
        expect(estado.upserts).toHaveLength(1)
    })
    it('a cotação grava junto (dias antes do limite de compra)', async () => {
        const r = await chamar(rotaDosPrazos, 'PUT', { prazos: [{ categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 }] })
        expect(r.status).toBe(200)
        expect(estado.upserts[0].linhas).toEqual([expect.objectContaining({ categoria_chave: 'VIDRO', dias_compra_antes: 25, dias_cotacao: 5 })])
        expect(r.corpo.aviso).toBeUndefined()
    })
    it('SEM A COLUNA DA COTAÇÃO (20261224000002 pendente): grava os outros prazos sem ela e avisa; a leitura relê sem ela, com a cotação nula — a tabela não some', async () => {
        estado.semCotacao = true
        const r = await chamar(rotaDosPrazos, 'PUT', { prazos: [{ categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 }] })
        expect(r.status).toBe(200)
        expect(estado.upserts).toHaveLength(1)
        expect(estado.upserts[0].linhas).toEqual([expect.not.objectContaining({ dias_cotacao: expect.anything() })])
        expect(Object.keys(estado.upserts[0].linhas[0])).not.toContain('dias_cotacao')
        expect(r.corpo.aviso).toContain('20261224000002')
        expect(r.corpo.prazos).toEqual(expect.arrayContaining([{ categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: null }]))
        const g = await chamar(rotaDoPcp, 'GET')
        expect(g.status).toBe(200)
        expect(g.corpo.estrutura).toMatchObject({ prazos: true, cotacao: false })
        expect(g.corpo.prazos).toEqual([{ categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: null }])
        expect(g.corpo.avisos).toEqual(expect.arrayContaining([expect.stringContaining('Os dias de cotação ainda não são gravados')]))
    })
    it('400 com a frase da validação: categoria fora do catálogo, ordem trocada, tenant no corpo — nada gravado', async () => {
        for (const [b, frase] of [
            [{ prazos: [{ categoria: 'NAO_EXISTE' }] }, 'não está no catálogo'],
            [{ prazos: [{ categoria: 'VIDRO', diasCompra: 5, diasRecebimento: 10 }] }, 'a compra (5 dias antes) tem de vir antes do recebimento'],
            [{ prazos: [{ categoria: 'VIDRO', tenant_id: OUTRO }] }, 'Campo desconhecido "tenant_id"'],
        ] as const) {
            const r = await chamar(rotaDosPrazos, 'PUT', b)
            expect(r.status).toBe(400)
            expect(r.corpo.error).toContain(frase)
        }
        expect(estado.upserts).toEqual([])
    })
    it('SEM A MIGRAÇÃO: 409 com o aviso nomeado; a CHECK do banco: 400; outra falha: 502', async () => {
        estado.erros['upsert:pcp_prazo_categoria'] = { code: '42P01', message: 'relation "public.pcp_prazo_categoria" does not exist' }
        let r = await chamar(rotaDosPrazos, 'PUT', corpo)
        expect(r.status).toBe(409)
        expect(r.corpo.error).toContain('ainda não foi aplicada')
        estado.erros['upsert:pcp_prazo_categoria'] = { code: '23514', message: 'violates check constraint "pcp_prazo_categoria_ordem"' }
        r = await chamar(rotaDosPrazos, 'PUT', corpo)
        expect(r.status).toBe(400)
        estado.erros['upsert:pcp_prazo_categoria'] = { code: '08006', message: 'connection failure' }
        r = await chamar(rotaDosPrazos, 'PUT', corpo)
        expect(r.status).toBe(502)
    })
})
