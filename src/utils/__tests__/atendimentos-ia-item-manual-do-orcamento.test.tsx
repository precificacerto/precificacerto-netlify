/**
 * PORTÃO — O ITEM MANUAL DO ORÇAMENTO (dono do produto, 07/12/2026): o pop-up "Adicionar item" (tipologia, largura, altura, quantidade, variáveis) e a
 * leitura do motor que o alimenta. A leitura do motor é falsa (as duas funções de `levantamento-da-conversa`); o que se afirma é o que o pop-up recebe e o
 * que a validação aceita.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})

const motor = {
    familias: { ok: true, familias: [{ familia: 'PORTA_INTERNA_MJ', rotulo: 'Porta interna MJ', levantamento: { id: 'motor-1' } }, { familia: 'PVC', rotulo: 'PVC', levantamento: { id: 'motor-2' } }],
        candidatos: [
            { tipologia: 'PI-01', descricao: 'Porta de giro', familia: 'PORTA_INTERNA_MJ', rotulo: 'Porta interna MJ', larg_min_mm: 600, larg_max_mm: 1000, alt_min_mm: null, alt_max_mm: null },
            { tipologia: 'DP-02', descricao: 'Janela', familia: 'PVC', rotulo: 'PVC', larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null },
        ] } as unknown,
    variaveis: {
        'PI-01': { variaveis: [
            { variavel: 'ARI', descricao: 'Arremate interno', padrao: null, tem_padrao: true, condicao: null, opcoes: '1 = ARREMATE 65MM; 4 = SEM ARREMATE' },
            { variavel: 'AT', descricao: 'Altura da travessa', padrao: null, tem_padrao: false, condicao: null, opcoes: null },
            { variavel: 'HI', descricao: 'Ciente', padrao: null, tem_padrao: true, condicao: null, opcoes: null },
        ] },
    } as Record<string, unknown>,
}
jest.mock('@/lib/atendimentos-ia/levantamento-da-conversa', () => ({
    lerFamiliasDaEmpresa: async () => motor.familias,
    lerVariaveisDasTipologias: async () => motor.variaveis,
}))

/* eslint-disable @typescript-eslint/no-require-imports */
const M = require('@/lib/atendimentos-ia/item-manual-do-orcamento') as typeof import('@/lib/atendimentos-ia/item-manual-do-orcamento')
const { ItemManualDoOrcamento, itemDoPopup } = require('@/page-parts/atendimentos-ia/item-manual-do-orcamento.component') as typeof import('@/page-parts/atendimentos-ia/item-manual-do-orcamento.component')
/* eslint-enable @typescript-eslint/no-require-imports */

describe('a leitura do motor para o pop-up', () => {
    it('orçamento com família: só as tipologias dela; sem família (manual): as de todas', async () => {
        const a = await M.tipologiasDoPopup('T', 'PORTA_INTERNA_MJ')
        expect('tipologias' in a && a.tipologias.map((t) => t.tipologia)).toEqual(['PI-01'])
        const b = await M.tipologiasDoPopup('T', null)
        expect('tipologias' in b && b.tipologias.map((t) => t.tipologia)).toEqual(['PI-01', 'DP-02'])
    })
    it('família sem tipologia no motor: recusa nomeada, nunca lista vazia', async () => {
        const r = await M.tipologiasDoPopup('T', 'NAO_EXISTE')
        expect('frase' in r && r.frase).toMatch(/Nenhuma tipologia/)
    })
    it('as variáveis: a de opção (com extenso) e a sem opção e sem padrão (número); a sem opção COM padrão não aparece', async () => {
        const r = await M.variaveisDoPopup('T', 'PORTA_INTERNA_MJ', 'PI-01')
        expect('variaveis' in r && r.variaveis.map((v) => [v.variavel, v.opcoes?.length ?? null, v.tem_padrao])).toEqual([['ARI', 2, true], ['AT', null, false]])
    })
    it('tipologia de outra família é recusada', async () => {
        const r = await M.variaveisDoPopup('T', 'PORTA_INTERNA_MJ', 'DP-02')
        expect('frase' in r && r.frase).toMatch(/não é da família/)
    })
    it('a conferência: variável da tipologia com opção válida passa; variável alheia e opção inexistente recusam', async () => {
        expect(await M.recusasDasVariaveis('T', 'PORTA_INTERNA_MJ', 'PI-01', { ARI: 1, AT: 700 })).toEqual([])
        expect((await M.recusasDasVariaveis('T', 'PORTA_INTERNA_MJ', 'PI-01', { ZZ: 1 }))[0]).toMatch(/ZZ não é escolha/)
        expect((await M.recusasDasVariaveis('T', 'PORTA_INTERNA_MJ', 'PI-01', { ARI: 9 }))[0]).toMatch(/opção 9 não existe/)
    })
})

