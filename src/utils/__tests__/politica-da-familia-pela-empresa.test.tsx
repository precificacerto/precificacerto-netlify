/**
 * A POLÍTICA E AS INSTRUÇÕES DA FAMÍLIA EDITADAS PELA EMPRESA (dono do produto, 04/12/2026): "o padrão de arremate, guarnição, é tudo copiado do
 * superadmin e ele pode ser alterado dentro da família". As rotas da empresa usam o tenant e o autor da SESSÃO (nunca o da query), a permissão do
 * módulo ('editar' para gravar) e a mesma função do banco; a tela, dentro da aba da família, mostra só aquela família.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { NextApiRequest, NextApiResponse } from 'next'

const chamadas: Array<{ funcao?: string; args?: Record<string, unknown>; permissao?: string }> = []
jest.mock('@/lib/atendimentos-ia/orcamentista-da-empresa', () => ({
    MODULO_DO_ORCAMENTISTA: 'orcamentista',
    chamadorDoOrcamentista: async (_req: unknown, _res: unknown, permissao: string) => { chamadas.push({ permissao }); return { tenant_id: 'T-sessao', user_id: 'U-sessao' } },
}))
jest.mock('@/lib/atendimentos-ia/base-de-conhecimento-servidor', () => ({
    gravarPelaFuncaoComAMensagemDela: (res: { status: (n: number) => { json: (b: unknown) => unknown } }, funcao: string, args: Record<string, unknown>) => { chamadas.push({ funcao, args }); return res.status(200).json({ ok: true }) },
    falhaDeLeitura: (res: { status: (n: number) => { json: (b: unknown) => unknown } }) => res.status(500).json({}),
    metodoNaoPermitido: (res: { status: (n: number) => { json: (b: unknown) => unknown } }) => res.status(405).json({}),
}))
jest.mock('@/lib/atendimentos-ia/tela-da-natureza-servidor', () => ({
    lerTelaDaNatureza: async (t: string): Promise<Record<string, unknown>> => ({ ok: true, lido: t, familias: [] }),
    recusaDoVidroDaLinha: async (): Promise<string | null> => null,
}))

/* eslint-disable @typescript-eslint/no-require-imports */
const natureza = require('@/pages/api/atendimentos-ia/familia/natureza').default
const textos = require('@/pages/api/atendimentos-ia/familia/textos').default
/* eslint-enable @typescript-eslint/no-require-imports */
function resposta() {
    const r = { status: 0, corpo: undefined as unknown, setHeader: () => {}, json: (b: unknown) => { r.corpo = b; return r } }
    return Object.assign(r, { status: (n: number) => { (r as unknown as { codigo: number }).codigo = n; return r } }) as unknown as NextApiResponse & { corpo: unknown; codigo: number }
}

describe('as rotas da empresa', () => {
    beforeEach(() => { chamadas.length = 0 })
    it('GET lê a tela do tenant da SESSÃO, mesmo com outro tenant na query', async () => {
        const res = resposta()
        await natureza({ method: 'GET', query: { tenant: 'OUTRO' } } as unknown as NextApiRequest, res)
        expect(res.corpo).toMatchObject({ lido: 'T-sessao' })
        expect(chamadas[0].permissao).toBe('ver')
    })
    it('PUT grava pela função do banco com o tenant e o autor da sessão, e exige editar', async () => {
        const res = resposta()
        await natureza({ method: 'PUT', query: { tenant: 'OUTRO' }, body: { linha: { familia: 'PVC', variavel: 'ARI', natureza: 'POLITICA', opcao_padrao: 'BZ1770' } } } as unknown as NextApiRequest, res)
        expect(chamadas.map((c) => c.permissao ?? c.funcao)).toEqual(['editar', 'superadmin_gravar_natureza'])
        expect(chamadas[1].args).toMatchObject({ p_tenant: 'T-sessao', p_por: 'U-sessao', p_linha: { familia: 'PVC', variavel: 'ARI', natureza: 'POLITICA', opcao_padrao: 'BZ1770' } })
    })
    it('a instrução da família: a função dos textos, no tenant e com o autor da sessão', async () => {
        const res = resposta()
        await textos({ method: 'PUT', query: {}, body: { familia: 'PVC', texto: 'Guarnição 70 mm no interno.' } } as unknown as NextApiRequest, res)
        expect(chamadas.map((c) => c.permissao ?? c.funcao)).toEqual(['editar', 'superadmin_gravar_texto_do_caminho'])
        expect(chamadas[1].args).toMatchObject({ p_tenant: 'T-sessao', p_por: 'U-sessao', p_alvo: { familia: 'PVC', texto: 'Guarnição 70 mm no interno.' } })
    })
})

describe('a tela, dentro da família', () => {
    beforeAll(() => {
        ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
        Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })
        ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
    })
    it('sem tenant, lê pela rota da empresa e mostra só a família da aba', async () => {
        const urls: string[] = []
        const familia = (f: string, r: string) => ({ familia: f, rotulo: r, motor: { id: 'm', nome: 'Motor' }, formatos: [] as string[], textos: null as unknown, vidros: [] as unknown[], variaveis: [] as unknown[], linhas: [] as unknown[] })
        ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string) => { urls.push(url); return { ok: true, status: 200, json: async () => ({ ok: true, familias: [familia('PVC', 'PVC Wolf'), familia('ALUMINIO', 'Alumínio VEZA')] }) } })
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { NaturezaDaVariavel, ROTA_DA_NATUREZA_DA_EMPRESA } = require('@/page-parts/atendimentos-ia/natureza/natureza-da-variavel.component')
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
        await act(async () => { root.render(<NaturezaDaVariavel tenantId={null} familia="ALUMINIO" />) })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(urls).toEqual([ROTA_DA_NATUREZA_DA_EMPRESA])
        expect(ROTA_DA_NATUREZA_DA_EMPRESA).toBe('/api/atendimentos-ia/familia/natureza')
        expect(Array.from(host.querySelectorAll('[data-familia]')).map((c) => c.getAttribute('data-familia'))).toEqual(['ALUMINIO'])
        act(() => { root.unmount() })
        host.remove()
    })
})
