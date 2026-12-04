/**
 * O PERFIL DO VENDEDOR POR FAMÍLIA em Funcionários (dono do produto, 04/12/2026; migração 20261204001200): a rota lê e grava no tenant da SESSÃO,
 * com a permissão do módulo de funcionários; a tela mostra um contêiner por família da empresa, na ordem do catálogo, e salva só o que mudou.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { NextApiRequest, NextApiResponse } from 'next'

type Linha = Record<string, unknown>
const estado = { db: {} as Record<string, Linha[]>, semTabela: false, podeVer: true, podeEditar: true, rpc: [] as Array<{ funcao: string; args: Record<string, unknown> }> }
function consulta(tabela: string) {
    const filtros: Array<[string, (l: Linha) => boolean]> = []
    const erro = () => (tabela === 'orcamentista_vendedor_perfil_familia' && estado.semTabela ? { code: '42P01', message: 'x' } : null)
    const linhas = () => (estado.db[tabela] ?? []).filter((l) => filtros.every(([, f]) => f(l)))
    const q = {
        select: () => q,
        eq: (c: string, v: unknown) => { filtros.push([c, (l) => l[c] === v]); return q },
        in: (c: string, v: unknown[]) => { filtros.push([c, (l) => v.includes(l[c])]); return q },
        not: (c: string) => { filtros.push([c, (l) => l[c] !== null && l[c] !== undefined]); return q },
        maybeSingle: async (): Promise<{ data: Linha | null; error: unknown }> => ({ data: linhas()[0] ?? null, error: null }),
        then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: erro() ? null : linhas(), error: erro() }).then(ok),
    }
    return q
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: (t: string) => consulta(t) } }))
jest.mock('@/lib/get-caller-tenant', () => ({ getCallerContext: async () => ({ tenant_id: 'T', user_id: 'U', role: 'user', is_super_admin: false }) }))
jest.mock('@/lib/permissao-do-modulo', () => ({
    podeVerModulo: async (_c: unknown, m: string) => m === 'employees' && estado.podeVer,
    podeEditarModulo: async (_c: unknown, m: string) => m === 'employees' && estado.podeEditar,
}))
jest.mock('@/lib/atendimentos-ia/base-de-conhecimento-servidor', () => ({
    gravarPelaFuncaoComAMensagemDela: (res: { status: (n: number) => { json: (b: unknown) => unknown } }, funcao: string, args: Record<string, unknown>) => { estado.rpc.push({ funcao, args }); return res.status(200).json({ depois: {} }) },
}))

/* eslint-disable @typescript-eslint/no-require-imports */
const rota = require('@/pages/api/employees/[id]/perfil-por-familia').default
/* eslint-enable @typescript-eslint/no-require-imports */
import { lerCorpoDoPerfil } from '@/lib/perfil-do-vendedor-por-familia'

function resposta() {
    const r = { codigo: 0, corpo: undefined as unknown, setHeader: () => {}, json: (b: unknown) => { r.corpo = b; return r }, status: (n: number) => { r.codigo = n; return r } }
    return r as unknown as NextApiResponse & { corpo: unknown; codigo: number }
}
const chamar = async (metodo: string, id: string, body?: unknown) => { const res = resposta(); await rota({ method: metodo, query: { id }, body } as unknown as NextApiRequest, res); return res }

