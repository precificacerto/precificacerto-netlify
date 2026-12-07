/**
 * Atribuições por setor na aba "Conexão do orquestrador" (dono do produto, 03/12/2026): habilitar o setor e quem fala com o agente dele.
 * O cartão Comercial é o orçamentista: a chave é a autorização REAL (a rota `/autorizados`), com as travas que eram da tabela da célula
 * (sem telefone: inoperante e sem POST; divergência: aviso e "Usar o do cadastro"). Os demais setores são demonstração.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import {
    AtribuicoesPorSetor, SETOR_DO_ORCAMENTISTA, atribuirPessoa, habilitarSetor, podeFalarComOSetor, type Atribuicoes, type PessoaDaLista,
} from '@/page-parts/conectividade/atribuicoes-por-setor.component'
import { SETORES_DOS_AGENTES } from '@/page-parts/fluxo-da-venda/demonstracao.component'
import { ROUTES } from '@/constants/routes'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
jest.mock('next/link', () => ({ __esModule: true, default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement('a', { href }, children) }))

// 07/12/2026 (dono do produto): setores com o nome da seção do menu, em ordem alfabética, todos habilitados (`decisao-sob-regra-da-epoca.md`)
const FISCAL = 'Fiscal'
const ANA: PessoaDaLista = { employee_id: 'f-com', nome: 'Ana', cargo: 'Vendedora', telefone: '51999887766', motivoSemTelefone: null, autorizacao: { id: 'a1', telefone: '51900001111', ativo: true }, divergente: true, podeLigar: false, podeDesligar: true }
const BRUNO: PessoaDaLista = { employee_id: 'f-sem', nome: 'Bruno', cargo: 'Vendedor', telefone: null, motivoSemTelefone: 'sem telefone no cadastro', autorizacao: null, divergente: false, podeLigar: false, podeDesligar: false }

describe('as regras da atribuição', () => {
    it('Comercial é o orçamentista: vale a autorização real, sem chave de setor', () => {
        expect(SETOR_DO_ORCAMENTISTA).toBe('Comercial')
        expect(podeFalarComOSetor({}, SETOR_DO_ORCAMENTISTA, ANA)).toBe(true)
        expect(podeFalarComOSetor({}, SETOR_DO_ORCAMENTISTA, BRUNO)).toBe(false)
    })
    it('nos demais: telefone, setor habilitado e pessoa atribuída — as três', () => {
        let a: Atribuicoes = habilitarSetor(atribuirPessoa({}, FISCAL, 'f-com', true), FISCAL, false)
        expect(podeFalarComOSetor(a, FISCAL, ANA)).toBe(false)
        a = habilitarSetor(a, FISCAL, true)
        expect(podeFalarComOSetor(a, FISCAL, ANA)).toBe(true)
        expect(podeFalarComOSetor(atribuirPessoa(a, FISCAL, 'f-sem', true), FISCAL, BRUNO)).toBe(false)
    })
    it('desligar o setor não apaga as pessoas; religar devolve a mesma lista', () => {
        let a = habilitarSetor(atribuirPessoa({}, FISCAL, 'f-com', true), FISCAL, true)
        a = habilitarSetor(a, FISCAL, false)
        expect(podeFalarComOSetor(a, FISCAL, ANA)).toBe(false)
        expect(a[FISCAL].pessoas).toEqual(['f-com'])
        expect(podeFalarComOSetor(habilitarSetor(a, FISCAL, true), FISCAL, ANA)).toBe(true)
    })
    it('tirar a pessoa a remove, e ligar duas vezes não duplica', () => {
        let a = atribuirPessoa(atribuirPessoa({}, FISCAL, 'f-com', true), FISCAL, 'f-com', true)
        expect(a[FISCAL].pessoas).toEqual(['f-com'])
        a = atribuirPessoa(a, FISCAL, 'f-com', false)
        expect(a[FISCAL].pessoas).toEqual([])
    })
})

let chamadas: { url: string; metodo: string; corpo?: string }[] = []
beforeEach(() => {
    chamadas = []
    ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
        chamadas.push({ url, metodo: init?.method ?? 'GET', corpo: init?.body })
        return { ok: true, status: 200, json: async () => ({ linhas: [ANA, BRUNO] }) }
    })
})
const montados: { root: ReturnType<typeof createRoot>; host: HTMLElement }[] = []
afterEach(() => { while (montados.length) { const m = montados.pop()!; act(() => { m.root.unmount() }); m.host.remove() } })
async function montar(): Promise<HTMLElement> {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montados.push({ root, host })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
    await act(async () => { root.render(<AtribuicoesPorSetor />) })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- deixa o fetch falso assentar
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}
const cartao = (host: HTMLElement, setor: string) => host.querySelector(`[data-setor="${setor}"]`) as HTMLElement
const posts = () => chamadas.filter((c) => c.metodo === 'POST')

describe('o cartão Comercial (o orçamentista, real)', () => {
    it('um cartão por setor; o Comercial sem chave de setor e marcado como real', async () => {
        const host = await montar()
        expect(Array.from(host.querySelectorAll('[data-setor]')).map((c) => c.getAttribute('data-setor'))).toEqual(SETORES_DOS_AGENTES.map((s) => s.setor))
        const com = cartao(host, SETOR_DO_ORCAMENTISTA)
        expect(com.getAttribute('data-real')).toBe('sim')
        expect(com.querySelector(`[aria-label="Habilitar acesso ao setor ${SETOR_DO_ORCAMENTISTA}"]`)).toBeNull()
        expect(cartao(host, FISCAL).getAttribute('data-real')).toBe('demonstracao')
    })
    it('sem telefone: "sem telefone", link para o cadastro, chave desligada e inoperante, e clicar não emite POST', async () => {
        const host = await montar()
        const linha = cartao(host, SETOR_DO_ORCAMENTISTA).querySelector('[data-linha="f-sem"]')!
        expect(linha.querySelector('[data-sem-telefone]')!.textContent).toContain('sem telefone')
        expect(linha.querySelector('a')!.getAttribute('href')).toBe(ROUTES.EMPLOYEES)
        const chave = linha.querySelector('[data-chave="f-sem"]') as HTMLButtonElement
        expect(chave.getAttribute('aria-checked')).toBe('false')
        expect(chave.disabled).toBe(true)
        await act(async () => { chave.click() })
        expect(posts()).toEqual([])
    })
    it('quem tem autorização ligada: chave ligada e operável; desligar manda o POST real à rota de autorizados', async () => {
        const host = await montar()
        const chave = cartao(host, SETOR_DO_ORCAMENTISTA).querySelector('[data-chave="f-com"]') as HTMLButtonElement
        expect(chave.getAttribute('aria-checked')).toBe('true')
        expect(chave.disabled).toBe(false)
        await act(async () => { chave.click() })
        expect(posts()).toEqual([{ url: '/api/atendimentos-ia/orcamentista/autorizados', metodo: 'POST', corpo: JSON.stringify({ employee_id: 'f-com', acao: 'desligar' }) }])
    })
    it('a divergência aparece na linha, com "Usar o do cadastro" que manda atualizar-telefone', async () => {
        const host = await montar()
        const com = cartao(host, SETOR_DO_ORCAMENTISTA)
        const aviso = com.querySelector('[data-linha="f-com"] [data-divergente]')!
        expect(aviso.textContent).toContain('(51) 90000-1111')
        expect(com.querySelector('[data-linha="f-sem"] [data-divergente]')).toBeNull()
        await act(async () => { (aviso.querySelector('button') as HTMLButtonElement).click() })
        expect(posts().map((c) => JSON.parse(c.corpo!).acao)).toEqual(['atualizar-telefone'])
    })
})

describe('os demais setores (demonstração)', () => {
    it('os cinco setores, em ordem alfabética, todos habilitados ao abrir', async () => {
        // 07/12/2026 (dono do produto): setores com o nome da seção do menu, em ordem alfabética, todos habilitados (`decisao-sob-regra-da-epoca.md`)
        expect(SETORES_DOS_AGENTES.map((s) => s.setor)).toEqual(['Comercial', 'Compras', 'Financeiro', 'Fiscal', 'Produção'])
        const host = await montar()
        for (const { setor } of SETORES_DOS_AGENTES.slice(1)) {
            expect(cartao(host, setor).querySelector(`[aria-label="Habilitar acesso ao setor ${setor}"]`)?.getAttribute('aria-checked')).toBe('true')
        }
    })
    it('setor desligado trava todas as chaves; ligado, só quem tem telefone é atribuível; nada vai ao servidor', async () => {
        const host = await montar()
        const fiscal = cartao(host, FISCAL)
        const chave = (id: string) => fiscal.querySelector(`[data-pessoa="${id}"] button`) as HTMLButtonElement
        const ligaDesliga = () => fiscal.querySelector(`[aria-label="Habilitar acesso ao setor ${FISCAL}"]`) as HTMLButtonElement
        expect(chave('f-com').disabled).toBe(false)
        await act(async () => { ligaDesliga().click() })
        expect(chave('f-com').disabled).toBe(true)
        await act(async () => { ligaDesliga().click() })
        expect(chave('f-com').disabled).toBe(false)
        expect(chave('f-sem').disabled).toBe(true)
        await act(async () => { chave('f-com').click() })
        expect(fiscal.querySelector('[data-com-acesso]')?.getAttribute('data-com-acesso')).toBe('1')
        expect(posts()).toEqual([])
    })
})
