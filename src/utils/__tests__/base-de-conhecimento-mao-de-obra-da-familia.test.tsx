/**
 * PORTÃO — A MÃO DE OBRA PRODUTIVA DA FAMÍLIA (dono do produto, 08/12/2026; migrações 20261208000400 e 20261208000500):
 *   (1) o corpo do PUT /mao-de-obra-da-materia-prima: uuid e `mao_de_obra_id` uuid ou null (a principal); ausente é recusa;
 *   (2) a rota chama a função com o autor da sessão e o tenant do pedido;
 *   (3) a leitura da árvore: as mãos de obra do tenant; tabela ainda não aplicada = ausente (a tela não mostra o seletor); outra falha é erro;
 *   (4) a tela: sem vínculo mostra a principal (com o rótulo dela); escolher a principal grava nulo; a arquivada só aparece se for a vinculada.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { lerCorpoDaMaoDeObraDaMateriaPrima } from '@/lib/atendimentos-ia/base-de-conhecimento'
import {
    MaoDeObraDaFamilia, VALOR_DA_PRINCIPAL, maoDeObraParaGravar, opcoesDaMaoDeObra,
} from '@/page-parts/atendimentos-ia/base-de-conhecimento/mao-de-obra-da-familia.component'
import type { MaoDeObraDaEmpresa } from '@/page-parts/atendimentos-ia/base-de-conhecimento/arvore'

const respostaDoBanco: { data: unknown; error: unknown; tabela?: string; tenant?: string } = { data: [], error: null }
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (tabela: string) => ({
            select: () => ({
                eq: (_k: string, v: string) => { respostaDoBanco.tabela = tabela; respostaDoBanco.tenant = v; return Promise.resolve({ data: respostaDoBanco.data, error: respostaDoBanco.error }) },
            }),
        }),
    },
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({
        matches: false, media: q, onchange: null as ((e: unknown) => void) | null,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})

const MP = '79d764fe-4acd-43e2-bed9-38e20667ca3d'
const MO = '0b6f3c1e-9a7d-4c2b-8e1f-3d5a6b7c8d9e'
const PRINCIPAL: MaoDeObraDaEmpresa = { id: 'p', nome: 'Produção', principal: true, ordem: 0, arquivada_em: null }
const ALUMINIO: MaoDeObraDaEmpresa = { id: 'a', nome: 'Alumínio', principal: false, ordem: 2, arquivada_em: null }
const VIDRO: MaoDeObraDaEmpresa = { id: 'v', nome: 'Vidro', principal: false, ordem: 1, arquivada_em: null }
const VELHA: MaoDeObraDaEmpresa = { id: 'x', nome: 'Antiga', principal: false, ordem: 3, arquivada_em: '2026-12-01T00:00:00Z' }

describe('(1) o corpo da mão de obra da família', () => {
    it('uuid e uuid; null é a principal', () => {
        expect(lerCorpoDaMaoDeObraDaMateriaPrima({ materia_prima: MP, mao_de_obra_id: MO })).toEqual({ materia_prima: MP, mao_de_obra_id: MO, erros: [] })
        expect(lerCorpoDaMaoDeObraDaMateriaPrima({ materia_prima: MP, mao_de_obra_id: null })).toEqual({ materia_prima: MP, mao_de_obra_id: null, erros: [] })
    })
    it('mao_de_obra_id ausente, texto que não é uuid, `por` e campo desconhecido são recusados', () => {
        expect(lerCorpoDaMaoDeObraDaMateriaPrima({ materia_prima: MP }).erros).toEqual([{ campo: 'mao_de_obra_id', mensagem: 'obrigatório: o id da mão de obra, ou null para a principal' }])
        expect(lerCorpoDaMaoDeObraDaMateriaPrima({ materia_prima: MP, mao_de_obra_id: 'abc' }).erros.map((e) => e.campo)).toEqual(['mao_de_obra_id'])
        expect(lerCorpoDaMaoDeObraDaMateriaPrima({ materia_prima: 'x', mao_de_obra_id: null, por: 'y', tenant_id: 1 }).erros.map((e) => e.campo).sort()).toEqual(['materia_prima', 'por', 'tenant_id'])
        expect(lerCorpoDaMaoDeObraDaMateriaPrima([]).erros.map((e) => e.campo)).toEqual(['corpo'])
    })
})

describe('(2) a rota', () => {
    it('chama a função com o tenant do pedido, o autor da sessão e o corpo lido', async () => {
        const gravar = jest.fn((res: { status: (n: number) => { json: (b: unknown) => void } }) => { res.status(200).json({ ok: true }) })
        let handler: (req: unknown, res: unknown) => Promise<unknown> = async () => undefined
        jest.isolateModules(() => {
            jest.doMock('@/lib/get-caller-tenant', () => ({ superAdminOu404: async () => ({ user_id: 'autor', tenant_id: 'outro' }) }))
            jest.doMock('@/lib/atendimentos-ia/base-de-conhecimento-servidor', () => ({
                empresaDoPedido: async () => 'tenant-do-pedido',
                gravarPelaFuncaoComAMensagemDela: (res: never, fn: string, args: unknown) => { gravar(res); (gravar as unknown as { args: unknown[] }).args = [fn, args] },
                metodoNaoPermitido: jest.fn(), recusaNomeada: jest.fn(), falhaDeLeitura: jest.fn(),
            }))
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            handler = require('@/pages/api/super-admin/base-de-conhecimento/mao-de-obra-da-materia-prima').default
        })
        const res = { status: jest.fn(() => ({ json: jest.fn() })), setHeader: jest.fn() }
        await handler({ method: 'PUT', query: {}, body: { materia_prima: MP, mao_de_obra_id: MO } }, res)
        expect((gravar as unknown as { args: unknown[] }).args).toEqual(['superadmin_definir_mao_de_obra_da_materia_prima', {
            p_tenant: 'tenant-do-pedido', p_por: 'autor', p_materia_prima: MP, p_mao_de_obra_id: MO,
        }])
    })
})

describe('(3) a leitura das mãos de obra na árvore', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { lerMaosDeObraDaEmpresa, FalhaDeLeitura } = require('@/lib/atendimentos-ia/base-de-conhecimento-servidor')
    it('lê pelo tenant, em ordem', async () => {
        respostaDoBanco.data = [ALUMINIO, PRINCIPAL, VIDRO]; respostaDoBanco.error = null
        expect(await lerMaosDeObraDaEmpresa('T1')).toEqual([PRINCIPAL, VIDRO, ALUMINIO])
        expect(respostaDoBanco.tabela).toBe('mao_de_obra_produtiva')
        expect(respostaDoBanco.tenant).toBe('T1')
    })
    it('tabela ainda não aplicada: ausente; outra falha: erro com o código', async () => {
        respostaDoBanco.data = null; respostaDoBanco.error = { code: '42P01' }
        expect(await lerMaosDeObraDaEmpresa('T1')).toBeUndefined()
        respostaDoBanco.error = { code: '42501' }
        await expect(lerMaosDeObraDaEmpresa('T1')).rejects.toBeInstanceOf(FalhaDeLeitura)
    })
})

describe('(4) a tela da família', () => {
    it('as opções: a principal primeiro, com o rótulo dela; as ativas por ordem; a arquivada só se vinculada', () => {
        expect(opcoesDaMaoDeObra([ALUMINIO, PRINCIPAL, VIDRO, VELHA], null).map((o) => o.label)).toEqual(['Produção (principal)', 'Vidro', 'Alumínio'])
        expect(opcoesDaMaoDeObra([PRINCIPAL, VELHA], 'x').map((o) => o.label)).toEqual(['Produção (principal)', 'Antiga (arquivada)'])
        expect(opcoesDaMaoDeObra([ALUMINIO], null)[0]).toEqual({ value: VALOR_DA_PRINCIPAL, label: 'Principal (principal)' })
    })
    it('escolher a principal grava nulo; outra grava o id', () => {
        expect(maoDeObraParaGravar(VALOR_DA_PRINCIPAL)).toBeNull()
        expect(maoDeObraParaGravar('a')).toBe('a')
    })
    it('sem vínculo a tela mostra a principal; com vínculo, a vinculada', async () => {
        const montar = async (maoDeObraId: string | null) => {
            const el = document.createElement('div'); document.body.appendChild(el)
            const raiz = createRoot(el)
            // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
            await act(async () => { raiz.render(<MaoDeObraDaFamilia maos={[PRINCIPAL, VIDRO, ALUMINIO]} maoDeObraId={maoDeObraId} travado={false} aoVincular={async () => undefined} />) })
            const texto = el.querySelector('.ant-select-selection-item')?.textContent
            await act(async () => raiz.unmount())
            return texto
        }
        expect(await montar(null)).toBe('Produção (principal)')
        expect(await montar('a')).toBe('Alumínio')
    })
})
