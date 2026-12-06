/**
 * @jest-environment node
 *
 * PORTÃO — a rota dos CNPJs da PRÓPRIA conta (dono do produto, 06/12/2026): só o administrador da conta; a empresa é a da SESSÃO (corpo com `tenant_id` ou `por`
 * é recusa); o autor é o usuário da sessão; a alíquota do DAS sai calculada; as recusas nomeadas da função vão à tela e qualquer outra falha não vaza.
 */
import type { NextApiRequest, NextApiResponse } from 'next'

const chamadas: Array<{ fn: string; args: Record<string, unknown> }> = []
const estado = { admin: true, rpcErro: null as null | { code?: string; message: string }, linhas: [] as Array<Record<string, unknown>>, faixas: [] as Array<Record<string, unknown>>, leituraErro: null as null | { code?: string; message: string } }
jest.mock('@/lib/get-caller-tenant', () => ({
    requireTenantAdmin: async (_req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) => {
        if (!estado.admin) { res.status(403).json({ error: 'Apenas administradores do tenant podem realizar esta ação' }); return null }
        return { user_id: 'u-1', tenant_id: 't-1', role: 'admin', is_super_admin: false }
    },
}))
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        rpc: async (fn: string, args: Record<string, unknown>): Promise<{ data: null; error: { code?: string; message: string } | null }> => { chamadas.push({ fn, args }); return { data: null, error: estado.rpcErro } },
        from: (tabela: string) => {
            const filtros: Array<[string, unknown]> = []
            const q: Record<string, unknown> = {}
            q.select = () => q
            q.eq = (c: string, v: unknown) => { filtros.push([c, v]); return q }
            q.then = (ok: (v: unknown) => unknown) => {
                if (tabela === 'simples_nacional_brackets') return Promise.resolve({ data: estado.faixas, error: null }).then(ok)
                if (estado.leituraErro) return Promise.resolve({ data: null, error: estado.leituraErro }).then(ok)
                return Promise.resolve({ data: estado.linhas.filter((l) => filtros.every(([c, v]) => l[c] === v)), error: null }).then(ok)
            }
            return q
        },
    },
}))

/* eslint-disable @typescript-eslint/no-require-imports */
const handler = require('@/pages/api/configuracoes/cnpjs-da-empresa').default as (req: NextApiRequest, res: NextApiResponse) => Promise<void>
/* eslint-enable @typescript-eslint/no-require-imports */

function chamar(method: string, body?: unknown) {
    const out = { status: 0, body: undefined as unknown, headers: {} as Record<string, string> }
    const res = { setHeader: (k: string, v: string) => { out.headers[k] = v }, status: (n: number) => { out.status = n; return { json: (b: unknown) => { out.body = b } } } }
    return handler({ method, body } as unknown as NextApiRequest, res as unknown as NextApiResponse).then(() => out)
}
beforeEach(() => {
    chamadas.length = 0
    estado.admin = true; estado.rpcErro = null; estado.leituraErro = null
    estado.linhas = [
        { tenant_id: 't-1', id: 'a', cnpj: '53854800000136', nome: null, regime_tributario: 'SIMPLES_NACIONAL', simples_anexo: 'I', simples_receita_12m: '1000000' },
        { tenant_id: 't-1', id: 'b', cnpj: '94328960000129', nome: null, regime_tributario: 'LUCRO_REAL', simples_anexo: null, simples_receita_12m: null },
        { tenant_id: 't-1', id: 'd', cnpj: '53854800000999', nome: null, regime_tributario: 'SIMPLES_NACIONAL', simples_anexo: null, simples_receita_12m: null },
        { tenant_id: 't-2', id: 'c', cnpj: '11222333000181', nome: null, regime_tributario: 'LUCRO_REAL', simples_anexo: null, simples_receita_12m: null },
    ]
    estado.faixas = [{ anexo: 'I', revenue_min: 720000.01, revenue_max: 1800000, nominal_rate: 0.107, deduction: 22500 }]
})