beforeEach(() => {
    estado.semTabela = false; estado.podeVer = true; estado.podeEditar = true; estado.rpc = []
    estado.db = {
        employees: [{ id: 'e-1', tenant_id: 'T' }, { id: 'e-fora', tenant_id: 'OUTRA' }],
        orcamentista_materia_prima: [{ tenant_id: 'T', familia: 'PORTA_INTERNA_MJ' }, { tenant_id: 'T', familia: 'PVC' }, { tenant_id: 'T', familia: 'PVC' }, { tenant_id: 'T', familia: null }, { tenant_id: 'OUTRA', familia: 'ALUMINIO' }],
        orcamentista_familia_catalogo: [{ chave: 'PVC', rotulo: 'PVC Wolf', ordem: 1 }, { chave: 'ALUMINIO', rotulo: 'Alumínio VEZA', ordem: 2 }, { chave: 'PORTA_INTERNA_MJ', rotulo: 'Porta Interna MJ', ordem: 3 }],
        orcamentista_vendedor_perfil_familia: [
            { tenant_id: 'T', employee_id: 'e-1', familia: 'PVC', comissao_percentual: 5, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: null, lucro_projetado_percentual: 10 },
            { tenant_id: 'OUTRA', employee_id: 'e-1', familia: 'PORTA_INTERNA_MJ', comissao_percentual: 99, comissao_modo: 'CONGELADA', reserva_tecnica_percentual: 99, lucro_projetado_percentual: 99 },
        ],
    }
})

describe('a rota', () => {
    it('GET: as famílias DA EMPRESA na ordem do catálogo, com o perfil do funcionário em cada uma (a sem perfil vem nula)', async () => {
        const r = await chamar('GET', 'e-1')
        expect(r.codigo).toBe(200)
        expect(r.corpo).toEqual({ pendente: false, familias: [
            { familia: 'PVC', rotulo: 'PVC Wolf', valores: { comissao_modo: 'PROPORCIONAL', comissao_percentual: 5, lucro_projetado_percentual: 10, reserva_tecnica_percentual: null } },
            { familia: 'PORTA_INTERNA_MJ', rotulo: 'Porta Interna MJ', valores: null },
        ] })
    })
    it('o funcionário de outra empresa: 404, nada lido nem gravado', async () => {
        expect((await chamar('GET', 'e-fora')).codigo).toBe(404)
        expect((await chamar('PUT', 'e-fora', { familia: 'PVC', valores: { comissao_percentual: 1 } })).codigo).toBe(404)
        expect(estado.rpc).toEqual([])
    })
    it('sem a tabela (a migração não aplicada): pendente', async () => {
        estado.semTabela = true
        expect((await chamar('GET', 'e-1')).corpo).toEqual({ pendente: true })
    })
    it('PUT: a função do banco com o tenant e o autor da SESSÃO, a família e só os valores do corpo', async () => {
        const r = await chamar('PUT', 'e-1', { familia: 'PVC', valores: { comissao_percentual: 7, comissao_modo: null } })
        expect(r.codigo).toBe(200)
        expect(estado.rpc).toEqual([{ funcao: 'orcamentista_gravar_perfil_do_vendedor', args: { p_tenant: 'T', p_por: 'U', p_employee: 'e-1', p_familia: 'PVC', p_valores: { comissao_percentual: 7, comissao_modo: null } } }])
    })
    it('sem permissão: 403 — ver para ler, editar para gravar', async () => {
        estado.podeVer = false
        expect((await chamar('GET', 'e-1')).codigo).toBe(403)
        estado.podeVer = true; estado.podeEditar = false
        expect((await chamar('GET', 'e-1')).codigo).toBe(200)
        expect((await chamar('PUT', 'e-1', { familia: 'PVC', valores: { comissao_percentual: 1 } })).codigo).toBe(403)
        expect(estado.rpc).toEqual([])
    })
    it('o corpo errado é recusado antes do banco, nomeando', async () => {
        const r = await chamar('PUT', 'e-1', { familia: 'PVC', valores: { comissao_percentual: 101 } })
        expect(r.codigo).toBe(400)
        expect(estado.rpc).toEqual([])
    })
})

