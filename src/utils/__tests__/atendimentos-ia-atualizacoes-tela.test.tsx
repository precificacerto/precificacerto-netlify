/** A aba Atualizações (dono do produto, 22/12/2026): a lista do que o agente não fechou — a falta de preço e o valor aproximado, por orçamento. */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

const resposta = { status: 200, corpo: {} as unknown }
beforeAll(() => {
    ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string) => ({
        ok: resposta.status === 200, status: resposta.status, json: async () => (url.endsWith('/api/atendimentos-ia/orcamentista/atualizacoes') ? resposta.corpo : {}),
    }))
})
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AtualizacoesDoAgente } = require('@/page-parts/conectividade/atualizacoes-do-agente.component') as { AtualizacoesDoAgente: React.ComponentType }

async function montar(): Promise<HTMLElement> {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
    await act(async () => { root.render(<AtualizacoesDoAgente />) })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- deixa o fetch falso assentar
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}

describe('AtualizacoesDoAgente', () => {
    it('uma linha por pendência: o orçamento, o cliente, o tipo, o código, os itens e a frase', async () => {
        resposta.status = 200
        resposta.corpo = { atualizacoes: [
            { orcamentoId: 'o1', orcamento: '43-ALU', cliente: 'Anderson Mateus Fuhr', quando: '2026-12-22T19:30:00Z', tipo: 'aproximado', codigo: 'TAM-007/VEZA', frase: 'VALOR APROXIMADO — usado: TAM007P TAMPA LATERAL PORTA INTEGRADA (20 UNI) R$ 7,20', itens: [3] },
            { orcamentoId: 'o2', orcamento: '31-PVC', cliente: 'Casa do João', quando: '2026-12-22T19:00:00Z', tipo: 'falta', codigo: '1023/WOLFF', frase: '1023/WOLFF não está na tabela de preço.', itens: [1, 2] },
        ] }
        const host = await montar()
        const linhas = Array.from(host.querySelectorAll('[data-atualizacao]'))
        expect(linhas).toHaveLength(2)
        expect(linhas[0].getAttribute('data-atualizacao')).toBe('aproximado')
        expect(linhas[0].textContent).toContain('43-ALU')
        expect(linhas[0].textContent).toContain('Anderson Mateus Fuhr')
        expect(linhas[0].textContent).toContain('Valor aproximado')
        expect(linhas[0].textContent).toContain('TAM-007/VEZA')
        expect(linhas[0].textContent).toContain('item 3')
        expect(linhas[0].textContent).toContain('R$ 7,20')
        expect(linhas[1].textContent).toContain('Sem preço')
        expect(linhas[1].textContent).toContain('itens 1, 2')
    })
    it('sem pendência, diz isso', async () => {
        resposta.status = 200
        resposta.corpo = { atualizacoes: [] }
        const host = await montar()
        expect(host.querySelector('[data-atualizacoes-vazia]')?.textContent).toBe('Nenhuma atualização pendente.')
    })
    it('o erro da rota aparece, nunca a lista vazia', async () => {
        resposta.status = 500
        resposta.corpo = { error: 'Não foi possível ler as atualizações.' }
        const host = await montar()
        expect(host.querySelector('[data-atualizacoes-vazia]')).toBeNull()
        expect(host.textContent).toContain('Não foi possível ler as atualizações.')
    })
})
