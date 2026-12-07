/**
 * PORTÃO — a TELA da célula do orçamentista em Conectividade
 * (`src/page-parts/conectividade/celula-do-orcamentista.component.tsx`).
 *
 * A tela não decide nada sozinha: ela lê as rotas (`fetch` falso aqui). Este portão prova o que a
 * tela faz com o que recebe:
 *   (1) a rota responde 404 (seção desligada): o card NÃO se desenha — e a lista nem é pedida;
 *   (2) a seção ligada: o card aparece com o rótulo e o estado, sem a lista (03/12/2026: ela foi para as Atribuições por setor,
 *       com os casos (3) sem telefone e (4) divergência — `atribuicoes-por-setor.test.tsx`).
 * A célula de baixo ("Sua conexão WhatsApp") não é tocada por este componente.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import { CelulaDoOrcamentista, TITULO_DA_CELULA } from '@/page-parts/conectividade/celula-do-orcamentista.component'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})
;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }

jest.mock('next/link', () => ({ __esModule: true, default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement('a', { href }, children) }))


type Resposta = { status: number; corpo: unknown }
let chamadas: { url: string; metodo: string }[] = []
function falsificar(respostas: Record<string, Resposta>) {
    chamadas = []
    ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string, init?: { method?: string }) => {
        const metodo = init?.method ?? 'GET'
        chamadas.push({ url, metodo })
        const r = respostas[`${metodo} ${url}`] ?? { status: 500, corpo: { error: 'não previsto' } }
        return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.corpo }
    })
}

const montados: { root: ReturnType<typeof createRoot>; host: HTMLElement }[] = []
afterEach(() => { while (montados.length) { const m = montados.pop()!; act(() => { m.root.unmount() }); m.host.remove() } })
async function montar(): Promise<HTMLElement> {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montados.push({ root, host })
    const desenhar = () => root.render(React.createElement(CelulaDoOrcamentista))
    await act(async () => { desenhar() })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}

const LIGADA: Record<string, Resposta> = {
    'GET /api/atendimentos-ia/orcamentista/conexao': { status: 200, corpo: { estado: 'conectado', conectadoPor: 'Quem Logou', conectadoEm: '2026-10-21T10:00:00Z', numero: null, motivoSemNumero: 'O WUZAPI não informa o número na consulta da sessão.' } },
}

describe('(1) a seção desligada: o card não se desenha', () => {
    it('a rota responde 404 → nada na tela, e a lista nem é pedida', async () => {
        falsificar({ 'GET /api/atendimentos-ia/orcamentista/conexao': { status: 404, corpo: { error: 'desligado' } } })
        const host = await montar()
        expect(host.querySelector('[data-celula-do-orcamentista]')).toBeNull()
        expect(host.textContent).not.toContain(TITULO_DA_CELULA)
        expect(chamadas.map((c) => c.url)).toEqual(['/api/atendimentos-ia/orcamentista/conexao'])
    })
})

describe('(2) a seção ligada: o card e o estado — sem a lista', () => {
    // 03/12/2026, noite (dono do produto): a tabela "Quem pode falar com o orçamentista" saiu; a mesma função mora no cartão Comercial
    // das Atribuições por setor (os casos de sem telefone e de divergência foram para `atribuicoes-por-setor.test.tsx`)
    it('rótulo, "Conectado", quem conectou; nenhuma linha de funcionário e a lista nem é pedida', async () => {
        falsificar(LIGADA)
        const host = await montar()
        const card = host.querySelector('[data-celula-do-orcamentista]')!
        expect(card.textContent).toContain(TITULO_DA_CELULA)
        expect(card.querySelector('[data-estado]')!.textContent).toBe('Conectado')
        expect(card.querySelector('[data-cabecalho-conectado]')!.textContent).toContain('Quem Logou')
        expect(card.querySelector('[data-desconectar]')).not.toBeNull()
        expect(card.querySelectorAll('[data-linha]')).toHaveLength(0)
        expect(card.textContent).not.toContain('Quem pode falar com o orçamentista')
        expect(chamadas.map((c) => c.url)).toEqual(['/api/atendimentos-ia/orcamentista/conexao'])
    })
})