describe('o corpo (puro)', () => {
    it('aceita percentual de 0 a 100, o modo da lista e o vazio (null)', () => {
        expect(lerCorpoDoPerfil({ familia: 'PVC', valores: { comissao_percentual: 0, lucro_projetado_percentual: 100, comissao_modo: 'CONGELADA', reserva_tecnica_percentual: null } }))
            .toEqual({ ok: true, familia: 'PVC', valores: { comissao_percentual: 0, lucro_projetado_percentual: 100, comissao_modo: 'CONGELADA', reserva_tecnica_percentual: null } })
    })
    it.each([
        ['acima de 100', { comissao_percentual: 100.01 }, 'Comissão (%): um número de 0 a 100, ou vazio.'],
        ['negativo', { lucro_projetado_percentual: -1 }, 'Lucro projetado (%): um número de 0 a 100, ou vazio.'],
        ['texto', { reserva_tecnica_percentual: '5' }, 'Reserva técnica (%): um número de 0 a 100, ou vazio.'],
        ['modo fora da lista', { comissao_modo: 'FIXA' }, 'Formato da comissão: escolha Proporcional ou Congelada.'],
        ['campo desconhecido', { margem: 1 }, 'Campo desconhecido: margem.'],
    ])('recusa %s, nomeando', (_n, valores, frase) => {
        expect(lerCorpoDoPerfil({ familia: 'PVC', valores })).toEqual({ ok: false, erros: [frase] })
    })
    it('sem família ou sem valores, recusa', () => {
        expect(lerCorpoDoPerfil({ familia: 'pvc', valores: {} })).toEqual({ ok: false, erros: ['Falta a família.'] })
        expect(lerCorpoDoPerfil({ familia: 'PVC' })).toEqual({ ok: false, erros: ['Faltam os valores.'] })
    })
})

describe('a tela', () => {
    beforeAll(() => {
        ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
        Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })
        ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
    })
    it('um contêiner por família, e salvar manda SÓ o campo mudado daquela família', async () => {
        const pedidos: Array<{ url: string; metodo: string; corpo: unknown }> = []
        const lido: Record<string, unknown> = { pendente: false, familias: [
            { familia: 'PVC', rotulo: 'PVC Wolf', valores: { comissao_modo: 'PROPORCIONAL', comissao_percentual: 5, lucro_projetado_percentual: 10, reserva_tecnica_percentual: null } },
            { familia: 'ALUMINIO', rotulo: 'Alumínio VEZA', valores: null },
        ] }
        ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
            pedidos.push({ url, metodo: init?.method ?? 'GET', corpo: init?.body ? JSON.parse(init.body) : undefined })
            return { ok: true, status: 200, json: async () => (init?.method === 'PUT' ? { depois: {} } : lido) }
        })
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { PerfilPorFamilia } = require('@/page-parts/funcionarios/perfil-por-familia.component')
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
        await act(async () => { root.render(<PerfilPorFamilia employeeId="e-1" />) })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(Array.from(host.querySelectorAll('[data-perfil-da-familia]')).map((c) => c.getAttribute('data-perfil-da-familia'))).toEqual(['PVC', 'ALUMINIO'])
        expect(host.querySelector('[data-perfil-da-familia="ALUMINIO"]')!.textContent).toContain('Sem perfil nesta família')
        const salvarPvc = host.querySelector('[data-salvar-perfil="PVC"]') as HTMLButtonElement
        expect(salvarPvc.disabled).toBe(true)
        const entrada = host.querySelector('[data-campo="PVC:lucro_projetado_percentual"] input') as HTMLInputElement
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
        await act(async () => { setter.call(entrada, '12'); entrada.dispatchEvent(new Event('input', { bubbles: true })) })
        await act(async () => { entrada.dispatchEvent(new Event('blur', { bubbles: true })) })
        expect(salvarPvc.disabled).toBe(false)
        await act(async () => { salvarPvc.click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([{ url: '/api/employees/e-1/perfil-por-familia', metodo: 'PUT', corpo: { familia: 'PVC', valores: { lucro_projetado_percentual: 12 } } }])
        act(() => { root.unmount() })
        host.remove()
    })
})
