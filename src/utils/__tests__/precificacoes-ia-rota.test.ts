/**
 * A ROTA `/api/orcamentos/precificacoes-ia` e a leitura do servidor (dono do produto, 23/12/2026): o Novo Orçamento lê o número exibido e o
 * cliente das precificações I.A. que acrescenta; o vendedor só recebe as DELE. O `supabaseAdmin` é FALSO: o que se prova é o que a rota e a
 * leitura decidem (quem pode, em que tenant, o que sai), não o Postgres.
 */
import type { NextApiRequest, NextApiResponse } from 'next'

const estado: {
    caller: { user_id: string; tenant_id: string; role: string; is_super_admin: boolean } | null
    funcionario: { id: string } | null
    orcamentos: Array<Record<string, unknown>>
    levantamentos: Array<Record<string, unknown>>
    consultas: Array<{ tabela: string; filtros: Array<[string, string, unknown]> }>
} = { caller: null, funcionario: null, orcamentos: [], levantamentos: [], consultas: [] }

jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async (_req: unknown, res: { status(n: number): { json(b: unknown): unknown } }) => {
        if (!estado.caller) { res.status(401).json({ error: 'Unauthorized' }); return null }
        return estado.caller
    },
}))
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (tabela: string) => {
            const c = { tabela, filtros: [] as Array<[string, string, unknown]> }
            estado.consultas.push(c)
            const q: Record<string, unknown> = {}
            const encadeia = (op: string) => (col: string, v: unknown) => { c.filtros.push([op, col, v]); return q }
            Object.assign(q, {
                select: () => q, eq: encadeia('eq'), in: encadeia('in'), is: encadeia('is'), not: (col: string, op: string, v: unknown) => { c.filtros.push(['not', `${col} ${op}`, v]); return q },
                order: encadeia('order'),
                maybeSingle: () => Promise.resolve({ data: tabela === 'employees' ? estado.funcionario : null, error: null }),
                then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: tabela === 'orcamentista_orcamento' ? estado.orcamentos : tabela === 'orcamentista_levantamento' ? estado.levantamentos : [], error: null }).then(ok),
            })
            return q
        },
    },
}))
jest.mock('@/lib/atendimentos-ia/numero-do-orcamento-servidor', () => ({
    numerosExibidos: async (_t: string, orcs: Array<{ id: string; numero: number }>) => new Map(orcs.map((o) => [o.id, o.numero === 24 ? '43-ALU' : String(o.numero)])),
}))
jest.mock('@/lib/atendimentos-ia/arquivo-do-orcamento-servidor', () => ({
    lerClienteEVendedor: async (_t: string, lev: string | null, nome: string): Promise<Record<string, unknown>> => ({
        cliente: { nome: lev === 'lev-43' ? 'Anderson Mateus Fuhr' : nome, celular: null, telFixo: lev === 'lev-43' ? '5133334444' : null, email: null, endereco: null },
        vendedorEmployeeId: lev === 'lev-43' ? 'emp-cristiano' : lev === 'lev-9' ? 'emp-outro' : null,
    }),
}))

import handler from '@/pages/api/orcamentos/precificacoes-ia'
import { numeroDoCodigo } from '@/lib/atendimentos-ia/precificacoes-para-o-orcamento-servidor'

