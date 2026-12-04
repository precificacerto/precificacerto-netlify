/**
 * O LEVANTAMENTO MANUAL (dono do produto, 04/12/2026): a conferência pura, a gravação no servidor (com o banco falso) e a janela.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

// ── o banco e as leituras da empresa, falsos ─────────────────────────────────────────────
const gravacoes: Array<{ tabela: string; op: string; valor: unknown; filtros: Array<[string, unknown]> }> = []
let erroDoLevantamento: { code: string; message: string } | null = null
let itensGravadosA: number | null = null
function consulta(tabela: string) {
    const reg = { tabela, op: 'select', valor: undefined as unknown, filtros: [] as Array<[string, unknown]> }
    const q: Record<string, unknown> = {}
    const resultado = () => {
        if (tabela === 'orcamentista_remetente_autorizado') return { data: [{ id: 'r2', nome: 'Germano', employee_id: 'e2' }, { id: 'r1', nome: 'Ana', employee_id: 'e1' }], error: null as unknown }
        if (tabela === 'orcamentista_levantamento' && reg.op === 'insert') return erroDoLevantamento ? { data: null, error: erroDoLevantamento } : { data: { id: 'lev1', numero: 42 }, error: null as unknown }
        if (tabela === 'orcamentista_levantamento_item' && reg.op === 'insert') {
            const n = itensGravadosA ?? (reg.valor as unknown[]).length
            return { data: Array.from({ length: n }, (_, i) => ({ id: `i${i}` })), error: null as unknown }
        }
        return { data: null, error: null }
    }
    Object.assign(q, {
        select: () => q, single: () => Promise.resolve(resultado()),
        insert: (v: unknown) => { reg.op = 'insert'; reg.valor = v; gravacoes.push(reg); return q },
        delete: () => { reg.op = 'delete'; gravacoes.push(reg); return q },
        eq: (c: string, v: unknown) => { reg.filtros.push([c, v]); return q },
        then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(resultado()).then(ok, ko),
    })
    return q
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: (t: string) => consulta(t) } }))
type Candidato = { tipologia: string; descricao: string; tipo: string | null; familia: string; rotulo: string; fornecedor: string; linha: string | null; larg_min_mm: number | null; larg_max_mm: number | null; alt_min_mm: number | null; alt_max_mm: number | null; n_vidros: number }
const CANDIDATOS: Candidato[] = [
    { tipologia: 'DP-02', descricao: 'JANELA DE CORRER 2 FOLHAS', tipo: null, familia: 'PVC', rotulo: 'PVC Wolf', fornecedor: 'Wolf', linha: null, larg_min_mm: null, larg_max_mm: null, alt_min_mm: 388, alt_max_mm: 2439, n_vidros: 2 },
    { tipologia: 'L60', descricao: 'PORTA', tipo: null, familia: 'ALUMINIO', rotulo: 'Alumínio VEZA', fornecedor: 'VEZA', linha: null, larg_min_mm: 600, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null, n_vidros: 0 },
]
jest.mock('@/lib/atendimentos-ia/levantamento-da-conversa', () => ({
    lerFamiliasDaEmpresa: async () => ({ ok: true, candidatos: CANDIDATOS, familias: [
        { familia: 'PVC', levantamento: { id: 'mPVC' }, calculo: { id: 'cPVC' } }, { familia: 'ALUMINIO', levantamento: { id: 'mALU' }, calculo: { id: 'cALU' } },
    ] }),
    lerVariaveisDasTipologias: async (motor: string): Promise<Record<string, unknown>> => (motor === 'mPVC'
        ? { 'DP-02': { variaveis: [{ variavel: 'ARI', descricao: 'Arremate interno', padrao: null, condicao: null, opcoes: '1 = BZ0006 - ARREMATE 65MM; 4 = SEM ARREMATE INTERNO' }] } }
        : {}),
    lerPerfilDaEmpresa: async () => ({ cores: ['BRANCO', 'PRETO'], corPredominante: 'BRANCO' }),
    familiasDoCodigo: (t: { candidatos: typeof CANDIDATOS; familias: Array<{ familia: string; calculo: { id: string } }> }) => (codigo: string) =>
        t.candidatos.filter((c) => c.tipologia === codigo).map((c) => ({ familia: c.familia, rotulo: c.rotulo, fornecedor: c.fornecedor, motorId: t.familias.find((f) => f.familia === c.familia)!.calculo.id })),
}))
jest.mock('@/lib/atendimentos-ia/vidro-padrao', () => ({
    lerVidrosPadraoDaConta: async () => ({ ok: true }),
    vidroPadraoDaEsquadria: (_c: unknown, i: { tipologia: string }) => (i.tipologia === 'DP-02' ? { texto: 'Incolor 4 mm', codigo: 'VIN04' } : null),
}))

import { conferirLevantamentoManual, faixaDaMedida, type ContextoDoLevantamentoManual } from '@/lib/atendimentos-ia/levantamento-manual'
import { criarLevantamentoManual } from '@/lib/atendimentos-ia/levantamento-manual-servidor'
import { LevantamentoManual, URL_DO_MANUAL } from '@/page-parts/levantamentos/levantamento-manual.component'

const CTX: ContextoDoLevantamentoManual = {
    tipologias: [
        { tipologia: 'DP-02', descricao: 'JANELA', familia: 'PVC', rotulo: 'PVC Wolf', larg_min_mm: null, larg_max_mm: null, alt_min_mm: 388, alt_max_mm: 2439, variaveis: [{ variavel: 'ARI', descricao: 'Arremate interno', opcoes: [{ valor: 1, rotulo: 'BZ0006' }, { valor: 4, rotulo: 'SEM' }] }] },
    ],
    vendedores: [{ remetente_id: 'r1', employee_id: 'e1', nome: 'Ana' }], cores: [], corPadrao: null,
}
const ITEM = { tipologia: 'DP-02', familia: 'PVC', largura_mm: 1500, altura_mm: 1200 }

describe('a conferência pura', () => {
    it('o levantamento certo vira as esquadrias da conversa; quantidade não dita é 1; escolha guardada', () => {
        const r = conferirLevantamentoManual({ nome: ' Geronimo ', remetente_id: 'r1', itens: [{ ...ITEM, escolhas: { ARI: 4 } }] }, CTX)
        expect(r).toEqual({ ok: true, nome: 'Geronimo', vendedor: CTX.vendedores[0], itens: [{ ordem: 1, tipologia: 'DP-02', familia: 'PVC', largura_mm: 1500, altura_mm: 1200, quantidade: 1, cor_perfil: null, vidro: null, escolhas: { ARI: 4 }, motor_id: null }] })
    })
    it('falta de nome, vendedor fora da lista e nenhuma esquadria: cada um nomeado', () => {
        const r = conferirLevantamentoManual({ nome: '', remetente_id: 'rX', itens: [] }, CTX)
        expect(r).toEqual({ ok: false, erros: ['Falta o nome do cliente.', 'Escolha o vendedor entre os liberados no orquestrador.', 'Acrescente pelo menos um item.'] })
    })
    it('tipologia de outra família, medida fora do limite, opção que não existe: por esquadria', () => {
        const r = conferirLevantamentoManual({ nome: 'X', remetente_id: 'r1', itens: [
            { ...ITEM, familia: 'ALUMINIO' }, { ...ITEM, altura_mm: 2500 }, { ...ITEM, escolhas: { ARI: 9 } }, { ...ITEM, quantidade: 0 },
        ] }, CTX)
        expect(r).toEqual({ ok: false, erros: [
            'Item 1: a tipologia DP-02 não está no motor da família escolhida.',
            'Item 2: a altura 2.500 mm fica fora da tipologia DP-02 (de 388 a 2.439 mm).',
            'Item 3: a opção 9 não existe na variável ARI.',
            'Item 4: a quantidade tem de ser um número inteiro maior que zero.',
        ] })
    })
    it('o limite que o motor não traz (nulo) nunca recusa', () => {
        expect(conferirLevantamentoManual({ nome: 'X', remetente_id: 'r1', itens: [{ ...ITEM, largura_mm: 99999 }] }, CTX).ok).toBe(true)
    })
    it('a faixa da medida', () => {
        expect(faixaDaMedida(388, 2439)).toBe('de 388 a 2.439 mm')
        expect(faixaDaMedida(600, null)).toBe('a partir de 600 mm')
        expect(faixaDaMedida(null, null)).toBeNull()
    })
})

describe('a gravação no servidor', () => {
    beforeEach(() => { gravacoes.length = 0; erroDoLevantamento = null; itensGravadosA = null })
    it('grava o levantamento do vendedor escolhido, COMPLETO, com a família, o motor e o vidro padrão só onde o vidro não foi dito', async () => {
        const r = await criarLevantamentoManual('t1', { nome: 'Geronimo', remetente_id: 'r1', itens: [{ ...ITEM, cor_perfil: 'BRANCO', escolhas: { ARI: 4 } }, { ...ITEM, cor_perfil: 'BRANCO', vidro: '8 mm temperado', escolhas: { ARI: 1 } }] })
        expect(r).toEqual({ ok: true, id: 'lev1', numero: 42, estado: 'COMPLETO', pendencias: null })
        const lev = gravacoes.find((g) => g.tabela === 'orcamentista_levantamento')!
        expect(lev.valor).toEqual({ tenant_id: 't1', remetente_id: 'r1', nome: 'Geronimo', nome_normalizado: 'geronimo', estado: 'COMPLETO', vendedor_employee_id: 'e1', vendedor_nome: 'Ana' })
        const itens = gravacoes.find((g) => g.tabela === 'orcamentista_levantamento_item')!.valor as Array<Record<string, unknown>>
        expect(itens.map((i) => [i.tenant_id, i.levantamento_id, i.familia, i.motor_id, i.motor_familia_exigida, i.vidro, i.vidro_codigo])).toEqual([
            ['t1', 'lev1', 'PVC', 'cPVC', 'PVC', 'Incolor 4 mm', 'VIN04'],
            ['t1', 'lev1', 'PVC', 'cPVC', 'PVC', '8 mm temperado', null],
        ])
    })
    it('sem a cor: EM MONTAGEM, com a pendência dita', async () => {
        const r = await criarLevantamentoManual('t1', { nome: 'Geronimo', remetente_id: 'r1', itens: [{ ...ITEM, escolhas: { ARI: 4 } }] })
        expect(r).toMatchObject({ ok: true, estado: 'EM_MONTAGEM' })
        expect((r as { pendencias: string }).pendencias).toMatch(/cor/i)
    })
    it('nome repetido do mesmo vendedor: 409 nomeando o nome', async () => {
        erroDoLevantamento = { code: '23505', message: 'dup' }
        const r = await criarLevantamentoManual('t1', { nome: 'Geronimo', remetente_id: 'r1', itens: [{ ...ITEM, cor_perfil: 'BRANCO' }] })
        expect(r).toEqual({ ok: false, status: 409, erros: ['O vendedor Ana já tem um levantamento com o nome "Geronimo". Use outro nome ou abra o existente.'] })
    })
    it('as esquadrias que não entram inteiras: o levantamento recém-criado sai (só ele, neste tenant) e a falha sobe', async () => {
        itensGravadosA = 0
        await expect(criarLevantamentoManual('t1', { nome: 'Geronimo', remetente_id: 'r1', itens: [{ ...ITEM, cor_perfil: 'BRANCO' }] })).rejects.toThrow(/gravou 0 de 1/)
        const apagou = gravacoes.find((g) => g.op === 'delete')!
        expect([apagou.tabela, apagou.filtros]).toEqual(['orcamentista_levantamento', [['id', 'lev1'], ['tenant_id', 't1']]])
    })
    it('o que a tela manda e não confere não chega ao banco', async () => {
        const r = await criarLevantamentoManual('t1', { nome: '', remetente_id: 'r1', itens: [ITEM] })
        expect(r).toMatchObject({ ok: false, status: 400 })
        expect(gravacoes.filter((g) => g.op === 'insert')).toEqual([])
    })
})

describe('a janela', () => {
    beforeAll(() => {
        Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })
        ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
        ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    })
    it('abre pelo botão, lê o contexto, manda o levantamento e mostra a recusa nomeada do servidor', async () => {
        const pedidos: Array<{ url: string; corpo?: unknown }> = []
        ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
            pedidos.push({ url, corpo: init?.body ? JSON.parse(init.body) : undefined })
            if (!init?.method) return { ok: true, status: 200, json: async () => CTX }
            return { ok: false, status: 400, json: async () => ({ error: 'O levantamento não foi gravado.', erros: ['Falta o nome do cliente.'] }) }
        })
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
        await act(async () => { root.render(<LevantamentoManual onGravado={() => {}} />) })
        await act(async () => { (host.querySelector('[data-novo-levantamento-manual]') as HTMLButtonElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(pedidos[0].url).toBe(URL_DO_MANUAL)
        expect(document.querySelectorAll('[data-esquadria-manual]')).toHaveLength(1)
        await act(async () => { (document.querySelector('[data-acrescentar-esquadria]') as HTMLButtonElement).click() })
        expect(document.querySelectorAll('[data-esquadria-manual]')).toHaveLength(2)
        await act(async () => { (document.querySelector('[data-salvar-manual]') as HTMLButtonElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(pedidos[1].corpo).toMatchObject({ nome: '', remetente_id: null, itens: [{ quantidade: 1 }, { quantidade: 1 }] })
        expect(document.querySelector('[data-erros-manual]')?.textContent).toContain('Falta o nome do cliente.')
        act(() => { root.unmount() })
        host.remove()
    })
})