describe('/api/configuracoes/cnpjs-da-empresa', () => {
    it('GET: só os CNPJs da empresa da sessão, com o DAS calculado (8,45%) e NULO (nunca zero) no Simples sem Anexo e faturamento', async () => {
        const r = await chamar('GET')
        expect(r.status).toBe(200)
        expect((r.body as { cnpjs: Array<{ id: string; das_calculado_pct: number | null }> }).cnpjs.map((c) => [c.id, c.das_calculado_pct])).toEqual([['b', null], ['a', 8.45], ['d', null]])
    })
    it('quem não é administrador da conta recebe a recusa do portão e nada é lido nem gravado', async () => {
        estado.admin = false
        expect((await chamar('GET')).status).toBe(403)
        expect((await chamar('PUT', { cnpj: '53854800000136', regime: 'LUCRO_REAL' })).status).toBe(403)
        expect(chamadas).toEqual([])
    })
    it('método fora de GET e PUT: 405', async () => {
        const r = await chamar('DELETE')
        expect(r.status).toBe(405)
        expect(r.headers.Allow).toBe('GET, PUT')
    })
    it('PUT grava pela função com a empresa e o autor da SESSÃO, e devolve a lista', async () => {
        const r = await chamar('PUT', { cnpj: '53.854.800/0001-36', regime: 'SIMPLES_NACIONAL', anexo: 'I', receita_12m: 1000000 })
        expect(r.status).toBe(200)
        expect(chamadas).toEqual([{ fn: 'gravar_cnpj_da_conta', args: { p_tenant: 't-1', p_por: 'u-1', p_cnpj: '53854800000136', p_nome: null, p_regime: 'SIMPLES_NACIONAL', p_anexo: 'I', p_receita_12m: 1000000 } }])
        expect((r.body as { cnpjs: unknown[] }).cnpjs).toHaveLength(3)
    })
    it('PUT com `tenant_id`, `por` ou `das` no corpo é recusa nomeada, e nada é gravado', async () => {
        const r = await chamar('PUT', { cnpj: '53854800000136', regime: 'LUCRO_REAL', tenant_id: 't-2', por: 'x', das: 6 })
        expect(r.status).toBe(400)
        expect((r.body as { erros: Array<{ campo: string }> }).erros.map((e) => e.campo).sort()).toEqual(['das', 'por', 'tenant_id'])
        expect(chamadas).toEqual([])
    })
    it('a recusa nomeada da função (22023) vai à tela com a frase dela', async () => {
        estado.rpcErro = { code: '22023', message: 'cnpj da empresa: o CNPJ tem 14 digitos. Nada foi gravado.' }
        const r = await chamar('PUT', { cnpj: '53854800000136', regime: 'LUCRO_REAL' })
        expect(r.status).toBe(400)
        expect((r.body as { error: string }).error).toContain('14 digitos')
    })
    it('função ainda não aplicada: 503 nomeado; outra falha: 500 sem vazar a mensagem do banco', async () => {
        estado.rpcErro = { code: '42883', message: 'function gravar_cnpj_da_conta does not exist' }
        expect((await chamar('PUT', { cnpj: '53854800000136', regime: 'LUCRO_REAL' })).status).toBe(503)
        estado.rpcErro = { code: '57014', message: 'segredo interno do banco' }
        const r = await chamar('PUT', { cnpj: '53854800000136', regime: 'LUCRO_REAL' })
        expect(r.status).toBe(500)
        expect(JSON.stringify(r.body)).not.toContain('segredo')
    })
    it('GET com a tabela ainda não aplicada: { cnpjs: null } (a tela não mostra o cartão)', async () => {
        estado.leituraErro = { code: '42P01', message: 'ausente' }
        const r = await chamar('GET')
        expect(r.status).toBe(200)
        expect(r.body).toEqual({ cnpjs: null })
    })
})
