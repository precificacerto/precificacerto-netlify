/**
 * GET /api/atendimentos-ia/orcamentista/atualizacoes (22/12/2026): só a empresa de quem chama. A falta e o aproximado da OUTRA conta não aparecem,
 * nem quando o item da outra conta tem o mesmo cálculo. Toda leitura leva o tenant_id.
 */
import type { NextApiRequest, NextApiResponse } from 'next'

type Linha = Record<string, unknown>
const T = 'tenant-da-conta'
const OUTRO = 'tenant-de-outra-conta'
const estado = { db: {} as Record<string, Linha[]>, filtrosDoTenant: [] as Array<[string, unknown]> }

function cliente() {
    return {
        from: (tabela: string) => {
            const filtros: Array<[string, string, unknown]> = []
            const q: Record<string, unknown> = {}
            const rodar = () => {
                const tenant = filtros.find(([, c]) => c === 'tenant_id')
                estado.filtrosDoTenant.push([tabela, tenant?.[2]])
                const casa = (l: Linha) => filtros.every(([tipo, c, v]) => (tipo === 'in' ? (v as unknown[]).includes(l[c]) : tipo === 'is' ? l[c] == v : l[c] === v))
                return Promise.resolve({ data: (estado.db[tabela] ?? []).filter(casa), error: null })
            }
            q.select = () => q
            q.order = () => q
            q.limit = () => q
            q.eq = (c: string, v: unknown) => { filtros.push(['eq', c, v]); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push(['in', c, v]); return q }
            q.is = (c: string, v: unknown) => { filtros.push(['is', c, v]); return q }
            q.maybeSingle = () => rodar().then((r) => ({ data: r.data[0] ?? null, error: r.error }))
            q.single = q.maybeSingle
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => rodar().then(ok, erro)
            return q
        },
    }
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async () => ({ user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }),
    requireTenantAdmin: async () => ({ user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }),
}))
// eslint-disable-next-line @typescript-eslint/no-require-imports
const rota = require('@/pages/api/atendimentos-ia/orcamentista/atualizacoes').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>

function chamar(method = 'GET', query: Record<string, string> = {}) {
    const r = { status: 0, corpo: undefined as unknown }
    const res = { status(c: number) { r.status = c; return res }, json(b: unknown) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    return rota({ method, query, headers: {} } as unknown as NextApiRequest, res).then(() => r)
}

beforeEach(() => {
    estado.filtrosDoTenant = []
    estado.db = {
        orcamentista_config: [{ tenant_id: T, ativo: true }, { tenant_id: OUTRO, ativo: true }],
        orcamentista_orcamento: [
            { id: 'o1', tenant_id: T, numero: 1, nome: 'Casa do João', levantamento_id: null, familia: null, atualizado_em: '2026-12-22T19:00:00Z' },
            { id: 'o9', tenant_id: OUTRO, numero: 1, nome: 'Da Outra', levantamento_id: null, familia: null, atualizado_em: '2026-12-22T20:00:00Z' },
        ],
        orcamentista_orcamento_item: [
            { id: 'i1', tenant_id: T, orcamento_id: 'o1', ordem: 1, calculo_id: 'c1', removido_em: null },
            { id: 'i9', tenant_id: OUTRO, orcamento_id: 'o9', ordem: 1, calculo_id: 'c1', removido_em: null },
        ],
        orcamentista_orcamento_falta: [
            { tenant_id: T, orcamento_item_id: 'i1', calculo_id: 'c1', codigo_do_motor: '1023/WOLFF', frase: '1023/WOLFF não está na tabela de preço.' },
            { tenant_id: OUTRO, orcamento_item_id: 'i9', calculo_id: 'c1', codigo_do_motor: 'SEGREDO/OUTRA', frase: 'da outra conta' },
        ],
        orcamentista_orcamento_valor_aproximado: [],
    }
})

describe('a rota das atualizações', () => {
    it('só a empresa de quem chama, e o tenant_id em toda leitura', async () => {
        const r = await chamar('GET', { tenant_id: OUTRO })
        expect(r.status).toBe(200)
        const lista = (r.corpo as { atualizacoes: Array<{ codigo: string; cliente: string }> }).atualizacoes
        expect(lista.map((a) => a.codigo)).toEqual(['1023/WOLFF'])
        expect(JSON.stringify(r.corpo)).not.toContain('SEGREDO/OUTRA')
        const lidas = estado.filtrosDoTenant.filter(([t]) => t.startsWith('orcamentista_orcamento'))
        expect(lidas.length).toBeGreaterThanOrEqual(4)
        for (const [, tenant] of lidas) expect(tenant).toBe(T)
    })
    it('só GET', async () => {
        expect((await chamar('POST')).status).toBe(405)
    })
})