describe('o item que o pop-up monta', () => {
    const ok = { tipologia: 'PI-01', familia: 'PORTA_INTERNA_MJ', largura: 800, altura: 2100, quantidade: 2 }
    it('com as medidas e a quantidade: o item, as variáveis em branco fora, o texto vazio nulo', () => {
        expect(itemDoPopup({ ...ok, cor: ' ', variaveis: { ARI: 1, AT: null, X: undefined } })).toEqual({
            tipologia: 'PI-01', familia: 'PORTA_INTERNA_MJ', largura_mm: 800, altura_mm: 2100, quantidade: 2, cor_perfil: null, vidro: null, obs: null, escolhas: { ARI: 1 },
        })
    })
    it('falta tipologia, largura, altura ou quantidade: recusa nomeando, nunca zero', () => {
        for (const [campo, trecho] of [['tipologia', 'tipologia'], ['largura', 'Largura'], ['altura', 'Altura'], ['quantidade', 'Quantidade']] as const) {
            const r = itemDoPopup({ ...ok, [campo]: campo === 'tipologia' ? undefined : 0 })
            expect('recusas' in r && r.recusas.join(' ')).toContain(trecho === 'tipologia' ? 'Escolha a tipologia' : trecho)
        }
        const r = itemDoPopup({ ...ok, largura: 800.5 })
        expect('recusas' in r).toBe(true)
    })
})

describe('o pop-up na tela', () => {
    it('aberto: lê as tipologias do orçamento e mostra os campos', async () => {
        const chamadas: string[] = []
        ;(globalThis as { fetch: unknown }).fetch = async (url: string) => {
            chamadas.push(url)
            return { ok: true, json: async () => ({ familia: 'PORTA_INTERNA_MJ', tipologias: [{ tipologia: 'PI-01', descricao: 'Porta de giro', familia: 'PORTA_INTERNA_MJ', rotulo: 'Porta interna MJ' }] as unknown[] }) }
        }
        const host = document.createElement('div'); document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- a raiz do React 19 monta aqui, sem a testing-library (como os outros testes de tela)
        await act(async () => { root.render(<ItemManualDoOrcamento orcamentoId="o-1" aberto aoCancelar={() => {}} aoAdicionar={() => {}} />) })
        for (let k = 0; k < 4; k++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(chamadas).toEqual(['/api/atendimentos-ia/orcamentos/o-1/tipologias'])
        const texto = document.body.textContent ?? ''
        for (const rotulo of ['Adicionar item', 'Tipologia', 'Largura (mm)', 'Altura (mm)', 'Quantidade']) expect(texto).toContain(rotulo)
        act(() => root.unmount()); host.remove()
    })
    it('adicionar sem preencher: recusa na tela e NÃO adiciona', async () => {
        ;(globalThis as { fetch: unknown }).fetch = async () => ({ ok: true, json: async () => ({ tipologias: [] as unknown[] }) })
        const adicionar = jest.fn()
        const host = document.createElement('div'); document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- a raiz do React 19 monta aqui, sem a testing-library (como os outros testes de tela)
        await act(async () => { root.render(<ItemManualDoOrcamento orcamentoId="o-1" aberto aoCancelar={() => {}} aoAdicionar={adicionar} />) })
        for (let k = 0; k < 4; k++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        const ok = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent ?? '').replace(/\s/g, '') === 'Adicionar') as HTMLButtonElement
        await act(async () => { ok.click() })
        expect(adicionar).not.toHaveBeenCalled()
        expect(document.querySelector('[data-recusas-do-popup]')?.textContent).toContain('Escolha a tipologia')
        act(() => root.unmount()); host.remove()
    })
})