function chamar(query: Record<string, string>) {
    const out: { status: number; body: unknown } = { status: 0, body: null }
    const res = { status(n: number) { out.status = n; return res }, json(b: unknown) { out.body = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    return handler({ method: 'GET', query } as unknown as NextApiRequest, res).then(() => out)
}

beforeEach(() => {
    estado.caller = { user_id: 'u1', tenant_id: 't1', role: 'admin', is_super_admin: false }
    estado.funcionario = null
    estado.consultas = []
    estado.levantamentos = [{ id: 'lev-43', nome: 'Anderson Mateus Fuhr', vendedor_employee_id: 'emp-cristiano' }, { id: 'lev-9', nome: 'Evandro', vendedor_employee_id: 'emp-outro' }]
    estado.orcamentos = [
        { id: 'o24', numero: 24, nome: 'Anderson', levantamento_id: 'lev-43', familia: 'ALUMINIO', valor_venda: 41102.04 },
        { id: 'o9', numero: 9, nome: 'Outro', levantamento_id: 'lev-9', familia: null, valor_venda: '9567.48' },
        // o orçamento MANUAL (sem levantamento) não tem vendedor: nenhum vendedor o lê
        { id: 'o5', numero: 5, nome: 'Manual', levantamento_id: null, familia: null, valor_venda: 10 },
    ]
})

describe('a rota das precificações I.A. do Novo Orçamento', () => {
    it('o código: só IA-<número>', () => {
        expect(numeroDoCodigo('IA-24')).toBe(24)
        expect(numeroDoCodigo(' IA-7 ')).toBe(7)
        expect(numeroDoCodigo('IA-')).toBeNull()
        expect(numeroDoCodigo('X-24')).toBeNull()
    })

    it('sem sessão: 401; sem códigos: 400; método errado: 405', async () => {
        estado.caller = null
        expect((await chamar({ codigos: 'IA-24' })).status).toBe(401)
        estado.caller = { user_id: 'u1', tenant_id: 't1', role: 'admin', is_super_admin: false }
        expect((await chamar({ codigos: '' })).status).toBe(400)
        const out: { status: number } = { status: 0 }
        const res = { status(n: number) { out.status = n; return res }, json() { return res }, setHeader() { return res } } as unknown as NextApiResponse
        await handler({ method: 'POST', query: {} } as unknown as NextApiRequest, res)
        expect(out.status).toBe(405)
    })

    it('administrador: lê todas, com o número exibido, o cliente e o telefone do levantamento — no tenant do chamador', async () => {
        const r = await chamar({ codigos: 'IA-24,IA-9,lixo' })
        expect(r.status).toBe(200)
        const lista = (r.body as { precificacoes: Array<Record<string, unknown>> }).precificacoes
        expect(lista).toEqual(expect.arrayContaining([
            { codigo: 'IA-24', numeroExibido: '43-ALU', cliente: { nome: 'Anderson Mateus Fuhr', telefone: '5133334444', email: null, endereco: null }, vendedorEmployeeId: 'emp-cristiano' },
            expect.objectContaining({ codigo: 'IA-9', numeroExibido: '9' }),
        ]))
        const orc = estado.consultas.find((c) => c.tabela === 'orcamentista_orcamento')!
        expect(orc.filtros).toEqual(expect.arrayContaining([['eq', 'tenant_id', 't1'], ['in', 'numero', [24, 9]], ['is', 'deleted_at', null]]))
        expect(estado.consultas.some((c) => c.tabela === 'employees')).toBe(false)
    })

    it('vendedor: só as DELE, pelo funcionário do usuário no tenant', async () => {
        estado.caller = { user_id: 'u2', tenant_id: 't1', role: 'user', is_super_admin: false }
        estado.funcionario = { id: 'emp-cristiano' }
        const r = await chamar({ codigos: 'IA-24,IA-9,IA-5' })
        const lista = (r.body as { precificacoes: Array<{ codigo: string }> }).precificacoes
        expect(lista.map((p) => p.codigo)).toEqual(['IA-24'])
        const emp = estado.consultas.find((c) => c.tabela === 'employees')!
        expect(emp.filtros).toEqual(expect.arrayContaining([['eq', 'tenant_id', 't1'], ['eq', 'user_id', 'u2']]))
    })

    it('vendedor sem funcionário vinculado: nenhuma', async () => {
        estado.caller = { user_id: 'u3', tenant_id: 't1', role: 'user', is_super_admin: false }
        const r = await chamar({ codigos: 'IA-24,IA-9,IA-5' })
        expect((r.body as { precificacoes: unknown[] }).precificacoes).toEqual([])
    })

    it('super admin lê todas', async () => {
        estado.caller = { user_id: 'u4', tenant_id: 't1', role: 'user', is_super_admin: true }
        const r = await chamar({ codigos: 'IA-24,IA-9,IA-5' })
        expect((r.body as { precificacoes: unknown[] }).precificacoes).toHaveLength(3)
    })

    it('SEM códigos: lista TODAS as precificações da conta (com valor, não apagadas), no tenant, com número exibido e cliente do levantamento', async () => {
        estado.orcamentos.push({ id: 'o3', numero: 3, nome: 'Sem valor', levantamento_id: null, familia: null, valor_venda: null })
        const r = await chamar({})
        expect(r.status).toBe(200)
        const lista = (r.body as { precificacoes: Array<Record<string, unknown>> }).precificacoes
        // `nomeDoProduto` (23/12/2026): o nome que o GRAVADOR dá ao produto — o número exibido e o nome do ORÇAMENTO (não o do levantamento), pela
        // mesma função (`nomeDoProdutoDoOrcamento`); o produto com outro nome está desatualizado
        expect(lista).toEqual([
            { orcamentoId: 'o24', codigo: 'IA-24', numeroExibido: '43-ALU', cliente: 'Anderson Mateus Fuhr', valorVenda: 41102.04, nomeDoProduto: '43-ALU — Anderson', vendedorEmployeeId: 'emp-cristiano' },
            { orcamentoId: 'o9', codigo: 'IA-9', numeroExibido: '9', cliente: 'Evandro', valorVenda: 9567.48, nomeDoProduto: '9 — Outro', vendedorEmployeeId: 'emp-outro' },
            { orcamentoId: 'o5', codigo: 'IA-5', numeroExibido: '5', cliente: 'Manual', valorVenda: 10, nomeDoProduto: '5 — Manual', vendedorEmployeeId: null },
        ])
        const orc = estado.consultas.find((c) => c.tabela === 'orcamentista_orcamento')!
        expect(orc.filtros).toEqual(expect.arrayContaining([['eq', 'tenant_id', 't1'], ['is', 'deleted_at', null], ['not', 'valor_venda is', null], ['order', 'numero', { ascending: false }]]))
        const lev = estado.consultas.find((c) => c.tabela === 'orcamentista_levantamento')!
        expect(lev.filtros).toEqual(expect.arrayContaining([['eq', 'tenant_id', 't1'], ['in', 'id', ['lev-43', 'lev-9']]]))
    })

    it('SEM códigos, o vendedor só recebe as dele', async () => {
        estado.caller = { user_id: 'u2', tenant_id: 't1', role: 'user', is_super_admin: false }
        estado.funcionario = { id: 'emp-cristiano' }
        const r = await chamar({})
        expect((r.body as { precificacoes: Array<{ codigo: string }> }).precificacoes.map((p) => p.codigo)).toEqual(['IA-24'])
    })
})
