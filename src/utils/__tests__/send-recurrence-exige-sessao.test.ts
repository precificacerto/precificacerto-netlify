/**
 * @jest-environment node
 *
 * `POST /api/whatsapp/send-recurrence` dispara a próxima mensagem da fila de recorrência pelo WhatsApp da
 * empresa. Até 05/12/2026 respondia a qualquer um, sem sessão (mapa do sistema, "Segurança" 1). Quem chama
 * de verdade é a página `/recorrencia`, com o cookie `token` da sessão, que o navegador manda sozinho.
 * Sem sessão: 401, e nenhuma leitura da fila nem envio.
 */
import type { NextApiRequest, NextApiResponse } from 'next'

const chamadas = { fila: 0, envio: 0 }
const sessao: { usuario: string | null } = { usuario: 'u-1' }

type Retorno = { data: unknown; error: { message: string } | null }
const consulta = () => {
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'lte', 'limit', 'update']) q[m] = () => q
    q.maybeSingle = async (): Promise<Retorno> => ({ data: null, error: null })
    q.single = async (): Promise<Retorno> => ({ data: { tenant_id: 't-a', role: 'admin', is_super_admin: false }, error: null })
    q.then = (ok: (v: Retorno) => unknown) => ok({ data: [], error: null })
    return q
}
const cliente = {
    auth: {
        getUser: async (): Promise<{ data: { user: { id: string } | null }; error: { message: string } | null }> => (sessao.usuario
            ? { data: { user: { id: sessao.usuario } }, error: null }
            : { data: { user: null }, error: { message: 'sem sessão' } }),
    },
    from: (t: string) => { if (t === 'recurrence_dispatch_queue') chamadas.fila++; return consulta() },
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente }))
jest.mock('@supabase/supabase-js', () => ({ createClient: () => cliente }))
jest.mock('@/lib/wuzapi-send', () => ({ sendWuzapiText: async () => { chamadas.envio++; return { success: true } } }))

// eslint-disable-next-line @typescript-eslint/no-require-imports
const handler = require('@/pages/api/whatsapp/send-recurrence').default as (req: NextApiRequest, res: NextApiResponse) => Promise<unknown>

function resposta() {
    const r = { status: 0, corpo: undefined as unknown }
    const res = { status(n: number) { r.status = n; return res }, json(b: unknown) { r.corpo = b; return res } }
    return { r, res: res as unknown as NextApiResponse }
}
const pedido = (cookies: Record<string, string>) => ({ method: 'POST', cookies }) as unknown as NextApiRequest

beforeEach(() => {
    chamadas.fila = 0; chamadas.envio = 0; sessao.usuario = 'u-1'
    jest.useFakeTimers().setSystemTime(new Date('2026-12-07T15:00:00Z')) // 12:00 em Brasília, dentro da janela
})
afterEach(() => jest.useRealTimers())

describe('send-recurrence exige sessão', () => {
    it('sem o cookie de sessão: 401, sem ler a fila', async () => {
        const { r, res } = resposta()
        await handler(pedido({}), res)
        expect(r.status).toBe(401)
        expect(chamadas.fila).toBe(0)
    })

    it('com sessão inválida: 401, sem ler a fila', async () => {
        sessao.usuario = null
        const { r, res } = resposta()
        await handler(pedido({ token: 't' }), res)
        expect(r.status).toBe(401)
        expect(chamadas.fila).toBe(0)
    })

    it('com sessão válida (a página /recorrencia): passa e lê a fila', async () => {
        const { r, res } = resposta()
        await handler(pedido({ token: 't' }), res)
        expect(r.status).toBe(200)
        expect(chamadas.fila).toBeGreaterThan(0)
    })
})
