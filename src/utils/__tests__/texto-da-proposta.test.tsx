/**
 * O TEXTO DO FIM DA PROPOSTA por família e por tipologia (dono do produto, 04/12/2026; migração 20261204000500): a montagem, a rota da empresa e a tela.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { NextApiRequest, NextApiResponse } from 'next'

import { textoLivreDaProposta } from '@/lib/atendimentos-ia/texto-da-proposta'

describe('a montagem do texto', () => {
    const L = [
        { familia: 'PVC', tipologia: null, texto: 'Texto da família PVC.' },
        { familia: 'PVC', tipologia: 'DP-02', texto: 'Texto da DP-02.' },
        { familia: 'PVC', tipologia: 'DP-17', texto: null },
        { familia: 'ALUMINIO', tipologia: null, texto: null },
    ]
    it('a família e depois cada tipologia do orçamento que tem o seu, uma vez só, na ordem em que aparece', () => {
        expect(textoLivreDaProposta('Padrão.', L, 'PVC', ['DP-17', 'DP-02', 'DP-02', null])).toBe('Texto da família PVC.\nTexto da DP-02.')
    })
    it('sem a linha da família, o padrão do super admin; com a linha nula (a empresa limpou), nada da família', () => {
        expect(textoLivreDaProposta('Padrão.', [{ familia: 'PVC', tipologia: 'DP-02', texto: 'Texto da DP-02.' }], 'PVC', ['DP-02'])).toBe('Padrão.\nTexto da DP-02.')
        expect(textoLivreDaProposta('Padrão.', L, 'ALUMINIO', ['L60'])).toBeNull()
    })
    it('sem a tabela (a migração pendente) ou sem família no orçamento: o padrão, como antes', () => {
        expect(textoLivreDaProposta('Padrão.', null, 'PVC', ['DP-02'])).toBe('Padrão.')
        expect(textoLivreDaProposta('Padrão.', L, null, ['DP-02'])).toBe('Padrão.')
    })
})

const banco = { erro: null as { code: string; message: string } | null, linhas: [] as unknown[], padrao: 'Padrão.' }
const chamadas: Array<{ funcao: string; args: Record<string, unknown> }> = []
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (t: string) => {
            const q: Record<string, unknown> = {}
            Object.assign(q, {
                select: () => q, eq: () => q,
                maybeSingle: async (): Promise<{ data: unknown; error: unknown }> => ({ data: { orcamento_observacoes: banco.padrao }, error: null }),
                then: (ok: (v: unknown) => unknown) => Promise.resolve(t === 'orcamentista_texto_da_proposta' ? { data: banco.erro ? null : banco.linhas, error: banco.erro } : { data: [], error: null }).then(ok),
            })
            return q
        },
    },
}))
jest.mock('@/lib/atendimentos-ia/orcamentista-da-empresa', () => ({ MODULO_DO_ORCAMENTISTA: 'orcamentista', chamadorDoOrcamentista: async () => ({ tenant_id: 'T', user_id: 'U' }) }))
jest.mock('@/lib/atendimentos-ia/base-de-conhecimento-servidor', () => ({
    gravarPelaFuncaoComAMensagemDela: (res: { status: (n: number) => { json: (b: unknown) => unknown } }, funcao: string, args: Record<string, unknown>) => { chamadas.push({ funcao, args }); return res.status(200).json({ ok: true }) },
    metodoNaoPermitido: (res: { status: (n: number) => { json: (b: unknown) => unknown } }) => res.status(405).json({}),
}))
// eslint-disable-next-line @typescript-eslint/no-require-imports
const rota = require('@/pages/api/atendimentos-ia/familia/proposta')
function resposta() {
    const r = { codigo: 0, corpo: undefined as unknown, setHeader: () => {}, status(n: number) { r.codigo = n; return r }, json(b: unknown) { r.corpo = b; return r } }
    return r
}

describe('a rota da empresa', () => {
    beforeEach(() => { chamadas.length = 0; banco.erro = null; banco.linhas = [{ familia: 'PVC', tipologia: null, texto: 'X' }] })
    it('GET: o padrão do super admin e as linhas da empresa', async () => {
        const r = resposta()
        await rota.default({ method: 'GET', query: {} } as unknown as NextApiRequest, r as unknown as NextApiResponse)
        expect([r.codigo, r.corpo]).toEqual([200, { pendente: false, padrao: 'Padrão.', linhas: [{ familia: 'PVC', tipologia: null, texto: 'X' }] }])
    })
    it('sem a tabela: GET diz pendente; PUT recusa nomeando a migração', async () => {
        banco.erro = { code: '42P01', message: 'relation does not exist' }
        const g = resposta()
        await rota.default({ method: 'GET', query: {} } as unknown as NextApiRequest, g as unknown as NextApiResponse)
        expect(g.corpo).toEqual({ pendente: true, padrao: null, linhas: [] })
        const p = resposta()
        await rota.default({ method: 'PUT', query: {}, body: { familia: 'PVC', texto: 'Y' } } as unknown as NextApiRequest, p as unknown as NextApiResponse)
        expect([p.codigo, p.corpo]).toEqual([409, { error: rota.FRASE_SEM_A_MIGRACAO }])
        expect(chamadas).toEqual([])
    })
    it('PUT grava pela função, no tenant e com o autor da sessão; a tipologia só vai quando dita', async () => {
        await rota.default({ method: 'PUT', query: { tenant: 'OUTRO' }, body: { familia: 'PVC', texto: 'Y' } } as unknown as NextApiRequest, resposta() as unknown as NextApiResponse)
        await rota.default({ method: 'PUT', query: {}, body: { familia: 'PVC', tipologia: 'DP-02', texto: null } } as unknown as NextApiRequest, resposta() as unknown as NextApiResponse)
        expect(chamadas).toEqual([
            { funcao: 'superadmin_gravar_texto_da_proposta', args: { p_tenant: 'T', p_por: 'U', p_alvo: { familia: 'PVC', texto: 'Y' } } },
            { funcao: 'superadmin_gravar_texto_da_proposta', args: { p_tenant: 'T', p_por: 'U', p_alvo: { familia: 'PVC', tipologia: 'DP-02', texto: null } } },
        ])
    })
})

describe('a tela', () => {
    beforeAll(() => {
        ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
        Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })
    })
    it('sem linha da família, mostra o padrão do super admin marcado; salvar manda o texto da família', async () => {
        const pedidos: Array<{ metodo: string; corpo: unknown }> = []
        ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (_u: string, init?: { method?: string; body?: string }) => {
            pedidos.push({ metodo: init?.method ?? 'GET', corpo: init?.body ? JSON.parse(init.body) : null })
            return { ok: true, status: 200, json: async (): Promise<unknown> => ({ pendente: false, padrao: 'Padrão do super admin.', linhas: [] as unknown[] }) }
        })
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { TextoDaProposta } = require('@/page-parts/estoque/texto-da-proposta.component')
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
        await act(async () => { root.render(<TextoDaProposta familia="PVC" />) })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        const area = host.querySelector('textarea') as HTMLTextAreaElement
        expect(area.value).toBe('Padrão do super admin.')
        expect(host.textContent).toContain('padrão do super admin')
        await act(async () => {
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, 'Guarnição 70 mm no interno.')
            area.dispatchEvent(new Event('input', { bubbles: true }))
        })
        await act(async () => { (host.querySelector('[data-gravar-texto-da-proposta]') as HTMLButtonElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({ familia: 'PVC', tipologia: null, texto: 'Guarnição 70 mm no interno.' })
        act(() => { root.unmount() })
        host.remove()
    })
})
